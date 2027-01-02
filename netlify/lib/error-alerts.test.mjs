import test from 'node:test';
import assert from 'node:assert/strict';
import {failureName,noteFailure,reviewFailures} from './error-alerts.mjs';
function memory(){const rows=new Map();let seq=0;return {rows,get:async k=>rows.get(k)?.data??null,getWithMetadata:async k=>rows.get(k)||null,delete:async k=>{rows.delete(k)},
 setJSON:async(k,v,o={})=>{const old=rows.get(k);if(o.onlyIfNew&&old||o.onlyIfMatch&&o.onlyIfMatch!==old?.etag)return {modified:false};rows.set(k,{data:structuredClone(v),etag:String(++seq)});return {modified:true}},
 async *list({prefix}){yield {blobs:[...rows.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))}}}}
const now=1800000000000,url='https://example.invalid/webfactory-admin',to='owner@example.invalid';
const seed=async(db,name,n,at=now-1000)=>{for(let i=0;i<n;i++)await db.setJSON(`failures/${at-i}-${name}-${i}.json`,{at:at-i,name,status:500})};
test('a failure is noted by function name only and never in a preview',async()=>{
 const db=memory(),waits=[];
 const context={deploy:{context:'production'},url:'https://x.invalid/.netlify/functions/public-order-tracking?token=secreto',waitUntil:job=>waits.push(job)};
 noteFailure(503,{context,store:()=>db,clock:()=>now});await Promise.all(waits);
 assert.equal(db.rows.size,1);assert.deepEqual([...db.rows.values()][0].data,{at:now,name:'public-order-tracking',status:503});
 assert(!JSON.stringify([...db.rows]).includes('secreto'));
 noteFailure(500,{context:{...context,deploy:{context:'deploy-preview'}},store:()=>db,clock:()=>now});
 assert.equal(db.rows.size,1);
 assert.equal(failureName('https://x.invalid/sites/negocio?token=1'),'otra-pagina');
 assert.equal(await noteFailure(500,{context,store:()=>{throw Error('down')},clock:()=>now}),undefined);
 for(let i=0;i<60;i++)noteFailure(500,{context,store:()=>db,clock:()=>now});
 await Promise.all(waits);assert(db.rows.size<=20);
});
test('one payment failure is enough, other errors need to pile up',async()=>{
 const db=memory(),sent=[],ask={store:db,send:async mail=>{sent.push(mail)},to,url,now};
 await seed(db,'marketplace-directory',4);
 assert.equal((await reviewFailures(ask)).sent,false);
 await seed(db,'stripe-webhook',1);
 assert.equal((await reviewFailures(ask)).sent,true);
 assert.match(sent[0].subject,/pagos/);assert.match(sent[0].text,/stripe-webhook: 1/);assert.equal(sent[0].to,to);
 await seed(db,'create-client-checkout',3,now+600000);
 assert.equal((await reviewFailures({...ask,now:now+700000})).sent,false);
 assert.equal((await reviewFailures({...ask,now:now+3700000})).sent,true);
 assert.match(sent[1].text,/create-client-checkout: 3/);assert(!sent[1].text.includes('stripe-webhook'));
 assert.equal((await reviewFailures({...ask,now:now+7500000})).sent,false);assert.equal(sent.length,2);
});
test('five errors alert, a failed email is tried again and old notes are removed',async()=>{
 const db=memory();await seed(db,'viejo',2,now-90000000);await seed(db,'marketplace-messages',5);
 await assert.rejects(reviewFailures({store:db,send:async()=>{throw Error('mail')},to,url,now}));
 assert(![...db.rows.keys()].some(key=>key.includes('viejo')));
 const sent=[];assert.equal((await reviewFailures({store:db,send:async mail=>{sent.push(mail)},to,url,now})).sent,true);
 assert.match(sent[0].text,/5 solicitudes/);
 assert.equal((await reviewFailures({store:memory(),send:async()=>{},to:'',url,now})).sent,false);
});
