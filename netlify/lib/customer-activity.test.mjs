import test from 'node:test'
import assert from 'node:assert/strict'
import {createActivityHandler} from '../functions/marketplace-activity.mjs'
import {indexCustomerActivity,withCustomerActivity,activityPrefix} from './customer-activity-index.mjs'
import {indexActivityHistory} from './review-history.mjs'
import {consumerConsent,CONSUMER_POLICY_VERSION} from './consumer-policy.mjs'
import {earnPoints,pointsCustomerId,savePointsRules} from './points.mjs'

const now=Date.parse('2027-01-04T15:00:00Z'),HOUR=3600000,iso=time=>new Date(time).toISOString(),email='ana@example.invalid'
function memory(){
  const data=new Map()
  return {data,async get(key){return structuredClone(data.get(key)?.value??null)},
    async getWithMetadata(key){const row=data.get(key);return row?{data:structuredClone(row.value),etag:String(row.etag)}:null},
    async setJSON(key,value,{onlyIfMatch,onlyIfNew}={}){const row=data.get(key);if(onlyIfNew&&row||onlyIfMatch&&String(row?.etag)!==onlyIfMatch)return {modified:false};data.set(key,{value:structuredClone(value),etag:(row?.etag||0)+1});return {modified:true}},
    async *list({prefix}){yield {blobs:[...data.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}}
}
const site=id=>({siteId:id,slug:'shop-'+id,status:'active',servicePlan:{subscriptionStatus:'active'},settings:{waitlistEnabled:true},employees:[{id:'luis',name:'Luis'}],
  business:{name:'Shop '+id,locations:[{id:'main',name:'Main',address:'Ponce, PR',mapsUrl:'https://maps.google.com/?q=Ponce'}]},catalog:[{id:'cut',type:'service',name:'Cut',nameEs:'Corte',nameEn:'Cut',price:25,requiresAppointment:true}]})
const booking=(id,extra={})=>({siteId:'a',transactionId:id,kind:'booking',serviceId:'cut',employeeId:'luis',locationId:'main',start:iso(now+48*HOUR),end:iso(now+49*HOUR),status:'confirmed',paymentStatus:'due',calendarToken:'t'.repeat(43),
  items:[{id:'cut',name:'Cut',quantity:1,unitAmount:2500}],amountTotal:2500,customer:{name:'Ana',email:'Ana@example.invalid',phone:'7875550100'},createdAt:iso(now-HOUR),...extra})
const order=(id,extra={})=>({siteId:'a',transactionId:id,kind:'order',status:'confirmed',paymentStatus:'paid',items:[{id:'x',name:'Coffee',quantity:2,unitAmount:500}],amountTotal:1000,customer:{name:'Ana',email},createdAt:iso(now-2*HOUR),paidAt:iso(now-2*HOUR),...extra})
const save=(store,row)=>store.setJSON(`${row.siteId}/${row.kind}s/${row.transactionId}.json`,row)
async function setup({actor={id:'ana',email,confirmedAt:'2026-01-01'},profile={status:'active',name:'Ana',consent:consumerConsent({acceptedTerms:true,adult:true,policyVersion:CONSUMER_POLICY_VERSION},now)}}={}){
  const raw=memory(),store=withCustomerActivity(raw),profiles={get:async()=>profile}
  const handler=createActivityHandler({user:async()=>actor,store:()=>store,profiles:()=>profiles,getSite:async id=>['a','b'].includes(id)?site(id):null,clock:()=>now,receipt:async row=>({status:'ready',receipt:{transactionId:row.transactionId}})})
  const read=async(query='')=>{const response=await handler(new Request('https://webfactorypr.com/.netlify/functions/marketplace-activity'+query,{headers:{Origin:'https://webfactorypr.com'}}));return {status:response.status,...await response.json()}}
  return {raw,store,read}
}

test('one confirmed email sees its own bookings, orders and waiting list, in order and without private fields',async()=>{
  const {store,read}=await setup()
  await save(store,booking('later',{start:iso(now+72*HOUR),end:iso(now+73*HOUR)}));await save(store,booking('soon'));await save(store,booking('old',{start:iso(now-48*HOUR),end:iso(now-47*HOUR),status:'completed',paymentStatus:'paid_in_person',receiptId:'r1'}))
  await save(store,order('food',{queueNumber:'Q1',kitchenStatus:'preparing',receiptId:'r2'}));await save(store,order('pos',{status:'completed',paymentStatus:'paid_in_person'}))
  await save(store,order('unpaid',{paymentStatus:'pending',status:'payment_pending'}));await save(store,order('other',{customer:{name:'Bea',email:'bea@example.invalid'}}))
  await store.setJSON('a/waitlist/w1.json',{siteId:'a',id:'w1',serviceId:'cut',locationId:'main',from:'2027-01-09',until:'2027-01-10',status:'waiting',customer:{name:'Ana',email},createdAt:iso(now),expiresAt:iso(now+100*HOUR)})
  const seen=await read()
  assert.deepEqual(seen.upcoming.map(row=>[row.kind,row.status]),[['order','confirmed'],['booking','confirmed'],['booking','confirmed'],['waitlist','waiting']])
  assert.equal(seen.past.length,2);assert.equal(seen.upcoming[1].professional,'Luis');assert.equal(seen.upcoming[1].canChange,true)
  assert.match(seen.upcoming[1].manageUrl,/^\/\.netlify\/functions\/manage-booking\?token=t{43}$/)
  assert.deepEqual(seen.upcoming[0].track,{steps:['received','preparing','ready','completed'],at:1,method:'pickup'});assert.equal(seen.upcoming[0].count,2)
  assert.doesNotMatch(JSON.stringify(seen),/ana@example|Ana@example|7875550100|bea@/)
  assert.equal((await read('?receipt='+seen.upcoming[0].id)).receipt.transactionId,'food')
})
test('a pointer never opens what is no longer theirs',async()=>{
  const {store,read}=await setup();await save(store,order('one'));const {past}=await read()
  assert.equal(past.length,1);await save(store,order('one',{customer:{name:'Bea',email:'bea@example.invalid'}}))
  assert.equal((await read()).past.length,0);assert.equal((await read('?receipt='+past[0].id)).status,404);assert.equal((await read('?receipt=../../secret')).status,404)
})
test('an unconfirmed email or a restricted profile sees nothing',async()=>{
  assert.equal((await (await setup({actor:{id:'ana',email}})).read()).status,403);assert.equal((await (await setup({profile:{status:'minor_review'}})).read()).status,403)
})
test('saving a sale does not depend on the index, and past records can be indexed later',async()=>{
  const raw=memory(),store=withCustomerActivity({...raw,setJSON:async(key,...rest)=>{if(key.startsWith('customer-activity/'))throw new Error('index down');return raw.setJSON(key,...rest)}})
  assert.equal((await save(store,order('one'))).modified,true);assert.equal([...raw.data.keys()].some(key=>key.startsWith(activityPrefix(email))),false)
  const sites=memory(),events=memory();await sites.setJSON('sites/a.json',{});for(let turn=0;turn<8;turn++)await indexActivityHistory(sites,raw,events)
  assert.equal([...raw.data.keys()].filter(key=>key.startsWith(activityPrefix(email))).length,1);await indexCustomerActivity(raw,'a/orders/one.json',order('one'))
  assert.equal([...raw.data.keys()].filter(key=>key.startsWith(activityPrefix(email))).length,1,'the same purchase is one entry')
})
test('an order nobody closed does not stay in progress forever',async()=>{
  const {store,read}=await setup();await save(store,order('stuck',{queueNumber:'Q1',kitchenStatus:'received',createdAt:iso(now-20*24*HOUR),updatedAt:iso(now-20*24*HOUR)}))
  const seen=await read();assert.equal(seen.upcoming.length,0);assert.equal(seen.past.length,1)
})
test('points come from every business where they bought, with the date the next ones expire',async()=>{
  const {store,read}=await setup(),rules={enabled:true,perDollar:1,rewardPoints:100,rewardCents:500,expiryMonths:6}
  for(const id of ['a','b']){await savePointsRules(store,{siteId:id},rules,now-9*HOUR);await save(store,order('buy',{siteId:id}))}
  await earnPoints('a',{transactionId:'buy',subtotal:24000,paidAt:iso(now-HOUR)},pointsCustomerId({email}),store)
  const {points}=await read('?points=1');assert.equal(points.length,1);assert.deepEqual([points[0].slug,points[0].balance,points[0].expires.slice(0,7)],['shop-a',240,'2027-07'])
})
