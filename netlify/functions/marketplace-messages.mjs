import {admin} from '@netlify/identity';
import {getV3Record} from '../lib/webfactory-v3-store.mjs';
import {chatStart} from '../lib/marketplace-audience.mjs';
import {consumerPushScope,ownerPushScope,notifyMarketplacePush} from '../lib/marketplace-push.mjs';
import {chatExpiresAt as expiresAt,chatExpired as expired} from '../lib/marketplace-chat-policy.mjs';
import crypto from 'node:crypto';
import {assertSameOrigin,requireMarketplaceUser,requireSiteAccess,errorResponse} from '../lib/client-auth.mjs';
import {readAuthPayload,authJson} from '../lib/auth-gateway.mjs';
import {clientCommerceStore,clientSiteStore,getClientSite,getClientSiteBySlug} from '../lib/client-store.mjs';
import {consumerKey,publicConsumer,discoverableSite} from '../lib/marketplace.mjs';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);

const segmentKey=(row,digest)=>'marketplace-chat/'+row.siteId+'/archive/'+row.id+'/'+(row.generation?row.generation+'/':'')+digest+'.json';
async function archived(db,row,segment){
 if(!valid(segment.digest))throw fail('Invalid history segment.',503);
 const data=await db.get(segmentKey(row,segment.digest),{type:'json',consistency:'strong'});
 if(!Array.isArray(data)||hash(JSON.stringify(data))!==segment.digest)throw fail('History unavailable.',503);
 return data;
}
function visibleMessage(row, message){
 if(!message)return;
 const change=row.changes?.[message.sender+':'+message.id];
 return change?{...message,...change}:message;
}
async function unread(db,row,sender,through){
 let count=(row.messages||[]).filter(m=>m.sender===sender&&m.sent>through).length;
 for(const s of row.segments||[]){
  if(s.last<=through)continue;
  if(s.first>through)count+=s[sender]||0;
  else count+=(await archived(db,row,s)).filter(m=>m.sender===sender&&m.sent>through).length;
 }
 const removed=Object.values(row.changes||{}).filter(m=>m.deleted&&m.sender===sender&&m.sent>through).length;
 return Math.max(0,count-removed);
}

