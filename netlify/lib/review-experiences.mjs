import {publicBaseUrl} from './platform-utils.mjs';
import {createHash} from 'node:crypto';
const hash=value=>createHash('sha256').update(value).digest('hex');
export const normalizedEmail=email=>String(email||'').trim().toLowerCase();
export const experienceId=(siteId,kind,id)=>hash(JSON.stringify([siteId,kind,id]));
export const reviewVisitUrl=(siteId,kind,id)=>publicBaseUrl()+'/cuenta?experiencia='+experienceId(siteId,kind,id)+'#resenas';
export const experiencePrefix=email=>'review-experiences/'+hash(normalizedEmail(email))+'/';
export function completedExperience(record){
  return Boolean(record && (record.status==='completed'||record.kitchenStatus==='completed'||record.completedAt&&['refunded','partially_refunded'].includes(record.status)) && !['cancelled','no_show','failed'].includes(record.status));
}
export async function indexReviewExperience(store,key,row){
      if(row?.customer?.email && completedExperience(row) && ['booking','order'].includes(row.kind) && key===row.siteId+'/'+row.kind+'s/'+row.transactionId+'.json'){
        const id=experienceId(row.siteId,row.kind,row.transactionId);
        await store.setJSON(experiencePrefix(row.customer.email)+id+'.json',{siteId:row.siteId,kind:row.kind,id:row.transactionId},{onlyIfNew:true});
      }
}
// Write a discovery pointer first. Readers always recheck the canonical transaction,
// including its current customer, before showing any data.
export function withReviewExperiences(store){
  return new Proxy(store,{get(target,prop){
    if(prop==='setJSON')return async(key,row,options)=>{
      // Discovery is not a payment, booking, or inventory write prerequisite.
      // On a transient index error, finish the canonical update first; the
      // review endpoint never trusts a pointer without rechecking that update.
      let retry=false;
      try{await indexReviewExperience(target,key,row);}catch{retry=true;}
      const result=await target.setJSON(key,row,options);
      if(retry&&result?.modified!==false){
        try{await indexReviewExperience(target,key,row);}catch{console.warn('Review discovery index write deferred');}
      }
      return result;
    };
    const value=target[prop];return typeof value==='function'?value.bind(target):value;
  }});
}
