import test from 'node:test'
import assert from 'node:assert/strict'
import {couponDiscount,couponState} from '../../shared/coupons.mjs'
import {createCouponsHandler} from '../functions/client-coupons.mjs'
import {createStorefrontCouponHandler} from '../functions/storefront-coupon.mjs'
import {couponTerms,dropCoupon,findCoupon,holdCoupon,listCoupons,quoteCoupon,saveCoupon} from './coupons.mjs'

const now=Date.parse('2026-12-30T16:00:00Z'),site={siteId:'a',settings:{timezone:'America/Puerto_Rico'}}
const base={code:'verano 10',kind:'percent',value:10,maxUses:2,places:['pos','online']}
function memory() {
  const data=new Map()
  return {data,
    async get(key){return structuredClone(data.get(key)?.value??null)},
    async getWithMetadata(key){const row=data.get(key);return row?{data:structuredClone(row.value),etag:String(row.etag)}:null},
    async setJSON(key,value,{onlyIfMatch,onlyIfNew}={}){const row=data.get(key);if(onlyIfNew&&row||onlyIfMatch&&String(row?.etag)!==onlyIfMatch)return {modified:false};data.set(key,{value:structuredClone(value),etag:(row?.etag||0)+1});return {modified:true}},
    async *list({prefix}){yield {blobs:[...data.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}}
}
const setup=async(extra={})=>{
  const store=memory();await saveCoupon(store,site,{...base,...extra},{create:true,now})
  const sell=async(transactionId,{subtotal=2000,customer={},at=now,status='paid'}={})=>{
    const quote=await quoteCoupon(store,site,{couponCode:'VERANO10'},{subtotal,customer,transactionId,now:at});await holdCoupon(store,site,quote,{subtotal,customer,transactionId,now:at})
    if(status)await store.setJSON(`a/transactions/${transactionId}.json`,{paymentStatus:status});return quote.cents
  }
  return {store,sell,settle:(id,paymentStatus)=>store.setJSON(`a/transactions/${id}.json`,{paymentStatus}),row:async()=>(await listCoupons(store,site,now))[0]}
}

test('a coupon never takes off more than the sale and waits for its minimum',()=>{
  assert.equal(couponDiscount({kind:'percent',value:15,minimumCents:0},1999),300);assert.equal(couponDiscount({kind:'amount',value:5000,minimumCents:0},1200),1200)
  assert.equal(couponDiscount({kind:'amount',value:500,minimumCents:2000},1999),0);assert.equal(couponDiscount(null,1000),0);assert.equal(couponDiscount({kind:'percent',value:10,minimumCents:0},0),0)
  const row={...couponTerms(base),startsOn:'2026-12-30',endsOn:'2026-12-31'}
  assert.deepEqual([couponState(row,0,'2026-12-29'),couponState(row,0,'2026-12-31'),couponState(row,2,'2026-12-31'),couponState(row,0,'2027-01-01'),couponState({...row,active:false},0,'2026-12-30')],['waiting','ready','used_up','ended','paused'])
})
test('rules that would lose money or make no sense are refused',()=>{
  assert.equal(couponTerms(base).code,'VERANO10')
  for(const bad of [{code:'a'},{code:'../x'},{code:'AÑO10'},{kind:'free'},{value:0},{value:101},{value:1.5},{kind:'amount',value:-5},{minimumCents:-1},{maxUses:0},{maxUses:undefined},{maxUses:2001},{startsOn:'2026-02-30'},{startsOn:'2026-12-31',endsOn:'2026-12-30'},{active:'no'}])assert.throws(()=>couponTerms({...base,...bad}),{status:400},JSON.stringify(bad))
})
test('two registers cannot take the last use, and a sale holds only one',async()=>{
  const {store,sell,row}=await setup({maxUses:1})
  const quotes=await Promise.all(['t1','t2'].map(transactionId=>quoteCoupon(store,site,{couponCode:'VERANO10'},{subtotal:2000,transactionId,now})))
  const held=await Promise.allSettled(quotes.map((quote,i)=>holdCoupon(store,site,quote,{subtotal:2000,transactionId:'t'+(i+1),now})))
  assert.deepEqual(held.map(item=>item.status).sort(),['fulfilled','rejected'])
  const winner=held[0].status==='fulfilled'?'t1':'t2';assert.equal(await sell(winner),200)
  assert.deepEqual([(await row()).used,(await row()).state],[1,'used_up']);await assert.rejects(findCoupon(store,site,'verano10',now),{status:400})
})
test('an unpaid sale keeps its use until it is cancelled; a crash gives it back later',async()=>{
  const {store,sell,settle,row}=await setup({maxUses:1})
  await sell('t1',{status:'pending'});assert.deepEqual([(await row()).used,(await row()).pending],[0,1]);await assert.rejects(sell('t2'),{status:400})
  for(const freed of ['cancelled','expired','failed']){await settle('t1',freed);assert.equal((await findCoupon(store,site,'VERANO10',now)).value,10)}
  await sell('t3',{status:''});await assert.rejects(sell('t4'),{status:400});await sell('t4',{at:now+3600001})
  assert.deepEqual([(await row()).used,(await row()).discountCents],[1,200])
})
test('dates follow the business day, and the same sale keeps the discount it holds',async()=>{
  const {store,sell}=await setup({startsOn:'2026-12-30',endsOn:'2026-12-30'}),late=Date.parse('2026-12-31T03:59:00Z')
  await assert.rejects(findCoupon(store,site,'VERANO10',Date.parse('2026-12-30T03:59:00Z')),{status:400});await sell('t1',{at:late,status:'pending'})
  await assert.rejects(sell('t2',{at:late+120000}),{status:400});assert.equal(await sell('t1',{at:late+120000}),200)
})
test('once per customer recognizes the same email or phone without keeping them',async()=>{
  const {store,sell}=await setup({maxUses:10,oncePerCustomer:true})
  await assert.rejects(sell('t0'),{status:400});await sell('t1',{customer:{email:'Ana@Example.invalid',phone:'787-555-0100'}})
  await assert.rejects(sell('t2',{customer:{email:'ana@example.invalid'}}),{status:400});await assert.rejects(sell('t3',{customer:{phone:'(787) 555-0100'}}),{status:400});await sell('t4',{customer:{phone:'787-555-0199'}})
  assert(!/example|555/.test(JSON.stringify(store.data.get('a/coupons/VERANO10.json'))))
})
test('a changed total or a second discount is refused, never charged',async()=>{
  const {store}=await setup({minimumCents:1500}),quote=(payload,subtotal=2000)=>quoteCoupon(store,site,payload,{subtotal,now})
  assert.equal(await quote({}),null);assert.deepEqual(await quote({couponCode:'verano-10',couponCents:200}),{code:'VERANO10',cents:200})
  for(const payload of [{couponCode:'VERANO10',couponCents:300},{couponCode:'VERANO10',discountCents:100},{couponCode:'OTRO'},{couponCode:'../../x'}])await assert.rejects(quote(payload),{status:400})
  await assert.rejects(quote({couponCode:'VERANO10'},1499),{status:400})
})
test('editing keeps past uses; a repeated create is the same coupon',async()=>{
  const {store,sell,row}=await setup();await sell('t1')
  await saveCoupon(store,site,{...base,value:20,maxUses:5},{create:false,now});assert.deepEqual([(await row()).value,(await row()).used],[20,1])
  await assert.rejects(saveCoupon(store,site,base,{create:true,now}),{status:409});await saveCoupon(store,site,{...base,value:20,maxUses:5},{create:true,now})
  await assert.rejects(saveCoupon(store,site,{...base,code:'NUEVO'},{create:false,now}),{status:404});assert(!('uses' in await row()))
})
test('only the Owner manages coupons; the register checks one code and gets no list',async()=>{
  const store=memory();let role='owner'
  const handler=createCouponsHandler({getStore:()=>store,clock:()=>now,authorize:async(id,capability)=>{assert.deepEqual([id,capability],['a','pos']);return {site,membership:{role}}}})
  const get=()=>handler(new Request('https://example.invalid/x?siteId=a')),post=(body,origin='https://example.invalid')=>handler(new Request('https://example.invalid/x',{method:'POST',headers:{Origin:origin},body:JSON.stringify({siteId:'a',...body})}))
  assert.equal((await post({action:'create',coupon:base})).status,200);assert.equal((await (await get()).json()).coupons.length,1);assert.equal((await post({action:'create',coupon:base},'https://other.invalid')).status,403);assert.equal((await post({action:'delete',coupon:base})).status,400)
  for(role of ['admin','manager','employee']) {
    assert.equal((await get()).status,403);assert.equal((await post({action:'update',coupon:base})).status,403)
    assert.deepEqual((await (await post({action:'check',code:'verano10'})).json()).coupon,{code:'VERANO10',kind:'percent',value:10,minimumCents:0,oncePerCustomer:false})
  }
})
test('each coupon works only where the Owner chose; older ones stay at the register',async()=>{
  const {store}=await setup(),key='a/coupons/VERANO10.json',quote=channel=>quoteCoupon(store,site,{couponCode:'VERANO10'},{subtotal:2000,channel,now})
  assert.equal((await quote('pos')).cents,200);assert.equal((await quote('online')).cents,200)
  await saveCoupon(store,site,{...base,places:['online']},{create:false,now});await assert.rejects(quote('pos'),/register/);await assert.rejects(quote('kiosk'),/kiosk/);assert.equal((await quote('online')).cents,200)
  const {places:_,...older}=await store.get(key);await store.setJSON(key,older);await assert.rejects(quote('online'),/does not work/);assert.equal((await quote('pos')).cents,200)
  assert.deepEqual((await saveCoupon(store,site,{...base,value:20,places:undefined},{create:false,now})).places,['pos'],'a page opened before the choice existed does not move it online')
  await store.setJSON(key,{...older,where:'both'});assert.equal((await quote('online')).cents,200);await assert.rejects(quote('kiosk'),/kiosk/)
  assert.deepEqual(couponTerms({...base,places:['kiosk','pos','kiosk']}).places,['pos','kiosk']);for(const places of [[],'pos',['web']])assert.throws(()=>couponTerms({...base,places}),{status:400})
})
test('a checkout that never existed gives its use back; an abandoned one does so once it can no longer be paid',async()=>{
  const {store,sell,row}=await setup({maxUses:3}),later=async days=>(await listCoupons(store,site,now+days*86400000))[0].pending
  await sell('t1',{status:null});await sell('t2',{status:'pending'})
  await dropCoupon(store,site,{code:'VERANO10'},'t1');await dropCoupon(store,site,{code:'VERANO10'},'t2');assert.equal((await row()).pending,1,'a saved sale keeps its use')
  await store.setJSON('a/transactions/t2.json',{paymentStatus:'pending',paymentProvider:'ath_movil'});assert.deepEqual([await later(6),await later(8)],[1,0])
  await store.setJSON('a/transactions/t2.json',{paymentStatus:'pending',checkoutParameters:{}});assert.deepEqual([await later(.9),await later(1.1)],[1,0])
  await store.setJSON('a/transactions/t2.json',{paymentStatus:'pending',checkoutParameters:{},stripeSessionId:'cs_1'});assert.equal(await later(30),1)
  await store.setJSON('a/transactions/t2.json',{paymentStatus:'due'});assert.equal(await later(30),1)
})
test('the public store checks one code, never lists them, and hides them from a closed store',async()=>{
  const store=memory();let open=true;const plan={servicePlan:{billingModel:'complimentary'}}
  const handler=createStorefrontCouponHandler({getStore:()=>store,clock:()=>now,getSite:async id=>id==='a'?{...site,...plan}:null,isPublic:()=>open})
  const get=(id='a')=>handler(new Request('https://example.invalid/x?siteId='+id)),post=(body,origin='https://example.invalid')=>handler(new Request('https://example.invalid/x',{method:'POST',headers:{Origin:origin},body:JSON.stringify({siteId:'a',...body})}))
  const available=async()=>(await (await get()).json()).available
  assert.equal(await available(),false);await saveCoupon(store,site,{...base,places:['pos']},{create:true,now});assert.equal(await available(),false);assert.equal((await post({code:'verano10'})).status,400)
  await saveCoupon(store,site,{...base,places:['online']},{create:false,now});assert.deepEqual(await (await get()).json(),{ok:true,available:true})
  assert.deepEqual((await (await post({code:'verano10'})).json()).coupon,{code:'VERANO10',kind:'percent',value:10,minimumCents:0,oncePerCustomer:false})
  assert.equal((await post({code:'OTRO'})).status,400);assert.equal((await post({code:'verano10'},'https://other.invalid')).status,403);assert.equal((await post({code:'x'.repeat(2000)})).status,413)
  assert.equal((await get('b')).status,404);assert.equal((await get('../a')).status,400);open=false;assert.equal((await get()).status,404)
})
