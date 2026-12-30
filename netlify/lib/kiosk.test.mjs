import test from 'node:test';
import assert from 'node:assert/strict';
import {listCoupons,saveCoupon} from './coupons.mjs';
import {customerPoints,earnPoints,pointsCustomerId,savePointsRules} from './points.mjs';
import {pointsStep} from './points-proof.mjs';
import {kioskFixture} from '../../scripts/fixtures/kiosk-fixture.mjs';
import {kioskCheckoutPayload,kioskDeviceKey,kioskConfigKey,kioskSaleView} from './kiosk.mjs';
const draft=(view,extra={})=>({action:'checkout',saleId:view.saleId,lang:'es',items:[{id:'product',quantity:1}],customer:{name:'Fixture Buyer',email:'buyer@example.invalid'},paymentProvider:'stripe',...extra});

test('kiosk is disabled by default and requires a business administrator',async()=>{const f=kioskFixture();assert.equal((await (await f.admin('admin')).json()).enabled,false);assert.equal((await f.admin('create',{locationId:'branch'})).status,409);f.setRole('cashier');assert.equal((await f.admin('configure',{enabled:true})).status,403);assert.equal((await f.handler(f.request({action:'configure',siteId:'other',enabled:true}))).status,403);assert.equal(f.rows.size,0)});
test('one-use pairing mints an opaque secure cookie, strips the secret, and cannot be consumed twice',async()=>{const f=kioskFixture(),p=await f.paired();assert.equal((await f.handler(f.request())).status,401);assert.equal((await f.handler(f.request({action:'pair',id:p.id,token:p.token}))).status,401);const state=await f.store.get(kioskDeviceKey(p.id));assert.equal(state.pairHash,null);assert.ok(!JSON.stringify(state).includes(p.token));assert.equal((await f.handler(f.request(null,p.cookie))).status,200);const again=await f.handler(f.request({action:'pair',id:p.id,token:p.token},p.cookie));assert.equal(again.status,200)});
test('simultaneous pairing permits exactly one device',async()=>{const f=kioskFixture();await f.admin('configure',{enabled:true});const created=await (await f.admin('create',{locationId:'branch'})).json(),[id,token]=new URL(created.pairUrl).hash.slice(6).split('.');const results=await Promise.all(Array.from({length:8},()=>f.handler(f.request({action:'pair',id,token}))));assert.equal(results.filter(x=>x.status===200).length,1);assert.equal(results.filter(x=>x.status===401).length,7);const cookie=results.find(x=>x.status===200).headers.get('set-cookie');assert.match(cookie,/HttpOnly; Secure; SameSite=Strict/)});
test('revocation, disablement, issuer permission loss and location closure stop paired access',async()=>{for(const change of ['revoke','disable','permission','location']){const f=kioskFixture(),p=await f.paired();if(change==='revoke')await f.admin('revoke',{id:p.id});if(change==='disable')await f.admin('configure',{enabled:false});if(change==='permission')f.site.members[0].role='cashier';if(change==='location')f.site.business.locations[0].active=false;assert.ok([401,403].includes((await f.handler(f.request(null,p.cookie))).status),change);assert.equal(f.calls(),0)}});
test('pair links expire after ten minutes and device sessions after eight hours using server time',async()=>{const f=kioskFixture(),p=await f.paired();f.setNow(f.now()+8*3600000);assert.equal((await f.handler(f.request(null,p.cookie))).status,401);const g=kioskFixture();await g.admin('configure',{enabled:true});const created=await (await g.admin('create',{locationId:'branch'})).json(),[id,token]=new URL(created.pairUrl).hash.slice(6).split('.');g.setNow(g.now()+600001);assert.equal((await g.handler(g.request({action:'pair',id,token}))).status,401)});
test('public catalog excludes appointments, inactive items, employee data and payment credentials',async()=>{const f=kioskFixture(),p=await f.paired();assert.deepEqual(p.view.catalog.map(x=>x.id),['product','service','out']);assert.equal(p.view.hasAppointments,true);const json=JSON.stringify(p.view);for(const secret of ['salary','private@example.invalid','encryptedSecret','acct_fixture','deviceHash','pairHash'])assert.ok(!json.includes(secret));assert.deepEqual(p.view.providers,['stripe','ath_movil'])});
test('server binds the checkout to the device business and location, ignoring forged prices and tenant fields',async()=>{const f=kioskFixture(),p=await f.paired();const response=await f.handler(f.request(draft(p.view,{siteId:'foreign',locationId:'foreign',amountTotal:1,items:[{id:'product',quantity:1,price:0}]}),p.cookie));assert.equal(response.status,200);const view=await response.json();assert.equal(view.sale.total,1115);assert.equal(view.sale.status,'pending');assert.equal(f.calls(),1);const state=await f.store.get(kioskDeviceKey(p.id));assert.equal(state.siteId,f.site.siteId);assert.equal(state.locationId,'branch');assert.equal(state.active.payload,null);assert.ok(!JSON.stringify(view).includes('buyer@example.invalid'))});
test('concurrent submissions and resumes run payment creation once and retain one active sale',async()=>{const f=kioskFixture(),p=await f.paired();const results=await Promise.all(Array.from({length:12},()=>f.handler(f.request(draft(p.view),p.cookie))));assert.equal(f.calls(),1);assert.ok(results.some(x=>x.status===200));const resumes=await Promise.all(Array.from({length:8},()=>f.handler(f.request({action:'resume',saleId:p.view.saleId},p.cookie))));assert.ok(resumes.every(x=>x.status===200));assert.equal(f.calls(),1);assert.equal((await f.handler(f.request({action:'reset',saleId:p.view.saleId},p.cookie))).status,409);assert.equal((await f.handler(f.request(draft(p.view,{items:[{id:'product',quantity:2}]}),p.cookie))).status,409)});
test('payment is confirmed only by stored server settlement and receipt; stale attempts cannot create the next order',async()=>{const f=kioskFixture(),p=await f.paired();await f.handler(f.request(draft(p.view,{paid:true,receiptId:'fake'}),p.cookie));let v=await (await f.handler(f.request(null,p.cookie))).json();assert.equal(v.sale.status,'pending');assert.equal(v.sale.receipt,null);await f.confirm();v=await (await f.handler(f.request(null,p.cookie))).json();assert.equal(v.sale.status,'paid');assert.equal(v.sale.receipt.id,'receipt-fixture');assert.equal(v.sale.queueNumber,'Q-fixture');const next=await (await f.handler(f.request({action:'reset',saleId:v.saleId},p.cookie))).json();assert.notEqual(next.saleId,v.saleId);assert.equal(next.sale,null);assert.equal((await f.handler(f.request(draft(p.view),p.cookie))).status,409);assert.equal(f.calls(),1)});
test('in-person orders are registered as due, never paid by a browser action',async()=>{const f=kioskFixture();f.setMode('in_person');const p=await f.paired();const result=await f.handler(f.request(draft(p.view,{paymentProvider:'in_person',paid:true}),p.cookie));assert.equal(result.status,200);const view=await result.json();assert.equal(view.sale.status,'due');assert.equal(view.sale.receipt,null);assert.equal(view.sale.canReset,true);assert.equal(view.sale.checkoutUrl,'')});
test('uncertain provider outcomes remain frozen through resume and cannot reset into another charge',async()=>{const f=kioskFixture(),p=await f.paired();f.setUncertain(true);assert.equal((await f.handler(f.request(draft(p.view),p.cookie))).status,409);assert.equal((await f.handler(f.request({action:'resume',saleId:p.view.saleId},p.cookie))).status,409);assert.equal((await f.handler(f.request({action:'reset',saleId:p.view.saleId},p.cookie))).status,409);assert.equal(f.calls(),1);const state=await f.store.get(kioskDeviceKey(p.id));assert.ok(state.active.payload);assert.match(state.active.attempt,/^[a-f0-9]{64}$/)});
test('invalid catalog, stock, customer, provider and quantities do not claim a sale or call payments',async()=>{const f=kioskFixture(),p=await f.paired();for(const extra of [{items:[{id:'appointment',quantity:1}]},{items:[{id:'product',quantity:3}]},{items:[{id:'product',quantity:1},{id:'product',quantity:1}]},{items:[{id:'product',quantity:1.5}]},{customer:{name:'X',email:'invalid'}},{paymentProvider:'nfc'},{items:[]}])assert.ok((await f.handler(f.request(draft(p.view,extra),p.cookie))).status>=400);assert.equal(f.calls(),0);assert.equal((await f.store.get(kioskDeviceKey(p.id))).active,null)});
test('CSRF, malformed requests and unsupported methods are rejected',async()=>{const f=kioskFixture();assert.equal((await f.handler(f.request({action:'admin',siteId:f.site.siteId},'','https://foreign.invalid'))).status,403);assert.equal((await f.handler(new Request(f.origin+'/.netlify/functions/client-kiosk',{method:'POST',headers:{Origin:f.origin},body:'{bad'}))).status,400);assert.equal((await f.handler(new Request(f.origin+'/.netlify/functions/client-kiosk',{method:'DELETE'}))).status,405)});
test('cancelled and refunded payments cannot offer the old checkout or silently begin another order',async()=>{const f=kioskFixture(),p=await f.paired();await f.handler(f.request(draft(p.view),p.cookie));const state=await f.store.get(kioskDeviceKey(p.id));for(const row of f.rows.values())if(row.data.kind==='order')row.data.paymentStatus='refunded';const sale=await kioskSaleView(f.store,state);assert.equal(sale.status,'review');assert.equal(sale.canResume,false);assert.equal(sale.canReset,false);assert.equal(sale.checkoutUrl,'')});

