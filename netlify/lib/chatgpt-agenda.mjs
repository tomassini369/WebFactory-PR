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
  const deadline=Date.now()+16000;
  const signatures=[];
  const plan=await previewMoves(site,grant,input.moves,signatures);
  if(plan.planVersion!==input.planVersion)throw oauthError('Review the changed plan.',409);
  const results=plan.items.map(({transactionId})=>({transactionId,state:'not_started'}));
  for(const [index,item] of plan.items.entries()){
    if(Date.now()>=deadline)break;
    const result=results[index],id=item.transactionId;
    try {
      const live=await getGrant(clientOAuthStore(),grant.id);
      if(live.platform||live.siteId!==site.siteId||!['webfactory.read','webfactory.execute'].every(s=>live.scopes.includes(s)))break;
      const {site:current}=await authorize(live,user,site.siteId,'bookings');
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
