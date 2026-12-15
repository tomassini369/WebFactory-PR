import { clientCommerceStore } from './client-store.mjs';
import { loadAccountingTransactions } from '../functions/client-business-accounting.mjs';
import { localDay } from './business-accounting.mjs';
import { oauthError } from './chatgpt-oauth.mjs';

export const reportCapabilities = Object.freeze({
  productivity:'analytics', upcoming:'bookings', unpaid:'payments', exceptions:'analytics'
});
const byTime=(a,b)=>Date.parse(a.start)-Date.parse(b.start);

// Only explicit projections can go to the recurring report store.
export async function operationReport(site,kind,period,now=Date.now()){
  if(!Object.hasOwn(reportCapabilities,kind))throw oauthError('Unknown report.');
  const rows=await loadAccountingTransactions(clientCommerceStore(),site.siteId);
  const timezone=site.settings?.timezone||'America/Puerto_Rico';
  if(kind==='productivity'){
    const groups=new Map();
    for(const row of rows){
      if(row.kind!=='booking')continue;
      const date=localDay(row.start,timezone);
      if(!date||date<period.from||date>period.to)continue;
      const employeeId=row.employeeId||null,locationId=row.locationId||null;
      const id=JSON.stringify([employeeId,locationId]);
      const item=groups.get(id)||{employeeId,locationId,total:0,completed:0,noShows:0,cancelled:0};
      item.total++;
      if(row.status==='completed')item.completed++;
      if(row.status==='no_show')item.noShows++;
      if(row.status==='cancelled')item.cancelled++;
      groups.set(id,item);
    }
    const all=[...groups.values()].sort((a,b)=>b.completed-a.completed);
    return {from:period.from,to:period.to,groups:all.slice(0,100),groupCount:all.length,truncated:all.length>100};
  }
  if(kind==='upcoming'){
    const until=now+24*3600000;
    const items=rows.filter(r=>r.kind==='booking'&&['confirmed','pending_approval'].includes(r.status)&&
      Date.parse(r.start)>=now&&Date.parse(r.start)<until).sort(byTime);
    return {asOf:now,until,count:items.length,truncated:items.length>100,
      items:items.slice(0,100).map(({transactionId,start,status,employeeId,locationId})=>({transactionId,start,status,employeeId,locationId}))};
  }
  const items=[];
  for(const row of rows){
    const {kind:recordKind,transactionId}=row;
    if(kind==='unpaid'){
      if(['cancelled','refunded','failed','expired'].includes(row.status))continue;
      const payment=['pending','due','partial'].includes(row.paymentStatus);
      const balance=['pending','due','partial'].includes(row.balancePaymentStatus);
      if(payment||balance)items.push({recordKind,transactionId,payment:payment?row.paymentStatus:null,balance:balance?row.balancePaymentStatus:null});
    }else{
      const flags=['calendarSyncPending','calendarUpdatePending','calendarCancellationPending','commerceEmailNeedsReview','inventoryNeedsReview','athFulfillmentNeedsReview'].filter(key=>row[key]===true);
      if(flags.length)items.push({recordKind,transactionId,flags});
    }
  }
  return {asOf:now,count:items.length,truncated:items.length>100,items:items.slice(0,100)};
}
