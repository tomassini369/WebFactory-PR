import { inspectBatchTimes } from './chatgpt-batch-status.mjs';
import { absenceWindow } from './booking-engine.mjs';
import { reservationBlocks } from './booking-reservation-cache.mjs';
import { bookingSlotLockKey } from './booking-date-index.mjs';
import { withBookingLock } from './booking-lock.mjs';
import { basicProfessional, isBasicMembership } from '../../shared/membership-plans.mjs';

import { z } from 'zod';
import { teamBookingId } from '../../shared/team-booking.mjs';
import { availabilityForDate } from './booking-engine.mjs';
import { bookingBuffers } from './booking-policy.mjs';
import { bookingVersion, canManageBooking, changePrivateBooking, findPrivateBooking } from './booking-management.mjs';
import { clientCommerceStore, clientOAuthStore, commerceKey } from './client-store.mjs';
import { localDay } from './business-accounting.mjs';
import { getGrant, hash, oauthError } from './chatgpt-oauth.mjs';

export const moves=z.array(z.object({
  transactionId:z.string().regex(/^[A-Za-z0-9_-]{1,120}$/),
  start:z.string().datetime({offset:true})
}).strict()).min(1).max(5).refine(rows=>new Set(rows.map(r=>r.transactionId)).size===rows.length);

const read=(site,id)=>clientCommerceStore().get(commerceKey(site.siteId,'bookings',id),{type:'json'});
export async function batchStatus(site, proposal) {
  const receipt={status:proposal.status,results:proposal.result?.results||[]};
  if(!['processing','review_required','completed'].includes(proposal.status))return receipt;
  const parsed=moves.safeParse(proposal.input?.moves);
  if(!parsed.success||proposal.siteId!==site.siteId)throw oauthError('Batch unavailable.',404);
  const current=await inspectBatchTimes(site.siteId,parsed.data,id=>read(site,id));
  return {...receipt,current,automaticRetryAllowed:false};
}

export async function checkBookingLink(site,row,id){
  if(!row?.calendarToken||row.siteId!==site.siteId||row.transactionId!==id||row.kind!=='booking')
    throw oauthError('Booking unavailable.',409);
  const linked=await findPrivateBooking(row.calendarToken);
  if(linked.site.siteId!==site.siteId||linked.record.siteId!==site.siteId||linked.record.transactionId!==id||
     linked.key!==commerceKey(site.siteId,'bookings',id)||bookingVersion(linked.record)!==bookingVersion(row))
    throw oauthError('Booking changed.',409);
}

export async function previewMoves(site,grant,changes,signatures=[]){
  const timezone=site.settings?.timezone||'America/Puerto_Rico';
  const windows=[],items=[],versions=[];
  for(const {transactionId,start} of changes){
    const row=await read(site,transactionId);
    await checkBookingLink(site,row,transactionId);
    const ms=Date.parse(start),date=localDay(start,timezone);
    if(!canManageBooking(site,row,'reschedule')||ms===Date.parse(row.start)||ms>Date.now()+365*86400000)
      throw oauthError('Review booking policy and times.',409);
    const {employeeId,serviceId}=row;
    const slots=await availabilityForDate(site,serviceId,employeeId,date,row.locationId||'',{fresh:true,strictGoogle:true});
    const slot=slots.find(s=>Date.parse(s.start)===ms);
    if(!slot)throw oauthError('Choose another slot.',409);
    const service=site.catalog.find(s=>s.id===serviceId),buffer=bookingBuffers(site,service);
    const from=ms-buffer.before*60000,to=Date.parse(slot.end)+buffer.after*60000;
    const person=site.employees?.find(e=>e.id===employeeId);
    const shared=site.settings?.teamBookingEnabled===true||employeeId===teamBookingId;
    if(windows.some(w=>(shared||w.shared||w.employeeId===employeeId||person?.calendarId&&person.calendarId===w.calendarId)&&
        from<w.to&&to>w.from))throw oauthError('Proposed times overlap.',409);
    windows.push({employeeId,shared,calendarId:person?.calendarId,from,to});
    items.push({transactionId,previous:row.start,start:slot.start,end:slot.end,employeeId,serviceId,locationId:row.locationId||''});
    versions.push(hash(JSON.stringify(row)));
    signatures.push(versions.at(-1));
  }
  const planVersion=hash(JSON.stringify([grant.id,site.siteId,site.revision,items,versions]));
  return {items,timezone,planVersion,notifications:true};
}

// Stop after an uncertain outcome. A second automatic move would send a second notification.
export async function applyMoves(site,grant,user,input,authorize){
  return executeCheckedMoves(site,grant,input,async()=>{
    const live=await getGrant(clientOAuthStore(),grant.id);
    if(live.platform||live.siteId!==site.siteId||!['webfactory.read','webfactory.execute'].every(s=>live.scopes.includes(s)))return null;
    return (await authorize(live,user,site.siteId,'bookings')).site;
  });
}