test('a receipt on an incomplete or disputed fulfillment cannot unlock the screen',async()=>{const f=kioskFixture(),p=await f.paired();await f.handler(f.request(draft(p.view),p.cookie));await f.confirm();for(const row of f.rows.values())if(row.data.kind==='order')row.data.inventoryNeedsReview=true;const view=await (await f.handler(f.request(null,p.cookie))).json();assert.notEqual(view.sale.status,'paid');assert.equal(view.sale.canReset,false);assert.equal(view.sale.receipt,null);assert.equal(view.sale.checkoutUrl,'')});
test('failure to commit the screen response recovers the original checkout without another provider call',async()=>{const f=kioskFixture(),p=await f.paired(),set=f.store.setJSON;let failCommit=true;f.store.setJSON=async(key,value,options)=>key===kioskDeviceKey(p.id)&&value.active?.response&&failCommit?{modified:false}:set(key,value,options);assert.equal((await f.handler(f.request(draft(p.view),p.cookie))).status,409);assert.equal(f.calls(),1);failCommit=false;const response=await f.handler(f.request({action:'resume',saleId:p.view.saleId},p.cookie));assert.equal(response.status,200);assert.equal((await response.json()).sale.status,'pending');assert.equal(f.calls(),1)});
test('a device cannot read a checkout whose transaction belongs to another branch',async()=>{const f=kioskFixture(),p=await f.paired();await f.handler(f.request(draft(p.view),p.cookie));for(const row of f.rows.values())if(row.data.kind==='order')row.data.locationId='other-branch';const view=await (await f.handler(f.request(null,p.cookie))).json();assert.equal(view.sale.status,'review');assert.equal(view.sale.transactionId,undefined);assert.equal(view.sale.canReset,false)});
test('active device registry is bounded and revocation frees a slot',async()=>{const f=kioskFixture();await f.admin('configure',{enabled:true});let first;for(let i=0;i<20;i++){const response=await f.admin('create',{locationId:'branch'});assert.equal(response.status,200);const body=await response.json();first??=body.id}assert.equal((await f.admin('create',{locationId:'branch'})).status,409);await f.admin('revoke',{id:first});assert.equal((await f.admin('create',{locationId:'branch'})).status,200);assert.equal((await f.store.get(kioskConfigKey(f.site.siteId))).devices.length,20)});

