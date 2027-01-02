import {randomUUID} from 'node:crypto';
import {chatExpired} from './marketplace-chat-policy.mjs';
import {filesPrefix,typingKey} from './marketplace-chat-thread.mjs';
import {purgeReviewChat,REVIEW_CHAT_PREFIX} from './review-chat.mjs';

const DIRECT='marketplace-chat/';
const CHECKPOINT='marketplace-retention/checkpoint-v2.json';
const HEX='0123456789abcdef';
const siteIdPattern=/^[\w-]{1,120}$/;
const batchLimit=32;
const digestPattern=/^[a-f0-9]{64}$/;

const filePattern=/^(?:business|consumer)-[a-f0-9-]{36}$/;
async function purgeFiles(db,prefix,keep=()=>false){
 let removed=0;
 for await(const page of db.list({prefix,paginate:true}))for(const blob of page.blobs||[]){
  if(!blob.key.startsWith(prefix)||!filePattern.test(blob.key.slice(prefix.length))||await keep(blob.key))continue;
  await db.delete(blob.key);removed++;
 }
 return removed;
}
// Files whose message was never sent have no conversation to expire with.
async function purgeStrayFiles(db,prefix,clock){
 const match=/^marketplace-chat\/([\w-]{1,120})\/files\/([a-f0-9]{64})\/$/.exec(prefix);
 if(!match)return false;
 const row=await db.get(DIRECT+match[1]+'/threads/'+match[2]+'.json',{type:'json',consistency:'strong'});
 if(row&&!row.purged)return false;
 return await purgeFiles(db,prefix,async key=>!(Number((await db.getMetadata(key))?.metadata?.uploaded)<clock()-86400000))>0;
}

async function purgeDirect(db,key,clock){
 const match=/^marketplace-chat\/([\w-]{1,120})\/threads\/([a-f0-9]{64})\.json$/.exec(key);
 if(!match)return false;
 const saved=await db.getWithMetadata(key,{type:'json',consistency:'strong'}),row=saved?.data;
 if(!saved?.etag||!row||row.siteId!==match[1]||row.id!==match[2]||row.purged||!chatExpired(row,clock()))return false;
 if(row.purging&&Number(row.purgeAttempt||0)>clock()-120000)return false;
 if(row.generation&&!/^[a-f0-9-]{36}$/i.test(row.generation))throw Error('Invalid chat generation');
 const segments=row.segments||[];
 if(!Array.isArray(segments)||segments.some(s=>!digestPattern.test(s?.digest)))throw Error('Invalid history segment');
 const purgeToken=randomUUID();
 const claimed=await db.setJSON(key,{...row,purging:true,purgeAttempt:clock(),purgeToken},{onlyIfMatch:saved.etag});
 if(!claimed.modified)return false;
 const locked=await db.getWithMetadata(key,{type:'json',consistency:'strong'});
 if(!locked?.etag||locked.data?.purgeToken!==purgeToken||locked.data.legalHold||locked.data.generation!==row.generation)return false;
 const prefix=DIRECT+row.siteId+'/archive/'+row.id+'/'+(row.generation?row.generation+'/':'');
 // Purge all segment blobs of this expired generation, including chunks
 // written by a request that lost its conditional thread update.
 const removed=new Set();
 for await(const page of db.list({prefix,paginate:true}))for(const blob of page.blobs||[]){
  const name=blob.key.slice(prefix.length);
  if(blob.key.startsWith(prefix)&&name.endsWith('.json')&&digestPattern.test(name.slice(0,-5))){await db.delete(blob.key);removed.add(name.slice(0,-5));}
 }
 // Strong, idempotent deletes from the manifest handle temporarily stale lists.
 for(const s of segments)if(!removed.has(s.digest))await db.delete(prefix+s.digest+'.json');
 // Photos and documents leave with the conversation they belong to.
 await purgeFiles(db,filesPrefix(row.siteId,row.id));
 for(const sender of ['business','consumer'])await db.delete(typingKey(row.siteId,row.id,sender));
 const result=await db.setJSON(key,{id:row.id,siteId:row.siteId,authorKey:row.authorKey,epoch:row.epoch,updatedAt:row.updatedAt,purged:true,...(row.retentionEvents?{retentionEvents:row.retentionEvents}:{})},{onlyIfMatch:locked.etag});
 return result.modified;
}

