import test from 'node:test'
import assert from 'node:assert/strict'
import {awayCustomers} from '../../shared/returning-customers.mjs'
import {createReturningCustomersHandler} from '../functions/client-returning-customers.mjs'
import {preferenceKey} from './marketing-preferences.mjs'

const now=Date.parse('2026-12-30T16:00:00Z')
let next=0
const ago=days=>new Date(now-days*864e5).toISOString()
const sale=(days,customer='ana',extra={})=>({siteId:'a',transactionId:'t'+ ++next,kind:'order',status:'completed',paymentStatus:'paid',amountTotal:1000,createdAt:ago(days),paidAt:ago(days),
  customer:typeof customer==='string'?{name:customer,email:customer+'@example.invalid'}:customer,...extra})
const booking=(days,customer,extra={})=>sale(days,customer,{kind:'booking',status:'confirmed',paymentStatus:'due',start:ago(days),...extra})
const away=(records,options={})=>awayCustomers(records,{now,idOf:who=>who,...options})
const names=report=>report.customers.map(person=>person.name)

test('lists who has not visited since the chosen period',()=>{
  const records=[sale(60,'ana'),sale(59,'luis'),sale(200,'eva'),sale(10,'eva')]
  assert.deepEqual(names(away(records)),['ana'])
  assert.deepEqual(names(away(records,{days:30})).sort(),['ana','luis'])
  assert.equal(away(records).customers[0].away,60)
  assert.throws(()=>away(records,{days:7}),/period/)
})
test('an appointment ahead takes the person off the list, a cancelled one does not',()=>{
  assert.equal(away([sale(90),booking(-5,'ana')]).total,0)
  assert.equal(away([sale(90),booking(-5,'ana',{status:'pending'})]).total,0)
  assert.equal(away([sale(90),booking(-5,'ana',{status:'cancelled'})]).total,1)
})
test('only real visits count',()=>{
  const report=away([booking(100,'ana'),booking(20,'ana',{status:'cancelled'}),booking(15,'ana',{noShowAt:ago(15)}),booking(12,'ana',{status:'expired'}),
    sale(10,'ana',{paymentStatus:'refunded'}),sale(9,'ana',{paymentStatus:'pending'}),sale(8,'ana',{source:'booking_balance'})])
  assert.deepEqual([report.total,report.customers[0].away,report.customers[0].visits,report.customers[0].spentCents],[1,100,1,1000])
  assert.equal(away([booking(100,'ana',{status:'no_show'}),sale(90,{name:'Sin datos'})]).total,0)
})
test('a counter sale with only the phone keeps its customer off the list',()=>{
  const ana={name:'Ana',email:'ana@example.invalid',phone:'(787) 555-0101'}
  assert.equal(away([sale(90,ana),sale(5,{name:'Ana',phone:'+1 787 555 0101'})]).total,0)
  const shared=away([sale(90,ana),sale(90,{...ana,name:'Luis',email:'luis@example.invalid'}),sale(80,{name:'Otro nombre',phone:'7875550101'})])
  assert.deepEqual(shared.customers.map(person=>[person.away,person.spentCents]),[[80,1000],[80,1000]])
  assert.deepEqual(names(shared).sort(),['Ana','Luis'])
})
test('usual pace, frequent customers first and contacted ones last',()=>{
  const records=[sale(160,'ana'),sale(139,'ana'),sale(118,'ana'),sale(118,'ana'),sale(95,'luis'),sale(70,'eva'),sale(300,'eva')]
  const report=away(records,{contacted:{'e:ana@example.invalid':ago(3)}})
  assert.deepEqual(names(report),['eva','luis','ana'])
  assert.deepEqual([report.total,report.pending,report.customers[2].visits,report.customers[2].everyDays,report.customers[0].everyDays],[3,2,3,21,null])
})
test('counts who came back after being contacted',()=>{
  const contacted={'e:ana@example.invalid':ago(10),'e:luis@example.invalid':ago(10),'e:eva@example.invalid':ago(10)}
  const report=away([sale(90,'ana'),sale(2,'ana'),sale(90,'luis'),booking(-3,'luis'),sale(90,'eva')],{contacted})
  assert.deepEqual([report.back,names(report)],[2,['eva']])
})

const memory=(records=[])=>{
  const data=new Map(records.map(row=>[`a/${row.kind}s/${row.transactionId}.json`,row])),tags=new Map()
  let tag=0
  return {data,async *list({prefix}){yield {blobs:[...data.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}},
    async get(key){return structuredClone(data.get(key)??null)},async getWithMetadata(key){return data.has(key)?{data:structuredClone(data.get(key)),etag:tags.get(key)}:null},
    async setJSON(key,value,options={}){if(options.onlyIfNew&&data.has(key)||options.onlyIfMatch&&options.onlyIfMatch!==tags.get(key))return {modified:false};data.set(key,structuredClone(value));tags.set(key,String(++tag));return {modified:true}}}
}
const url='https://example.invalid/.netlify/functions/client-returning-customers'
const setup=(records,role='owner')=>{
  const store=memory(records),events=memory(),asked=[]
  const handler=createReturningCustomersHandler({getStore:()=>store,getEvents:()=>events,clock:()=>now,authorize:async(siteId,capability)=>{asked.push([siteId,capability]);return {site:{siteId,settings:{}},membership:{role}}}})
  return {store,events,asked,get:(query='')=>handler(new Request(url+'?siteId=a'+query)),post:(body,origin='https://example.invalid')=>handler(new Request(url,{method:'POST',headers:{Origin:origin},body:JSON.stringify({siteId:'a',...body})}))}
}
test('owner reads, marks a contact and undoes it without storing contact details',async()=>{
  const qa=setup([sale(90,'ana'),sale(80,'luis')]),{report}=await(await qa.get()).json(),ana=report.customers.find(person=>person.name==='ana')
  assert.deepEqual([report.total,qa.asked[0]],[2,['a','customers']]);assert.match(ana.id,/^[a-f0-9]{32}$/)
  assert.equal((await(await qa.post({id:ana.id,contacted:true})).json()).contactedAt,new Date(now).toISOString())
  assert.doesNotMatch(JSON.stringify(qa.store.data.get('a/customer-contacts.json')),/ana|example/)
  assert.equal((await(await qa.get()).json()).report.pending,1)
  await qa.post({id:ana.id,contacted:false});assert.equal((await(await qa.get()).json()).report.pending,2)
})
test('someone who left the review emails is marked',async()=>{
  const qa=setup([sale(90,'ana')]);await qa.events.setJSON(preferenceKey('a','ana@example.invalid'),{unsubscribed:true})
  assert.equal((await(await qa.get()).json()).report.customers[0].noEmail,true)
})
test('employees, other origins and bad input are refused',async()=>{
  const employee=setup([sale(90,'ana')],'employee');assert.equal((await employee.get()).status,403);assert.equal((await employee.post({id:'a'.repeat(32),contacted:true})).status,403)
  const qa=setup([]);assert.equal((await qa.get('&days=7')).status,400);assert.equal((await qa.post({id:'x',contacted:true})).status,400)
  assert.equal((await qa.post({id:'a'.repeat(32),contacted:true},'https://other.invalid')).status,403);assert.equal(qa.store.data.size,0)
})
