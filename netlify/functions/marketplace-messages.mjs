import crypto from 'node:crypto';
import {assertSameOrigin,requireMarketplaceUser,requireSiteAccess,errorResponse} from '../lib/client-auth.mjs';
import {readAuthPayload,authJson} from '../lib/auth-gateway.mjs';
import {clientCommerceStore,clientSiteStore,getClientSite,getClientSiteBySlug} from '../lib/client-store.mjs';
import {consumerKey,publicConsumer,discoverableSite} from '../lib/marketplace.mjs';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export default async function handler(req){try{
 if(!['GET','POST'].includes(req.method))return new Response(null,{status:405});
 assertSameOrigin(req);
 const input=req.method==='POST'?await readAuthPayload(req):Object.fromEntries(new URL(req.url).searchParams);
 const db=clientCommerceStore(),profiles=clientSiteStore(),owner=input.scope==='owner';
 let site,authorKey,profile,id;
 if(owner){
  if(!/^[\w-]{1,120}$/.test(input.siteId||''))throw fail('Invalid business.');
  const access=await requireSiteAccess(input.siteId,['owner']);
  if(access.membership.role!=='owner')throw fail('Owner required.',403);
  site=access.site;id=input.id;
 }else{
  const actor=await requireMarketplaceUser();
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
    const business=await getClientSite(row.siteId);
    if(!discoverableSite(business))continue;
    conversations.push({id:row.id,slug:business.slug,name:business.business?.name||business.slug,updatedAt:row.updatedAt,unread:(row.messages||[]).filter(m=>m.sender==='business'&&m.sent>(row.consumerReadAt||0)).length});
    if(conversations.length>=100)break outer;
   }
   return authJson({ok:true,conversations:conversations.sort((a,b)=>b.updatedAt-a.updatedAt),truncated:scanned>2000||conversations.length>=100});
  }
  if(!/^[a-z0-9-]{1,64}$/.test(input.slug||''))throw fail('Invalid business.');
  site=await getClientSiteBySlug(input.slug);
  if(!discoverableSite(site))throw fail('Business unavailable.',404);
  id=hash(site.siteId+':'+actor.id+':'+Number(profile.reviewEpoch||0));
 }
 const prefix='marketplace-chat/'+site.siteId+'/';
 if(owner&&!id&&req.method==='GET'){
  const conversations=[];let scanned=0;
  outer:for await(const page of db.list({prefix:prefix+'threads/',paginate:true}))for(const blob of page.blobs||[]){
   if(++scanned>2000)break outer;
   const row=await db.get(blob.key,{type:'json'});
   if(!row||row.siteId!==site.siteId||!valid(row.id)||blob.key!==prefix+'threads/'+row.id+'.json'||typeof row.authorKey!=='string'||!Number.isSafeInteger(row.epoch))continue;
   const p=await profiles.get(row.authorKey,{type:'json'});
   if(p?.status==='active'&&!publicConsumer(p,{}).needsAcceptance&&Number(p.reviewEpoch||0)===row.epoch){
    await db.setJSON('marketplace-chat-index/'+row.authorKey+'/'+row.epoch+'/'+row.id+'.json',{id:row.id,siteId:site.siteId},{onlyIfNew:true});
    conversations.push({id:row.id,name:p.name||'Consumer',updatedAt:row.updatedAt,unread:(row.messages||[]).filter(m=>m.sender==='consumer'&&m.sent>(row.businessReadAt||0)).length});}
   if(conversations.length>=100)break outer;
  }
  return authJson({ok:true,conversations:conversations.sort((a,b)=>b.updatedAt-a.updatedAt),truncated:scanned>2000||conversations.length>=100});
 }
 if(!valid(id))throw fail('Invalid conversation.');
 const key=prefix+'threads/'+id+'.json',saved=await db.getWithMetadata(key,{type:'json'}),row=saved?.data;
 if(row){
  if(row.siteId!==site.siteId||row.id!==id||!owner&&row.authorKey!==authorKey)throw fail('Conversation unavailable.',404);
  const p=owner?await profiles.get(row.authorKey,{type:'json'}):profile;
  if(p?.status!=='active'||publicConsumer(p,{}).needsAcceptance||Number(p.reviewEpoch||0)!==row.epoch)throw fail('Conversation unavailable.',404);
 }else if(owner)throw fail('Conversation unavailable.',404);
 if(!owner&&row){
  const indexKey='marketplace-chat-index/'+authorKey+'/'+Number(profile.reviewEpoch||0)+'/'+id+'.json';
  await db.setJSON(indexKey,{id,siteId:site.siteId},{onlyIfNew:true});
 }
 if(req.method==='GET'){
  const before=input.before===undefined?Infinity:Number(input.before);
  if(before!==Infinity&&(!Number.isSafeInteger(before)||before<1))throw fail('Invalid history cursor.');
  const history=(row?.messages||[]).filter(m=>m.sent<before);
  const messages=history.slice(-50);
  return authJson({ok:true,messages,nextBefore:history.length>messages.length?messages[0].sent:null});
 }
 if(input.action==='read'){
  if(!row)return authJson({ok:true});
  const field=owner?'businessReadAt':'consumerReadAt';
  const latest=Number(input.through);
  if(!Number.isSafeInteger(latest)||!(row.messages||[]).some(m=>m.sent===latest))throw fail('Invalid read position.');
  if((row[field]||0)>=latest)return authJson({ok:true});
  if(!saved.etag)throw fail('Concurrency unavailable.',503);
  const result=await db.setJSON(key,{...row,[field]:latest},{onlyIfMatch:saved.etag});
  if(!result.modified)throw fail('Conversation changed; retry.',409);
  return authJson({ok:true});
 }
 if(input.action!=='send'||typeof input.text!=='string'||!input.text.trim()||input.text.length>2000||! /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.messageId||''))throw fail('Invalid message.');
 if(!owner&&!row){
  await db.setJSON('marketplace-chat-index/'+authorKey+'/'+Number(profile.reviewEpoch||0)+'/'+id+'.json',{id,siteId:site.siteId},{onlyIfNew:true});
 }
 const sender=owner?'business':'consumer',messages=row?.messages||[];
 const duplicate=messages.find(m=>m.id===input.messageId&&m.sender===sender);
 if(duplicate){if(duplicate.text!==input.text.trim())throw fail('Message identifier already used.',409);return authJson({ok:true});}
 if(saved&&!saved.etag)throw fail('Concurrency unavailable.',503);
 if(messages.length>=1000)throw fail('Conversation limit reached.',409);
 const now=Math.max(Date.now(),Number(row?.updatedAt||0)+1),next={...(row||{id,siteId:site.siteId,authorKey,epoch:Number(profile?.reviewEpoch||0)}),updatedAt:now,messages:[...messages,{id:input.messageId,sender,text:input.text.trim(),sent:now}]};
 const result=await db.setJSON(key,next,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});
 if(!result.modified)throw fail('Conversation changed; retry.',409);
 return authJson({ok:true});
 }catch(e){return errorResponse(e)}}
export const config={rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip']}};
