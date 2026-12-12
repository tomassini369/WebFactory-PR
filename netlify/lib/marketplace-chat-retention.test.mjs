import test from 'node:test';
import assert from 'node:assert/strict';
import {CHAT_INACTIVITY_MS} from './marketplace-chat-policy.mjs';
import {reviewChat,purgeReviewChat} from './review-chat.mjs';
import {runChatRetention} from './marketplace-chat-retention.mjs';

function fixture(){
 const rows=new Map();let rev=0;
 return {
  rows,
  async get(key){return rows.get(key)?.data??null;},
  async getWithMetadata(key){return rows.get(key)??null;},
  async setJSON(key,data,o={}){
   const current=rows.get(key);
   if(o.onlyIfNew&&current||o.onlyIfMatch&&current?.etag!==o.onlyIfMatch)return {modified:false};
   rows.set(key,{data:structuredClone(data),etag:String(++rev)});return {modified:true};
  },
  async delete(key){rows.delete(key);},
  list({prefix,paginate,directories}){
   const keys=[...rows.keys()].filter(k=>k.startsWith(prefix)).reverse();
   if(directories){
    const dirs=[...new Set(keys.filter(k=>k.slice(prefix.length).includes('/')).map(k=>prefix+k.slice(prefix.length).split('/')[0]+'/'))];
    if(!paginate)return Promise.resolve({directories:dirs});
    return (async function*(){for(let i=0;i<dirs.length;i+=7)yield {directories:dirs.slice(i,i+7)};})();
   }
   const all=keys.map(key=>({key}));
   if(!paginate)return Promise.resolve({blobs:all});
   return (async function*(){for(let i=0;i<all.length;i+=7)yield {blobs:all.slice(i,i+7)};})();
  }
 };
}
const siteId='site-qa',id='a'.repeat(64),now=CHAT_INACTIVITY_MS+1000;
const messageId='11111111-1111-4111-8111-111111111111';
const post={method:'POST',owner:false,siteId,id,messageId,text:'Mensaje privado de prueba',now};
test('review messages expire at seven days, deduplicate retries, and reopen without prior messages',async()=>{
 const db=fixture();
 await reviewChat({db,...post});
 await reviewChat({db,...post,now:now+1000});
 await assert.rejects(reviewChat({db,...post,text:'Changed'}),{status:409});
 const read=(time,more={})=>reviewChat({db,siteId,id,method:'GET',now:time,...more});
 assert.equal((await read(now+CHAT_INACTIVITY_MS-1)).messages.length,1);
 assert.deepEqual((await read(now+CHAT_INACTIVITY_MS)).messages,[]);
 const key='marketplace-review-chat/'+siteId+'/'+id+'.json';
 assert.equal(await purgeReviewChat(db,key,now+CHAT_INACTIVITY_MS),true);
 assert.equal((await db.get(key)).messages,undefined);
 await reviewChat({db,...post,owner:true,now:now+CHAT_INACTIVITY_MS+5});
 assert.deepEqual((await read(now+CHAT_INACTIVITY_MS+10)).messages.map(m=>m.sender),['business']);
 assert.deepEqual((await read(now+CHAT_INACTIVITY_MS+10,{siteId:'different'})).messages,[]);
});

test('retention resumes across unordered pages and sweeps orphaned archives without deleting legal holds',async()=>{
 const db=fixture(),gen='12345678-1234-4123-8123-123456789123',old='deadbeef-dead-4eef-8ead-deadbeefdead';
 const base='marketplace-chat/'+siteId+'/',expired=now-CHAT_INACTIVITY_MS;
 const digest='b'.repeat(64),orphan='c'.repeat(64);
 for(let i=0;i<36;i++){
  const thread=(1000+i).toString(16).padStart(64,'0');
  await db.setJSON(base+'threads/'+thread+'.json',{id:thread,siteId,authorKey:'fixture',epoch:0,generation:gen,updatedAt:expired,legalHold:i===35});
 }
 const thread='3e8'.padStart(64,'0'),key=base+'threads/'+thread+'.json';
 await db.setJSON(key,{...(await db.get(key)),segments:[{digest}],purging:true,purgeAttempt:now-121000});
 for(const [g,d] of [[gen,digest],[gen,orphan],[old,orphan]])await db.setJSON(base+'archive/'+thread+'/'+g+'/'+d+'.json',[]);
 await reviewChat({db,...post,now:expired});
 let step=0;
 const partial=await runChatRetention(db,{clock:()=>now+step++,budget:19});
 assert.equal(partial.pending,true);
 const full=await runChatRetention(db,{clock:()=>now+3000});
 assert.equal(full.pending,false);
 assert.equal(partial.purged+full.purged,36);
 assert.equal(await db.get(base+'archive/'+thread+'/'+gen+'/'+digest+'.json'),null);
 assert.equal(await db.get(base+'archive/'+thread+'/'+gen+'/'+orphan+'.json'),null);
 assert.equal(await db.get(base+'archive/'+thread+'/'+old+'/'+orphan+'.json'),null);
 assert.equal((await db.get(base+'threads/'+(1035).toString(16).padStart(64,'0')+'.json')).legalHold,true);
});

