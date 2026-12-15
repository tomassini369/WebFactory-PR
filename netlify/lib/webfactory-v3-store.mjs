import {listIndexedV3Records,findIndexedPaymentLink} from './v3-record-index.mjs';
import { clientCommerceStore } from "./client-store.mjs";
import { cleanText } from "./platform-utils.mjs";

function safeSiteId(siteId) {
  const value = cleanText(siteId, 120);
  if (!value) throw new Error("siteId is required.");
  return value;
}

export function v3Key(siteId, collection, id) {
  const site = safeSiteId(siteId);
  const group = cleanText(collection, 80).replace(/[^a-zA-Z0-9_-]/g, "");
  const recordId = cleanText(id, 180).replace(/[^a-zA-Z0-9_.-]/g, "");
  if (!group || !recordId) throw new Error("Invalid V3 storage key.");
  return `${site}/v3/${group}/${recordId}.json`;
}

export async function getV3Record(siteId, collection, id) {
  return clientCommerceStore().get(v3Key(siteId, collection, id), { type: "json" });
}

export async function putV3Record(siteId, collection, id, value, condition) {
  const record = { ...value, siteId: safeSiteId(siteId) };
  const store=clientCommerceStore(),key=v3Key(siteId,collection,id);
  if(condition){
    const result=await store.setJSON(key,record,condition);
    if(!result.modified)throw Object.assign(new Error('Record changed. Refresh before editing.'),{status:409});
  }else if(collection==='customers'){
    const previous=await store.getWithMetadata(key,{type:'json'});
    if(previous&&(!previous.etag||JSON.stringify(previous.data.appliedTransactions||{})!==JSON.stringify(record.appliedTransactions||{})))throw Object.assign(new Error('Customer totals changed. Reload before editing.'),{status:409});
    const result=await store.setJSON(key,record,previous?{onlyIfMatch:previous.etag}:{onlyIfNew:true});
    if(!result.modified)throw Object.assign(new Error('Customer changed. Reload before editing.'),{status:409});
  }else await store.setJSON(key,record);
  return record;
}

export async function listV3RecordsPage(siteId,collection,options={}){
 const site=safeSiteId(siteId),group=cleanText(collection,80).replace(/[^a-zA-Z0-9_-]/g,'');
 if(!group)throw new Error('Invalid V3 collection.');
 return listIndexedV3Records(clientCommerceStore(),site,group,options);
}
export async function listV3Records(siteId,collection,options={}){return (await listV3RecordsPage(siteId,collection,options)).records;}
export const findPaymentLink=(siteId,token)=>findIndexedPaymentLink(clientCommerceStore(),safeSiteId(siteId),token);
