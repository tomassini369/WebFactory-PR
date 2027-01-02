import test from 'node:test'
import assert from 'node:assert/strict'
import {pointsBalance,pointsFor,pointsReward} from '../../shared/points.mjs'
import {createPointsHandler} from '../functions/client-points.mjs'
import {customerPoints,earnPoints,holdPoints,pointsBase,pointsCustomerId,pointsRules,pointsSummary,quotePoints,refundPoints,savePointsRules} from './points.mjs'

const now=Date.parse('2026-12-31T16:00:00Z'),DAY=86400000,iso=time=>new Date(time).toISOString(),site={siteId:'a',settings:{}}
const base={enabled:true,perDollar:1,rewardPoints:100,rewardCents:500,expiryMonths:0},ana={email:'Ana@example.invalid',phone:'787-555-0100'},id=pointsCustomerId(ana)
function memory() {
  const data=new Map()
  return {data,
    async get(key){return structuredClone(data.get(key)?.value??null)},
    async getWithMetadata(key){const row=data.get(key);return row?{data:structuredClone(row.value),etag:String(row.etag)}:null},
    async setJSON(key,value,{onlyIfMatch,onlyIfNew}={}){const row=data.get(key);if(onlyIfNew&&row||onlyIfMatch&&String(row?.etag)!==onlyIfMatch)return {modified:false};data.set(key,{value:structuredClone(value),etag:(row?.etag||0)+1});return {modified:true}},
    async *list({prefix}){yield {blobs:[...data.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}}
}
const setup=async(rules={})=>{
  const store=memory();await savePointsRules(store,site,{...base,...rules},now-DAY)
  const buy=(transactionId,subtotal,extra={})=>earnPoints('a',{transactionId,subtotal,paidAt:iso(now),customer:ana,...extra},id,store)
  const spend=async(transactionId,points,{subtotal=5000,at=now+1000,status='paid_in_person'}={})=>{
    const quote=await quotePoints(store,site,{points},{subtotal,customer:ana,transactionId,now:at});await holdPoints(store,site,quote,{transactionId,now:at})
    if(status)await store.setJSON(`a/transactions/${transactionId}.json`,{paymentStatus:status});return quote.cents
  }
  return {store,buy,spend,balance:async(at=now+2000)=>(await customerPoints(store,site,ana,at)).balance}
}

test('points follow what was paid for the items, and rewards are whole and never above the sale',()=>{
  assert.equal(pointsFor(base,1999),19);assert.equal(pointsFor({...base,enabled:false},1999),0);assert.equal(pointsFor({...base,perDollar:10},55),5)
  assert.equal(pointsBase({subtotal:2000,discounts:500,tax:173,tip:300,amountTotal:1973}),1500);assert.equal(pointsBase({subtotal:1115,tax:115,pricesIncludeTax:true,amountTotal:1115}),1000);assert.equal(pointsBase({amountTotal:1115,tax:115}),1000)
  assert.deepEqual(pointsReward(base,350,5000),{points:300,cents:1500});assert.deepEqual(pointsReward(base,350,1200),{points:200,cents:1000});assert.deepEqual(pointsReward(base,350,499),{points:0,cents:0});assert.deepEqual(pointsReward(null,350,5000),{points:0,cents:0})
})
test('older points go first, expired ones do not count, and a refund debt is paid with the next ones',()=>{
  const at=days=>iso(now+days*DAY),earned=[{at:at(0),points:100,expiresAt:at(30)},{at:at(10),points:100}]
  assert.equal(pointsBalance(earned,[],now+20*DAY),200);assert.equal(pointsBalance(earned,[],now+31*DAY),100)
  assert.equal(pointsBalance(earned,[{at:at(20),points:100}],now+31*DAY),100,'the ones about to expire were used')
  assert.equal(pointsBalance([{at:at(0),points:0},{at:at(5),points:150}],[{at:at(1),points:100}],now+6*DAY),50);assert.equal(pointsBalance([],[{at:at(1),points:100}],now+6*DAY),0)
})
test('mistaken settings are refused',()=>{
  assert.deepEqual(pointsRules(base),base)
  for(const bad of [{enabled:'yes'},{perDollar:0},{perDollar:1.5},{perDollar:101},{rewardPoints:0},{rewardCents:-1},{rewardCents:10001},{expiryMonths:7}])assert.throws(()=>pointsRules({...base,...bad}),{status:400})
})
test('a payment earns once, only while points are on and only from the day they started',async()=>{
  const {store,buy,balance}=await setup()
  await Promise.all([buy('t1',5000),buy('t1',5000),buy('t2',2500)]);assert.equal(await balance(),75)
  await buy('old',9000,{paidAt:iso(now-2*DAY)});assert.equal(await balance(),75,'bought before the program')
  await savePointsRules(store,site,{...base,enabled:false},now);await buy('t3',5000);assert.equal(await balance(),0)
  await savePointsRules(store,site,base,now+DAY);await buy('t4',5000,{paidAt:iso(now+DAY)});assert.equal(await balance(now+2*DAY),125,'the balance was kept, the pause earned nothing')
})
test('the same points cannot be spent twice; an unpaid sale gives them back when it ends',async()=>{
  const {store,buy,spend,balance}=await setup();await buy('t1',10000)
  const tries=await Promise.allSettled([spend('s1',100,{status:null}),spend('s2',100,{status:null})]);assert.deepEqual(tries.map(item=>item.status).sort(),['fulfilled','rejected']);assert.equal(await balance(),0)
  const winner=tries[0].status==='fulfilled'?'s1':'s2';assert.equal(await spend(winner,100,{status:'pending'}),500,'a retry holds them once');assert.equal(await balance(),0)
  await store.setJSON(`a/transactions/${winner}.json`,{paymentStatus:'cancelled'});assert.equal(await balance(),100)
  await assert.rejects(spend('s3',50),{status:400});await assert.rejects(spend('s3',200),{status:400});await assert.rejects(spend('s3',100,{subtotal:499}),{status:400})
  await assert.rejects(quotePoints(store,site,{points:100,pointsCents:400},{subtotal:5000,customer:ana,now}),{status:400});await assert.rejects(quotePoints(store,site,{points:100},{subtotal:5000,customer:{},now}),{status:400})
})
test('refunds take back their share once, and a full one returns the points used',async()=>{
  const {store,buy,spend,balance}=await setup();await buy('t1',10000);await spend('t2',100);await buy('t2',20000);assert.equal(await balance(),200)
  const sale={transactionId:'t2',customer:ana,amountTotal:22300};await refundPoints('a',{...sale,refundedAmount:11150},store);await refundPoints('a',{...sale,refundedAmount:11150},store);assert.equal(await balance(),100)
  await refundPoints('a',{...sale,refundedAmount:22300},store);assert.equal(await balance(),100,'the 100 points used in that sale are back')
  await refundPoints('a',{transactionId:'x',customer:{email:'nobody@example.invalid'},amountTotal:100,refundedAmount:100},store);assert.equal([...store.data.keys()].filter(key=>key.startsWith('a/points/')).length,1)
})
test('expiry is fixed when the points are earned',async()=>{
  const {store,buy,balance}=await setup({expiryMonths:3});await buy('t1',10000,{paidAt:'2026-12-31T16:00:00.000Z'});await savePointsRules(store,site,{...base,expiryMonths:24},now)
  assert.equal((await store.get('a/points/'+id+'.json')).earned[0].expiresAt,'2027-03-31T16:00:00.000Z');assert.equal(await balance(Date.parse('2027-03-31T15:00:00Z')),100);assert.equal(await balance(Date.parse('2027-03-31T17:00:00Z')),0)
})
test('only the Owner sees and changes the program; the register sees one customer and the list only balances',async()=>{
  const {store,buy,spend}=await setup();await buy('t1',30000);await spend('t2',100);let role='owner',asked=''
  const handler=createPointsHandler({getStore:()=>store,clock:()=>now+DAY,authorize:async(_id,capability)=>{asked=capability;return {site,membership:{role}}}})
  const post=async(body,origin='https://example.invalid')=>{const response=await handler(new Request('https://example.invalid/x',{method:'POST',headers:{Origin:origin},body:JSON.stringify({siteId:'a',...body})}));return {status:response.status,...await response.json()}},get=async(ids='')=>{const response=await handler(new Request('https://example.invalid/x?siteId=a'+(ids&&'&customerIds='+encodeURIComponent(ids))));return {status:response.status,...await response.json()}}
  assert.deepEqual((await get()).summary,{customers:1,points:200,worthCents:1000,usedCents:500});assert.equal((await post({action:'save',rules:{...base,perDollar:2}})).rules.perDollar,2);assert.equal((await post({action:'save',rules:base},'https://other.invalid')).status,403)
  for(role of ['admin','manager','employee']) {
    assert.equal((await get()).status,403);assert.equal((await post({action:'save',rules:base})).status,403);const checked=await post({action:'check',customer:ana});assert.equal(checked.balance,200);assert.equal(asked,'pos')
    assert.deepEqual((await get(id+',cust-other')).balances,{[id]:200});assert.equal(asked,'customers')
  }
  assert.equal((await get('../x')).status,400);assert.equal((await pointsSummary(store,site,null,now+DAY)).worthCents,0)
})