import {createMessagesHandler} from '../functions/marketplace-messages.mjs';
import {createChatHoldHandler} from '../functions/marketplace-chat-hold.mjs';
import {consumerKey} from './marketplace.mjs';
import {CONSUMER_POLICY_VERSION} from './consumer-policy.mjs';

const request=(query='',body,origin='https://preview.example')=>new Request('https://preview.example/.netlify/functions/chat'+query,body?{method:'POST',headers:{'content-type':'application/json',Origin:origin},body:JSON.stringify(body)}:{});

test('direct message authorization, unread status, and retention hold remain separate by tenant and role',async()=>{
 const db=fixture(),profiles=fixture();
 const account={id:'consumer-a',email:'qa@example.invalid',confirmedAt:'2026-01-01'};
 let actor=account,role='owner',time=now,permitted=false;
 const site={siteId,slug:'faro-qa',status:'active',business:{name:'Faro QA'},servicePlan:{billingModel:'complimentary'}};
 const other={...site,siteId:'site-other',slug:'other'};
 await profiles.setJSON(consumerKey(account.id),{status:'active',name:'QA',reviewEpoch:0,consent:{version:CONSUMER_POLICY_VERSION}});
 await profiles.setJSON(consumerKey('consumer-b'),{status:'active',name:'Other',reviewEpoch:0,consent:{version:CONSUMER_POLICY_VERSION}});
 const fn=createMessagesHandler({store:()=>db,profileStore:()=>profiles,consumer:async()=>actor,accessSite:async id=>({membership:{role},site:id===siteId?site:other}),siteById:async()=>site,siteBySlug:async()=>site,clock:()=>time});
 const send={action:'send',slug:site.slug,messageId,text:'Mensaje solo para el negocio'};
 assert.equal((await fn(request('',send,'https://outside.invalid'))).status,403);
 assert.equal((await fn(request('',send))).status,200);
 assert.equal((await fn(request('',send))).status,200);
 const first=await(await fn(request('?slug=faro-qa'))).json(),ref=first.reference.id;
 assert.equal(first.messages.length,1);
 actor={...account,id:'consumer-b'};
 const unrelated=await(await fn(request('?slug=faro-qa&id='+ref))).json();
 assert.deepEqual(unrelated.messages,[]);
 role='employee';
 assert.equal((await fn(request('?scope=owner&siteId='+siteId))).status,403);
 role='owner';
 assert.equal((await fn(request('?scope=owner&siteId=site-other&id='+ref))).status,404);
 const ownerQuery='?scope=owner&siteId='+siteId;
 assert.equal((await(await fn(request(ownerQuery))).json()).conversations[0].unread,1);
 assert.equal((await fn(request('',{scope:'owner',siteId,id:ref,action:'read',through:first.messages[0].sent}))).status,200);
 assert.equal((await(await fn(request(ownerQuery))).json()).conversations[0].unread,0);

 actor=account;
 const mutate={slug:site.slug,generation:first.generation,messageId,sent:first.messages[0].sent};
 const ownerScope={scope:'owner',siteId,id:ref};
 const change=async data=>(await fn(request('',{...mutate,...data}))).status;
 const history=async query=>(await (await fn(request(query))).json()).messages;
 const ownThread=ownerQuery+'&id='+ref;
 assert.equal(await change({...ownerScope,action:'delete'}),404);
 assert.equal(await change({action:'edit',text:'Ortografía corregida'}),200);
 assert.equal((await history(ownThread))[0].text,'Ortografía corregida');
 time+=900001;
 assert.equal(await change({action:'edit',text:'Late'}),409);
 assert.equal(await change({action:'delete'}),200);
 assert.equal((await history(ownThread))[0].deleted,true);
 assert.equal((await history(ownThread))[0].text,'');
 assert.equal(await change({...ownerScope,action:'clear'}),200);
 assert.deepEqual(await history(ownThread),[]);
 assert.deepEqual((await(await fn(request(ownerQuery))).json()).conversations,[]);
 assert.equal((await history('?slug=faro-qa')).length,1);
 assert.equal((await fn(request('',{...send,messageId:'22222222-2222-4222-8222-222222222222'}))).status,200);
 assert.equal((await history(ownThread)).length,1);
 assert.equal((await(await fn(request(ownerQuery))).json()).conversations[0].unread,1);

 const admin=createChatHoldHandler({store:()=>db,authorize:async()=>{if(!permitted)throw Object.assign(Error('Denied'),{status:403});return{id:'admin'}},clock:()=>time});
 const query='?kind=direct&siteId='+siteId+'&id='+ref;
 assert.equal((await admin(request(query))).status,403);
 permitted=true;
 const snapshot=await(await admin(request(query))).json();
 assert(!JSON.stringify(snapshot).includes(send.text));
 const hold={kind:'direct',siteId,id:ref,action:'hold',reason:'active_dispute',caseRef:'QA-100',version:snapshot.version,confirmed:true};
 assert.equal((await admin(request('',hold,'https://outside.invalid'))).status,403);
 assert.equal((await admin(request('',hold))).status,200);
 assert.equal((await admin(request('',hold))).status,409);
 time+=CHAT_INACTIVITY_MS;
 assert.equal((await runChatRetention(db,{clock:()=>time})).purged,0);
 const onHold=await(await admin(request(query))).json();
 assert.equal(onHold.conversation.legalHold,true);
 assert.equal((await admin(request('',{...hold,action:'release',reason:'case_closed',version:onHold.version}))).status,200);
 assert.equal((await runChatRetention(db,{clock:()=>time})).purged,1);
 assert.equal((await admin(request(query))).status,404);
});

