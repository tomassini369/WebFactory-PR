// What each person has booked and bought, found by their email. The index only
// points: readers always recheck the canonical record and its current customer.
import {publicStorefrontFulfillment} from '../../shared/storefront-fulfillment.mjs';
import {teamBookingId} from '../../shared/team-booking.mjs';
import {canManageBooking} from './booking-management.mjs';
import {bookingManageUrl} from './booking-email-template.mjs';
import {publicClientSite} from './client-store.mjs';
import {discoverableSite} from './marketplace.mjs';
import {customerPoints} from './points.mjs';
import {activityPrefix,activityLimit} from './customer-activity-index.mjs';
import {normalizedEmail} from './review-experiences.mjs';

const DAY=86400000,paid=['paid','paid_in_person','refunded','partially_refunded'];
const kitchen=['received','preparing','ready','completed'];
const byMethod={pickup:kitchen,shipping:['received','preparing','shipped'],delivery:['received','preparing','out_for_delivery','completed']};
export const validActivityId=id=>/^\d{13}-[a-f0-9]{64}$/.test(id||'');

async function pointers(store,email){
  const keys=[];
  for await(const page of store.list({prefix:activityPrefix(email),paginate:true}))keys.push(...(page.blobs||[]).map(blob=>blob.key));
  keys.sort();
  const rows=await Promise.all(keys.slice(0,activityLimit).map(async key=>({id:key.split('/').at(-1).replace(/\.json$/,''),...await store.get(key,{type:'json'})})));
  return {rows:rows.filter(row=>row.siteId),more:keys.length>activityLimit};
}
async function record(store,email,pointer){
  if(!pointer?.siteId||!['bookings','orders','waitlist'].includes(pointer.group))return null;
  const row=await store.get(`${pointer.siteId}/${pointer.group}/${pointer.id}.json`,{type:'json'});
  if(!row||row.siteId!==pointer.siteId||(pointer.group==='waitlist'?row.id:row.transactionId)!==pointer.id)return null;
  return normalizedEmail(row.customer?.email)===normalizedEmail(email)?row:null;
}
function progress(row){
  const shown=publicStorefrontFulfillment(row),status=shown?.status||(row.queueNumber?row.kitchenStatus||'received':'');
  const steps=byMethod[shown?.method]||kitchen,at=steps.indexOf(status);
  return at<0?null:{steps,at,method:shown?.method||'pickup',...(row.tableNumber?{table:row.tableNumber}:{}),...(shown?.trackingUrl?{trackingUrl:shown.trackingUrl}:{})};
}
const views=new WeakMap(),view=site=>{if(!views.has(site))views.set(site,publicClientSite(site));return views.get(site)};
/** One booking, order or waiting-list request as its own customer may see it. */
export function presentActivity(site,row,{id,group,now}){
  const shown=view(site),{business}=shown,first=row.items?.[0],item=(site.catalog||[]).find(entry=>entry.id===(row.serviceId||first?.id));
  const place=(business.locations||[]).find(entry=>entry.id===row.locationId)||(business.address||business.mapsUrl||business.point?{name:'',address:business.address,mapsUrl:business.mapsUrl,point:business.point}:null);
  const image=shown.catalog?.find(entry=>entry.id===item?.id)?.imageUrl||business.logoUrl||business.heroUrl||'';
  const base={id,siteId:site.siteId,business:{name:business.name||business.nameEs||business.nameEn,nameEs:business.nameEs,nameEn:business.nameEn,slug:site.slug,open:discoverableSite(site)},
    ...(item?.active!==false&&item?.id?{itemId:item.id}:{}),image,timeZone:site.settings?.timezone||'America/Puerto_Rico',location:place?{name:place.name||'',address:place.address||'',mapsUrl:place.mapsUrl||'',...(place.point?{point:place.point}:{})}:null,createdAt:row.createdAt||''};
  const title={es:item?.nameEs||item?.name||first?.name||'',en:item?.nameEn||item?.name||first?.name||''};
  if(group==='waitlist'){
    if(!['waiting','invited'].includes(row.status)||!(Date.parse(row.expiresAt)>now))return null;
    return {...base,kind:'waitlist',upcoming:true,status:row.status,title,from:row.from,until:row.until,at:row.from};
  }
  const receipt=Boolean(row.receiptId&&paid.includes(row.paymentStatus)),money={total:Number(row.amountTotal||0),paymentStatus:row.paymentStatus||''};
  if(group==='bookings'){
    if(!Number.isFinite(Date.parse(row.start))||!['confirmed','pending_approval','completed','cancelled','no_show','refunded','partially_refunded'].includes(row.status))return null;
    const upcoming=['confirmed','pending_approval'].includes(row.status)&&Date.parse(row.end||row.start)>now;
    const change=upcoming&&(canManageBooking(site,row,'reschedule',now)||canManageBooking(site,row,'cancel',now)),url=upcoming&&bookingManageUrl(row);
    return {...base,...money,kind:'booking',upcoming,status:row.status,title,at:row.start,receipt,
      professional:row.employeeId===teamBookingId?'':(site.employees||[]).find(entry=>entry.id===row.employeeId)?.name||'',
      ...(url?{manageUrl:new URL(url).pathname+new URL(url).search,canChange:change}:{})};
  }
  // A card payment that was never finished is not a purchase.
  if(!paid.includes(row.paymentStatus)&&!(row.paymentStatus==='due'&&row.status!=='cancelled'))return null;
  const track=progress(row),ended=['cancelled','refunded'].includes(row.status)||row.paymentStatus==='refunded';
  const left=track?track.at<track.steps.length-1||track.steps[track.at]==='shipped':row.paymentStatus==='due';
  // An order nobody closed must not stay "in progress" forever.
  const upcoming=!ended&&left&&now-Date.parse(row.updatedAt||row.createdAt)<14*DAY;
  return {...base,...money,kind:'order',upcoming,status:row.status,title,at:row.paidAt||row.createdAt,receipt,
    balance:row.source==='booking_balance',count:(row.items||[]).reduce((sum,entry)=>sum+Number(entry.quantity||1),0),
    items:(row.items||[]).slice(0,20).map(entry=>({name:entry.name,quantity:entry.quantity})),...(track&&!ended?{track}:{})};
}
export async function customerActivity({store,email,getSite,now=Date.now()}){
  const {rows,more}=await pointers(store,email),sites=new Map(),site=id=>{if(!sites.has(id))sites.set(id,getSite(id).catch(()=>null));return sites.get(id)};
  const entries=(await Promise.all(rows.map(async ({id,...pointer})=>{
    const row=await record(store,email,{...pointer,id:pointer.ref});if(!row)return null;
    const business=await site(pointer.siteId);
    return business&&!business.deletedAt?presentActivity(business,row,{id,group:pointer.group,now}):null;
  }))).filter(Boolean);
  const time=entry=>Date.parse(entry.at)||0;
  return {upcoming:entries.filter(entry=>entry.upcoming).sort((a,b)=>time(a)-time(b)),past:entries.filter(entry=>!entry.upcoming).sort((a,b)=>time(b)-time(a)),more};
}
/** The saved record behind one entry of this person's own list. */
export async function ownActivityRecord({store,email,id}){
  if(!validActivityId(id))return null;
  const pointer=await store.get(activityPrefix(email)+id+'.json',{type:'json'}),row=pointer&&await record(store,email,{...pointer,id:pointer.ref});
  return row?{row,siteId:pointer.siteId}:null;
}
/** Balance in every business where this email has bought or booked. */
export async function customerPointsList({store,email,getSite,now=Date.now()}){
  const {rows}=await pointers(store,email),found=[];
  await Promise.all([...new Set(rows.map(row=>row.siteId))].map(async siteId=>{
    const site=await getSite(siteId).catch(()=>null);if(!discoverableSite(site))return;
    const {rules,balance,expires}=await customerPoints(store,site,{email},now);if(!rules?.enabled||!balance)return;
    const {business}=view(site);
    found.push({slug:site.slug,name:business.name,nameEs:business.nameEs,nameEn:business.nameEn,image:business.logoUrl||business.heroUrl,timeZone:site.settings?.timezone||'America/Puerto_Rico',balance,rewardPoints:rules.rewardPoints,rewardCents:rules.rewardCents,expires});
  }));
  return found.sort((a,b)=>b.balance/b.rewardPoints-a.balance/a.rewardPoints);
}
