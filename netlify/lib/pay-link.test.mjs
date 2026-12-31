import test from 'node:test';
import assert from 'node:assert/strict';
import {createPosCheckoutHandler} from '../functions/client-pos-checkout.mjs';
import {createPayLinkHandler} from '../functions/pay-link.mjs';
import {kioskFixture} from '../../scripts/fixtures/kiosk-fixture.mjs';
import {cancelPendingCheckout} from './cancel-pending-checkout.mjs';
import {commerceKey} from './client-store.mjs';
import {displaySale} from './customer-display.mjs';
import {kioskCheckoutPayload,kioskSaleView} from './kiosk.mjs';
import {confirmPayLink,openPayLink,payLinkClosed,payLinkView} from './pay-link.mjs';
import {savePointsRules} from './points.mjs';

const origin='https://deploy-preview-181--webfactorypr.netlify.app',requestUrl=origin+'/.netlify/functions/pay-link',minute=60000;
const ana={name:'Ana',email:'ana@example.invalid',phone:'7875550100'},luis={name:'Luis',email:'luis@example.invalid',phone:''};
function memory(){const rows=new Map();let version=0;return {rows,async get(key){return structuredClone(rows.get(key)?.data??null)},async getWithMetadata(key){return structuredClone(rows.get(key)??null)},async delete(key){rows.delete(key)},async setJSON(key,data,options={}){const old=rows.get(key);if(options.onlyIfNew&&old||options.onlyIfMatch&&old?.etag!==options.onlyIfMatch)return {modified:false};rows.set(key,{data:structuredClone(data),etag:String(++version)});return {modified:true}}}}
const site={siteId:'shop',slug:'shop',business:{name:'Tienda',email:'privado@example.invalid'},taxConfig:{},paymentRules:{methods:{stripe:true},stripeConnectedAccountId:'acct_shop'}};
const sale=(extra={})=>({transactionId:'txn_pos_attempt-1',siteId:'shop',kind:'order',source:'pos_remote',createdBy:'caja@example.invalid',customer:{name:'',email:'',phone:''},items:[{id:'p',name:'Café',quantity:2,unitAmount:500}],subtotal:1000,discounts:0,tax:115,tip:0,amountTotal:1115,currency:'usd',paymentStatus:'pending',status:'payment_pending',stripeAccountId:'acct_shop',createdAt:new Date().toISOString(),...extra});
const params=()=>new URLSearchParams({mode:'payment','metadata[site_id]':'shop','line_items[0][quantity]':'1','line_items[0][price_data][unit_amount]':'1115'});
async function open(t,extra,now=Date.now()){
  const old=globalThis.Netlify;globalThis.Netlify={context:{deploy:{context:'deploy-preview'}},env:{get:name=>({STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_MODE:'test',WEBFACTORY_PAYMENTS_MODE:'test'})[name]||''}};t.after(()=>{globalThis.Netlify=old});
  const store=memory(),row=await openPayLink(site,sale(extra),params(),{requestUrl,store,now}),created=[],reserved=[];
  const client={checkout:{sessions:{create:async(input,options)=>{created.push({input,options});return {id:'cs_test_'+created.length,url:'https://checkout.stripe.com/c/pay/cs_test_'+created.length,expires_at:Number(input.expires_at)}}}}};
  const token=new URL(row.checkoutUrl).hash.slice(1),base={store,readSite:async()=>site,client,capability:async()=>'active',reserve:async(...args)=>{reserved.push(args)},requestUrl,now};
  return {store,row,token,created,reserved,now,pay:(input,options={})=>confirmPayLink(token,input,{...base,...options}),view:(options={})=>payLinkView(token,{store,readSite:async()=>site,now,...options}),saved:(group='transactions')=>store.get(commerceKey('shop',group,row.transactionId))};
}

