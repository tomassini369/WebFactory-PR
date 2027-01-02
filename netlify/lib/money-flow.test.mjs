import test from 'node:test'
import assert from 'node:assert/strict'
import {moneyFlow} from '../../shared/money-flow.mjs'
import {createMoneyFlowHandler} from '../functions/client-money-flow.mjs'
import {appendEntry,emptyLedger} from './business-accounting.mjs'

const now=Date.parse('2026-12-30T16:00:00Z')
let next=0
const sale=(paidAt,amountTotal,extra={})=>({siteId:'a',transactionId:'t'+ ++next,kind:'order',status:'completed',paymentStatus:'paid',amountTotal,paidAt,...extra})
const expense=(id,date,amountCents,extra={})=>({id,type:'expense',category:'operations',date,description:'Renta',amountCents,...extra})
const flow=(records,entries=[],options={})=>moneyFlow(records,entries,{now,...options})
const last=(...input)=>flow(...input).months.at(-1)

test('six months by local payment date, with what is left',()=>{
  // Past midnight in UTC is still the evening before in Puerto Rico.
  const report=flow([sale('2026-12-01T02:00:00Z',5000),sale('2026-12-05T15:00:00Z',9000,{kind:'booking'})],[expense('rent-0001','2026-12-01',4000)])
  assert.deepEqual(report.months.map(row=>[row.month,row.inCents,row.outCents,row.leftCents]).slice(-3),[['2026-10',0,0,0],['2026-11',5000,0,5000],['2026-12',9000,4000,5000]])
  assert.deepEqual([report.first,report.months.length,report.months.at(-1).partial,report.months.at(-1).bookingCents],['2026-07',6,true,9000])
  assert.deepEqual(flow([],[],{end:'2026-01'}).months.map(row=>row.month)[0],'2025-08')
  for(const end of ['2027-01','2026-13','x'])assert.throws(()=>flow([],[],{end}),/month/)
})
test('tax and tips are not money in, and drop with a refund',()=>{
  const paid=sale('2026-12-05T15:00:00Z',12000,{tax:1000,tip:1000}),half=sale('2026-12-05T15:00:00Z',12000,{tax:1000,tip:1000,refundedAmount:6000,paymentStatus:'partially_refunded'})
  assert.deepEqual([last([paid,paid]).inCents,last([paid]).taxCents],[10000,1000])
  const row=last([half]);assert.deepEqual([row.inCents,row.taxCents,row.tipCents,row.refundCents],[5000,500,500,6000])
  assert.equal(last([sale('2026-12-05T15:00:00Z',9000,{paymentStatus:'refunded',tax:900}),sale('2026-12-05T15:00:00Z',9000,{paymentStatus:'due'})]).inCents,0)
  assert.equal(flow([sale('2026-12-05T15:00:00Z',9000,{currency:'eur'})]).otherCurrency,1)
})
test('bought goods count once, material used is apart and corrections leave',()=>{
  const row=last([],[expense('rent-0001','2026-12-01',5000),expense('rent-0002','2026-12-20',1000,{description:' renta '}),expense('buy-00001','2026-12-02',3000,{category:'inventory_purchase',description:'Gel'}),
    expense('used-0001','2026-12-03',700,{category:'material_consumption'}),expense('wrong-001','2026-12-03',9900),{id:'void-0001',type:'void',targetId:'wrong-001',date:'2026-12-03'}])
  assert.deepEqual([row.outCents,row.usedCents,row.leftCents],[9000,700,-9000])
  assert.deepEqual(row.groups.map(group=>[group.name,group.cents,group.count]),[['renta',6000,2],['Gel',3000,1]])
})
test('payments to the team leave out tips that were never money in',()=>{
  const work={id:'work-0001',type:'work',date:'2026-12-01',amountCents:10000,tipCents:2000}
  const row=last([],[work,{id:'pay-00001',type:'payment',targetId:work.id,date:'2026-12-08',amountCents:5000,employeeName:'QA'}])
  assert.deepEqual([row.outCents,row.groups[0].key,row.expenses[0].fixable],[4000,'team',false])
})
test('a register expense is offered once and leaves when it is written, even if later corrected',()=>{
  const cash=[{id:'move-0001',kind:'expense',at:'2026-12-10T15:00:00Z',cents:1500,note:'Hielo'},{id:'move-0002',kind:'withdrawal',at:'2026-12-10T15:00:00Z',cents:900,note:'Banco'}]
  const row=last([],[],{cash:[...cash,...cash]});assert.deepEqual([row.cash.length,row.cash[0].note,row.outCents],[1,'Hielo',0])
  const site={employees:[],catalog:[]},saved=appendEntry(emptyLedger(),{id:'cash-move-0001',type:'expense',category:'operations',description:'Hielo',amountCents:1500,quantity:0,date:'2026-12-10',revision:0},site,'o')
  assert.deepEqual([last([],saved.entries,{cash}).cash.length,last([],saved.entries,{cash}).outCents],[0,1500])
  const fixed=appendEntry(saved,{id:'void-cash-1',type:'void',targetId:'cash-move-0001',note:'doble',date:'2026-12-11',revision:1},site,'o')
  assert.deepEqual([last([],fixed.entries,{cash}).cash.length,last([],fixed.entries,{cash}).outCents],[0,0])
})
test('owner only, reads only, and skips closings from before the first month',async()=>{
  const closed=Date.parse('2026-12-11T01:00:00Z'),old=Date.parse('2026-03-01T01:00:00Z')
  const move=(id,at)=>({id,kind:'expense',at,cents:500,note:id})
  const data={'a/orders/1.json':sale('2026-12-05T15:00:00Z',9000),'a/accounting/ledger.json':{revision:3,entries:[expense('rent-0001','2026-12-01',4000)]},
    'a/cash-register/main.json':{open:{movements:[move('open-move','2026-12-30T12:00:00Z')]},last:{movements:[move('last-move','2026-12-20T12:00:00Z')]}},
    [`a/cash-closings/main/${String(closed).padStart(15,'0')}-x.json`]:{movements:[move('done-move','2026-12-10T12:00:00Z')]},[`a/cash-closings/main/${String(old).padStart(15,'0')}-y.json`]:{movements:[]}}
  const ask=async({role='owner',method='GET',query=''}={})=>{
    const reads=[],store={async *list({prefix}){yield {blobs:Object.keys(data).filter(key=>key.startsWith(prefix)).map(key=>({key}))}},async get(key){reads.push(key);return data[key]||null}}
    const response=await createMoneyFlowHandler({getStore:()=>store,clock:()=>now,authorize:async(siteId,capability)=>{assert.equal(capability,'analytics');return {site:{siteId},membership:{role}}}})(new Request('https://example.invalid/x?siteId=a'+query,{method}))
    return {status:response.status,reads,body:response.status===405?null:await response.json()}
  }
  const {body,reads}=await ask(),month=body.report.months.at(-1)
  assert.deepEqual([body.revision,month.leftCents,month.cash.map(row=>row.id)],[3,5000,['open-move','last-move','done-move']])
  assert(!reads.some(key=>key.endsWith('-y.json')))
  assert.deepEqual([(await ask({role:'employee'})).status,(await ask({role:'manager'})).status,(await ask({query:'&end=2030-01'})).status,(await ask({method:'POST'})).status],[403,403,400,405])
})
