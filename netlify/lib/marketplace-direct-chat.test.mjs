import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createMessagesHandler} from '../functions/marketplace-messages.mjs'
import {CONSUMER_POLICY_VERSION} from './consumer-policy.mjs'
import {consumerKey} from './marketplace.mjs'
function setup(){
 const site={siteId:'shop',slug:'demo',business:{name:'Demo Barber'},status:'active',servicePlan:{subscriptionStatus:'active'}}
 const customer={siteId:'shop',customerId:'cust-1',email:'customer@example.invalid'}
 const user={id:'abc',email:customer.email,confirmedAt:'2026-01-01'}
 const profile={name:'QA',status:'active',consent:{version:CONSUMER_POLICY_VERSION}}
 const records=new Map(),alerts=[]
 const db={get:async key=>records.get(key),getWithMetadata:async key=>records.has(key)?{data:records.get(key),etag:'1'}:null,
  setJSON:async(key,value,options)=>{if(options.onlyIfNew&&records.has(key))return {modified:false};records.set(key,value);return {modified:true}}}
 const handler=createMessagesHandler({store:()=>db,profileStore:()=>({get:async k=>k===consumerKey(user.id)?profile:null}),
  accessSite:async()=>({membership:{role:'owner'},site}),customerById:async()=>customer,lookupUsers:async()=>[user],
  notify:async notice=>alerts.push(notice),consumer:async()=>user,siteBySlug:async()=>site})
 const post=async(body={action:'open_customer',customerId:'cust-1'})=>handler(new Request('https://example.invalid/messages',{method:'POST',headers:{'content-type':'application/json',origin:'https://example.invalid'},body:JSON.stringify({scope:'owner',siteId:'shop',...body})})).then(r=>r.json())
 return {post,handler,customer,user,profile,alerts,records}
}
test('owner can initiate a single chat without customer action',async()=>{
 const {post,alerts,handler,records}=setup()
 const {id}=await post()
 assert.ok(id)
 assert.equal((await post()).id,id)
 assert.equal(alerts.length,0)
 assert.equal(records.size,1)
 const sent=await post({id,action:'send',text:'Hola',messageId:'abcd1234-1234-4123-8123-000000000000'})
 assert.equal(sent.ok,true)
 assert.equal(alerts.length,1)
 const inbox=await handler(new Request('https://example.invalid/messages?slug=demo')).then(r=>r.json())
 assert.equal(inbox.messages[0].text,'Hola')
 assert.equal(inbox.contact,'Demo Barber')
 const own=await handler(new Request('https://example.invalid/messages?scope=owner&siteId=shop&id='+id)).then(r=>r.json())
 assert.equal(own.contact,'QA')
})
test('no direct thread for other businesses, unverified users or inactive profiles',async()=>{
 const {post,customer,user,profile,records}=setup()
 customer.siteId='other'
 assert.equal((await post()).available,false)
 customer.siteId='shop';user.confirmedAt=null
 assert.equal((await post()).available,false)
 user.confirmedAt='2026-01-01';profile.status='deleted'
 assert.equal((await post()).available,false)
 assert.equal(records.size,0)
})

test('each side sees how far the other one has read',async()=>{
 const {post,handler}=setup()
 const {id}=await post()
 const consumer=body=>handler(body?new Request('https://example.invalid/messages',{method:'POST',headers:{'content-type':'application/json',origin:'https://example.invalid'},body:JSON.stringify({slug:'demo',...body})}):new Request('https://example.invalid/messages?slug=demo')).then(r=>r.json())
 const owner=()=>handler(new Request('https://example.invalid/messages?scope=owner&siteId=shop&id='+id)).then(r=>r.json())
 await post({id,action:'send',text:'Hola',messageId:'abcd1234-1234-4123-8123-000000000000'})
 const first=(await owner()).messages[0].sent
 assert.equal((await owner()).readThrough,0,'Sending does not mark a message as read')
 assert.equal((await consumer({action:'read',through:first})).ok,true)
 assert.equal((await owner()).readThrough,first)
 assert.equal((await consumer()).readThrough,0,'Your own reading is not shown to you as theirs')
 await consumer({action:'send',text:'Gracias',messageId:'abcd1234-1234-4123-8123-000000000001'})
 const second=(await consumer()).messages[1].sent
 await post({id,action:'read',through:second})
 assert.equal((await consumer()).readThrough,second)
 assert.equal((await owner()).readThrough,first)
})