test('server caps new orders per device without throttling exact resumes and polling',async()=>{const f=kioskFixture();f.setMode('in_person');const p=await f.paired();let view=p.view;for(let i=0;i<20;i++){const response=await f.handler(f.request(draft(view,{items:[{id:'service',quantity:1}],paymentProvider:'in_person'}),p.cookie));assert.equal(response.status,200);view=await response.json();assert.equal((await f.handler(f.request({action:'resume',saleId:view.saleId},p.cookie))).status,200);view=await (await f.handler(f.request({action:'reset',saleId:view.saleId},p.cookie))).json()}assert.equal((await f.handler(f.request(draft(view,{items:[{id:'service',quantity:1}],paymentProvider:'in_person'}),p.cookie))).status,429);assert.equal(f.calls(),20);f.setNow(f.now()+60001);assert.equal((await f.handler(f.request(draft(view,{items:[{id:'service',quantity:1}],paymentProvider:'in_person'}),p.cookie))).status,200)});

test('touch keyboard is opt-in, boolean-only, owner-controlled and reaches paired screens without resetting sales',async()=>{
 const f=kioskFixture();let r=await f.admin('configure',{enabled:true,touchKeyboard:true,checkoutMode:'qr'});assert.equal(r.status,200);assert.equal((await r.json()).touchKeyboard,true);
 const p=await f.paired();assert.equal(p.view.presentation.touchKeyboard,true);const saleId=p.view.saleId;
 r=await f.admin('configure',{enabled:true,touchKeyboard:'true'});assert.equal(r.status,400);
 r=await f.admin('configure',{enabled:true,touchKeyboard:false});assert.equal(r.status,200);const current=await(await f.handler(f.request(null,p.cookie))).json();assert.equal(current.presentation.touchKeyboard,false);assert.equal(current.saleId,saleId);assert.equal((await f.admin('admin')).status,200);
 const config=await f.store.get(kioskConfigKey(f.site.siteId));assert.equal(config.checkoutMode,'qr');f.setRole('employee');assert.equal((await f.admin('configure',{enabled:true,touchKeyboard:true})).status,403);
 const fresh=kioskFixture(),paired=await fresh.paired();assert.equal(paired.view.presentation.touchKeyboard,false);
});

