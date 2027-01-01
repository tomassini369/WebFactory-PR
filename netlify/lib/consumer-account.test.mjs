import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountHandler} from '../functions/marketplace-account.mjs';
import {indexCustomerActivity} from './customer-activity-index.mjs';
import {CONSUMER_POLICY_VERSION} from './consumer-policy.mjs';
import {consumerKey} from './marketplace.mjs';
import {consumerPushScope} from './marketplace-push.mjs';
import {experienceId,experiencePrefix} from './review-experiences.mjs';
function memory(){const rows=new Map();let seq=0;return {rows,get:async k=>rows.get(k)?structuredClone(rows.get(k).data):null,getWithMetadata:async k=>rows.get(k)||null,delete:async k=>{rows.delete(k)},
 setJSON:async(k,v,o={})=>{const old=rows.get(k);if(o.onlyIfNew&&old||o.onlyIfMatch&&o.onlyIfMatch!==old?.etag)return {modified:false};rows.set(k,{data:structuredClone(v),etag:String(++seq)});return {modified:true}},
 async *list({prefix}){yield {blobs:[...rows.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))}}}}
const person={id:'consumer',email:'consumer@example.invalid',confirmedAt:'2026-01-01'};
const site={siteId:'tenant-a',slug:'tenant-a',status:'active',business:{name:'Negocio Demo',locations:[]},servicePlan:{billingModel:'complimentary'},members:[{email:'owner@example.invalid',role:'owner'}],catalog:[]};
const key=consumerKey(person.id),review='marketplace-reviews/tenant-a/'+experienceId('tenant-a','order','o1')+'.json',device='marketplace-push-device/'+'a'.repeat(64)+'.json';
async function fixture(change={}){
 const db=memory(),profiles=memory(),calls=[];
 await profiles.setJSON(key,{status:'active',name:'Persona Demo',municipality:'Arecibo',favorites:['tenant-a'],following:[],revision:4,consent:{version:CONSUMER_POLICY_VERSION}});
 await db.setJSON('tenant-a/orders/o1.json',{siteId:'tenant-a',transactionId:'o1',kind:'order',status:'completed',paymentStatus:'paid',completedAt:'2026-12-01T12:00:00Z',customer:{email:person.email},createdAt:'2026-12-01T11:00:00Z',items:[{name:'Producto'}]});
 await indexCustomerActivity(db,'tenant-a/orders/o1.json',await db.get('tenant-a/orders/o1.json'));
 await db.setJSON(experiencePrefix(person.email)+'x.json',{siteId:'tenant-a',kind:'order',id:'o1'});
 await db.setJSON(review,{id:experienceId('tenant-a','order','o1'),siteId:'tenant-a',slug:'tenant-a',authorKey:key,authorEpoch:0,status:'published',alias:'Persona',text:'Una experiencia de ejemplo.',rating:5,revision:1});
 const pointer='marketplace-push-scope/'+consumerPushScope(key,0)+'/u/d.json';
 await db.setJSON(pointer,{device});await db.setJSON(device,{scope:consumerPushScope(key,0),actorId:person.id});
 const thread='b'.repeat(64);
 await db.setJSON(`marketplace-chat-index/${key}/0/${thread}.json`,{id:thread,siteId:'tenant-a'});
 await db.setJSON(`marketplace-chat/tenant-a/threads/${thread}.json`,{id:thread,siteId:'tenant-a',authorKey:key,epoch:0,updatedAt:2,messages:[{id:'1',sender:'consumer',sent:1,text:'Hola'},{id:'2',sender:'business',sent:2,text:'Buenas'}]});
 const handler=createAccountHandler({user:async()=>person,db:()=>db,profiles:()=>profiles,getSite:async()=>site,sites:async()=>[],platform:async()=>false,security:async()=>({}),recentFactor:async()=>{},budget:async()=>{},
  passwordOk:async(_user,password)=>password==='correcta',revoke:async()=>{calls.push('sessions')},removeLogin:async()=>{calls.push('login')},live:()=>true,...change});
 const ask=async(payload,origin='https://x.invalid')=>{const response=await handler(new Request('https://x.invalid/.netlify/functions/marketplace-account',{method:payload?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})}),{});return {status:response.status,body:await response.json()}};
 return {db,profiles,calls,ask};
}
const close={action:'delete',confirmation:'ELIMINAR',password:'correcta'};
test('the download holds the person\'s own data',async()=>{
 const f=await fixture(),{status,body}=await f.ask();
 assert.equal(status,200);assert.equal(body.account.email,person.email);assert.equal(body.profile.name,'Persona Demo');
 assert.deepEqual(body.reviews.map(row=>row.text),['Una experiencia de ejemplo.']);assert.equal(body.bookingsAndOrders.length,1);
 assert.deepEqual(body.chats[0].messages.map(row=>[row.from,row.text]),[['me','Hola'],['business','Buenas']]);
 assert(!JSON.stringify(body).includes('owner@example.invalid'));
});
test('closing erases what others can see first and the login last',async()=>{
 const f=await fixture();assert.deepEqual((await f.ask(close)).body,{ok:true,deleted:true});
 const row=await f.db.get(review);assert.equal(row.status,'withdrawn');assert.equal(row.text+row.alias,'');
 const profile=await f.profiles.get(key);assert.equal(profile.name,'');assert.equal(profile.status,'deleted');assert.equal(profile.reviewEpoch,1);
 assert.equal(await f.db.get(device),null);assert(![...f.db.rows.keys()].some(k=>k.startsWith('marketplace-chat-index/')));
 assert(await f.db.get('tenant-a/orders/o1.json'),'the business keeps its records');
 assert.deepEqual(f.calls,['sessions','login']);
});
test('a wrong word, password, origin or kind of account changes nothing',async()=>{
 const cases=[[{},{...close,password:'otra'},'password'],[{sites:async()=>[site]},close,'business'],[{platform:async()=>true},close,'platform'],[{live:()=>false},close,'preview'],
  [{security:async()=>({enrolled:true}),recentFactor:async()=>{throw Object.assign(Error('x'),{status:403})}},close,'mfa'],[{user:async()=>({...person,appMetadata:{webfactory_site_ids:['tenant-z']}})},close,'business']];
 for(const [change,payload,reason] of cases){const f=await fixture(change),before=JSON.stringify([...f.db.rows,...f.profiles.rows]);assert.equal((await f.ask(payload)).body.reason,reason);assert.equal(JSON.stringify([...f.db.rows,...f.profiles.rows]),before);assert.deepEqual(f.calls,[])}
 const f=await fixture();assert.equal((await f.ask({...close,confirmation:'si'})).status,400);assert.equal((await f.ask(close,'https://evil.invalid')).status,403);assert.deepEqual(f.calls,[]);
});
test('a failure closing the login can be repeated',async()=>{
 let broken=true;const f=await fixture({removeLogin:async()=>{if(broken)throw Error('x');f.calls.push('login')}});
 assert.equal((await f.ask(close)).status,500);broken=false;assert.equal((await f.ask(close)).body.deleted,true);assert.equal(f.calls.at(-1),'login');
});