async function purgeOldArchives(db,prefix){
 const match=/^marketplace-chat\/([\w-]{1,120})\/archive\/([a-f0-9]{64})\/$/.exec(prefix);
 if(!match)return false;
 const [,site,id]=match;
 const row=await db.get(DIRECT+site+'/threads/'+id+'.json',{type:'json',consistency:'strong'});
 if(!row||row.siteId!==site||row.id!==id||row.legalHold)return false;
 let removed=false,count=0;
 for await(const page of db.list({prefix,paginate:true}))for(const blob of page.blobs||[]){
  if(!blob.key.startsWith(prefix))continue;
  const archived=blob.key.slice(prefix.length).match(/^(?:([a-f0-9-]{36})\/)?[a-f0-9]{64}\.json$/i);
  if(!archived||!row.purged&&(archived[1]||'')===(row.generation||''))continue;
  // A new thread receives a different generation; archived generations are
  // immutable, never repointed from an active row, and cannot be sent into.
  await db.delete(blob.key);removed=true;
  if(++count>=32)return removed;
 }
 return removed;
}

const groups=[
 {prefix:DIRECT,suffix:'/threads/',purge:purgeDirect},
 {prefix:REVIEW_CHAT_PREFIX,suffix:'/',purge:(db,key,clock)=>purgeReviewChat(db,key,clock())},
 {prefix:DIRECT,suffix:'/archive/',directories:true,purge:purgeOldArchives},
 {prefix:DIRECT,suffix:'/files/',directories:true,purge:purgeStrayFiles}
];

// Netlify's public list API does not guarantee a sort order or expose a
// resumable cursor. Split busy prefixes, sort only bounded shards, and save
// the current namespace/site/hash prefix between executions.
export async function runChatRetention(db,{clock=Date.now,budget=16000}={}){
 const start=clock();
 const saved=await db.getWithMetadata(CHECKPOINT,{type:'json',consistency:'strong'});
 const previous=saved?.data||{};
 let purged=0,swept=0,failed=0,examined=0,checkpoint=null;
 const startGroup=Number.isInteger(previous.group)&&previous.group>=0&&previous.group<groups.length?previous.group:0;
 run:for(let group=startGroup;group<groups.length;group++){
  const {prefix,suffix,purge,directories=false}=groups[group],siteCursor=group===startGroup&&siteIdPattern.test(previous.site||'')?previous.site:'';
  const root=await db.list({prefix,directories:true});
  const sites=[...new Set((root.directories||[]).map(dir=>dir.slice(prefix.length).replace(/\/$/,'')).filter(id=>siteIdPattern.test(id)))].sort();
  for(const site of sites){
   if(site<siteCursor)continue;
   const same=group===startGroup&&site===siteCursor;
   const queue=same&&Array.isArray(previous.queue)&&previous.queue.length<=1024&&previous.queue.every(p=>/^[a-f0-9]{0,64}$/.test(p))&&previous.queue.length?[...previous.queue]:[''];
   let after=same&&typeof previous.after==='string'?previous.after:'';
   while(queue.length){
    if(examined>=256||clock()-start>=budget){checkpoint={group,site,queue,after};break run;}
    const shard=queue[0],base=prefix+site+suffix,entries=[];
    list:for await(const page of db.list({prefix:base+shard,paginate:true,directories}))for(const key of directories?page.directories||[]:(page.blobs||[]).map(blob=>blob.key)){
     const id=key.slice(base.length,directories?-1:-5);
     if(!key.startsWith(base+shard)||!key.endsWith(directories?'/':'.json')||!digestPattern.test(id))continue;
     entries.push(key);
     if(entries.length>batchLimit&&shard.length<64)break list;
    }
    if(entries.length>batchLimit&&shard.length<64){
     queue.splice(0,1,...[...HEX].map(c=>shard+c));after='';continue;
    }
    for(const key of [...new Set(entries)].sort()){
     if(key<=after)continue;
     if(examined>=256||clock()-start>=budget){checkpoint={group,site,queue,after};break run;}
     examined++;
     try{if(await purge(db,key,clock)){if(directories)swept++;else purged++;}}catch{failed++;}
     after=key;
    }
    queue.shift();after='';
   }
  }
 }
 if(saved&&!saved.etag)throw Error('Retention checkpoint unavailable');
 await db.setJSON(CHECKPOINT,checkpoint||{},{...(saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true})});
 return {purged,swept,failed,examined,pending:checkpoint!==null};
}
