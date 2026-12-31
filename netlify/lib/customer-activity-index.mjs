import {createHash} from 'node:crypto';
import {normalizedEmail} from './review-experiences.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
export const activityLimit=120;
export const activityPrefix=email=>'customer-activity/'+hash(normalizedEmail(email))+'/';
/** The newest come first in the list of keys, so a reader never opens the oldest ones to skip them. */
const newestFirst=at=>String(9999999999999-(Date.parse(at)||0)).padStart(13,'0');
export async function indexCustomerActivity(store,key,row){
  const [,siteId,group,ref]=/^([\w-]+)\/(bookings|orders|waitlist)\/([\w.-]+)\.json$/.exec(key)||[];
  if(!ref||!row?.customer?.email||row.siteId!==siteId||(group==='waitlist'?row.id:row.transactionId)!==ref)return;
  await store.setJSON(`${activityPrefix(row.customer.email)}${newestFirst(row.createdAt)}-${hash(JSON.stringify([siteId,group,ref]))}.json`,{siteId,group,ref},{onlyIfNew:true});
}
/** Finding a purchase later never delays or stops saving it. */
export function withCustomerActivity(store){
  return new Proxy(store,{get(target,prop){
    if(prop==='setJSON')return async(key,row,options)=>{
      const pointer=indexCustomerActivity(target,key,row).then(()=>false,()=>true),result=await target.setJSON(key,row,options);
      if(await pointer&&result?.modified!==false)await indexCustomerActivity(target,key,row).catch(()=>console.warn('Customer activity index write deferred'));
      return result;
    };
    const value=target[prop];return typeof value==='function'?value.bind(target):value;
  }});
}