import {createMarketplacePushHandler} from '../functions/marketplace-push.mjs';
import {notifyMarketplacePush,ownerPushScope,consumerPushScope} from './marketplace-push.mjs';

test('optional device alerts require explicit opt-in, protect scope, and carry no content',async()=>{
 const db=fixture(),profiles=fixture(),actor={id:'me',email:'qa@example.invalid',confirmedAt:'now'};
 const site={siteId,members:[{userId:actor.id,email:actor.email,status:'active',role:'owner'}]};
 const keys={publicKey:'fixture-public',privateKey:'fixture-private',subject:'mailto:qa@example.invalid'};
 const subscription={endpoint:'https://web.push.apple.com/fixture',keys:{auth:Buffer.alloc(16,2).toString('base64url'),p256dh:Buffer.concat([Buffer.from([4]),Buffer.alloc(64,3)]).toString('base64url')}};
 const settings=()=>keys;
 await profiles.setJSON(consumerKey(actor.id),{status:'active',consent:{version:CONSUMER_POLICY_VERSION}});
 const handle=createMarketplacePushHandler({store:()=>db,profiles:()=>profiles,user:async()=>actor,access:async()=>({user:actor,membership:{role:'owner'},site}),settings});
 const result=[];
 const transport=async(s,p)=>result.push({path:new URL(s.endpoint).pathname,payload:JSON.parse(p)});
 const notify=scope=>notifyMarketplacePush({db,scope,site,route:'messages',keys,transport});
 const body={scope:'owner',siteId,action:'subscribe',lang:'es',subscription};
 assert.equal((await handle(request('?scope=owner&siteId='+siteId))).status,200);
 assert.equal((await handle(request('',body,'https://outside.invalid'))).status,403);
 assert.equal((await handle(request('',{...body,subscription:{...subscription,endpoint:'https://service.invalid/private'}}))).status,400);
 await notify(ownerPushScope(siteId));assert.equal(result.length,0);
 assert.equal((await handle(request('',body))).status,200);
 assert.equal((await(await handle(request('',{...body,action:'status'}))).json()).subscribed,true);
 await notify(ownerPushScope(siteId));assert.equal(result.length,1);
 assert.deepEqual(result[0],{path:'/fixture',payload:{title:'Nuevo mensaje privado',body:'Abre WebFactory PR para verlo.',path:'/client-admin?seccion=messages'}});
 site.members=[];
 await notify(ownerPushScope(siteId));assert.equal(result.length,1);
 assert.equal((await handle(request('',{action:'subscribe',subscription}))).status,200);
 await notify(ownerPushScope(siteId));assert.equal(result.length,1);
 await notify(consumerPushScope(consumerKey(actor.id),0));assert.equal(result.length,2);
 assert.equal((await handle(request('',{action:'unsubscribe',subscription}))).status,200);
 await notify(consumerPushScope(consumerKey(actor.id),0));assert.equal(result.length,2);
});

import {seedMarketplacePreviewPush} from '../../scripts/seed-marketplace-preview-push.mjs';
import {createECDH} from 'node:crypto';

test('Web Push preview keys are isolated to PR #154 and form a valid VAPID pair',async()=>{
 const db=fixture();
 let called=0;
 const store=name=>{called++;assert.equal(name,'webfactory-preview-notifications');return db;};
 const env={CONTEXT:'deploy-preview',REVIEW_ID:'154',HEAD:'feat/marketplace-social-layout'};
 for(const invalid of [{CONTEXT:'production'},{REVIEW_ID:'125'},{HEAD:'other'}]){
  assert.equal(await seedMarketplacePreviewPush({...env,...invalid},store),false);
 }
 assert.equal(called,0);
 assert.equal(await seedMarketplacePreviewPush(env,store),true);
 const keys=await db.get('marketplace-push.json');
 const ecdh=createECDH('prime256v1');
 ecdh.setPrivateKey(Buffer.from(keys.privateKey,'base64url'));
 assert.equal(ecdh.getPublicKey().toString('base64url'),keys.publicKey);
 assert.equal(await seedMarketplacePreviewPush(env,store),true);
 assert.deepEqual(await db.get('marketplace-push.json'),keys);
});
