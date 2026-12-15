import { clientCommerceStore } from './client-store.mjs';
import { loadAccountingTransactions } from '../functions/client-business-accounting.mjs';
import { accountingReport, emptyLedger, localDay } from './business-accounting.mjs';
import { getV3Record } from './webfactory-v3-store.mjs';
import { hash, oauthError } from './chatgpt-oauth.mjs';
import { reportPage } from './chatgpt-merchant.mjs';
import { membershipAllowsCapability } from '../../shared/membership-plans.mjs';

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


async function readLedger(site){
  const store=clientCommerceStore();
  const ledger=await store.get(site.siteId+'/accounting/ledger.json',{type:'json'})||emptyLedger();
  const transactions=await loadAccountingTransactions(store,site.siteId);
  return {ledger,transactions};
}
export async function comparePeriods(site,{current,previous,employeeId=''}){
  const {ledger,transactions}=await readLedger(site);
  const summarize=period=>{
    const report=accountingReport(ledger,transactions,site,period.from,period.to,employeeId);
    if(report.sales.some(r=>r.currency!=='usd'))throw oauthError('Review currencies separately.',409);
    return {...report.summary,records:report.sales.length,reviewCount:report.sales.filter(r=>r.review).length};
  };
  const first=summarize(current),base=summarize(previous);
  const delta=Object.fromEntries(Object.keys(first).map(k=>[k,first[k]-base[k]]));
  return {current:{...current,summary:first},previous:{...previous,summary:base},delta,employeeId,currency:'usd'};
}
export async function branchSales(site,options){
  const {ledger,transactions}=await readLedger(site);
  const byId=new Map(transactions.map(r=>[r.transactionId,r]));
  const {from,to,employeeId=''}=options;
  const report=accountingReport(ledger,transactions,site,from,to,employeeId);
  const groups=new Map();
  for(const sale of report.sales){
    const locationId=byId.get(sale.transactionId)?.locationId||null;
    const key=JSON.stringify([locationId,sale.employeeId,sale.currency]);
    if(!groups.has(key))groups.set(key,{locationId,employeeId:sale.employeeId||null,currency:sale.currency,
      records:0,reviewCount:0,grossCents:0,refundCents:0,taxCents:0,tipCents:0,estimatedRevenueCents:0});
    const group=groups.get(key);
    group.records++;
    if(sale.review)group.reviewCount++;
    for(const field of ['grossCents','refundCents','taxCents','tipCents','estimatedRevenueCents'])group[field]+=sale[field];
  }
  const rows=[...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([,value])=>value);
  return reportPage({from,to,employeeId,rows},options);
}

export async function customerSegment(site,options){
  const {minVisits,inactiveDays,tag,limit,offset}=options;
  const db=clientCommerceStore(),prefix=site.siteId+'/v3/customers/',customers=[];
  const cutoff=Date.now()-inactiveDays*86400000;
  let index=0;
  for await(const page of db.list({prefix,paginate:true})){
    for(const {key} of page.blobs||[]){
      if(index>=offset+100||customers.length>=limit)return {customers,nextOffset:index};
      if(index++<offset||!key.startsWith(prefix)||!key.endsWith('.json'))continue;
      const row=await db.get(key,{type:'json'});
      if(!row||row.siteId!==site.siteId||!row.customerId||key!==prefix+row.customerId+'.json')continue;
      const orderCount=membershipAllowsCapability(site,'orders')?Number(row.orderCount)||0:0;
      const bookingCount=membershipAllowsCapability(site,'bookings')?Number(row.bookingCount)||0:0;
      if(orderCount+bookingCount<minVisits)continue;
      if(inactiveDays&&!(Date.parse(row.lastActivityAt)<=cutoff))continue;
      if(tag&&!row.tags?.some(t=>String(t).toLowerCase()===tag.toLowerCase()))continue;
      customers.push({customerId:row.customerId,name:row.name,lastActivityAt:row.lastActivityAt,orderCount,bookingCount});
    }
  }
  return {customers,nextOffset:null};
}
export async function customerHistory(site,options){
  const {customerId}=options;
  const customer=await getV3Record(site.siteId,'customers',customerId);
  if(customer?.siteId!==site.siteId||customer.customerId!==customerId)throw oauthError('Customer unavailable.',404);
  const db=clientCommerceStore(),transactions=await loadAccountingTransactions(db,site.siteId);
  const payments=membershipAllowsCapability(site,'payments');
  const rows=transactions.filter(row=>{
    const capability=row.kind==='booking'?'bookings':row.kind==='order'?'orders':null;
    if(!capability||!row.transactionId||!membershipAllowsCapability(site,capability))return false;
    return row.customerId?row.customerId===customerId:Object.hasOwn(customer.appliedTransactions||{},hash(row.transactionId));
  }).map(row=>{
    const {kind,transactionId,status,createdAt,start,serviceId,employeeId,locationId}=row;
    const item={kind,transactionId,status,createdAt,start,serviceId,employeeId,locationId};
    if(payments)Object.assign(item,{paymentStatus:row.paymentStatus,balancePaymentStatus:row.balancePaymentStatus,
      amountTotal:row.amountTotal,currency:row.currency||'usd',refundedAmount:row.refundedAmount});
    return item;
  }).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))||a.transactionId.localeCompare(b.transactionId));
  return reportPage({customerId,rows},options);
}
