import test from 'node:test'
import assert from 'node:assert/strict'
import {lastCosts,restockPlan} from '../../shared/restock-plan.mjs'
import {createRestockHandler} from '../functions/client-restock.mjs'

const now=Date.parse('2026-12-30T16:00:00Z')
let next=0
const item=(id,inventory,extra={})=>({id,type:'product',name:id,nameEn:id,nameEs:id+' es',active:true,trackInventory:true,inventory,lowStockThreshold:0,...extra})
const sale=(days,id,quantity,extra={})=>({siteId:'a',transactionId:'t'+ ++next,kind:'order',status:'completed',paymentStatus:'paid',amountTotal:1000,paidAt:new Date(now-days*864e5).toISOString(),items:[{id,quantity,unitAmount:100}],...extra})
const plan=(catalog,records,options={},site={})=>restockPlan({catalog,...site},records,{now,...options})

test('orders enough for the chosen days plus the minimum',()=>{
  const catalog=[item('gel',4,{lowStockThreshold:3})],records=[sale(40,'gel',50),sale(20,'gel',14),sale(2,'gel',14)]
  const [gel]=plan(catalog,records).items
  assert.deepEqual([gel.sold,gel.soldDays,gel.daysLeft,gel.order,gel.state],[28,28,4,29,'soon'])
  assert.equal(plan(catalog,records,{cover:14}).items[0].order,13);assert.throws(()=>plan(catalog,records,{cover:5}),/period/)
})
test('a new product uses the days since its first sale, at least seven',()=>{
  assert.deepEqual(plan([item('gel',10)],[sale(10,'gel',10),sale(1,'gel',10)]).items.map(row=>[row.soldDays,row.order]),[[10,50]])
  assert.equal(plan([item('gel',1)],[sale(1,'gel',7)]).items[0].soldDays,7)
})
test('refunded, unpaid and duplicate sales are not demand',()=>{
  const twice=sale(3,'gel',7),records=[sale(28.5,'gel',1),twice,twice,sale(3,'gel',90,{paymentStatus:'refunded'}),sale(3,'gel',90,{paymentStatus:'due'})]
  assert.equal(plan([item('gel',0)],records).items[0].sold,7)
})
test('units held for a checkout are not available',()=>{
  const reservations={one:{state:'held',lines:[{id:'gel',quantity:3}]},two:{state:'consumed',lines:[{id:'gel',quantity:9}]}}
  const [gel]=plan([item('gel',5,{lowStockThreshold:2})],[],{},{stockReservations:reservations}).items
  assert.deepEqual([gel.stock,gel.state,gel.order,gel.daysLeft],[2,'soon',0,null])
})
test('most urgent first; well stocked, hidden and uncounted products stay out',()=>{
  const catalog=[item('later',20),item('fine',500),item('out',0),item('soon',3),item('idle',0),item('hidden',0,{active:false}),item('none',null),item('free',9,{trackInventory:false}),{id:'cut',type:'service',active:true}]
  const result=plan(catalog,['later','fine','out','soon'].map(id=>sale(27.5,id,28)))
  assert.deepEqual(result.items.map(row=>[row.id,row.state]),[['out','out'],['soon','soon'],['later','later'],['idle','out']])
  assert.deepEqual([result.tracked,result.uncounted,result.untracked],[6,1,1])
})
test('the cost uses the last purchase that was not voided',()=>{
  const buy=(id,date,unitCostCents)=>({id,type:'expense',category:'inventory_purchase',itemId:'gel',quantity:5,unitCostCents,date,createdAt:date})
  const costs=lastCosts([buy('1','2026-10-01',200),buy('3','2026-12-01',900),buy('2','2026-11-01',300),{id:'v',type:'void',targetId:'3'}])
  assert.deepEqual(costs,{gel:300});assert.equal(plan([item('gel',0)],[sale(1,'gel',7)],{costs}).items[0].costCents,9000)
  assert.equal(plan([item('gel',0)],[sale(1,'gel',7)]).items[0].costCents,null)
})
test('owner only, needs an inventory plan and never writes',async()=>{
  const ask=async({role='owner',tier='standard',query='',method='GET',catalog=[item('gel',0)]}={})=>{
    const record=sale(1,'gel',7),reads=[],store={async *list({prefix}){reads.push(prefix);yield {blobs:prefix==='a/orders/'?[{key:'a/orders/1.json'}]:[]}},async get(key){reads.push(key);return key==='a/orders/1.json'?record:null}}
    const response=await createRestockHandler({getStore:()=>store,clock:()=>now,authorize:async(siteId,capability)=>{assert.equal(capability,'catalog');return {site:{siteId,catalog,servicePlan:{tier}},membership:{role}}}})(new Request('https://example.invalid/x?siteId=a'+query,{method}))
    return {status:response.status,reads,body:response.status===405?null:await response.json()}
  }
  assert.equal((await ask()).body.plan.items[0].order,30)
  assert.deepEqual([(await ask({role:'employee'})).status,(await ask({tier:'basic'})).status,(await ask({query:'&cover=5'})).status,(await ask({method:'POST'})).status],[403,403,400,405])
  assert.deepEqual((await ask({catalog:[item('gel',5,{trackInventory:false})]})).reads,[],'Nothing is read without tracked products')
})