test('the code on the screen opens a WebFactory page and holds nothing until the buyer confirms',async t=>{
  const f=await open(t),url=new URL(f.row.checkoutUrl);
  assert.equal(url.origin,origin);assert.equal(url.pathname,'/pagar');assert.equal(url.search,'');assert.match(f.token,/^[A-Za-z0-9_-]{32}$/);
  assert.equal(f.created.length,0);assert.equal(f.reserved.length,0);assert.equal(await f.saved('orders'),null,'An unconfirmed code is not an order');
  await savePointsRules(f.store,site,{enabled:true,perDollar:1,rewardPoints:100,rewardCents:500});
  const view=await f.view();assert.equal(view.status,'open');assert.equal(view.total,1115);assert.equal(view.tax,115);assert.equal(view.points,10);assert.equal(view.account,null);
  assert(!JSON.stringify(view).includes('privado@'),'The owner contact stays private');
  assert.equal((await openPayLink(site,sale(),params(),{requestUrl,store:f.store})).checkoutUrl,f.row.checkoutUrl,'A repeated attempt keeps its code');
  await assert.rejects(openPayLink(site,sale({amountTotal:900}),params(),{requestUrl,store:f.store}),{status:409});
});
test('a signed-in person pays with the data of their account, whatever the page sends',async t=>{
  const f=await open(t);
  await assert.rejects(f.pay({useAccount:true}),{status:401});
  const result=await f.pay({useAccount:true,customer:luis,amount:1,amountTotal:1},{account:ana});
  assert.equal(result.url,'https://checkout.stripe.com/c/pay/cs_test_1');
  const {input,options}=f.created[0];
  assert.equal(input.customer_email,ana.email);assert.equal(input.line_items[0].price_data.unit_amount,'1115');assert.equal(options.stripeAccount,'acct_shop');
  const back=new URL(input.success_url);assert.equal(back.origin+back.pathname,origin+'/pagar');assert.equal(back.hash.slice(1),f.token);assert(!back.search.includes(f.token));
  for(const group of ['transactions','orders'])assert.deepEqual((await f.saved(group)).customer,ana);
  assert.equal((await f.saved()).checkoutUrl,f.row.checkoutUrl,'The public screen never receives the card page');
  assert.equal(f.reserved.length,1);
});
test('a second person cannot take over; the first one can come back',async t=>{
  const f=await open(t);await f.pay({customer:ana});
  await assert.rejects(f.pay({customer:luis}),{status:409});await assert.rejects(f.pay({useAccount:true},{account:luis}),{status:409});
  assert.equal((await f.pay({customer:{...ana,email:'ANA@example.invalid'}})).url,'https://checkout.stripe.com/c/pay/cs_test_1');assert.equal(f.created.length,1);
  const other=await f.view({account:luis});assert.equal(other.status,'paying');assert.equal(other.mine,false);assert(!JSON.stringify(other).includes('ana@'),'Nobody else learns who is paying');
  assert.equal((await f.view({account:ana})).mine,true);
});
test('two people confirming at the same moment create one card page',async t=>{
  const f=await open(t),results=await Promise.allSettled([f.pay({customer:ana}),f.pay({customer:luis})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(f.created.length,1);
});
test('guests need a name and a valid email',async t=>{
  const f=await open(t);
  for(const customer of [undefined,{},{name:'Ana'},{name:'Ana',email:'nada'},{email:ana.email}])await assert.rejects(f.pay({customer}),{status:400});
  assert.equal(f.created.length,0);assert.equal((await f.saved()).status,'awaiting_buyer');
});
test('an old, unknown or cancelled code never charges',async t=>{
  const f=await open(t),later=f.now+21*minute;
  await assert.rejects(payLinkView('x'.repeat(32),{store:f.store,readSite:async()=>site}),{status:404});await assert.rejects(payLinkView('../orders',{store:f.store}),{status:404});
  assert.equal((await f.view({now:later})).status,'closed');await assert.rejects(f.pay({customer:ana},{now:later}),{status:410});
  assert.equal(payLinkClosed(await f.saved(),later),true);assert.equal(payLinkClosed(await f.saved(),f.now),false);
  await assert.rejects(f.view({now:f.now+25*3600000}),{status:404});
  const row=await cancelPendingCheckout(site,f.row.transactionId,{store:f.store,requestUrl,authorize:async()=>{},client:{checkout:{sessions:{retrieve(){throw Error('Nothing to ask Stripe')}}}},release:async()=>{throw Error('Nothing was held')}});
  assert.equal(row.paymentStatus,'cancelled');assert.equal((await f.view()).status,'closed');await assert.rejects(f.pay({customer:ana}),{status:410});assert.equal(f.created.length,0);
});
test('without stock the sale goes back to waiting and no card page exists',async t=>{
  const f=await open(t);
  await assert.rejects(f.pay({customer:ana},{reserve:async()=>{throw Object.assign(Error('No stock'),{status:409})}}),{status:409});
  assert.equal((await f.saved()).status,'awaiting_buyer');assert.equal((await f.saved()).customer.email,'');assert.equal(f.created.length,0);
  await f.pay({customer:luis});assert.equal((await f.saved()).customer.email,luis.email);
});
test('a lost answer from Stripe repeats the same request for the same person',async t=>{
  const f=await open(t),seen=[];
  const client={checkout:{sessions:{create:async(input,options)=>{seen.push({input,options});if(seen.length===1)throw Error('lost response');return {id:'cs_a',url:'https://checkout.stripe.com/c/pay/cs_a',expires_at:Number(input.expires_at)}}}}};
  await assert.rejects(f.pay({customer:ana},{client}));await assert.rejects(f.pay({customer:luis},{client}),{status:409});
  assert.equal((await f.pay({customer:ana},{client,now:f.now+minute})).url,'https://checkout.stripe.com/c/pay/cs_a');assert.deepEqual(seen[0],seen[1]);
});
test('a business that changed its card account cannot receive an old sale',async t=>{
  const f=await open(t);
  await assert.rejects(f.pay({customer:ana},{readSite:async()=>({...site,paymentRules:{...site.paymentRules,stripeConnectedAccountId:'acct_other'}})}),{status:409});
  await assert.rejects(f.pay({customer:ana},{capability:async()=>'pending'}),{status:409});assert.equal(f.created.length,0);
});
test('a split sale charges only its card part and says what is left',async t=>{
  const f=await open(t,{splitMethod:'cash',manualCents:115,stripeCents:1000}),view=await f.view();
  assert.equal(view.charge,1000);assert.deepEqual(view.rest,{method:'cash',cents:115});
  await f.pay({customer:ana});await f.store.setJSON(commerceKey('shop','orders',f.row.transactionId),{...await f.saved(),paymentStatus:'partial'});assert.equal((await f.view()).status,'partial');
});
test('once paid the page shows the receipt without the buyer data',async t=>{
  const f=await open(t);await f.pay({customer:ana});
  await f.store.setJSON(commerceKey('shop','orders',f.row.transactionId),{...await f.saved(),paymentStatus:'paid',status:'confirmed',receiptId:'r1'});
  const view=await f.view({account:ana,receipt:async()=>({status:'ready',timeZone:'America/Puerto_Rico',receipt:{receiptId:'r1',total:1115}})});
  assert.equal(view.status,'paid');assert.equal(view.receipt.receiptId,'r1');await assert.rejects(f.pay({customer:ana}),{status:409});
});
test('the screen of the register shows the code, then only that someone is paying',async t=>{
  const f=await open(t),state={siteId:'shop',attemptId:'attempt-1',email:'caja@example.invalid'};
  let shown=await displaySale(f.store,state);assert.equal(shown.checkout.url,f.row.checkoutUrl);assert.equal(shown.buyerPaying,false);
  await f.pay({customer:ana});shown=await displaySale(f.store,state);
  assert.equal(shown.checkout,null);assert.equal(shown.buyerPaying,true);assert.deepEqual(shown.totals.customer,{name:'',email:'',phone:''},'Names never reach the public screen');
});
test('the register sells without asking for data, and still checks what it is given',async t=>{
  const f=await open(t),shop={...site,catalog:[{id:'p',type:'product',name:'Café',price:5,active:true}],members:[{email:'caja@example.invalid',role:'owner'}]};
  const old=globalThis.fetch;globalThis.fetch=async()=>Response.json({id:'acct_shop',charges_enabled:true,payouts_enabled:true,details_submitted:true,capabilities:{card_payments:'active',transfers:'active'}});t.after(()=>{globalThis.fetch=old});
  const handler=createPosCheckoutHandler({getStore:()=>f.store,authorize:async()=>({site:shop,user:{id:'u',email:'caja@example.invalid'},membership:{role:'owner'}})});
  const call=async(customer,id)=>{const r=await handler(new Request(origin+'/.netlify/functions/client-pos-checkout',{method:'POST',headers:{Origin:origin},body:JSON.stringify({siteId:'shop',items:[{id:'p',quantity:1}],customer,saleAttemptId:id})}));return {status:r.status,...await r.json()}};
  assert.equal((await call({name:'Ana',email:''},'attempt-half')).status,400);
  const made=await call({name:'',email:'',phone:''},'attempt-free');assert.equal(made.status,200,made.message);assert.match(made.checkoutUrl,/\/pagar#[A-Za-z0-9_-]{32}$/);
  assert.equal((await call({name:'',email:'',phone:''},'attempt-free')).checkoutUrl,made.checkoutUrl);
});
test('the kiosk skips the form only for its QR card payments; an expired code frees the screen',async t=>{
  const f=kioskFixture(),state={siteId:f.site.siteId,locationId:'branch',saleId:'s1'},input={items:[{id:'product',quantity:1}],customer:{},paymentProvider:'stripe'};
  const configuration={enabled:true,checkoutMode:'qr'};
  assert.equal(kioskCheckoutPayload(f.site,state,input,configuration).customer.email,'');
  assert.throws(()=>kioskCheckoutPayload(f.site,state,input,{...configuration,checkoutMode:'screen'}),{status:400});
  assert.throws(()=>kioskCheckoutPayload(f.site,state,{...input,paymentProvider:'ath_movil'},configuration),{status:400});
  const g=await open(t,{channel:'kiosk',source:undefined,locationId:'branch'}),active={siteId:'shop',locationId:'branch',saleId:'s1',active:{checkoutMode:'qr',attempt:'a'.repeat(64),payload:'{}',response:{transactionId:g.row.transactionId,checkoutUrl:g.row.checkoutUrl}}};
  let shown=await kioskSaleView(g.store,active);assert.equal(shown.status,'pending');assert.equal(shown.checkoutUrl,g.row.checkoutUrl);assert.equal(shown.canReset,false);
  await g.pay({customer:ana});shown=await kioskSaleView(g.store,active);assert.equal(shown.buyerPaying,true);assert.equal(shown.canReset,false);
  await g.store.setJSON(commerceKey('shop','transactions',g.row.transactionId),{...g.row,payLinkExpiresAt:new Date(Date.now()-1000).toISOString()});
  shown=await kioskSaleView(g.store,active);assert.equal(shown.status,'cancelled');assert.equal(shown.canReset,true);assert.equal(shown.checkoutUrl,'');
});
test('the page endpoint takes no code in the address and treats an unfinished account as a guest',async()=>{
  const seen=[],handler=createPayLinkHandler({user:async()=>{throw Object.assign(Error('no session'),{status:401})},view:async(token,options)=>{seen.push([token,options.account]);return {status:'open'}},confirm:async(token,input,options)=>{seen.push(options.account);return {url:'https://checkout.stripe.com/c/pay/x'}}});
  const call=(init,path='')=>handler(new Request(requestUrl+path,{method:'POST',headers:{Origin:origin},...init}));
  assert.equal((await handler(new Request(requestUrl+'?token=abc'))).status,405);assert.equal((await call({headers:{Origin:'https://evil.invalid'},body:'{}'})).status,403);
  assert.equal((await call({body:'[bad'})).status,400);assert.equal((await call({body:'"'+'x'.repeat(5000)+'"'})).status,413);
  const answer=await call({body:JSON.stringify({token:'t'})});assert.equal(answer.status,200);assert.match(answer.headers.get('cache-control'),/no-store/);assert.deepEqual(seen,[['t',null]]);
  await call({body:JSON.stringify({token:'t',action:'pay'})});assert.equal(seen[1],null);
});