export function createMessagesHandler({
 store=clientCommerceStore,profileStore=clientSiteStore,consumer=requireMarketplaceUser,
 accessSite=requireSiteAccess,siteById=getClientSite,siteBySlug=getClientSiteBySlug,clock=Date.now,notify=notifyMarketplacePush,
 customerById=getV3Record,lookupUsers=email=>admin.listUsers({filter:email})
}={}){
 return async function handler(req){try{
 if(!['GET','POST'].includes(req.method))return new Response(null,{status:405});
 assertSameOrigin(req);
 const input=req.method==='POST'?await readAuthPayload(req):Object.fromEntries(new URL(req.url).searchParams);
 const db=store(),profiles=profileStore(),owner=input.scope==='owner';
 let site,authorKey,profile,id;
 if(owner){
  if(!/^[\w-]{1,120}$/.test(input.siteId||''))throw fail('Invalid business.');
  const access=await accessSite(input.siteId,['owner']);
  if(access.membership.role!=='owner')throw fail('Owner required.',403);
  site=access.site;id=input.id;
  if(req.method==='POST'&&input.action==='open_customer'){
   if(!discoverableSite(site)||typeof input.customerId!=='string'||!/^[-a-zA-Z0-9_.]{1,180}$/.test(input.customerId))return authJson({ok:true,available:false});
   const customer=await customerById(site.siteId,'customers',input.customerId);
   const email=customer?.email?.trim().toLowerCase();
   if(!email||customer.siteId!==site.siteId||customer.customerId!==input.customerId)return authJson({ok:true,available:false});
   const matches=(await lookupUsers(email)).filter(u=>u.id&&u.confirmedAt&&u.email?.trim().toLowerCase()===email);
   if(matches.length!==1)return authJson({ok:true,available:false});
   const actor=matches[0];
   authorKey=consumerKey(actor.id);
   profile=await profiles.get(authorKey,{type:'json'});
   if(profile?.status!=='active'||publicConsumer(profile,actor).needsAcceptance)return authJson({ok:true,available:false});
   const epoch=Number(profile.reviewEpoch||0);
   id=hash(site.siteId+':'+actor.id+':'+epoch);
   const key='marketplace-chat/'+site.siteId+'/threads/'+id+'.json';
   const saved=await db.getWithMetadata(key,{type:'json'});
   const prior=saved?.data;
   if(prior&&(prior.siteId!==site.siteId||prior.authorKey!==authorKey||prior.id!==id||prior.epoch!==epoch))throw fail('Conversation unavailable.',404);
   if(prior?.purging||(!prior?.purged&&expired(prior,clock())))throw fail('Cleanup pending.',409);
   if(!prior||prior.purged){
    if(saved&&!saved.etag)throw fail('Concurrency unavailable.',503);
    const empty={id,siteId:site.siteId,authorKey,epoch,generation:crypto.randomUUID(),updatedAt:clock(),messages:[],...(prior?.retentionEvents?{retentionEvents:prior.retentionEvents}:{})};
    if(!(await db.setJSON(key,empty,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true})).modified)throw fail('Conversation changed; retry.',409);
   }
   return authJson({ok:true,available:true,id});
  }
 }else{
  const actor=await consumer();
  if(!actor.confirmedAt)throw fail('Confirm email.',403);
  authorKey=consumerKey(actor.id);profile=await profiles.get(authorKey,{type:'json'});
  const eligibility=publicConsumer(profile,actor);
  if(profile?.status!=='active'||eligibility.restricted||eligibility.needsAcceptance)throw fail('Profile unavailable.',403);
  if(req.method==='GET'&&input.scope==='inbox'){
   const conversations=[];let scanned=0;
   const indexPrefix='marketplace-chat-index/'+authorKey+'/'+Number(profile.reviewEpoch||0)+'/';
   outer:for await(const page of db.list({prefix:indexPrefix,paginate:true}))for(const blob of page.blobs||[]){
    if(++scanned>2000)break outer;
    const pointer=await db.get(blob.key,{type:'json'});
    if(!pointer||!valid(pointer.id)||! /^[\w-]{1,120}$/.test(pointer.siteId||''))continue;
    const row=await db.get('marketplace-chat/'+pointer.siteId+'/threads/'+pointer.id+'.json',{type:'json'});
    if(row?.authorKey!==authorKey||row.epoch!==Number(profile.reviewEpoch||0)||row.siteId!==pointer.siteId||row.id!==pointer.id)continue;
    const business=await siteById(row.siteId);
    if(!row.messages?.length||!discoverableSite(business)||expired(row,clock())||row.purging||row.purged)continue;
    if(row.consumerClearedThrough>=row.updatedAt)continue;
    conversations.push({id:row.id,slug:business.slug,name:business.business?.name||business.slug,preview:visibleMessage(row,row.messages?.at(-1))?.text?.slice(0,160)||'',updatedAt:row.updatedAt,unread:await unread(db,row,'business',row.consumerReadAt||0)});
    if(conversations.length>=100)break outer;
   }
   return authJson({ok:true,conversations:conversations.sort((a,b)=>b.updatedAt-a.updatedAt),truncated:scanned>2000||conversations.length>=100});
  }
  if(!/^[a-z0-9-]{1,64}$/.test(input.slug||''))throw fail('Invalid business.');
  site=await siteBySlug(input.slug);
  if(!discoverableSite(site))throw fail('Business unavailable.',404);
  id=hash(site.siteId+':'+actor.id+':'+Number(profile.reviewEpoch||0));
 }
 const prefix='marketplace-chat/'+site.siteId+'/';
 if(owner&&!id&&req.method==='GET'){
  const offset=Number(input.inboxOffset??0);
  if(!Number.isSafeInteger(offset)||offset<0)throw fail('Invalid inbox offset.');
  const conversations=[];
  let position=0,scanned=0,nextOffset=null;
  outer:for await(const page of db.list({prefix:prefix+'threads/',paginate:true}))for(const blob of page.blobs||[]){
   if(position<offset){position++;continue;}
   // Count storage entries, including hidden and expired threads, not matches.
   if(scanned>=2000||conversations.length>=100){nextOffset=position;break outer;}
   position++;
   scanned++;
   const row=await db.get(blob.key,{type:'json'});
   if(!row?.messages?.length||expired(row,clock())||row.purging||row.purged||row.siteId!==site.siteId||!valid(row.id)||blob.key!==prefix+'threads/'+row.id+'.json'||typeof row.authorKey!=='string'||!Number.isSafeInteger(row.epoch))continue;
   const p=await profiles.get(row.authorKey,{type:'json'});
   if(p?.status==='active'&&!publicConsumer(p,{}).needsAcceptance&&Number(p.reviewEpoch||0)===row.epoch){
    await db.setJSON('marketplace-chat-index/'+row.authorKey+'/'+row.epoch+'/'+row.id+'.json',{id:row.id,siteId:site.siteId},{onlyIfNew:true});
    if(row.businessClearedThrough>=row.updatedAt)continue;
    conversations.push({id:row.id,name:p.name||'Consumer',preview:visibleMessage(row,row.messages?.at(-1))?.text?.slice(0,160)||'',updatedAt:row.updatedAt,unread:await unread(db,row,'consumer',row.businessReadAt||0)});}
  }
  return authJson({ok:true,conversations:conversations.sort((a,b)=>b.updatedAt-a.updatedAt),truncated:nextOffset!==null,nextOffset});
 }
 if(!valid(id))throw fail('Invalid conversation.');
 // The name the inbox already shows, so a directly opened thread is not anonymous.
 let contact=owner?'':site.business?.name||'';
 const key=prefix+'threads/'+id+'.json',saved=await db.getWithMetadata(key,{type:'json'});let row=saved?.data;
 if(row){
  if(row.siteId!==site.siteId||row.id!==id||!owner&&row.authorKey!==authorKey)throw fail('Conversation unavailable.',404);
  const p=owner?await profiles.get(row.authorKey,{type:'json'}):profile;
  if(p?.status!=='active'||publicConsumer(p,{}).needsAcceptance||Number(p.reviewEpoch||0)!==row.epoch)throw fail('Conversation unavailable.',404);
  if(owner)contact=p.name||'';
 }else if(owner)throw fail('Conversation unavailable.',404);
 const retentionEvents=row?.retentionEvents;
 if(row?.purged){if(owner)return authJson({ok:true,messages:[],expired:true,nextBefore:null});row=undefined;}
 if(row?.purging||expired(row,clock())){if(req.method==='GET')return authJson({ok:true,messages:[],expired:true,nextBefore:null});throw fail('Conversation expired; cleanup pending.',410);}
 if(!owner&&row){
  const indexKey='marketplace-chat-index/'+authorKey+'/'+Number(profile.reviewEpoch||0)+'/'+id+'.json';
  await db.setJSON(indexKey,{id,siteId:site.siteId},{onlyIfNew:true});
 }
 const sender=owner?'business':'consumer';
 const cleared=row?.[sender+'ClearedThrough']||0;
 if(req.method==='GET'){
  const before=input.before===undefined?Infinity:Number(input.before);
  if(before!==Infinity&&(!Number.isSafeInteger(before)||before<1))throw fail('Invalid history cursor.');
  let history=(row?.messages||[]).filter(m=>m.sent>cleared&&m.sent<before);
  for(const s of [...(row?.segments||[])].reverse()){
   if(history.length>50)break;
   if(s.first>=before||s.last<=cleared)continue;
   history=[...(await archived(db,row,s)).filter(m=>m.sent>cleared&&m.sent<before),...history];
  }
  const messages=history.slice(-50).map(m=>visibleMessage(row,m));
  return authJson({ok:true,contact,messages,revision:(row?.revision||0)+':'+cleared,reference:{siteId:site.siteId,id,kind:'direct'},generation:row?.generation??(row?'legacy':null),expiresAt:expiresAt(row),nextBefore:history.length>messages.length?messages[0].sent:null});
 }
 if(['edit','delete','clear'].includes(input.action)){
  if(!row||input.generation!==(row.generation??'legacy'))throw fail('Conversation changed.',409);
  if(!saved?.etag)throw fail('Concurrency unavailable.',503);
  const sent=input.sent;
  if(!Number.isSafeInteger(sent)||sent<=0||sent>row.updatedAt)throw fail('Invalid message position.');
  let next;
  if(input.action==='clear'){
   const read=sender+'ReadAt';
   next={...row,[sender+'ClearedThrough']:Math.max(cleared,sent),[read]:Math.max(row[read]||0,sent)};
  }else{
   let history=row.messages||[];
   if(!history.some(m=>m.sent===sent)){
    const segment=(row.segments||[]).find(s=>s.first<=sent&&s.last>=sent);
    if(segment)history=await archived(db,row,segment);
   }
   const message=history.find(m=>m.sent===sent&&m.sender===sender&&m.id===input.messageId);
   if(!message||sent<=cleared)throw fail('Message unavailable.',404);
   const edit=input.action==='edit';
   if(edit&&(clock()-sent>15*60*1000||visibleMessage(row,message).deleted))throw fail('Editing unavailable.',409);
   if(edit&&(typeof input.text!=='string'||!input.text.trim()||input.text.length>2000))throw fail('Invalid message.');
   const change=edit?{text:input.text.trim(),edited:true}:{text:'',deleted:true,sender,sent};
   next={...row,revision:(row.revision||0)+1,changes:{...row.changes,[sender+':'+message.id]:change}};
  }
  if(!(await db.setJSON(key,next,{onlyIfMatch:saved.etag})).modified)throw fail('Conversation changed; retry.',409);
  return authJson({ok:true});
 }
 if(input.action==='read'){
  if(input.generation!==undefined&&(!row||input.generation!==(row.generation??'legacy')))throw fail('Conversation changed.',409);
  if(!row)return authJson({ok:true});
  const field=owner?'businessReadAt':'consumerReadAt';
  const latest=Number(input.through);
  if(!Number.isSafeInteger(latest))throw fail('Invalid read position.');
  let exists=(row.messages||[]).some(m=>m.sent===latest);
  if(!exists){const s=(row.segments||[]).find(s=>s.first<=latest&&s.last>=latest);if(s)exists=(await archived(db,row,s)).some(m=>m.sent===latest);}
  if(!exists)throw fail('Invalid read position.');
  if((row[field]||0)>=latest)return authJson({ok:true});
  if(!saved.etag)throw fail('Concurrency unavailable.',503);
  const result=await db.setJSON(key,{...row,[field]:latest},{onlyIfMatch:saved.etag});
  if(!result.modified)throw fail('Conversation changed; retry.',409);
  return authJson({ok:true});
 }
 if(input.action!=='send'||typeof input.text!=='string'||!input.text.trim()||input.text.length>2000||! /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.messageId||''))throw fail('Invalid message.');
 if(owner||!row){
  await db.setJSON('marketplace-chat-index/'+(owner?row.authorKey:authorKey)+'/'+(owner?row.epoch:Number(profile.reviewEpoch||0))+'/'+id+'.json',{id,siteId:site.siteId},{onlyIfNew:true});
 }
 const messages=row?.messages||[];
 let duplicate=messages.find(m=>m.id===input.messageId&&m.sender===sender);
 for(const s of row?.segments||[]){if(duplicate)break;if(s.ids&&!s.ids.includes(sender+':'+input.messageId))continue;duplicate=(await archived(db,row,s)).find(m=>m.id===input.messageId&&m.sender===sender);}
 if(duplicate){if(duplicate.text!==input.text.trim())throw fail('Message identifier already used.',409);return authJson({ok:true});}
 if(saved&&!saved.etag)throw fail('Concurrency unavailable.',503);

 const now=Math.max(clock(),Number(row?.updatedAt||0)+1),next={...(row||{id,siteId:site.siteId,authorKey,epoch:Number(profile?.reviewEpoch||0),generation:crypto.randomUUID(),...(retentionEvents?{retentionEvents}:{})}),updatedAt:now,messages:[...messages,{id:input.messageId,sender,text:input.text.trim(),sent:now}]};
 const segments=[...(row?.segments||[])];
 while(next.messages.length>200){
  const chunk=next.messages.slice(0,100),digest=hash(JSON.stringify(chunk));
  await db.setJSON(segmentKey(next,digest),chunk,{onlyIfNew:true});
  segments.push({digest,first:chunk[0].sent,last:chunk[chunk.length-1].sent,business:chunk.filter(m=>m.sender==='business').length,consumer:chunk.filter(m=>m.sender==='consumer').length,ids:chunk.map(m=>m.sender+':'+m.id)});
  next.messages=next.messages.slice(100);
 }
 next.segments=segments;
 const result=await db.setJSON(key,next,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});
 if(!result.modified)throw fail('Conversation changed; retry.',409);
 if(!owner&&!row)await chatStart(db,site.siteId,next.generation,input.marketplaceVisit,now).catch(()=>{});
 await notify({db,site,scope:owner?consumerPushScope(next.authorKey,next.epoch):ownerPushScope(site.siteId),route:'messages'}).catch(()=>{});
 return authJson({ok:true});
 }catch(e){return errorResponse(e)}};
}
export default createMessagesHandler();
export const config={rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip']}};