async function saveMethods(f,orderMethods){
 const {orderPayments}=await (await f.admin('admin')).json();
 return f.admin('configure',{enabled:true,orderMethods,settingsVersion:orderPayments.version});
}
test('order methods can coexist independently from online store and appointment settings',async()=>{
 for(const method of ['manual_ath','in_person','stripe','ath_movil']){
  const f=kioskFixture();
  if(method==='stripe'||method==='ath_movil')f.setMode('in_person');
  const methods=['in_person','manual_ath','stripe','ath_movil'];
  assert.equal((await saveMethods(f,methods)).status,200);
  const p=await f.paired();
  assert.deepEqual(p.view.providers,methods);
  assert.deepEqual(p.view.bookingProviders,['stripe','ath_movil']);
  const r=await f.handler(f.request(draft(p.view,{paymentProvider:method}),p.cookie));
  assert.equal(r.status,200);
  const {sale}=await r.json();
  assert.equal(sale.status,['in_person','manual_ath'].includes(method)?'due':'pending');
  assert.equal(sale.receipt,null);
 }
});
test('manual kiosk orders without gateways require opt-in and disabled providers and splits fail closed',async()=>{
 const f=kioskFixture();
 f.site.paymentRules.methods={};
 const p=await f.paired();
 assert.deepEqual(p.view.providers,[]);
 for(const methods of [[],['stripe'],['ath_movil'],['cash'],['in_person','in_person']])assert.equal((await saveMethods(f,methods)).status,400);
 const {orderPayments}=await (await f.admin('admin')).json();
 assert.equal((await saveMethods(f,['in_person'])).status,200);
 assert.equal((await f.admin('configure',{enabled:true,orderMethods:['manual_ath'],settingsVersion:orderPayments.version})).status,409);
 for(const extra of [{paymentProvider:'manual_ath'},{paymentProvider:'stripe'},{paymentProvider:'in_person',paymentMethod:'cash_ath'}])
  assert.equal((await f.handler(f.request(draft(p.view,extra),p.cookie))).status,409);
 assert.equal(f.calls(),0);
 const result=await f.handler(f.request(draft(p.view,{paymentProvider:'in_person'}),p.cookie));
 assert.equal((await result.json()).sale.status,'due');
});
test('only compatible split components reach the checkout',()=>{
 const f=kioskFixture(),state={locationId:'branch'};
 const payload=(extra,orderMethods)=>kioskCheckoutPayload(f.site,state,draft({},extra),{orderMethods});
 const split={splitMethod:'manual_ath',manualCents:500,stripeCents:615};
 assert.throws(()=>payload(split,['stripe','in_person']),{status:409});
 assert.equal(payload(split,['stripe','manual_ath']).splitMethod,'manual_ath');
 assert.equal(payload({...split,splitMethod:'cash'},['stripe','in_person']).splitMethod,'cash');
 assert.equal(payload({paymentProvider:'manual_ath'},['manual_ath']).paymentMethod,'manual_ath');
 assert.equal(payload({paymentProvider:'in_person',paymentMethod:'cash_ath',cashCents:500,athCents:615},['in_person','manual_ath']).athCents,615);
});

