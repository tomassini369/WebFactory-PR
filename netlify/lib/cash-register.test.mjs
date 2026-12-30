import test from 'node:test'
import assert from 'node:assert/strict'
import {changeRegister,registerView,shiftTotals} from '../../shared/cash-register.mjs'
import {createCashRegisterHandler} from '../functions/client-cash-register.mjs'

const T=Date.parse('2026-12-30T13:00:00Z'),at=minutes=>new Date(T+minutes*6e4).toISOString(),actor={id:'u1',name:'Ana'}
let next=0
const sale=(minutes,extra={})=>({siteId:'a',transactionId:'t'+ ++next,kind:'order',status:'completed',paymentStatus:'paid_in_person',paymentMethod:'cash',amountTotal:1000,currency:'usd',createdAt:at(minutes),customer:{name:'Luis'},...extra})
const apply=(register,input,minutes,records=[],extra={})=>changeRegister(register,input,{records,now:T+minutes*6e4,actor,manager:true,...extra}).register
const opened=()=>apply(null,{action:'open',requestId:'shift-one',amountCents:5000},0)
const move=(register,kind,amountCents,id)=>apply(register,{action:'movement',requestId:'move-'+id+'-id',shiftId:'shift-one',kind,amountCents,note:'Motivo'},5)

test('expected cash is the start, cash received, and written movements',()=>{
  const records=[sale(1),sale(2,{paymentMethod:'cash_ath',cashCents:300,athCents:700}),sale(3,{splitMethod:'cash',manualCents:400,stripeCents:600,status:'partially_refunded',refundedAmount:600}),
    sale(4,{paymentMethod:'manual_ath'}),sale(4,{stripePaymentIntentId:'pi',paymentMethod:'',paymentStatus:'paid'}),sale(4,{paymentMethod:'',amountTotal:700}),sale(4,{paymentStatus:'due'}),sale(-5),sale(90),sale(4,{currency:'eur'})]
  let register=move(move(move(opened(),'in',2000,1),'withdrawal',1500,2),'refund',250,3)
  const totals=shiftTotals(register.open,[...records,records[0]],{until:T+60*6e4})
  assert.equal(totals.cashCents,1700);assert.equal(totals.expectedCents,5000+1700+2000-1750)
  assert.deepEqual(totals.unspecified,{count:1,cents:700})
  assert.deepEqual(totals.methods,{card:1000,ath:1700,cash:1700,other:700})
})
test('closing saves the count, the difference and who did it',()=>{
  const records=[sale(1)],register=apply(opened(),{action:'close',requestId:'close-one',shiftId:'shift-one',amountCents:5900,expectedCents:6000,note:' Falta '},60,records)
  assert.equal(register.open,null);assert.equal(register.last.differenceCents,-100);assert.equal(register.last.note,'Falta');assert.equal(register.last.closedBy.name,'Ana')
  // A repeated request is not a second closing, and a stale total is refused.
  assert.equal(changeRegister(register,{action:'close',requestId:'close-one',shiftId:'shift-one',amountCents:5900},{now:T,actor}).changed,false)
  assert.throws(()=>apply(opened(),{action:'close',requestId:'close-two',shiftId:'shift-one',amountCents:5900,expectedCents:5000},60,records),{status:409})
})
test('repeated and invalid changes never move cash',()=>{
  const register=move(opened(),'in',500,1)
  assert.equal(changeRegister(register,{action:'movement',requestId:'move-1-id',shiftId:'shift-one',kind:'in',amountCents:500,note:'x'},{now:T,actor}).changed,false)
  assert.equal(changeRegister(register,{action:'open',requestId:'shift-one',amountCents:5000},{now:T,actor}).changed,false)
  assert.throws(()=>apply(register,{action:'open',requestId:'shift-two',amountCents:0},1),{status:409})
  for(const bad of [{amountCents:-1},{amountCents:0},{amountCents:1.5},{amountCents:'5'},{kind:'other'},{note:' '},{requestId:'x'}])assert.throws(()=>apply(register,{action:'movement',requestId:'move-9-id',shiftId:'shift-one',kind:'in',amountCents:5,note:'n',...bad},1),{status:400})
  assert.throws(()=>apply(register,{action:'movement',requestId:'move-9-id',shiftId:'shift-old',kind:'in',amountCents:5,note:'n'},1),{status:409})
})
test('cash taken outside a shift and cash without a branch is reported, never added',()=>{
  const closed=apply(opened(),{action:'close',requestId:'close-one',shiftId:'shift-one',amountCents:5000,expectedCents:5000},60)
  const late=sale(50),between=sale(70),register=apply(closed,{action:'open',requestId:'shift-two',amountCents:5000},80)
  const view=registerView(register,{records:[late,between,sale(85)],now:T+90*6e4,manager:true})
  assert.deepEqual(view.outside,{count:2,cents:2000});assert.equal(view.totals.expectedCents,6000)
  const branches=shiftTotals(opened().open,[sale(1,{locationId:'l1'}),sale(1,{locationId:'l2'}),sale(1)],{until:T+6e5,locationId:'l1',locations:['l1','l2']})
  assert.equal(branches.cashCents,1000);assert.deepEqual(branches.unassigned,{count:1,cents:1000})
})