export async function executeCheckedMoves(site,grant,input,recheck){
  const deadline=Date.now()+16000;
  const signatures=[];
  const plan=await previewMoves(site,grant,input.moves,signatures);
  if(plan.planVersion!==input.planVersion)throw oauthError('Review the changed plan.',409);
  const results=plan.items.map(({transactionId})=>({transactionId,state:'not_started'}));
  for(const [index,item] of plan.items.entries()){
    if(Date.now()>=deadline)break;
    const result=results[index],id=item.transactionId;
    try {
      const current=await recheck();
      if(!current)break;
      if(current.revision!==site.revision)break;
      const row=await read(site,id);
      await checkBookingLink(current,row,id);
      if(hash(JSON.stringify(row))!==signatures[index]||row.start!==item.previous||row.serviceId!==item.serviceId||row.employeeId!==item.employeeId||
          (row.locationId||'')!==item.locationId)break;
      const changed=await changePrivateBooking(row.calendarToken,{action:'reschedule',start:item.start,version:bookingVersion(row),acknowledged:'yes'});
      const saved=await read(site,id);
      if(saved?.siteId!==site.siteId||saved.transactionId!==id||saved.start!==item.start||saved.end!==item.end||
         saved.managementRevision!==changed.managementRevision||saved.status!=='confirmed')throw oauthError('Check booking.',409);
      result.state='moved';
      result.calendarPending=Boolean(saved.calendarUpdatePending||saved.calendarSyncPending);
      result.emailPending=Boolean((saved.customer?.email&&!saved.changeCustomerEmailSent)||(site.business?.email&&!saved.changeBusinessEmailSent));
    }catch{
      result.state='review_required';
      break;
    }
  }
  const verified=results.every(r=>r.state==='moved');
  return {ok:verified,verified,results};
}

const boundary=z.union([z.string().date(),z.string().datetime({offset:true}).max(40)]);
export const absenceFields=z.object({
  employeeId:z.string().min(1).max(120),start:boundary,end:boundary,
  action:z.enum(['add','remove']),revision:z.number().int().nonnegative(),
}).strict();

function absencePlan(site,input){
  if(site.revision!==input.revision || site.settings?.teamBookingEnabled || input.employeeId===teamBookingId ||
    (isBasicMembership(site)&&basicProfessional(site)!==input.employeeId))throw oauthError('Check agenda and revision.',409);
  const staff=(site.employees||[]).filter(e=>e.id===input.employeeId);
  if(staff.length!==1 || staff[0].active===false)throw oauthError('Employee unavailable.',409);
  const employee=staff[0], timeZone=site.settings?.timezone||'America/Puerto_Rico';
  const window=absenceWindow(input,timeZone);
  const {start,end}=window;
  if((input.start.length===10)!==(input.end.length===10) || !Number.isFinite(start) || !Number.isFinite(end) ||
    end<=start || end-start>366*86400000)throw oauthError('Invalid time off.');
  const rows=employee.timeOff||[];
  const ranges=rows.map(entry=>absenceWindow(entry,timeZone));
  const overlap=ranges.filter(r=>r.start<end&&r.end>start);
  const matches=ranges.filter(r=>r.start===start&&r.end===end);
  if(input.action==='add' && (overlap.length||rows.length>=365||ranges.some(r=>!Number.isFinite(r.start)||!Number.isFinite(r.end))))
    throw oauthError('Review existing time off.',409);
  if(input.action==='remove' && matches.length!==1)throw oauthError('Select one exact existing interval.',409);
  const timeOff=input.action==='add'?[...rows,{start:input.start,end:input.end,note:''}]:
    rows.filter((_,i)=>ranges[i]!==matches[0]);
  return {employee,timeOff,start,end,timeZone};
}

export function absencePatch(site,input){
  const {employee,timeOff}=absencePlan(site,input);
  return {employees:site.employees.map(e=>e===employee?{...e,timeOff}:e)};
}

export async function previewAbsence(site,input){
  const {start,end,timeZone}=absencePlan(site,input);
  const result={revision:site.revision,timeZone,start:new Date(start).toISOString(),endExclusive:new Date(end).toISOString()};
  if(input.action==='remove')return {...result,allowed:true,conflictCount:0,conflicts:[]};
  const query={store:clientCommerceStore(),siteId:site.siteId,startDay:start,endDay:end,catalog:site.catalog||[],fresh:true};
  const blocks=(await Promise.all([input.employeeId,teamBookingId].map(employeeId=>reservationBlocks({...query,employeeId})))).flat();
  const conflicts=blocks.slice(0,50).map(b=>({start:new Date(b.start).toISOString(),end:new Date(b.end).toISOString()}));
  return {...result,allowed:blocks.length===0,conflictCount:blocks.length,conflicts,truncated:blocks.length>50};
}

export function saveAbsence(site,input,write){
  const db=clientCommerceStore();
  const lock=id=>bookingSlotLockKey(site.siteId,id);
  return withBookingLock(db,lock(teamBookingId),()=>
    withBookingLock(db,lock(input.employeeId),async()=>{
      if(!(await previewAbsence(site,input)).allowed)throw oauthError('Agenda changed. Check conflicts.',409);
      return write();
    }));
}