test('a kiosk coupon is checked before the sale freezes, and a refused one leaves the screen free',async()=>{
 const f=kioskFixture();const p=await f.paired(),ask=async input=>{const response=await f.handler(f.request(input,p.cookie));return {status:response.status,...await response.json()}};
 assert.equal((await ask({action:'coupons'})).available,false);await saveCoupon(f.store,f.site,{code:'KIOSCO',kind:'percent',value:50,maxUses:2,places:['kiosk']},{create:true,now:f.now()});await saveCoupon(f.store,f.site,{code:'GRATIS',kind:'percent',value:100,maxUses:2,places:['kiosk']},{create:true,now:f.now()});
 assert.deepEqual(await ask({action:'coupons'}),{status:200,ok:true,available:true});assert.equal((await ask({action:'coupon',code:'kiosco'})).coupon.value,50);
 assert.equal((await ask(draft(p.view,{couponCode:'KIOSCO',couponCents:400}))).status,400);assert.equal((await ask(draft(p.view,{couponCode:'GRATIS',couponCents:1000}))).status,400,'too low for a card');assert.equal(f.calls(),0);
 const sold=await ask(draft(p.view,{couponCode:'KIOSCO',couponCents:500}));assert.equal(sold.status,200);assert.deepEqual([sold.sale.total,sold.sale.discounts,sold.sale.couponCode],[558,500,'KIOSCO']);
 assert.equal((await listCoupons(f.store,f.site,f.now())).find(row=>row.code==='KIOSCO').pending,1);
});
test('the kiosk uses points only after the emailed code, and clears the rest with the sale',async()=>{
 const mail=[],f=kioskFixture(undefined,{pointsCode:(input,options)=>pointsStep(input,{...options,ready:()=>true,pause:0,deliver:async message=>{mail.push(message)}})}),p=await f.paired(),ask=async input=>{const response=await f.handler(f.request(input,p.cookie));return {status:response.status,...await response.json()}},email=draft(p.view).customer.email;
 assert.equal((await ask({action:'points',step:'ready'})).available,false);await savePointsRules(f.store,f.site,{enabled:true,perDollar:1,rewardPoints:100,rewardCents:500,expiryMonths:0},f.now()-1000);
 await earnPoints(f.site.siteId,{transactionId:'old',subtotal:10000,paidAt:new Date(f.now()).toISOString()},pointsCustomerId({email}),f.store);
 assert.equal((await ask({action:'points',step:'ready'})).available,true);const wanted={points:100,pointsCents:500};
 assert.equal((await ask(draft(p.view,wanted))).status,403,'an email typed on the screen proves nothing');assert.equal(f.calls(),0);
 assert.equal((await ask({action:'points',step:'send',email})).sent,true);const seen=await ask({action:'points',step:'check',email,code:mail[0].text.match(/\b\d{6}\b/)[0]});assert.equal(seen.balance,100);
 const sold=await ask(draft(p.view,{...wanted,pointsToken:seen.token}));assert.equal(sold.status,200,JSON.stringify(sold));assert.deepEqual([sold.sale.total,sold.sale.discounts,sold.sale.pointsUsed],[558,500,100]);assert.equal((await customerPoints(f.store,f.site,{email},f.now())).balance,0);
});
test('a kiosk cannot guess coupon codes without a pause',async()=>{const f=kioskFixture(),p=await f.paired();for(let i=0;i<10;i++)assert.equal((await f.handler(f.request({action:'coupon',code:'NOPE'+i},p.cookie))).status,400);assert.equal((await f.handler(f.request({action:'coupon',code:'NOPE'},p.cookie))).status,429);f.setNow(f.now()+60001);assert.equal((await f.handler(f.request({action:'coupon',code:'NOPE'},p.cookie))).status,400)});
