import {clientCommerceStore} from '../lib/client-store.mjs';
const TTL=7*86400000;
const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
// Scheduled-only; no public HTTP route. Keep a minimal tombstone to avoid
// deleting a newly recreated thread after a concurrent request.
export default async function handler(){
 if(globalThis.Netlify?.context?.deploy?.context!=='production')return;
 const db=clientCommerceStore(),started=Date.now();
 let purged=0,failed=0;
 const checkpoint='marketplace-retention/checkpoint.json';
 const previous=await db.get(checkpoint,{type:'json'});
 let cursor=typeof previous?.key==='string'?previous.key:'';
 let last=cursor;
 for await(const page of db.list({prefix:'marketplace-chat/',paginate:true})){
  for(const blob of page.blobs||[]){
   if(blob.key<=cursor)continue;
   if(Date.now()-started>18000){await db.setJSON(checkpoint,{key:last});return;}
   last=blob.key;
   const match=/^marketplace-chat\/([\w-]{1,120})\/threads\/([a-f0-9]{64})\.json$/.exec(blob.key);
   if(!match)continue;
   try{
    const saved=await db.getWithMetadata(blob.key,{type:'json',consistency:'strong'}),row=saved?.data;
    if(!row||!saved.etag||row.siteId!==match[1]||row.id!==match[2]||row.legalHold||row.purged||!Number.isFinite(row.updatedAt)||row.updatedAt+TTL>Date.now())continue;
    if(row.purging&&Number(row.purgeAttempt||0)>Date.now()-120000)continue;
    const lock={...row,purging:true,purgeAttempt:Date.now()};
    const claimed=await db.setJSON(blob.key,lock,{onlyIfMatch:saved.etag});
    if(!claimed.modified)continue;
    const locked=await db.getWithMetadata(blob.key,{type:'json',consistency:'strong'});
    if(!locked?.etag||locked.data?.purgeAttempt!==lock.purgeAttempt||!locked.data?.purging||locked.data.legalHold||locked.data.updatedAt!==row.updatedAt||locked.data.generation!==row.generation)continue;
    for(const s of locked.data.segments||[]){
     if(!valid(s.digest))throw Error('Invalid archive');
     await db.delete('marketplace-chat/'+row.siteId+'/archive/'+row.id+'/'+(row.generation?row.generation+'/':'')+s.digest+'.json');
    }
    // Keep the stable index pointer: inbox ignores tombstones. Deleting it
    // here could race with a new conversation after another worker finishes.
    const result=await db.setJSON(blob.key,{id:row.id,siteId:row.siteId,authorKey:row.authorKey,epoch:row.epoch,updatedAt:row.updatedAt,purged:true},{onlyIfMatch:locked.etag});
    if(result.modified)purged++;
   }catch{failed++;}
  }
 }
 await db.setJSON(checkpoint,{key:''});
 console.log('Marketplace chat retention',{purged,failed});
}
export const config={schedule:'@hourly'};