function memory(rows={}) {
  const data=new Map(Object.entries(rows).map(([key,value])=>[key,{value,etag:1}]))
  return {data,
    async get(key){return data.get(key)?.value??null},
    async getWithMetadata(key){const row=data.get(key);return row?{data:row.value,etag:String(row.etag)}:null},
    async setJSON(key,value,{onlyIfMatch,onlyIfNew}={}){const row=data.get(key);if(onlyIfNew&&row||onlyIfMatch&&String(row?.etag)!==onlyIfMatch)return {modified:false};data.set(key,{value:structuredClone(value),etag:(row?.etag||0)+1});return {modified:true}},
    async *list({prefix}){yield {blobs:[...data.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}}
}
const site={siteId:'a',business:{locations:[]}}
const setup=({role='owner',permissions={},locations=[],locationIds=[]}={})=>{
  const store=memory(),clock={now:T};let sites={...site,business:{locations}}
  const handler=createCashRegisterHandler({getStore:()=>store,clock:()=>clock.now,authorize:async(id,capability)=>{assert.deepEqual([id,capability],['a','pos']);return {site:sites,user:{id:'u1',email:'ana@example.invalid',userMetadata:{full_name:'Ana'}},membership:{role,permissions,locationIds}}}})
  const get=(query='')=>handler(new Request('https://example.invalid/x?siteId=a'+query))
  const post=body=>handler(new Request('https://example.invalid/x',{method:'POST',headers:{Origin:'https://example.invalid'},body:JSON.stringify({siteId:'a',...body})}))
  return {store,clock,get,post}
}
test('an owner opens, closes and finds every closing later',async()=>{
  const {store,clock,get,post}=setup()
  for(const number of [1,2,3]) {
    let response=await post({action:'open',requestId:'shift-00'+number,amountCents:1000});assert.equal(response.status,200)
    clock.now+=6e4;const record=sale(0,{createdAt:new Date(clock.now).toISOString()});await store.setJSON('a/orders/'+record.transactionId,record)
    clock.now+=6e4
    const seen=(await (await get('&detail=1')).json()).register;assert.equal(seen.totals.expectedCents,2000)
    response=await post({action:'close',requestId:'close-00'+number,shiftId:'shift-00'+number,amountCents:2000,expectedCents:2000});assert.equal(response.status,200)
    clock.now+=6e4
  }
  const response=await get('&history=1'),{closings}=await response.json()
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  assert.deepEqual(closings.map(row=>[row.id,row.differenceCents]),[['shift-003',0],['shift-002',0],['shift-001',0]]);assert.equal('saleIds' in closings[0],false)
})
test('an employee sees the expected cash and the difference, not customers or other totals',async()=>{
  const {store,get,post}=setup({role:'employee',permissions:{collect:true}})
  await post({action:'open',requestId:'shift-001',amountCents:1000});await store.setJSON('a/orders/x',sale(0))
  const {register}=await (await get('&detail=1')).json();assert.equal(register.totals.expectedCents,2000)
  assert.equal((await post({action:'close',requestId:'close-001',shiftId:'shift-001',amountCents:1500})).status,409)
  const closed=(await (await post({action:'close',requestId:'close-002',shiftId:'shift-001',amountCents:1500,expectedCents:2000})).json()).register
  assert.equal(closed.last.differenceCents,-500)
  for(const view of [register.totals,closed.last])for(const key of ['sales','methods','saleIds'])assert.equal(key in view,false,key)
  assert.doesNotMatch(JSON.stringify([register,closed]),/Luis/)
  assert.equal((await get('&history=1')).status,403);assert.equal((await setup({role:'employee'}).get()).status,403)
})
test('branches are separate and only assigned ones open',async()=>{
  const locations=[{id:'l1'},{id:'l2'}],owner=setup({locations})
  assert.equal((await owner.get()).status,400);assert.equal((await owner.get('&locationId=zz')).status,400)
  assert.equal((await owner.post({locationId:'l1',action:'open',requestId:'shift-001',amountCents:0})).status,200)
  assert.equal((await (await owner.get('&locationId=l2')).json()).register.open,null)
  const employee=setup({role:'employee',permissions:{collect:true},locations,locationIds:['l1']})
  assert.equal((await employee.get('&locationId=l1')).status,200);assert.equal((await employee.get('&locationId=l2')).status,403)
})
test('two people closing at once leave one closing; other sites are refused',async()=>{
  const {store,post}=setup();await post({action:'open',requestId:'shift-001',amountCents:1000})
  const results=await Promise.all(['close-001','close-002'].map(requestId=>post({action:'close',requestId,shiftId:'shift-001',amountCents:1000,expectedCents:1000})))
  assert.deepEqual(results.map(row=>row.status).sort(),[200,409])
  const foreign=createCashRegisterHandler({getStore:()=>store,authorize:async()=>{throw Error('unreachable')}})
  assert.equal((await foreign(new Request('https://example.invalid/x',{method:'POST',headers:{Origin:'https://evil.invalid'},body:'{}'}))).status,403)
})
