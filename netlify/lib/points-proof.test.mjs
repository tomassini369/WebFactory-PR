import test from 'node:test'
import assert from 'node:assert/strict'
import {createStorefrontPointsHandler} from '../functions/storefront-points.mjs'
import {earnPoints,pointsCustomerId,savePointsRules} from './points.mjs'
import {assertPointsProof,checkPointsCode,pointsStep,sendPointsCode} from './points-proof.mjs'

const now=Date.parse('2026-12-31T16:00:00Z'),MIN=60000,site={siteId:'a',slug:'a',business:{name:'Barbería QA'},settings:{}},ana='ana@example.invalid'
function memory() {
  const data=new Map()
  return {data,
    async get(key){return structuredClone(data.get(key)?.value??null)},
    async getWithMetadata(key){const row=data.get(key);return row?{data:structuredClone(row.value),etag:String(row.etag)}:null},
    async setJSON(key,value,{onlyIfMatch,onlyIfNew}={}){const row=data.get(key);if(onlyIfNew&&row||onlyIfMatch&&String(row?.etag)!==onlyIfMatch)return {modified:false};data.set(key,{value:structuredClone(value),etag:(row?.etag||0)+1});return {modified:true}}}
}
async function setup() {
  const store=memory(),mail=[],deliver=async message=>{mail.push(message)}
  await savePointsRules(store,site,{enabled:true,perDollar:1,rewardPoints:100,rewardCents:500,expiryMonths:0},now-MIN)
  await earnPoints('a',{transactionId:'t1',subtotal:25000,paidAt:new Date(now).toISOString()},pointsCustomerId({email:ana}),store)
  return {store,mail,deliver,send:(email=ana,at=now)=>sendPointsCode(store,site,email,{lang:'es',now:at,deliver}),code:()=>mail.at(-1).text.match(/\b\d{6}\b/)[0]}
}
const other=code=>String((Number(code)+1)%1e6).padStart(6,'0')

test('a code proves the email once and only for that customer and business',async()=>{
  const {store,mail,send,code}=await setup();await send('  ANA@example.invalid ');assert.equal(mail.length,1);assert.equal(mail[0].to,ana)
  assert(!JSON.stringify([...store.data.values()]).includes(code()),'the code is never stored as written')
  await assert.rejects(checkPointsCode(store,site,ana,other(code()),{now}),{status:400})
  const token=await checkPointsCode(store,site,ana,code(),{now});await assertPointsProof(store,site,ana,token,{now});await assert.rejects(checkPointsCode(store,site,ana,code(),{now}),{status:400})
  for(const [where,email,value,at] of [[site,'luis@example.invalid',token,now],[{...site,siteId:'b'},ana,token,now],[site,ana,'x'.repeat(43),now],[site,ana,undefined,now],[site,ana,token,now+31*MIN]])await assert.rejects(assertPointsProof(store,where,email,value,{now:at}),{status:403})
})
test('codes expire, stop after five wrong tries, and are not sent again and again',async()=>{
  const {store,mail,send,code}=await setup();await send();await send(ana,now+30000);assert.equal(mail.length,1)
  await assert.rejects(checkPointsCode(store,site,ana,code(),{now:now+11*MIN}),{status:400})
  for(let i=0;i<5;i++)await assert.rejects(checkPointsCode(store,site,ana,other(code()),{now}));await assert.rejects(checkPointsCode(store,site,ana,code(),{now}),{status:400},'the right code no longer works')
  for(let i=1;i<9;i++)await send(ana,now+i*2*MIN);assert.equal(mail.length,5);await send(ana,now+61*MIN);assert.equal(mail.length,6);await checkPointsCode(store,site,ana,code(),{now:now+62*MIN})
})
test('two screens cannot use the same code',async()=>{
  const {store,send,code}=await setup();await send();const tries=await Promise.allSettled([1,2,3].map(()=>checkPointsCode(store,site,ana,code(),{now})));assert.equal(tries.filter(row=>row.status==='fulfilled').length,1)
})
test('the answer never says whether an email has points here',async()=>{
  const {store,mail,deliver}=await setup(),step=(input,extra={})=>pointsStep(input,{store,site,now,deliver,ready:()=>true,pause:0,...extra})
  assert.deepEqual(await step({step:'send',email:'nobody@example.invalid'}),await step({step:'send',email:ana}));assert.deepEqual(mail.map(row=>row.to),[ana])
  assert.deepEqual(await step({step:'send',email:ana},{now:now+2*MIN,deliver:async()=>{throw Error('fixture')}}),{sent:true})
  await assert.rejects(step({step:'send',email:'bad'}),{status:400});assert.deepEqual(await step({step:'ready'},{ready:()=>false}),{available:false});await assert.rejects(step({step:'send',email:ana},{ready:()=>false}),{status:400})
})
test('the public endpoint shows a balance only after the code or to its confirmed account',async()=>{
  const {store,deliver,code}=await setup();let user=null
  const handler=createStorefrontPointsHandler({getSite:async id=>id==='a'?{...site,servicePlan:{billingModel:'complimentary'}}:null,isPublic:()=>true,getStore:()=>store,clock:()=>now,deliver,ready:()=>true,account:async()=>user,pause:0})
  const post=async(body,origin='https://example.invalid')=>{const response=await handler(new Request('https://example.invalid/x',{method:'POST',headers:{Origin:origin},body:JSON.stringify({siteId:'a',...body})}));return {status:response.status,...await response.json()}}
  assert.equal((await post({step:'ready'})).available,true);assert.deepEqual(Object.keys(await post({step:'send',email:ana})).sort(),['ok','sent','status'])
  const seen=await post({step:'check',email:ana,code:code()});assert.equal(seen.balance,250);assert.equal(seen.token.length,43)
  for(user of [null,{email:ana},{email:'luis@example.invalid',confirmedAt:'2026-01-01'}])assert.equal((await post({step:'account'})).token,undefined)
  user={email:'Ana@example.invalid',confirmedAt:'2026-01-01'};const mine=await post({step:'account'});assert.equal(mine.email,ana);assert.equal(mine.balance,250);await assertPointsProof(store,site,ana,mine.token,{now})
  assert.equal((await post({step:'ready'},'https://other.invalid')).status,403);assert.equal((await post({siteId:'zz',step:'ready'})).status,404)
})
