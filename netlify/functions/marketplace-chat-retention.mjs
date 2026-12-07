import {clientCommerceStore} from '../lib/client-store.mjs';
const TTL=7*86400000;
const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
// Scheduled-only; no public HTTP route. Keep a minimal tombstone to avoid
// deleting a newly recreated thread after a concurrent request.
export default async function handler(){
 const db=clientCommerceStore(),started=Date.now();
 let purged=0,failed=0;
 for await(const page of db.list({prefix:'marketplace-chat/',paginate:true})){
  for(const blob of page.blobs||[]){
   if(Date.now()-started>18000)return;
   const match=/^marketplace-chat\/([\w-]{1,120})\/threads\/([a-f0-9]{64})\.json$/.exec(blob.key);
   if(!match)continue;
   try{
    const saved=await db.getWithMetadata(blob.key,{type:'json',consistency:'strong'}),row=saved?.data;
    if(!row||!saved.etag||row.siteId!==match[1]||row.id!==match[2]||row.legalHold||row.purged||!Number.isFinite(row.updatedAt)||row.updatedAt+TTL>Date.now())continue;
    const lock={...row,purging:true};
    const claimed=await db.setJSON(blob.key,lock,{onlyIfMatch:saved.etag});
    if(!claimed.modified)continue;
    const locked=await db.getWithMetadata(blob.key,{type:'json',consistency:'strong'});
    if(!locked?.etag||!locked.data?.purging||locked.data.legalHold)continue;
    for(const s of locked.data.segments||[]){
     if(!valid(s.digest))throw Error('Invalid archive');
     await db.delete('marketplace-chat/'+row.siteId+'/archive/'+row.id+'/'+s.digest+'.json');
    }
    // The index is removed before releasing the lock; a new send recreates it.
    if(typeof row.authorKey==='string'&&Number.isSafeInteger(row.epoch))await db.delete('marketplace-chat-index/'+row.authorKey+'/'+row.epoch+'/'+row.id+'.json');
    const result=await db.setJSON(blob.key,{id:row.id,siteId:row.siteId,authorKey:row.authorKey,epoch:row.epoch,updatedAt:row.updatedAt,purged:true},{onlyIfMatch:locked.etag});
    if(result.modified)purged++;
   }catch{failed++;}
  }
 }
 console.log('Marketplace chat retention',{purged,failed});
}
export const config={schedule:'@hourly'};
