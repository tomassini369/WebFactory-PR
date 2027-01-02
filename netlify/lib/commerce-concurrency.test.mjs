import posCheckout from '../functions/client-pos-checkout.mjs';
import commerceAdmin from '../functions/client-commerce-admin.mjs';
import Stripe from 'stripe';
import terminalSale from '../functions/client-terminal-payment-intent.mjs';
import verifyReservation from '../functions/client-stock-reservations.mjs';
import idempotentSale from "../functions/client-pos-sale-idempotent.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";
import { clientSiteStore, clientCommerceStore, commerceKey, getClientSite } from "./client-store.mjs";
import sale from "../functions/client-pos-sale.mjs";
import webhook from "../functions/stripe-connect-webhook.mjs";

function fixture(t, inventory = 1) {
  globalThis.netlifyBlobsContext = Buffer.from(JSON.stringify({ siteID: "test", token: "test", deployID: "test" })).toString("base64");
  globalThis.Netlify = { env: { get: name => name === "STRIPE_CONNECT_WEBHOOK_SECRET" ? "test-signing-secret" : "" } };
  globalThis.netlifyIdentityContext = { user: { email: "owner@example.invalid", sub: "owner", app_metadata: {} } };
  t.after(() => { delete globalThis.Netlify; delete globalThis.netlifyIdentityContext; delete globalThis.netlifyBlobsContext });
  const rows = new Map(); let revision = 0;
  const proto = Object.getPrototypeOf(getStore("test"));
  t.mock.method(proto, "get", async function(key) { return structuredClone(rows.get(`${this.name}/${key}`)?.data || null) });
  t.mock.method(proto, "getWithMetadata", async function(key) { return structuredClone(rows.get(`${this.name}/${key}`) || null) });
  t.mock.method(proto, "setJSON", async function(key, value, options = {}) {
    const full = `${this.name}/${key}`, previous = rows.get(full);
    if ((options.onlyIfNew && previous) || (options.onlyIfMatch && previous?.etag !== options.onlyIfMatch)) return { modified: false };
    rows.set(full, { data: structuredClone(value), etag: String(++revision) }); return { modified: true };
  });
  t.mock.method(proto,'list',function({prefix='',paginate=false}={}){const page={blobs:[...rows.keys()].filter(key=>key.startsWith(`${this.name}/${prefix}`)).map(key=>({key:key.slice(this.name.length+1)}))};return paginate?(async function*(){yield page})():Promise.resolve(page)});
  t.mock.method(proto, "delete", async function(key) { rows.delete(`${this.name}/${key}`) });
  const site = { siteId: "shop", slug: "shop", business: {}, members: [{ email: "owner@example.invalid", role: "owner" }], catalog: [{ id: "last-item", name: "Product", type: "product", price: 1, active: true, inventory, trackInventory: true }], settings: {}, paymentRules: {}, taxConfig: {} };
  return { rows, site, prepare: () => clientSiteStore().setJSON(`sites/${site.siteId}.json`, site) };
}

function saleRequest(items = [{ id: "last-item", quantity: 1 }]) {
  return new Request("https://webfactorypr.com/.netlify/functions/client-pos-sale", { method: "POST", headers: { Origin: "https://webfactorypr.com", "Content-Type": "application/json" }, body: JSON.stringify({ siteId: "shop", items, paymentMethod: "cash" }) });
}

test("two simultaneous POS sales cannot both sell the last unit", async t => {
  const f = fixture(t); await f.prepare();
  const results = await Promise.all([sale(saleRequest()), sale(saleRequest())]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  assert.equal((await getClientSite("shop")).catalog[0].inventory, 0);
  assert.equal([...f.rows.keys()].filter(key => key.includes("/v3/receipts/")).length, 1);
  assert.equal((await sale(saleRequest())).status, 409);
});

test("malformed quantities and duplicate item rows cannot bypass stock validation", async t => {
  const f = fixture(t, 5); await f.prepare();
  for (const items of [[{ id: "last-item", quantity: "bad" }], [{ id: "last-item", quantity: -1 }], [{ id: "last-item", quantity: 3 }, { id: "last-item", quantity: 3 }]]) {
    assert.equal((await sale(saleRequest(items))).status, 400);
  }
  assert.equal((await getClientSite("shop")).catalog[0].inventory, 5);
});

function webhookRequest(eventId) {
  const created = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({ id: eventId, type: "checkout.session.completed", account: "acct_shop", created, data: { object: { payment_status: "paid", currency: "usd", amount_total: 100, payment_intent: "pi_shop", metadata: { flow: "webfactory_client_commerce", site_id: "shop", transaction_id: "txn_shop" } } } });
  const signature = crypto.createHmac("sha256", "test-signing-secret").update(`${created}.${body}`).digest("hex");
  return new Request("https://webfactorypr.com/.netlify/functions/stripe-connect-webhook", { method: "POST", headers: { "stripe-signature": `t=${created},v1=${signature}` }, body });
}

test("concurrent webhook delivery conflicts are retryable and repeated payment events do not decrement stock twice", async t => {
  const f = fixture(t, 5); await f.prepare();
  await clientCommerceStore().setJSON(commerceKey("shop", "transactions", "txn_shop"), { transactionId: "txn_shop", siteId: "shop", kind: "order", stripeAccountId: "acct_shop", amountTotal: 100, paymentStatus: "pending", items: [{ id: "last-item", name: "Product", quantity: 1, unitAmount: 100 }], customer: {}, createdAt: new Date().toISOString() });
  const results = await Promise.all([webhook(webhookRequest("evt_shop")), webhook(webhookRequest("evt_shop"))]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  assert.equal((await webhook(webhookRequest("evt_shop"))).status, 200);
  assert.equal((await webhook(webhookRequest("evt_another"))).status, 200);
  assert.equal((await getClientSite("shop")).catalog[0].inventory, 4);
  assert.equal([...f.rows.keys()].filter(key => key.includes("/v3/receipts/")).length, 1);
});

test("a simultaneous or repeated POS attempt cannot create a second sale", async t => {
  const f = fixture(t, 5); await f.prepare();
  const request = () => new Request("https://webfactorypr.com/.netlify/functions/client-pos-sale-idempotent", { method: "POST", headers: { Origin: "https://webfactorypr.com", "Content-Type": "application/json" }, body: JSON.stringify({ siteId: "shop", saleAttemptId: "attempt-12345678", items: [{ id: "last-item", quantity: 1 }], paymentMethod: "cash" }) });
  const results = await Promise.all([idempotentSale(request()), idempotentSale(request())]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  assert.equal((await idempotentSale(request())).status, 200);
  assert.equal((await getClientSite("shop")).catalog[0].inventory, 4);
  assert.equal([...f.rows.keys()].filter(key => key.includes("/v3/receipts/")).length, 1);
});

test('a stock movement failure after the catalog write is recovered without a second stock decrement',async t=>{
  const f=fixture(t,5);await f.prepare();await clientCommerceStore().setJSON(commerceKey('shop','transactions','txn_shop'),{transactionId:'txn_shop',siteId:'shop',kind:'order',stripeAccountId:'acct_shop',amountTotal:100,paymentStatus:'pending',items:[{id:'last-item',quantity:1,unitAmount:100}],customer:{},createdAt:new Date().toISOString()});
  const proto=Object.getPrototypeOf(clientCommerceStore()),base=proto.setJSON;let fail=true;t.mock.method(proto,'setJSON',async function(key,value,options){if(key.includes('/v3/inventory-movements/')&&fail){fail=false;throw new Error('movement write failed')};return base.call(this,key,value,options)});
  assert.equal((await webhook(webhookRequest('evt_partial'))).status,500);assert.equal((await getClientSite('shop')).catalog[0].inventory,4);assert.equal((await webhook(webhookRequest('evt_partial'))).status,200);assert.equal((await getClientSite('shop')).catalog[0].inventory,4);assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/inventory-movements/')).length,1);
});
test('an artifact failure after customer totals retries without counting the payment twice',async t=>{
  const f=fixture(t,5);await f.prepare();await clientCommerceStore().setJSON(commerceKey('shop','transactions','txn_shop'),{transactionId:'txn_shop',siteId:'shop',kind:'order',stripeAccountId:'acct_shop',amountTotal:100,paymentStatus:'pending',items:[{id:'last-item',quantity:1,unitAmount:100}],customer:{email:'fixture@example.com'},createdAt:new Date().toISOString()});
  const proto=Object.getPrototypeOf(clientCommerceStore()),base=proto.setJSON;let fail=true;t.mock.method(proto,'setJSON',async function(key,value,options){if(key.includes('/v3/receipts/')&&fail){fail=false;throw new Error('receipt write failed')};return base.call(this,key,value,options)});
  assert.equal((await webhook(webhookRequest('evt_customer_partial'))).status,500);assert.equal((await webhook(webhookRequest('evt_customer_partial'))).status,200);const customers=[...f.rows.entries()].filter(([key])=>key.includes('/v3/customers/'));assert.equal(customers.length,1);assert.equal(customers[0][1].data.totalSpent,100);assert.equal(customers[0][1].data.orderCount,1);assert.equal((await getClientSite('shop')).catalog[0].inventory,4);
});
test('a paid legacy transaction with unknown stock effects requires review instead of guessing a decrement',async t=>{const f=fixture(t,5);await f.prepare();await clientCommerceStore().setJSON(commerceKey('shop','transactions','txn_shop'),{transactionId:'txn_shop',siteId:'shop',kind:'order',stripeAccountId:'acct_shop',amountTotal:100,paymentStatus:'paid',items:[{id:'last-item',quantity:1,unitAmount:100}],customer:{}});assert.equal((await webhook(webhookRequest('evt_legacy'))).status,409);assert.equal((await getClientSite('shop')).catalog[0].inventory,5);assert.equal((await clientCommerceStore().get(commerceKey('shop','orders','txn_shop'))).inventoryNeedsReview,true);});
test('stale business edits cannot overwrite a stock operation or erase its markers',async t=>{const f=fixture(t,5);await f.prepare();const original=await getClientSite('shop');await sale(saleRequest());const {saveClientSite,patchClientSite}=await import('./client-store.mjs');await assert.rejects(saveClientSite({...original,revision:Number(original.revision||0)+1,business:{name:'stale'}}),{status:409});await assert.rejects(patchClientSite('shop',{catalog:original.catalog},{expectedRevision:original.revision}),{status:409});const current=await getClientSite('shop');const copy={...current,revision:current.revision+1,business:{name:'new'}};delete copy.stockOperations;await saveClientSite(copy);const updated=await getClientSite('shop');assert.equal(updated.catalog[0].inventory,4);assert.equal(Object.keys(updated.stockOperations).length,1);});


test('a coupon sale saves its discount before tax and spends one use; the last use cannot be sold twice',async t=>{
  const f=fixture(t,5);await f.prepare();
  const {saveCoupon,listCoupons}=await import('./coupons.mjs'),shop=await getClientSite('shop');
  await saveCoupon(clientCommerceStore(),shop,{code:'MITAD',kind:'percent',value:50,maxUses:1},{create:true});
  const request=(attempt,extra={})=>new Request('https://webfactorypr.com/.netlify/functions/client-pos-sale-idempotent',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',saleAttemptId:attempt,items:[{id:'last-item',quantity:2}],paymentMethod:'cash',couponCode:'mitad',couponCents:100,...extra})});
  assert.equal((await idempotentSale(request('attempt-coupon-0',{couponCents:150}))).status,400);assert.equal((await getClientSite('shop')).catalog[0].inventory,5);
  const sold=await (await idempotentSale(request('attempt-coupon-1'))).json();
  assert.deepEqual([sold.record.couponCode,sold.record.subtotal,sold.record.discounts],['MITAD',200,100]);assert.equal(sold.record.amountTotal,100+(shop.taxConfig?.pricesIncludeTax?0:sold.record.tax));
  assert.equal((await idempotentSale(request('attempt-coupon-1'))).status,200);assert.equal((await idempotentSale(request('attempt-coupon-1',{couponCode:''}))).status,409);
  assert.equal((await idempotentSale(request('attempt-coupon-2'))).status,400);assert.equal((await getClientSite('shop')).catalog[0].inventory,3);
  const [row]=await listCoupons(clientCommerceStore(),shop);assert.deepEqual([row.used,row.pending,row.discountCents],[1,0,100]);
});
test('changed POS tips cannot reuse a completed attempt and invalid cents never change stock',async t=>{
  const f=fixture(t,5);await f.prepare();
  const request=tipCents=>new Request('https://webfactorypr.com/.netlify/functions/client-pos-sale-idempotent',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',saleAttemptId:'attempt-money-12345',items:[{id:'last-item',quantity:1}],tipCents})});
  assert.equal((await idempotentSale(request(0))).status,200);
  assert.equal((await idempotentSale(request(100))).status,409);
  const invalid=new Request('https://webfactorypr.com/.netlify/functions/client-pos-sale',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',items:[{id:'last-item',quantity:1}],discountCents:'invalid'})});
  assert.equal((await sale(invalid)).status,400);
  assert.equal((await getClientSite('shop')).catalog[0].inventory,4);
});

function expirationRequest(eventId,sessionId='cs_shop',status='expired'){
  const created=Math.floor(Date.now()/1000),body=JSON.stringify({id:eventId,type:'checkout.session.expired',account:'acct_shop',created,data:{object:{id:sessionId,status,payment_status:'unpaid',amount_total:100,metadata:{flow:'webfactory_client_commerce',site_id:'shop',transaction_id:'txn_shop'}}}}),signature=crypto.createHmac('sha256','test-signing-secret').update(`${created}.${body}`).digest('hex');
  return new Request('https://webfactorypr.com/.netlify/functions/stripe-connect-webhook',{method:'POST',headers:{'stripe-signature':`t=${created},v1=${signature}`},body});
}
async function prepareReservation(f){await f.prepare();await clientCommerceStore().setJSON(commerceKey('shop','transactions','txn_shop'),{transactionId:'txn_shop',siteId:'shop',kind:'order',stripeAccountId:'acct_shop',stripeSessionId:'cs_shop',inventoryProtocol:1,inventoryReservationRequired:true,paymentStatus:'pending',amountTotal:100,items:[{id:'last-item',quantity:1,unitAmount:100}],customer:{}});const {reserveInventory}=await import('./inventory-reservations.mjs');await reserveInventory('shop','txn_shop',[{id:'last-item',quantity:1}]);}
test('only matching signed Stripe expirations release pending stock; delivery replay is harmless',async t=>{
 const f=fixture(t,1);await prepareReservation(f);
 assert.equal((await sale(saleRequest())).status,409);
 assert.equal((await webhook(expirationRequest('evt_wrong','cs_other'))).status,500);
 assert.equal((await sale(saleRequest())).status,409);
 assert.equal((await webhook(expirationRequest('evt_expired'))).status,200);
 assert.equal((await webhook(expirationRequest('evt_expired'))).status,200);
 assert.equal((await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'))).paymentStatus,'expired');
 assert.equal((await sale(saleRequest())).status,200);
});
test('paid webhook consumes a reservation; a later expiration never replenishes its sold units',async t=>{
 const f=fixture(t,1);await prepareReservation(f);assert.equal((await webhook(webhookRequest('evt_reserved_paid'))).status,200);assert.equal((await getClientSite('shop')).catalog[0].inventory,0);
 assert.equal((await webhook(expirationRequest('evt_late_expired'))).status,200);assert.equal((await getClientSite('shop')).catalog[0].inventory,0);assert.equal((await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'))).paymentStatus,'paid');
});
test('configuration edits preserve reservations and cannot remove or disable a reserved product',async t=>{
 const f=fixture(t,2);await prepareReservation(f);const {patchClientSite}=await import('./client-store.mjs');
 await assert.rejects(patchClientSite('shop',{catalog:[]}),{status:409});const site=await getClientSite('shop');
 await assert.rejects(patchClientSite('shop',{catalog:site.catalog.map(item=>({...item,trackInventory:false}))}),{status:409});
 await patchClientSite('shop',{business:{name:'Updated'}});assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'held');
});

function terminalEventRequest(eventId,type='payment_intent.succeeded',intentId='pi_terminal_shop'){
 const created=Math.floor(Date.now()/1000),body=JSON.stringify({id:eventId,type,account:'acct_shop',created,data:{object:{id:intentId,status:type==='payment_intent.canceled'?'canceled':'succeeded',amount:100,amount_received:type==='payment_intent.canceled'?0:100,currency:'usd',metadata:{flow:'webfactory_terminal',site_id:'shop',transaction_id:'txn_shop'}}}}),signature=crypto.createHmac('sha256','test-signing-secret').update(`${created}.${body}`).digest('hex');
 return new Request('https://webfactorypr.com/.netlify/functions/stripe-connect-webhook',{method:'POST',headers:{'stripe-signature':`t=${created},v1=${signature}`},body});
}
async function prepareTerminalReservation(f){await f.prepare();await clientCommerceStore().setJSON(commerceKey('shop','transactions','txn_shop'),{transactionId:'txn_shop',siteId:'shop',kind:'order',source:'tap_to_pay',stripeAccountId:'acct_shop',stripePaymentIntentId:'pi_terminal_shop',inventoryProtocol:1,inventoryReservationRequired:true,paymentStatus:'pending',amountTotal:100,items:[{id:'last-item',quantity:1,unitAmount:100}],customer:{}});const {reserveInventory}=await import('./inventory-reservations.mjs');await reserveInventory('shop','txn_shop',[{id:'last-item',quantity:1}],undefined,'stripe_terminal');}
test('Terminal cancellation releases stock only for a matching signed canceled intent',async t=>{
 const f=fixture(t,1);await prepareTerminalReservation(f);assert.equal((await sale(saleRequest())).status,409);
 assert.equal((await webhook(terminalEventRequest('evt_cancel_wrong','payment_intent.canceled','pi_other'))).status,500);assert.equal((await sale(saleRequest())).status,409);
 assert.equal((await webhook(terminalEventRequest('evt_terminal_cancel','payment_intent.canceled'))).status,200);assert.equal((await webhook(terminalEventRequest('evt_terminal_cancel','payment_intent.canceled'))).status,200);
 assert.equal((await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'))).paymentStatus,'cancelled');assert.equal((await sale(saleRequest())).status,200);
});
test('Terminal payment consumes its reservation once and later cancellation never restores sold stock',async t=>{
 const f=fixture(t,1);await prepareTerminalReservation(f);assert.equal((await webhook(terminalEventRequest('evt_terminal_paid'))).status,200);assert.equal((await webhook(terminalEventRequest('evt_terminal_paid_again'))).status,200);assert.equal((await getClientSite('shop')).catalog[0].inventory,0);
 assert.equal((await webhook(terminalEventRequest('evt_terminal_cancel_after_paid','payment_intent.canceled'))).status,200);assert.equal((await getClientSite('shop')).catalog[0].inventory,0);assert.equal((await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'))).paymentStatus,'paid');
});

test('Terminal API reserves before returning a secret and reconciliation reads only confirmed canceled intents',async t=>{
 const f=fixture(t,1);f.site.paymentRules={methods:{stripe:true},stripeConnectedAccountId:'acct_shop'};await f.prepare();globalThis.Netlify.env.get=name=>name==='STRIPE_SECRET_KEY'?'sk_test_fixture':name==='STRIPE_CONNECT_WEBHOOK_SECRET'?'test-signing-secret':'';
 let creates=0,status='requires_payment_method',metadata,amount;
 t.mock.method(Stripe.resources.PaymentIntents.prototype,'create',async params=>{creates++;metadata=params.metadata;amount=params.amount;assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'held');return {id:'pi_api_terminal',client_secret:'unit-client-secret',amount,currency:'usd',status,metadata};});
 t.mock.method(Stripe.resources.PaymentIntents.prototype,'retrieve',async()=>({id:'pi_api_terminal',amount,amount_received:0,currency:'usd',status,metadata,client_secret:'unit-client-secret'}));
 const request=()=>new Request('https://webfactorypr.com/.netlify/functions/client-terminal-payment-intent',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',saleAttemptId:'terminal-api-12345',items:[{id:'last-item',quantity:1}]})});
 const result=await terminalSale(request());assert.equal(result.status,200);const body=await result.json();assert.equal(body.clientSecret,'unit-client-secret');assert.equal((await terminalSale(request())).status,200);assert.equal(creates,1);
 assert.equal([...f.rows.values()].some(row=>JSON.stringify(row.data).includes('unit-client-secret')),false);assert.equal((await sale(saleRequest())).status,409);
 const check=()=>new Request('https://webfactorypr.com/.netlify/functions/client-stock-reservations',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',transactionId:body.transactionId})});
 assert.equal((await (await verifyReservation(check())).json()).released,false);assert.equal((await sale(saleRequest())).status,409);
 status='canceled';assert.equal((await (await verifyReservation(check())).json()).released,true);assert.equal((await sale(saleRequest())).status,200);
});

test('QR and Terminal charge the coupon total, hold one use on retries and give it back when cancelled',async t=>{
 const f=fixture(t,9);f.site.paymentRules={methods:{stripe:true},stripeConnectedAccountId:'acct_shop'};await f.prepare();globalThis.Netlify.env.get=name=>name==='STRIPE_SECRET_KEY'?'sk_test_fixture':'';
 const {saveCoupon,listCoupons}=await import('./coupons.mjs');
 const store=clientCommerceStore(),shop=await getClientSite('shop'),row=async()=>(await listCoupons(store,shop))[0];await saveCoupon(store,shop,{code:'MITAD',kind:'percent',value:50,maxUses:1},{create:true});
 const charged=[];let last;t.mock.method(globalThis,'fetch',async()=>Response.json({id:'acct_shop',charges_enabled:true,capabilities:{card_payments:'active',transfers:'active'}}));
 t.mock.method(Stripe.resources.PaymentIntents.prototype,'create',async params=>{charged.push(params.amount);return last={id:'pi_coupon',client_secret:'unit',amount:params.amount,currency:'usd',status:'requires_payment_method',metadata:params.metadata}});
 t.mock.method(Stripe.resources.PaymentIntents.prototype,'retrieve',async()=>last);
 t.mock.method(Object.getPrototypeOf(new Stripe('sk_test_fixture').checkout.sessions),'create',async params=>{charged.push(Number(params.line_items[0].price_data.unit_amount));return {id:'cs_coupon',url:'https://checkout.example.invalid/x',expires_at:Math.floor(Date.now()/1000)+1860}});
 const request=(name,attempt)=>new Request('https://webfactorypr.com/.netlify/functions/'+name,{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',saleAttemptId:attempt,items:[{id:'last-item',quantity:4}],customer:{name:'Fixture',email:'fixture@example.invalid'},couponCode:'MITAD',couponCents:200})});
 for(const [handler,name,prefix] of [[terminalSale,'client-terminal-payment-intent','txn_terminal_'],[posCheckout,'client-pos-checkout','txn_pos_']]) {
  const first=await handler(request(name,'coupon-attempt-1'));assert.equal(first.status,200,await first.clone().text());assert.equal((await handler(request(name,'coupon-attempt-1'))).status,200);
  const key=commerceKey('shop','transactions',prefix+'coupon-attempt-1'),record=await store.get(key,{type:'json'});
  assert.deepEqual([record.couponCode,record.discounts,charged.length],['MITAD',200,1]);assert.equal(charged.pop(),record.amountTotal);assert.deepEqual([(await row()).used,(await row()).pending],[0,1]);
  assert.equal((await handler(request(name,'coupon-attempt-2'))).status,400);assert.equal(charged.length,0);
  await store.setJSON(key,{...record,paymentStatus:'cancelled',status:'cancelled'});assert.deepEqual([(await row()).pending,(await row()).state],[0,'ready']);
 }
});
async function onlineCoupon(f,extra={}) {
 f.site.servicePlan={billingModel:'complimentary'};f.site.catalog[0].price=10;await f.prepare();
 const {saveCoupon,listCoupons}=await import('./coupons.mjs'),{performCheckout}=await import('../functions/create-client-checkout.mjs');
 const store=clientCommerceStore(),shop=await getClientSite('shop');await saveCoupon(store,shop,{code:'MITAD',kind:'percent',value:50,maxUses:5,oncePerCustomer:true,places:['online'],...extra},{create:true});
 return {store,row:async()=>(await listCoupons(store,shop))[0],
  order:(body={},options)=>performCheckout(new Request('https://webfactorypr.com/.netlify/functions/create-client-checkout',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',items:[{id:'last-item',quantity:2}],customer:{name:'Fixture',email:'fixture@example.invalid'},couponCode:'mitad',couponCents:1000,...body})}),options)};
}
test('a pay-at-business online order saves its coupon before tax, and cancelling it gives the use back',async t=>{
 const f=fixture(t,9);f.site.paymentRules={productPayment:'in_person'};const {store,row,order}=await onlineCoupon(f);
 assert.equal((await order({couponCents:900})).status,400);assert.equal((await order({},{kiosk:true})).status,400);assert.equal((await row()).pending,0);
 const placed=await order();assert.equal(placed.status,200,await placed.clone().text());const id=(await placed.json()).transactionId,record=await store.get(commerceKey('shop','orders',id));
 assert.deepEqual([record.subtotal,record.discounts,record.couponCode],[2000,1000,'MITAD']);assert.equal(record.amountTotal,1000+record.tax);assert.equal(record.tax,115);
 assert.deepEqual([(await row()).used,(await row()).pending],[0,1]);const again=await order();assert.equal(again.status,400);assert.match((await again.json()).message,/sin completar/);
 assert.equal((await commerceAdmin(orderAction(id,'cancel_in_person'))).status,200);assert.equal((await row()).pending,0);
 const next=(await (await order()).json()).transactionId;assert.equal((await commerceAdmin(orderAction(next,'mark_paid'))).status,200);assert.deepEqual([(await row()).used,(await row()).discountCents],[1,1000]);
 const receipt=[...f.rows.entries()].find(([key])=>key.includes('/v3/receipts/'))[1].data;assert.equal(receipt.total,1115);assert.equal(receipt.discounts,1000);
 const failed=await order({customer:{name:'Other',email:'other@example.invalid'},items:[{id:'last-item',quantity:8}],couponCents:4000});assert.equal(failed.status,409);assert.equal((await row()).pending,0,'an order without stock spends nothing');
});
test('every paid channel earns points once, and the register charges a points sale before tax',async t=>{
 const f=fixture(t,9);f.site.paymentRules={productPayment:'in_person'};const {store,order}=await onlineCoupon(f);
 const {savePointsRules,customerPoints}=await import('./points.mjs'),shop=await getClientSite('shop'),buyer={name:'Fixture',email:'fixture@example.invalid'},balance=async()=>(await customerPoints(store,shop,buyer)).balance;
 await savePointsRules(store,shop,{enabled:true,perDollar:10,rewardPoints:100,rewardCents:300,expiryMonths:0},Date.now()-1000);
 const online=(await (await order({couponCode:'',couponCents:undefined})).json()).transactionId;assert.equal(await balance(),0,'an unpaid order earns nothing');
 for(let i=0;i<2;i++)assert.equal((await commerceAdmin(orderAction(online,'mark_paid'))).status,200);assert.equal(await balance(),200);
 const register=(attempt,extra={})=>idempotentSale(new Request('https://webfactorypr.com/.netlify/functions/client-pos-sale-idempotent',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',saleAttemptId:attempt,items:[{id:'last-item',quantity:1}],paymentMethod:'cash',customer:buyer,points:200,pointsCents:600,...extra})}));
 assert.equal((await register('points-attempt-0',{discountCents:100})).status,400);assert.equal((await register('points-attempt-0b',{points:300,pointsCents:900})).status,400);
 const sold=await (await register('points-attempt-1')).json();assert.deepEqual([sold.record.discounts,sold.record.pointsUsed,sold.record.amountTotal],[600,200,400+sold.record.tax]);assert.equal(sold.record.tax,46);
 assert.equal((await register('points-attempt-1')).status,200);assert.equal(await balance(),40,'only the $4 paid earns');assert.equal((await register('points-attempt-2')).status,400);
});
test('a refund by hand is written once and reaches stock, points, receipt and register',async t=>{
 const f=fixture(t,3);f.site.paymentRules={productPayment:'in_person'};f.site.catalog[0].price=10;await f.prepare();const store=clientCommerceStore(),shop=await getClientSite('shop'),buyer={name:'Fixture',email:'fixture@example.invalid'};
 const {savePointsRules,customerPoints}=await import('./points.mjs'),{changeRegister}=await import('../../shared/cash-register.mjs'),{shiftTotals}=await import('../../shared/cash-register.mjs');
 await savePointsRules(store,shop,{enabled:true,perDollar:10,rewardPoints:100,rewardCents:300,expiryMonths:0},Date.now()-1000);
 const drawer='shop/cash-register/main.json';await store.setJSON(drawer,changeRegister(null,{action:'open',requestId:'shift-one',amountCents:5000},{now:Date.now()-1000,actor:{id:'u1',name:'Ana'}}).register);
 const sold=await (await idempotentSale(new Request('https://webfactorypr.com/.netlify/functions/client-pos-sale-idempotent',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',saleAttemptId:'refund-attempt-1',items:[{id:'last-item',quantity:1}],paymentMethod:'cash',customer:buyer})}))).json();
 const id=sold.record.transactionId,total=sold.record.amountTotal,balance=async()=>(await customerPoints(store,shop,buyer)).balance,stock=async()=>(await getClientSite('shop')).catalog[0].inventory,shift=async()=>(await store.get(drawer,{type:'json'})).open;
 assert.equal(await balance(),100);assert.equal(await stock(),2);
 const refund=(requestId,amountCents,extra={})=>commerceAdmin(new Request('https://webfactorypr.com/.netlify/functions/client-commerce-admin',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',kind:'order',transactionId:id,action:'record_refund',method:'cash',amountCents,requestId,...extra})}));
 for(const [key,amount,extra] of [['refund-bad-0',total+1],['refund-bad-1',0],['refund-bad-2',10.5],['refund-bad-3',100,{method:'card'}],['no',100]])assert.equal((await refund(key,amount,extra)).status,400);
 const half=Math.round(total/2);
 // The register fails after the refund was saved: the same request finishes it.
 const proto=Object.getPrototypeOf(store),write=proto.setJSON;let broken=true;t.mock.method(proto,'setJSON',async function(key,value,options){if(key===drawer&&broken){broken=false;throw Error('Isolated register failure')}return write.call(this,key,value,options)});
 assert.equal((await refund('refund-one',half)).status,500);assert.equal((await store.get('shop/orders/'+id+'.json',{type:'json'})).refundedAmount,half);
 for(let i=0;i<2;i++){const reply=await (await refund('refund-one',half)).json();assert.equal(reply.record.refundedAmount,half);assert.equal(reply.record.status,'partially_refunded');assert.equal(reply.record.refundHistory[0].drawer,'written')}
 assert.equal((await refund('refund-one',half+1)).status,409);assert.equal(await balance(),49);assert.equal(await stock(),2,'a partial refund leaves stock alone');
 assert.deepEqual((await shift()).movements.map(row=>[row.kind,row.cents]),[['refund',half]]);assert.equal(shiftTotals(await shift(),[(await (await refund('refund-one',half)).json()).record],{until:Date.now()+1000}).expectedCents,5000+total-half);
 const race=await Promise.all([refund('refund-two',total-half,{method:'ath'}),refund('refund-three',total-half,{method:'ath'})]);assert.equal(race.filter(row=>row.status===200).length,1);assert(race.every(row=>[200,400,409].includes(row.status)));
 const record=await store.get('shop/orders/'+id+'.json',{type:'json'});assert.deepEqual([record.status,record.refundedAmount,record.manualRefunds],['refunded',total,{cash:half,ath:total-half}]);
 assert.equal(await balance(),0);assert.equal(await stock(),3);assert.equal((await shift()).movements.length,1,'ATH never touches the drawer');assert.equal((await store.get('shop/v3/receipts/'+record.receiptId+'.json',{type:'json'})).paymentStatus,'refunded');
 assert.equal((await refund('refund-four',1)).status,400);
});
test('a kiosk order uses its own coupon channel, in cash and split ATH, and never on a booking balance',async t=>{
 const f=fixture(t,9);f.site.paymentRules={productPayment:'in_person'};const {store,row,order}=await onlineCoupon(f,{places:['kiosk'],oncePerCustomer:false}),kiosk={kiosk:true,kioskQr:true};
 assert.equal((await order()).status,400,'not in the online store');
 const placed=await order({paymentProvider:'in_person',paymentMethod:'cash_ath',cashCents:500,athCents:615},kiosk);assert.equal(placed.status,200,await placed.clone().text());
 const record=await store.get(commerceKey('shop','orders',(await placed.json()).transactionId));assert.deepEqual([record.channel,record.discounts,record.amountTotal,record.cashCents,record.athCents],['kiosk',1000,1115,500,615]);assert.equal((await row()).pending,1);
 assert.equal((await order({paymentProvider:'in_person',paymentMethod:'cash_ath',cashCents:500,athCents:1615},kiosk)).status,400);assert.equal((await row()).pending,1,'a refused split gives its use back');
});
test('Stripe is asked for exactly the coupon total, and returning unpaid frees the use for the same customer only',async t=>{
 const f=fixture(t,9);f.site.paymentRules={methods:{stripe:true},stripeConnectedAccountId:'acct_shop'};const {store,row,order}=await onlineCoupon(f);
 globalThis.Netlify.env.get=name=>name==='STRIPE_SECRET_KEY'?'sk_test_fixture':'';
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:'acct_shop',charges_enabled:true,capabilities:{card_payments:'active',transfers:'active'}}));
 const sessions=new Map(),proto=Object.getPrototypeOf(new Stripe('sk_test_fixture').checkout.sessions);
 t.mock.method(proto,'create',async params=>{const lines=Object.values(params.line_items),session={id:'cs_'+(sessions.size+1),url:'https://checkout.example.invalid/x',status:'open',payment_status:'unpaid',metadata:params.metadata,lines,expires_at:Math.floor(Date.now()/1000)+1860,amount_total:lines.reduce((sum,line)=>sum+Number(line.price_data.unit_amount)*Number(line.quantity),0)};sessions.set(session.id,session);return session});
 t.mock.method(proto,'retrieve',async id=>sessions.get(id));t.mock.method(proto,'expire',async id=>Object.assign(sessions.get(id),{status:'expired'}));
 const first=await order();assert.equal(first.status,200,await first.clone().text());const id=(await first.json()).transactionId,record=await store.get(commerceKey('shop','transactions',id));
 assert.deepEqual([record.amountTotal,sessions.get('cs_1').amount_total,sessions.get('cs_1').lines.length],[1115,1115,2]);assert.match(sessions.get('cs_1').lines[0].price_data.product_data.description,/2 × Product/);
 assert.equal((await order()).status,400);assert.equal((await order({customer:{name:'Other',email:'other@example.invalid'},previousTransactionId:id})).status,200);assert.equal(sessions.get('cs_1').status,'open','another customer cannot end this payment');
 const back=await order({previousTransactionId:id});assert.equal(back.status,200,await back.clone().text());assert.equal(sessions.get('cs_1').status,'expired');assert.equal((await store.get(commerceKey('shop','transactions',id))).paymentStatus,'cancelled');assert.equal((await row()).pending,2);
});
test('online points need the proof, reach Stripe discounted, and come back when the customer returns unpaid',async t=>{
 const f=fixture(t,9);f.site.paymentRules={methods:{stripe:true},stripeConnectedAccountId:'acct_shop'};const {store,order}=await onlineCoupon(f),email='buyer@example.invalid',{earnPoints,customerPoints,pointsCustomerId,savePointsRules}=await import('./points.mjs'),{trustPointsAccount}=await import('./points-proof.mjs');
 await savePointsRules(store,f.site,{enabled:true,perDollar:1,rewardPoints:100,rewardCents:500,expiryMonths:0},Date.now()-1000);await earnPoints('shop',{transactionId:'old',subtotal:20000,paidAt:new Date().toISOString()},pointsCustomerId({email}),store);
 globalThis.Netlify.env.get=name=>name==='STRIPE_SECRET_KEY'?'sk_test_fixture':'';t.mock.method(globalThis,'fetch',async()=>Response.json({id:'acct_shop',charges_enabled:true,capabilities:{card_payments:'active',transfers:'active'}}));
 const sessions=new Map(),proto=Object.getPrototypeOf(new Stripe('sk_test_fixture').checkout.sessions);
 t.mock.method(proto,'create',async params=>{const lines=Object.values(params.line_items),session={id:'cs_'+(sessions.size+1),url:'https://checkout.example.invalid/x',status:'open',payment_status:'unpaid',metadata:params.metadata,lines,expires_at:Math.floor(Date.now()/1000)+1860,amount_total:lines.reduce((sum,line)=>sum+Number(line.price_data.unit_amount)*Number(line.quantity),0)};sessions.set(session.id,session);return session});
 t.mock.method(proto,'retrieve',async id=>sessions.get(id));t.mock.method(proto,'expire',async id=>Object.assign(sessions.get(id),{status:'expired'}));
 const token=await trustPointsAccount(store,f.site,email),use={couponCode:undefined,couponCents:undefined,customer:{name:'Buyer',email},points:200,pointsCents:1000},balance=async()=>(await customerPoints(store,f.site,{email})).balance;
 assert.equal((await order(use)).status,403);assert.equal((await order({...use,pointsToken:token,customer:{name:'Other',email:'other@example.invalid'}})).status,403);assert.equal(await balance(),200);
 const first=await order({...use,pointsToken:token});assert.equal(first.status,200,await first.clone().text());const id=(await first.json()).transactionId;
 assert.equal(sessions.get('cs_1').amount_total,1115);assert.match(sessions.get('cs_1').lines[0].price_data.product_data.name,/points|puntos/);assert.equal(await balance(),0);
 const back=await order({...use,pointsToken:token,previousTransactionId:id});assert.equal(back.status,200,await back.clone().text());assert.equal(sessions.get('cs_1').status,'expired');assert.equal(await balance(),0);assert.equal((await store.get(commerceKey('shop','transactions',id))).paymentStatus,'cancelled');
});
async function appointments(t,paymentRules,terms={}) {
 const f=fixture(t),start='2099-10-05T13:00:00Z';
 Object.assign(f.site,{status:'active',servicePlan:{billingModel:'complimentary'},features:{bookings:true},settings:{timezone:'America/Puerto_Rico',allowCustomerCancellation:true},paymentRules:{methods:{stripe:true},stripeConnectedAccountId:'acct_shop',bookingDepositPercent:25,...paymentRules},taxConfig:{},
  catalog:[{id:'cut',name:'Cut',type:'service',active:true,requiresAppointment:true,duration:30,price:40}],employees:[{id:'alex',name:'Alex',active:true,serviceIds:['cut'],dailyLimit:10,schedule:{}}],hours:{Lunes:{enabled:true,open:'09:00',close:'17:00'}}});
 await f.prepare();const {saveCoupon,listCoupons}=await import('./coupons.mjs'),{performCheckout}=await import('../functions/create-client-checkout.mjs'),store=clientCommerceStore(),shop=await getClientSite('shop');
 await saveCoupon(store,shop,{code:'CITA10',kind:'percent',value:10,maxUses:5,oncePerCustomer:true,places:['booking'],...terms},{create:true});
 globalThis.Netlify.env.get=name=>({STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_CONNECT_WEBHOOK_SECRET:'test-signing-secret'}[name]||'');
 const sessions=[],proto=Object.getPrototypeOf(new Stripe('sk_test_fixture').checkout.sessions);
 t.mock.method(globalThis,'fetch',async(url,options)=>{if(!String(url).endsWith('/checkout/sessions'))return Response.json({id:'acct_shop',charges_enabled:true,capabilities:{card_payments:'active',transfers:'active'}});
  const body=new URLSearchParams(options.body),lines=[0,1].filter(i=>body.has(`line_items[${i}][quantity]`)).map(i=>({name:body.get(`line_items[${i}][price_data][product_data][name]`),description:body.get(`line_items[${i}][price_data][product_data][description]`),cents:Number(body.get(`line_items[${i}][price_data][unit_amount]`))}));
  const session={id:'cs_'+(sessions.length+1),url:'https://checkout.example.invalid/x',status:'open',payment_status:'unpaid',lines,amount_total:lines.reduce((sum,line)=>sum+line.cents,0),metadata:{flow:'webfactory_client_commerce',site_id:'shop',transaction_id:body.get('client_reference_id')}};sessions.push(session);return Response.json(session)});
 t.mock.method(proto,'retrieve',async id=>sessions.find(row=>row.id===id));t.mock.method(proto,'expire',async id=>Object.assign(sessions.find(row=>row.id===id),{status:'expired'}));
 return {store,sessions,row:async()=>(await listCoupons(store,shop))[0],saved:id=>store.get(commerceKey('shop','transactions',id),{type:'json'}),holds:()=>[...f.rows.keys()].filter(key=>/\/shop\/holds\/hold_[^/]+$/.test(key)).length,
  event:session=>{const created=Math.floor(Date.now()/1000),body=JSON.stringify({id:'evt_'+session.id,type:'checkout.session.expired',account:'acct_shop',created,data:{object:{...session,status:'expired'}}}),signature=crypto.createHmac('sha256','test-signing-secret').update(`${created}.${body}`).digest('hex');return webhook(new Request('https://webfactorypr.com/.netlify/functions/stripe-connect-webhook',{method:'POST',headers:{'stripe-signature':`t=${created},v1=${signature}`},body}))},
  book:async(body={},options)=>{const response=await performCheckout(new Request('https://webfactorypr.com/.netlify/functions/create-client-checkout',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',booking:{serviceId:'cut',employeeId:'alex',start},customer:{name:'Fixture',email:'fixture@example.invalid'},couponCode:'cita10',couponCents:400,...body})}),options);return {...await response.json(),status:response.status}}};
}
test('a booking coupon lowers the full price, so both the deposit and the balance go down',async t=>{
 const {bookingBalance}=await import('./kiosk-bookings.mjs'),f=await appointments(t,{bookingPayment:'deposit'}),made=await f.book();assert.equal(made.status,200,JSON.stringify(made));
 const record=await f.saved(made.transactionId),tax=cents=>Math.round(cents*.115);
 assert.deepEqual([record.subtotal,record.tax,record.amountTotal,record.bookingTotalCents,record.couponCode,record.bookingDiscountCents,record.discounts],[900,tax(900),900+tax(900),3600+tax(3600),'CITA10',400,undefined]);
 assert.equal(f.sessions[0].amount_total,record.amountTotal);assert.match(f.sessions[0].lines[0].description,/CITA10 \(−\$4\.00\)/);
 assert.deepEqual(await bookingBalance(f.store,{...record,paymentStatus:'paid'}),{known:true,total:3600+tax(3600),paid:900+tax(900),due:2700+tax(3600)-tax(900),taxDue:tax(3600)-tax(900)});assert.equal((await f.row()).pending,1);
});
test('a refused booking coupon never blocks the time, and an abandoned payment gives back the coupon and the time',async t=>{
 const f=await appointments(t,{bookingPayment:'full'});
 for(const body of [{couponCents:399},{couponCode:'NOPE'},{points:100,pointsCents:500,couponCode:undefined,couponCents:undefined}])assert.equal((await f.book(body)).status,400);assert.equal(f.holds(),0);assert.equal(f.sessions.length,0);
 const first=await f.book();assert.equal(first.status,200,JSON.stringify(first));assert.equal((await f.saved(first.transactionId)).amountTotal,4014);assert.equal((await f.book()).status,400,'its payment is still open');
 const back=await f.book({previousTransactionId:first.transactionId});assert.equal(back.status,200,JSON.stringify(back));assert.equal(f.sessions[0].status,'expired');assert.equal((await f.saved(first.transactionId)).paymentStatus,'cancelled');assert.equal((await f.row()).pending,1);assert.equal(f.holds(),1);
 assert.equal((await f.event(f.sessions[1])).status,200);assert.equal((await f.saved(back.transactionId)).paymentStatus,'expired');assert.equal((await f.row()).pending,0);assert.equal(f.holds(),0);
});
test('cancelling an unpaid booking gives its coupon back; a paid one keeps it, and a deposit below the minimum is refused',async t=>{
 const f=await appointments(t,{bookingPayment:'in_person'}),action=(transactionId,name)=>commerceAdmin(new Request('https://webfactorypr.com/.netlify/functions/client-commerce-admin',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',transactionId,kind:'booking',action:name})}));
 const first=await f.book();assert.equal(first.status,200,JSON.stringify(first));assert.equal((await f.saved(first.transactionId)).amountTotal,4014);assert.equal((await f.row()).pending,1);
 const other={couponCode:undefined,couponCents:undefined,customer:{name:'Other',email:'other@example.invalid'}};assert.equal(f.holds(),0);assert.equal((await f.book(other)).status,409,'the saved appointment keeps its time');
 const cancelled=await action(first.transactionId,'cancel');assert.equal(cancelled.status,200,await cancelled.clone().text());assert.equal((await f.row()).pending,0);
 const second=await f.book({});assert.equal(second.status,200,JSON.stringify(second));const paid=await action(second.transactionId,'mark_paid');assert.equal(paid.status,200,await paid.clone().text());assert.deepEqual([(await f.row()).used,(await f.row()).pending],[1,0]);assert.equal((await action(second.transactionId,'cancel')).status,200);assert.equal((await f.row()).used,1);
});
test('two customers never get the same time, and a cancelled one can be booked again at once',async t=>{
 const f=await appointments(t,{bookingPayment:'in_person'}),plain=n=>({couponCode:undefined,couponCents:undefined,customer:{name:'C'+n,email:`c${n}@example.invalid`}}),race=await Promise.all([1,2,3].map(n=>f.book(plain(n))));
 assert.equal(race.filter(row=>row.status===200).length,1,JSON.stringify(race));const {bookingVersion,changePrivateBooking}=await import('./booking-management.mjs'),id=race.find(row=>row.status===200).transactionId,record=await f.saved(id);
 await changePrivateBooking(record.calendarToken,{action:'cancel',version:bookingVersion(await f.store.get(commerceKey('shop','bookings',id),{type:'json'})),acknowledged:'yes'});assert.equal((await f.saved(id)).paymentStatus,'cancelled');
 const next=await f.book(plain(4));assert.equal(next.status,200,JSON.stringify(next));
});
test('a booking coupon stays out of orders and very low deposits',async t=>{
 const f=await appointments(t,{bookingPayment:'deposit'},{value:97});assert.equal((await f.book({couponCents:3880})).status,400);assert.equal(f.holds(),0);assert.equal((await f.row()).used,0);
});
test('a coupon that leaves less than the payment minimum is refused before anything is held',async t=>{
 const f=fixture(t,9);f.site.paymentRules={methods:{stripe:true},stripeConnectedAccountId:'acct_shop'};const {row,order}=await onlineCoupon(f,{value:100});
 for(const paymentProvider of ['stripe','ath_movil']){const refused=await order({couponCents:2000,paymentProvider});assert.equal(refused.status,400);assert.match((await refused.json()).message,/mínimo/)}
 assert.equal((await row()).pending,0);
});
test('ATH lines add up to the discounted total',async()=>{
 const {renderAthCheckoutPage}=await import('./ath-checkout-page.mjs');
 const page=record=>JSON.parse(renderAthCheckoutPage({site:{slug:'shop',business:{name:'Shop'}},session:{lang:'es'},token:'t',publicToken:'p',record:{items:[{id:'a',name:'Gel',quantity:2,unitAmount:1000}],subtotal:2000,tax:115,...record}}).match(/ATHM_Checkout = (.*);\n/)[1]);
 const sale=page({amountTotal:1115,discounts:1000,couponCode:'MITAD'});assert.deepEqual([sale.total,sale.subtotal,sale.tax,sale.items.length,sale.items[0].price],[11.15,10,1.15,1,10]);
 assert.deepEqual(page({amountTotal:2115}).items.map(item=>[item.quantity,item.price]),[[2,10]]);
});
test('interrupted POS recovery reconstructs one receipt and reconnects the original attempt without another sale',async t=>{
 const f=fixture(t,3);await f.prepare();const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let broken=true;
 t.mock.method(proto,'setJSON',async function(key,value,options){if(key.includes('/v3/receipts/')&&broken){broken=false;throw new Error('receipt failed')};return write.call(this,key,value,options)});
 const payload={siteId:'shop',saleAttemptId:'recover-pos-12345',items:[{id:'last-item',quantity:1}],paymentMethod:'cash',customer:{email:'fixture@example.com'}};
 const request=()=>new Request('https://webfactorypr.com/.netlify/functions/client-pos-sale-idempotent',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify(payload)});
 assert.equal((await idempotentSale(request())).status,500);assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
 const listing=await commerceAdmin(new Request('https://webfactorypr.com/.netlify/functions/client-commerce-admin?siteId=shop'));assert.equal(listing.status,200);const pending=(await listing.json()).orders.find(record=>record.status==='processing');assert.ok(pending);
 const action=()=>new Request('https://webfactorypr.com/.netlify/functions/client-commerce-admin',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',kind:'order',transactionId:pending.transactionId,action:'recover_pos'})});
 assert.equal((await commerceAdmin(action())).status,200);assert.equal((await idempotentSale(request())).status,200);assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
 const customers=[...f.rows.entries()].filter(([key])=>key.includes('/v3/customers/'));assert.equal(customers.length,1);assert.equal(customers[0][1].data.orderCount,1);
 assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,1);assert.equal([...f.rows.keys()].filter(key=>key.includes('/pos-processing/')).length,0);
});
test('POS recovery refuses an interrupted record without the original inventory operation',async t=>{
 const f=fixture(t,2);await f.prepare();await clientCommerceStore().setJSON(commerceKey('shop','transactions','txn_unknown'),{siteId:'shop',transactionId:'txn_unknown',kind:'order',source:'pos',inventoryProtocol:1,paymentStatus:'paid_in_person',status:'processing',items:[{id:'last-item',quantity:1}],customer:{},amountTotal:100});
 const {recoverPosOrder}=await import('./pos-recovery.mjs');await assert.rejects(recoverPosOrder('shop','txn_unknown'),{status:409});assert.equal((await getClientSite('shop')).catalog[0].inventory,2);assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,0);
});

test('a completed POS sale with a lost attempt-marker response is listed and linked back to the same receipt',async t=>{
 const f=fixture(t,3);await f.prepare();const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let broken=true;
 t.mock.method(proto,'setJSON',async function(key,value,options){if(key.includes('/pos-attempts/')&&value.status==='completed'&&broken){broken=false;throw new Error('attempt marker failed')};return write.call(this,key,value,options)});
 const request=()=>new Request('https://webfactorypr.com/.netlify/functions/client-pos-sale-idempotent',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',saleAttemptId:'lost-marker-12345',items:[{id:'last-item',quantity:1}],paymentMethod:'cash'})});
 assert.equal((await idempotentSale(request())).status,500);
 const listing=await commerceAdmin(new Request('https://webfactorypr.com/.netlify/functions/client-commerce-admin?siteId=shop'));const pending=(await listing.json()).orders.find(record=>record.posRecoveryNeeded);assert.ok(pending);assert.equal(pending.status,'completed');
 const {recoverPosOrder}=await import('./pos-recovery.mjs');const recovered=await recoverPosOrder('shop',pending.transactionId);const repeated=await idempotentSale(request());assert.equal(repeated.status,200);assert.equal((await repeated.json()).receiptId,recovered.receiptId);assert.equal((await getClientSite('shop')).catalog[0].inventory,2);assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,1);
});

function asyncCheckoutRequest(eventId,type='checkout.session.async_payment_failed',overrides={},account='acct_shop'){
 const created=Math.floor(Date.now()/1000);
 const object={id:'cs_shop',status:'complete',payment_status:'unpaid',currency:'usd',amount_total:100,payment_intent:'pi_shop',metadata:{flow:'webfactory_client_commerce',site_id:'shop',transaction_id:'txn_shop'},...overrides};
 const body=JSON.stringify({id:eventId,type,account,created,data:{object}});
 const signature=crypto.createHmac('sha256','test-signing-secret').update(`${created}.${body}`).digest('hex');
 return new Request('https://webfactorypr.com/.netlify/functions/stripe-connect-webhook',{method:'POST',headers:{'stripe-signature':`t=${created},v1=${signature}`},body});
}
test('an unpaid completed checkout retains stock until its signed delayed-payment failure, and replays release once',async t=>{
 const f=fixture(t);await prepareReservation(f);
 assert.equal((await webhook(asyncCheckoutRequest('evt_processing','checkout.session.completed'))).status,200);
 assert.equal((await sale(saleRequest())).status,409);
 assert.equal((await webhook(asyncCheckoutRequest('evt_failed'))).status,200);
 assert.equal((await webhook(asyncCheckoutRequest('evt_failed'))).status,200);
 assert.equal((await webhook(asyncCheckoutRequest('evt_failed_again'))).status,200);
 const record=await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'));
 assert.equal(record.paymentStatus,'failed');assert.equal(record.status,'payment_failed');
 assert.equal((await clientCommerceStore().get(commerceKey('shop','orders','txn_shop'))).paymentStatus,'failed');
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
 assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'released');
 assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,0);
 assert.equal((await sale(saleRequest())).status,200);
});
test('delayed failure rejects foreign accounts, sessions, amounts, currencies, states and unsigned events',async t=>{
 const f=fixture(t);await prepareReservation(f);
 const variants=[{id:'cs_other'},{amount_total:101},{currency:'eur'},{status:'open'},{payment_status:'paid'}];
 for(const [i,variant] of variants.entries())assert.equal((await webhook(asyncCheckoutRequest(`evt_invalid_${i}`,undefined,variant))).status,500);
 assert.equal((await webhook(asyncCheckoutRequest('evt_wrong_account',undefined,{},'acct_other'))).status,500);
 const unsigned=asyncCheckoutRequest('evt_unsigned');unsigned.headers.delete('stripe-signature');assert.equal((await webhook(unsigned)).status,400);
 const record=await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'));
 await clientCommerceStore().setJSON(commerceKey('shop','transactions','txn_shop'),{...record,stripePaymentIntentId:'pi_other'});
 assert.equal((await webhook(asyncCheckoutRequest('evt_wrong_intent'))).status,500);
 await clientCommerceStore().setJSON(commerceKey('shop','transactions','txn_shop'),{...record,stripeSessionId:''});
 assert.equal((await webhook(asyncCheckoutRequest('evt_unknown_session'))).status,500);
 assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'held');
 assert.equal((await sale(saleRequest())).status,409);
});
test('a delayed failure after payment cannot release consumed stock or erase its receipt',async t=>{
 const f=fixture(t);await prepareReservation(f);
 assert.equal((await webhook(asyncCheckoutRequest('evt_async_paid','checkout.session.async_payment_succeeded',{payment_status:'paid'}))).status,200);
 const receipt=(await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'))).receiptId;
 assert.equal((await webhook(asyncCheckoutRequest('evt_late_failed'))).status,200);
 const record=await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'));
 assert.equal(record.paymentStatus,'paid');assert.equal(record.receiptId,receipt);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,0);
 assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'consumed');
});
test('failed order projection retries after transaction persistence without another inventory change',async t=>{
 const f=fixture(t);await prepareReservation(f);
 const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let broken=true;
 t.mock.method(proto,'setJSON',async function(key,value,options){if(key===commerceKey('shop','orders','txn_shop')&&broken){broken=false;throw new Error('order projection failed')};return write.call(this,key,value,options)});
 assert.equal((await webhook(asyncCheckoutRequest('evt_projection_failure'))).status,500);
 const first=await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'));
 assert.equal(first.paymentStatus,'failed');
 assert.equal((await webhook(asyncCheckoutRequest('evt_projection_failure'))).status,200);
 assert.equal((await clientCommerceStore().get(commerceKey('shop','orders','txn_shop'))).paymentFailedAt,first.paymentFailedAt);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
});
test('payment reported after a failed and released checkout requires review without fulfilling sold stock',async t=>{
 const f=fixture(t);await prepareReservation(f);
 assert.equal((await webhook(asyncCheckoutRequest('evt_failed_first'))).status,200);
 assert.equal((await sale(saleRequest())).status,200);
 assert.equal((await webhook(asyncCheckoutRequest('evt_paid_after_failure','checkout.session.async_payment_succeeded',{payment_status:'paid'}))).status,409);
 const record=await clientCommerceStore().get(commerceKey('shop','orders','txn_shop'));
 assert.equal(record.paymentStatus,'failed');assert.equal(record.status,'payment_review_required');assert.equal(record.inventoryNeedsReview,true);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,0);
 assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,1);
});
test('failed delayed booking projects its failure and removes only its own temporary hold',async t=>{
 const f=fixture(t);await f.prepare();
 await clientCommerceStore().setJSON(commerceKey('shop','transactions','txn_shop'),{siteId:'shop',transactionId:'txn_shop',kind:'booking',stripeAccountId:'acct_shop',stripeSessionId:'cs_shop',amountTotal:100,paymentStatus:'pending',holdId:'hold_shop'});
 await clientCommerceStore().setJSON(commerceKey('shop','holds','hold_shop'),{holdId:'hold_shop'});
 await clientCommerceStore().setJSON(commerceKey('shop','holds','hold_other'),{holdId:'hold_other'});
 assert.equal((await webhook(asyncCheckoutRequest('evt_booking_failed'))).status,200);
 assert.equal((await clientCommerceStore().get(commerceKey('shop','bookings','txn_shop'))).paymentStatus,'failed');
 assert.equal(await clientCommerceStore().get(commerceKey('shop','holds','hold_shop')),null);
 assert.ok(await clientCommerceStore().get(commerceKey('shop','holds','hold_other')));
});

test('failure delivery recovers after releasing stock but failing the transaction write',async t=>{
 const f=fixture(t);await prepareReservation(f);
 const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let broken=true;
 t.mock.method(proto,'setJSON',async function(key,value,options){if(key===commerceKey('shop','transactions','txn_shop')&&value.paymentStatus==='failed'&&broken){broken=false;throw new Error('failed transaction write')};return write.call(this,key,value,options)});
 assert.equal((await webhook(asyncCheckoutRequest('evt_txn_write_failure'))).status,500);
 assert.equal((await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'))).paymentStatus,'pending');
 assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'released');
 assert.equal((await webhook(asyncCheckoutRequest('evt_txn_write_failure'))).status,200);
 assert.equal((await clientCommerceStore().get(commerceKey('shop','orders','txn_shop'))).paymentStatus,'failed');
 const completed=await webhook(asyncCheckoutRequest('evt_completed_after_failure','checkout.session.completed'));
 assert.equal(completed.status,200);assert.equal((await completed.json()).pending,false);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
});
test('a consumed reservation with inconsistent pending payment is preserved for reconciliation',async t=>{
 const f=fixture(t);await prepareReservation(f);
 const {applyStockOperation}=await import('./inventory-operations.mjs');
 await applyStockOperation('shop',{kind:'sale',referenceId:'txn_shop',items:[{id:'last-item',quantity:1}],reason:'sale',reservationRequired:true});
 assert.equal((await webhook(asyncCheckoutRequest('evt_consumed_but_pending'))).status,409);
 assert.equal((await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'))).paymentStatus,'pending');
 assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'consumed');
 assert.equal((await getClientSite('shop')).catalog[0].inventory,0);
});

async function preparePayAtBusiness(f){
 f.site.servicePlan={billingModel:'complimentary'};f.site.paymentRules.productPayment='in_person';await f.prepare();
}
function inPersonCheckoutRequest(origin='https://webfactorypr.com'){
 return new Request('https://webfactorypr.com/.netlify/functions/create-client-checkout',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',items:[{id:'last-item',quantity:1}],customer:{name:'Fixture',email:'fixture@example.invalid'}})});
}
function orderAction(transactionId,action,origin='https://webfactorypr.com'){
 return new Request('https://webfactorypr.com/.netlify/functions/client-commerce-admin',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',kind:'order',transactionId,action})});
}
async function placeInPersonOrder(){
 const {default:createCheckout}=await import('../functions/create-client-checkout.mjs');
 const response=await createCheckout(inPersonCheckoutRequest());assert.equal(response.status,200);
 return (await response.json()).transactionId;
}
test('pay-at-business checkout reserves stock without reducing physical inventory or creating a receipt',async t=>{
 const f=fixture(t);await preparePayAtBusiness(f);
 t.mock.method(globalThis,'fetch',async()=>{throw new Error('No provider network calls permitted')});
 const transactionId=await placeInPersonOrder();
 const record=await clientCommerceStore().get(commerceKey('shop','orders',transactionId));
 assert.equal(record.paymentStatus,'due');assert.equal(record.status,'confirmed');assert.equal(record.inventoryReservationRequired,true);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
 assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].provider,'in_person');
 assert.equal((await sale(saleRequest())).status,409);
 assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,0);
});
test('two public pay-at-business requests cannot both reserve the last unit',async t=>{
 const f=fixture(t);await preparePayAtBusiness(f);
 const {default:createCheckout}=await import('../functions/create-client-checkout.mjs');
 const responses=await Promise.all([createCheckout(inPersonCheckoutRequest()),createCheckout(inPersonCheckoutRequest())]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 assert.equal(Object.values((await getClientSite('shop')).stockReservations).filter(r=>r.state==='held').length,1);
});
test('recording received payment consumes the original reservation and creates one receipt and customer contribution',async t=>{
 const f=fixture(t,2);await preparePayAtBusiness(f);const id=await placeInPersonOrder();
 const first=await commerceAdmin(orderAction(id,'mark_paid'));assert.equal(first.status,200);const paid=(await first.json()).record;
 assert.equal(paid.paymentStatus,'paid_in_person');assert.ok(paid.inventoryAppliedAt);assert.ok(paid.receiptId);
 assert.equal((await commerceAdmin(orderAction(id,'mark_paid'))).status,200);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
 assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'consumed');
 const customers=[...f.rows.entries()].filter(([key])=>key.includes('/v3/customers/'));assert.equal(customers.length,1);assert.equal(customers[0][1].data.orderCount,1);assert.equal(customers[0][1].data.totalSpent,paid.amountTotal);
 assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,1);
 assert.equal((await commerceAdmin(orderAction(id,'cancel_in_person'))).status,409);
 assert.equal((await commerceAdmin(orderAction(id,'complete'))).status,200);
 assert.equal((await clientCommerceStore().get(commerceKey('shop','orders',id))).status,'completed');
});
test('canceling an unpaid order releases only its own reserved units and cannot later record payment',async t=>{
 const f=fixture(t,2);await preparePayAtBusiness(f);const id=await placeInPersonOrder(),other=await placeInPersonOrder();
 assert.equal((await commerceAdmin(orderAction(id,'cancel_in_person'))).status,200);
 assert.equal((await commerceAdmin(orderAction(id,'cancel_in_person'))).status,200);
 assert.equal((await commerceAdmin(orderAction(id,'mark_paid'))).status,409);
 const reservations=Object.values((await getClientSite('shop')).stockReservations);
 assert.equal(reservations.find(r=>r.referenceId===id).state,'released');assert.equal(reservations.find(r=>r.referenceId===other).state,'held');
 assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
 assert.equal((await sale(saleRequest())).status,200);
 assert.equal((await sale(saleRequest())).status,409);
});
test('a receipt failure after in-person payment resumes the same order without charging, decrementing or counting twice',async t=>{
 const f=fixture(t,2);await preparePayAtBusiness(f);const id=await placeInPersonOrder();
 const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let broken=true;
 t.mock.method(proto,'setJSON',async function(key,value,options){if(key.includes('/v3/receipts/')&&broken){broken=false;throw new Error('receipt write failed')};return write.call(this,key,value,options)});
 assert.equal((await commerceAdmin(orderAction(id,'mark_paid'))).status,500);
 const pending=await clientCommerceStore().get(commerceKey('shop','transactions',id));assert.equal(pending.paymentStatus,'paid_in_person');assert.equal(pending.status,'processing');
 assert.equal((await commerceAdmin(orderAction(id,'cancel_in_person'))).status,409);
 assert.equal((await commerceAdmin(orderAction(id,'mark_paid'))).status,200);
 const record=await clientCommerceStore().get(commerceKey('shop','orders',id));assert.equal(record.paidAt,pending.paidAt);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
 assert.equal([...f.rows.values()].filter(row=>row.data.customerId&&row.data.appliedTransactions)[0].data.orderCount,1);
 assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,1);
});
test('a partial creation after reservation stays visible and can be canceled safely',async t=>{
 const f=fixture(t);await preparePayAtBusiness(f);
 const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let broken=true;
 t.mock.method(proto,'setJSON',async function(key,value,options){if(key.includes('/orders/')&&value.status==='confirmed'&&broken){broken=false;throw new Error('order projection failed')};return write.call(this,key,value,options)});
 const {default:createCheckout}=await import('../functions/create-client-checkout.mjs');
 assert.equal((await createCheckout(inPersonCheckoutRequest())).status,500);
 const orders=[...f.rows.values()].map(row=>row.data).filter(record=>record.source==='in_person_order');const id=orders[0].transactionId;
 assert.equal((await sale(saleRequest())).status,409);
 assert.equal((await commerceAdmin(orderAction(id,'cancel_in_person'))).status,200);
 assert.equal((await sale(saleRequest())).status,200);
});
test('a lost cancellation projection retries without restoring physical inventory',async t=>{
 const f=fixture(t);await preparePayAtBusiness(f);const id=await placeInPersonOrder();
 const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let broken=true;
 t.mock.method(proto,'setJSON',async function(key,value,options){if(key===commerceKey('shop','orders',id)&&value.status==='cancelled'&&broken){broken=false;throw new Error('cancel projection failed')};return write.call(this,key,value,options)});
 assert.equal((await commerceAdmin(orderAction(id,'cancel_in_person'))).status,500);
 assert.equal((await commerceAdmin(orderAction(id,'mark_paid'))).status,409);
 assert.equal((await commerceAdmin(orderAction(id,'cancel_in_person'))).status,200);
 assert.equal((await clientCommerceStore().get(commerceKey('shop','orders',id))).status,'cancelled');
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
});
test('legacy unpaid orders without reservation proof require reconciliation instead of guessing a sale',async t=>{
 const f=fixture(t);await f.prepare();await clientCommerceStore().setJSON(commerceKey('shop','orders','legacy_due'),{siteId:'shop',transactionId:'legacy_due',kind:'order',paymentStatus:'due',status:'confirmed',items:[{id:'last-item',quantity:1}],amountTotal:100});
 assert.equal((await commerceAdmin(orderAction('legacy_due','mark_paid'))).status,409);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
});
test('order payment and cancellation preserve authentication, origin, role and location guards',async t=>{
 const f=fixture(t);await preparePayAtBusiness(f);const id=await placeInPersonOrder();
 assert.equal((await commerceAdmin(orderAction(id,'cancel_in_person','https://untrusted.invalid'))).status,403);
 globalThis.netlifyIdentityContext={user:null};assert.equal((await commerceAdmin(orderAction(id,'mark_paid'))).status,401);
 globalThis.netlifyIdentityContext={user:{email:'stranger@example.invalid',sub:'stranger',app_metadata:{}}};assert.equal((await commerceAdmin(orderAction(id,'cancel_in_person'))).status,403);
 globalThis.netlifyIdentityContext={user:{email:'owner@example.invalid',sub:'owner',app_metadata:{}}};
 const site=await getClientSite('shop');await clientSiteStore().setJSON('sites/shop.json',{...site,business:{locations:[{id:'other',active:true}]},members:[{email:'owner@example.invalid',role:'cashier',locationIds:['other']}]});
 assert.equal((await commerceAdmin(orderAction(id,'mark_paid'))).status,403);
 assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'held');
});
test('simultaneous payment and cancellation cannot both succeed for one reserved order',async t=>{
 const f=fixture(t);await preparePayAtBusiness(f);const id=await placeInPersonOrder();
 const responses=await Promise.all([commerceAdmin(orderAction(id,'mark_paid')),commerceAdmin(orderAction(id,'cancel_in_person'))]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 const record=await clientCommerceStore().get(commerceKey('shop','transactions',id));const site=await getClientSite('shop');
 const reservation=Object.values(site.stockReservations)[0];
 assert.equal(reservation.state,record.paymentStatus==='paid_in_person'?'consumed':'released');
 assert.equal(site.catalog[0].inventory,record.paymentStatus==='paid_in_person'?0:1);
});
test('a stock movement projection failure resumes after atomic consumption without another decrement',async t=>{
 const f=fixture(t,2);await preparePayAtBusiness(f);const id=await placeInPersonOrder();
 const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let broken=true;
 t.mock.method(proto,'setJSON',async function(key,value,options){if(key.includes('/v3/inventory-movements/')&&broken){broken=false;throw new Error('movement projection failed')};return write.call(this,key,value,options)});
 assert.equal((await commerceAdmin(orderAction(id,'mark_paid'))).status,500);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
 assert.equal((await commerceAdmin(orderAction(id,'mark_paid'))).status,200);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
 assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/inventory-movements/')).length,1);
});

async function healthForShop(options={}){
 const {inventoryHealth}=await import('./inventory-health.mjs');return inventoryHealth(await getClientSite('shop'),options);
}
test('inventory health flags old holds without releasing stock or altering their transactions',async t=>{
 const f=fixture(t);await prepareReservation(f);const site=await getClientSite('shop');
 Object.values(site.stockReservations)[0].createdAt=new Date(Date.now()-3*3600000).toISOString();await clientSiteStore().setJSON('sites/shop.json',site);
 const before=structuredClone([...f.rows.entries()]);const report=await healthForShop();
 assert.equal(report.heldCount,1);assert.equal(report.reviewCount,1);assert.ok(report.reservations[0].issues.includes('age_review'));
 assert.deepEqual([...f.rows.entries()],before);assert.equal((await sale(saleRequest())).status,409);
});
test('fresh reservations have no age warning while missing provider or transaction evidence is reported',async t=>{
 const f=fixture(t);await prepareReservation(f);assert.equal((await healthForShop()).reviewCount,0);
 let record=await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'));await clientCommerceStore().setJSON(commerceKey('shop','transactions','txn_shop'),{...record,stripeSessionId:''});
 assert.ok((await healthForShop()).reservations[0].issues.includes('provider_reference_missing'));
 await clientCommerceStore().delete(commerceKey('shop','transactions','txn_shop'));assert.ok((await healthForShop()).reservations[0].issues.includes('missing_transaction'));
});
test('health exposes mismatched products and invalid dates without pretending expiration is proven',async t=>{
 const f=fixture(t,2);await prepareReservation(f);const site=await getClientSite('shop');Object.values(site.stockReservations)[0].createdAt='bad-date';await clientSiteStore().setJSON('sites/shop.json',site);
 const record=await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'));await clientCommerceStore().setJSON(commerceKey('shop','transactions','txn_shop'),{...record,items:[{id:'last-item',quantity:2}],paymentStatus:'paid'});
 const report=await healthForShop();assert.equal(report.reservations[0].ageHours,null);assert.deepEqual(report.reservations[0].issues.sort(),['invalid_date','items_mismatch','payment_reconciliation'].sort());
 assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'held');
});
test('health applies provider-specific review ages and retains both in-person and Terminal holds',async t=>{
 const f=fixture(t,2);await preparePayAtBusiness(f);const id=await placeInPersonOrder();await prepareTerminalReservation(f);
 // prepareTerminalReservation resets site; retain its hold and add one in-person order.
 const {reserveInventory}=await import('./inventory-reservations.mjs');
 const original=await clientCommerceStore().get(commerceKey('shop','transactions',id));await reserveInventory('shop',id,original.items,undefined,'in_person');
 const site=await getClientSite('shop');for(const row of Object.values(site.stockReservations))row.createdAt=new Date(Date.now()-3*3600000).toISOString();await clientSiteStore().setJSON('sites/shop.json',site);
 assert.equal((await healthForShop()).reviewCount,0);
 for(const row of Object.values(site.stockReservations))row.createdAt=new Date(Date.now()-25*3600000).toISOString();await clientSiteStore().setJSON('sites/shop.json',site);
 assert.equal((await healthForShop()).reviewCount,2);
 assert.ok(Object.values((await getClientSite('shop')).stockReservations).every(row=>row.state==='held'));
});
test('health refuses deadline or pointer-cap overruns rather than returning a partial clean report',async t=>{
 const f=fixture(t);await prepareReservation(f);let ticks=0;
 await assert.rejects(healthForShop({clock:()=>ticks+=100,budgetMs:50}),{status:503});
 await clientCommerceStore().setJSON(commerceKey('shop','pos-processing','unknown_one'),{transactionId:'unknown_one'});
 await clientCommerceStore().setJSON(commerceKey('shop','pos-processing','unknown_two'),{transactionId:'unknown_two'});
 await assert.rejects(healthForShop({maxPointers:1}),{status:503});
});
test('missing or malformed POS pointers remain for reconciliation and cannot be cleaned',async t=>{
 const f=fixture(t);await f.prepare();const store=clientCommerceStore();
 await store.setJSON(commerceKey('shop','pos-processing','unknown'),{transactionId:'unknown'});
 await store.setJSON(commerceKey('shop','pos-processing','mismatch'),{transactionId:'other'});
 const report=await healthForShop();assert.equal(report.pos.pointerCount,2);assert.equal(report.pos.cleanupEligibleCount,0);assert.equal(report.pos.reviewCount,2);
 const {cleanupCompletedPosPointer}=await import('./inventory-health.mjs');await assert.rejects(cleanupCompletedPosPointer('shop','unknown'),{status:409});
 assert.ok(await store.get(commerceKey('shop','pos-processing','unknown')));
});
test('only a completed proven POS pointer is removed while sale, stock marker, receipt and customer remain',async t=>{
 const f=fixture(t,2);await f.prepare();const response=await sale(saleRequest());assert.equal(response.status,200);const body=await response.json();const id=body.record.transactionId;
 await clientCommerceStore().setJSON(commerceKey('shop','pos-processing',id),{transactionId:id});
 const report=await healthForShop();assert.equal(report.pos.cleanupEligibleCount,1);
 const {cleanupCompletedPosPointer}=await import('./inventory-health.mjs');assert.equal((await cleanupCompletedPosPointer('shop',id)).removed,true);
 assert.equal((await cleanupCompletedPosPointer('shop',id)).alreadyAbsent,true);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
 assert.ok(await clientCommerceStore().get(commerceKey('shop','transactions',id)));assert.ok(await clientCommerceStore().get(`shop/v3/receipts/${body.receiptId}.json`));
 assert.equal(Object.keys((await getClientSite('shop')).stockOperations).length,1);
});
test('a completed POS transaction with an uncertain original attempt never loses its recovery pointer',async t=>{
 const f=fixture(t);await f.prepare();const payload={siteId:'shop',saleAttemptId:'health-attempt-123',items:[{id:'last-item',quantity:1}],paymentMethod:'cash'};
 const request=new Request('https://webfactorypr.com/.netlify/functions/client-pos-sale-idempotent',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify(payload)});
 const response=await idempotentSale(request);assert.equal(response.status,200);const {record}=await response.json(),id=record.transactionId;
 const store=clientCommerceStore();await store.setJSON(commerceKey('shop','pos-processing',id),{transactionId:id});
 assert.equal((await healthForShop()).pos.cleanupEligibleCount,1);
 const marker=await store.get(commerceKey('shop','pos-attempts',record.posAttemptId));await store.setJSON(commerceKey('shop','pos-attempts',record.posAttemptId),{...marker,status:'uncertain'});
 assert.equal((await healthForShop()).pos.cleanupEligibleCount,0);
 const {cleanupCompletedPosPointer}=await import('./inventory-health.mjs');await assert.rejects(cleanupCompletedPosPointer('shop',id),{status:409});
 assert.ok(await store.get(commerceKey('shop','pos-processing',id)));
});
test('journal snapshots verify persisted content and reuse the same copy without freeing active capacity',async t=>{
 const f=fixture(t);await prepareReservation(f);const before=await getClientSite('shop');const {snapshotInventoryJournal}=await import('./inventory-health.mjs');
 const first=await snapshotInventoryJournal('shop','owner@example.invalid'),again=await snapshotInventoryJournal('shop','owner@example.invalid');
 assert.equal(first.checksum,again.checksum);assert.equal(first.activeJournalUnchanged,true);assert.equal(first.reservationCount,1);
 assert.equal([...f.rows.keys()].filter(key=>key.includes('/inventory-journal-snapshots/')).length,1);assert.deepEqual(await getClientSite('shop'),before);
 const key=[...f.rows.keys()].find(key=>key.includes('/inventory-journal-snapshots/'));f.rows.get(key).data.payload.stockReservations={};
 await assert.rejects(snapshotInventoryJournal('shop','owner@example.invalid'),{status:503});assert.deepEqual(await getClientSite('shop'),before);
});
test('inventory maintenance endpoint enforces private caching, role, tenant, origin and bounded JSON',async t=>{
 const f=fixture(t);await prepareReservation(f);const {default:handler}=await import('../functions/client-inventory-health.mjs');
 const get=()=>new Request('https://webfactorypr.com/.netlify/functions/client-inventory-health?siteId=shop');
 const result=await handler(get());assert.equal(result.status,200);assert.equal(result.headers.get('Cache-Control'),'no-store');
 const post=(body,origin='https://webfactorypr.com')=>new Request('https://webfactorypr.com/.netlify/functions/client-inventory-health',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await handler(post({siteId:'shop',action:'snapshot_journal'},'https://untrusted.invalid'))).status,403);
 assert.equal((await handler(post({siteId:'shop',padding:'x'.repeat(9000)}))).status,413);
 assert.equal((await handler(post({siteId:'shop',action:'snapshot_journal'}))).status,200);
 globalThis.netlifyIdentityContext={user:{email:'foreign@example.invalid',app_metadata:{}}};assert.equal((await handler(get())).status,403);
 globalThis.netlifyIdentityContext={user:{email:'owner@example.invalid',app_metadata:{}}};const site=await getClientSite('shop');await clientSiteStore().setJSON('sites/shop.json',{...site,members:[{email:'owner@example.invalid',role:'cashier'}]});assert.equal((await handler(get())).status,403);
 globalThis.netlifyIdentityContext={user:null};assert.equal((await handler(get())).status,401);
});
test('changed receipt or original stock evidence blocks cleanup even after an eligible report',async t=>{
 const f=fixture(t);await f.prepare();const response=await sale(saleRequest());const {record}=await response.json(),id=record.transactionId;const store=clientCommerceStore();
 await store.setJSON(commerceKey('shop','pos-processing',id),{transactionId:id});assert.equal((await healthForShop()).pos.cleanupEligibleCount,1);
 const receiptKey=`shop/v3/receipts/${record.receiptId}.json`,receipt=await store.get(receiptKey);await store.setJSON(receiptKey,{...receipt,siteId:'foreign'});
 const {cleanupCompletedPosPointer}=await import('./inventory-health.mjs');await assert.rejects(cleanupCompletedPosPointer('shop',id),{status:409});
 await store.setJSON(receiptKey,receipt);const site=await getClientSite('shop');Object.values(site.stockOperations)[0].fingerprint='changed';await clientSiteStore().setJSON('sites/shop.json',site);
 await assert.rejects(cleanupCompletedPosPointer('shop',id),{status:409});assert.ok(await store.get(commerceKey('shop','pos-processing',id)));
});
test('a lost snapshot write response can retry the same verified copy without duplicating history',async t=>{
 const f=fixture(t);await prepareReservation(f);const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let broken=true;
 t.mock.method(proto,'setJSON',async function(key,value,options){const result=await write.call(this,key,value,options);if(key.includes('/inventory-journal-snapshots/')&&broken){broken=false;throw new Error('snapshot response lost')};return result});
 const {snapshotInventoryJournal}=await import('./inventory-health.mjs');await assert.rejects(snapshotInventoryJournal('shop','owner@example.invalid'));
 assert.equal((await snapshotInventoryJournal('shop','owner@example.invalid')).activeJournalUnchanged,true);
 assert.equal([...f.rows.keys()].filter(key=>key.includes('/inventory-journal-snapshots/')).length,1);
 assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'held');
});

async function ageInventoryJournal(){
 const site=await getClientSite('shop'),old=new Date(Date.now()-40*86400000).toISOString();
 for(const operation of Object.values(site.stockOperations||{}))operation.appliedAt=old;
 for(const reservation of Object.values(site.stockReservations||{})){if(reservation.state==='consumed')reservation.consumedAt=old;if(reservation.state==='released')reservation.releasedAt=old}
 await clientSiteStore().setJSON('sites/shop.json',site);return old;
}
async function archiveShop(options={}){const {archiveInventoryBatch}=await import('./inventory-archive.mjs');return archiveInventoryBatch('shop','owner@example.invalid',options)}
test('archived sale and consumed reservation replay without selling or reserving a second unit',async t=>{
 const f=fixture(t,3);await prepareReservation(f);const {applyStockOperation}=await import('./inventory-operations.mjs');const {reserveInventory,releaseInventory}=await import('./inventory-reservations.mjs');
 const operation={kind:'sale',referenceId:'txn_shop',items:[{id:'last-item',quantity:1}],reservationRequired:true};await applyStockOperation('shop',operation);await ageInventoryJournal();
 const result=await archiveShop();assert.equal(result.archivedOperations,1);assert.equal(result.archivedReservations,1);
 let site=await getClientSite('shop');assert.equal(Object.keys(site.stockOperations).length,0);assert.equal(Object.keys(site.stockReservations).length,0);assert.equal(site.catalog[0].inventory,2);
 assert.equal((await applyStockOperation('shop',operation)).reused,true);assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
 await assert.rejects(applyStockOperation('shop',{...operation,items:[{id:'last-item',quantity:2}]}),{status:409});
 await assert.rejects(reserveInventory('shop','txn_shop',operation.items),{status:409});assert.equal(await releaseInventory('shop','txn_shop'),false);
 assert.equal((await archiveShop()).archivedOperations,0);assert.equal((await getClientSite('shop')).inventoryArchive.operationCount,1);
});
test('archive keeps held reservations and recent operations in the active journal',async t=>{
 const f=fixture(t,3);await prepareReservation(f);const {applyStockOperation}=await import('./inventory-operations.mjs');await applyStockOperation('shop',{kind:'adjustment',referenceId:'recent_adjustment',items:[{id:'last-item',quantity:1}],direction:1});
 const before=await getClientSite('shop');assert.equal((await archiveShop()).archivedOperations,0);assert.deepEqual(await getClientSite('shop'),before);
 assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'held');
});
test('archived released reservations cannot be reused and a new checkout remains available',async t=>{
 const f=fixture(t,2);await prepareReservation(f);const {releaseInventory,reserveInventory}=await import('./inventory-reservations.mjs');await releaseInventory('shop','txn_shop');await ageInventoryJournal();
 assert.equal((await archiveShop()).archivedReservations,1);assert.equal(await releaseInventory('shop','txn_shop'),false);
 await assert.rejects(reserveInventory('shop','txn_shop',[{id:'last-item',quantity:1}]),{status:409});
 await reserveInventory('shop','new_checkout',[{id:'last-item',quantity:1}]);assert.equal(Object.values((await getClientSite('shop')).stockReservations)[0].state,'held');assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
});
test('an archived refund can be repeated without restoring stock twice',async t=>{
 const f=fixture(t,2);await f.prepare();const {applyStockOperation}=await import('./inventory-operations.mjs');const operation={kind:'sale',referenceId:'sale_for_refund',items:[{id:'last-item',quantity:1}]};
 await applyStockOperation('shop',operation);await applyStockOperation('shop',{...operation,kind:'refund',direction:1});await ageInventoryJournal();assert.equal((await archiveShop()).archivedOperations,2);
 assert.equal((await applyStockOperation('shop',{...operation,kind:'refund',direction:1})).reused,true);assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
 const {findStockOperation}=await import('./inventory-archive.mjs');const {stockOperationId}=await import('./inventory-operations.mjs');assert.equal((await findStockOperation(await getClientSite('shop'),stockOperationId('sale','sale_for_refund'))).deltas[0].quantityDelta,-1);
});
test('missing archived evidence blocks an old sale instead of guessing it never happened',async t=>{
 const f=fixture(t,3);await f.prepare();const {applyStockOperation}=await import('./inventory-operations.mjs');const operation={kind:'sale',referenceId:'missing_archive',items:[{id:'last-item',quantity:1}]};
 await applyStockOperation('shop',operation);await ageInventoryJournal();await archiveShop();const key=[...f.rows.keys()].find(key=>key.includes('/inventory-archive-records/'));f.rows.delete(key);
 await assert.rejects(applyStockOperation('shop',operation),{status:503});assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
});
test('a missing or altered archive index fails closed before a new operation in that bucket',async t=>{
 const f=fixture(t,3);await f.prepare();const {applyStockOperation,stockOperationId}=await import('./inventory-operations.mjs');const original={kind:'sale',referenceId:'bucket_source',items:[{id:'last-item',quantity:1}]};
 await applyStockOperation('shop',original);await ageInventoryJournal();await archiveShop();const key=[...f.rows.keys()].find(key=>key.includes('/inventory-archive-index/')),saved=structuredClone(f.rows.get(key));
 f.rows.get(key).data.entries={};await assert.rejects(applyStockOperation('shop',original),{status:503});f.rows.set(key,saved);
 const bucket=stockOperationId('sale','bucket_source').slice(0,2);let reference;for(let i=0;i<10000;i++){if(stockOperationId('sale',`new-${i}`).startsWith(bucket)){reference=`new-${i}`;break}}assert.ok(reference);f.rows.delete(key);
 await assert.rejects(applyStockOperation('shop',{...original,referenceId:reference}),{status:503});assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
});
test('failed archive copying leaves every active marker intact and retry verifies the same immutable evidence',async t=>{
 const f=fixture(t,3);await f.prepare();const {applyStockOperation}=await import('./inventory-operations.mjs');await applyStockOperation('shop',{kind:'sale',referenceId:'copy_failure',items:[{id:'last-item',quantity:1}]});await ageInventoryJournal();const before=await getClientSite('shop');
 const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let broken=true;
 t.mock.method(proto,'setJSON',async function(key,value,options){const result=await write.call(this,key,value,options);if(key.includes('/inventory-archive-records/')&&broken){broken=false;throw new Error('copy response lost')};return result});
 await assert.rejects(archiveShop());assert.deepEqual(await getClientSite('shop'),before);assert.equal((await archiveShop()).archivedOperations,1);assert.equal([...f.rows.keys()].filter(key=>key.includes('/inventory-archive-records/')).length,1);
});
test('a concurrent site edit prevents archive pruning while preserving copied evidence for retry',async t=>{
 const f=fixture(t,3);await f.prepare();const {applyStockOperation}=await import('./inventory-operations.mjs');await applyStockOperation('shop',{kind:'sale',referenceId:'cas_failure',items:[{id:'last-item',quantity:1}]});await ageInventoryJournal();const before=await getClientSite('shop');
 const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let race=true;
 t.mock.method(proto,'setJSON',async function(key,value,options){if(key==='sites/shop.json'&&value.inventoryArchive&&race){race=false;await write.call(this,key,{...before,revision:before.revision+1,business:{name:'concurrent edit'}})}return write.call(this,key,value,options)});
 await assert.rejects(archiveShop(),{status:409});assert.equal(Object.keys((await getClientSite('shop')).stockOperations).length,1);assert.equal((await getClientSite('shop')).business.name,'concurrent edit');
 assert.equal((await archiveShop()).archivedOperations,1);assert.equal((await getClientSite('shop')).business.name,'concurrent edit');
});
test('a lost final archive commit response can retry without deleting or counting the same evidence twice',async t=>{
 const f=fixture(t,3);await f.prepare();const {applyStockOperation}=await import('./inventory-operations.mjs');await applyStockOperation('shop',{kind:'sale',referenceId:'commit_failure',items:[{id:'last-item',quantity:1}]});await ageInventoryJournal();
 const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;let broken=true;t.mock.method(proto,'setJSON',async function(key,value,options){const result=await write.call(this,key,value,options);if(key==='sites/shop.json'&&value.inventoryArchive&&broken){broken=false;throw new Error('commit response lost')};return result});
 await assert.rejects(archiveShop());assert.equal((await archiveShop()).archivedOperations,0);assert.equal((await getClientSite('shop')).inventoryArchive.operationCount,1);
 assert.equal((await applyStockOperation('shop',{kind:'sale',referenceId:'commit_failure',items:[{id:'last-item',quantity:1}]})).reused,true);
});
test('business edits cannot disable or replace the server-owned archive index',async t=>{
 const f=fixture(t,3);await f.prepare();const {applyStockOperation}=await import('./inventory-operations.mjs');await applyStockOperation('shop',{kind:'sale',referenceId:'retained_index',items:[{id:'last-item',quantity:1}]});await ageInventoryJournal();await archiveShop();
 const site=await getClientSite('shop'),{saveClientSite}=await import('./client-store.mjs');const altered={...site,revision:site.revision+1,business:{name:'legitimate edit'},inventoryArchive:{version:1,buckets:{},operationCount:0,reservationCount:0}};
 await saveClientSite(altered);assert.deepEqual((await getClientSite('shop')).inventoryArchive,site.inventoryArchive);
 assert.equal((await applyStockOperation('shop',{kind:'sale',referenceId:'retained_index',items:[{id:'last-item',quantity:1}]})).reused,true);
});
test('old webhook retries and in-person cancellations remain safe after their inventory evidence is archived',async t=>{
 const f=fixture(t,3);await prepareReservation(f);assert.equal((await webhook(webhookRequest('evt_before_archive'))).status,200);await ageInventoryJournal();await archiveShop();
 assert.equal((await webhook(webhookRequest('evt_after_archive'))).status,200);assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
 assert.equal((await webhook(asyncCheckoutRequest('evt_fail_after_archive'))).status,200);assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
});
test('archive maintenance is bounded, excludes invalid consumed evidence, and respects its time budget',async t=>{
 const f=fixture(t);await prepareReservation(f);const site=await getClientSite('shop');const row=Object.values(site.stockReservations)[0];row.state='consumed';row.consumedAt=new Date(Date.now()-40*86400000).toISOString();await clientSiteStore().setJSON('sites/shop.json',site);
 const result=await archiveShop();assert.equal(result.archivedReservations,0);assert.equal(result.skippedCount,1);assert.equal(Object.keys((await getClientSite('shop')).stockReservations).length,1);
 let tick=0;const now=Date.now();await assert.rejects(archiveShop({clock:()=>now+(tick+=100),budgetMs:50}),{status:503});
});
test('archival frees space from a full 5000-operation journal in a bounded 50-record batch',async t=>{
 const f=fixture(t,3);await f.prepare();const site=await getClientSite('shop'),old=new Date(Date.now()-40*86400000).toISOString();
 site.stockOperations={};for(let i=0;i<5000;i++){const referenceId=`historical-${i}`,id=crypto.createHash('sha256').update(`adjustment:${referenceId}`).digest('hex');site.stockOperations[id]={id,kind:'adjustment',referenceId,fingerprint:crypto.createHash('sha256').update(JSON.stringify({kind:'adjustment',referenceId,lines:[{id:'last-item',quantity:1}],direction:1})).digest('hex'),deltas:[],appliedAt:old}}
 await clientSiteStore().setJSON('sites/shop.json',site);const {applyStockOperation}=await import('./inventory-operations.mjs');
 await assert.rejects(applyStockOperation('shop',{kind:'sale',referenceId:'after_capacity',items:[{id:'last-item',quantity:1}]}),{status:503});
 const result=await archiveShop();assert.equal(result.archivedOperations,50);assert.equal(result.remainingEligible,4950);
 assert.equal(Object.keys((await getClientSite('shop')).stockOperations).length,4950);assert.equal((await getClientSite('shop')).catalog[0].inventory,3);
 await applyStockOperation('shop',{kind:'sale',referenceId:'after_capacity',items:[{id:'last-item',quantity:1}]});assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
});
test('pay-at-business cancellation and payment replays use their archived closed reservations',async t=>{
 const f=fixture(t,3);await preparePayAtBusiness(f);const cancelled=await placeInPersonOrder(),paid=await placeInPersonOrder();
 assert.equal((await commerceAdmin(orderAction(cancelled,'cancel_in_person'))).status,200);assert.equal((await commerceAdmin(orderAction(paid,'mark_paid'))).status,200);
 await ageInventoryJournal();const result=await archiveShop();assert.equal(result.archivedReservations,2);assert.equal(result.archivedOperations,1);
 assert.equal((await commerceAdmin(orderAction(cancelled,'cancel_in_person'))).status,200);assert.equal((await commerceAdmin(orderAction(cancelled,'mark_paid'))).status,409);
 assert.equal((await commerceAdmin(orderAction(paid,'mark_paid'))).status,200);assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
});
test('POS recovery and auxiliary cleanup can verify stock evidence after archival',async t=>{
 const f=fixture(t,3);await f.prepare();const response=await sale(saleRequest());const {record}=await response.json(),id=record.transactionId;const old=await ageInventoryJournal();
 const store=clientCommerceStore();for(const group of ['orders','transactions']){const key=commerceKey('shop',group,id);await store.setJSON(key,{...await store.get(key),inventoryAppliedAt:old})}
 await archiveShop();await store.setJSON(commerceKey('shop','pos-processing',id),{transactionId:id});
 assert.equal((await healthForShop()).pos.cleanupEligibleCount,1);
 const {recoverPosOrder}=await import('./pos-recovery.mjs');await recoverPosOrder('shop',id);assert.equal((await getClientSite('shop')).catalog[0].inventory,2);
});
test('archival endpoint requires catalog permissions and returns private batch counts',async t=>{
 const f=fixture(t,3);await f.prepare();await sale(saleRequest());await ageInventoryJournal();const {default:handler}=await import('../functions/client-inventory-health.mjs');
 const req=(origin='https://webfactorypr.com')=>new Request('https://webfactorypr.com/.netlify/functions/client-inventory-health',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',action:'archive_journal'})});
 assert.equal((await handler(req('https://foreign.invalid'))).status,403);
 globalThis.netlifyIdentityContext={user:{email:'other@example.invalid',app_metadata:{}}};assert.equal((await handler(req())).status,403);
 globalThis.netlifyIdentityContext={user:{email:'owner@example.invalid',app_metadata:{}}};const response=await handler(req());assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'no-store');assert.equal((await response.json()).archivedOperations,1);
});
test('a corrupted archive copy cannot publish its index or prune active inventory evidence',async t=>{
 const f=fixture(t,3);await f.prepare();const {applyStockOperation}=await import('./inventory-operations.mjs');await applyStockOperation('shop',{kind:'sale',referenceId:'corrupt_copy',items:[{id:'last-item',quantity:1}]});await ageInventoryJournal();const before=await getClientSite('shop');
 const proto=Object.getPrototypeOf(clientCommerceStore()),write=proto.setJSON;t.mock.method(proto,'setJSON',async function(key,value,options){return write.call(this,key,key.includes('/inventory-archive-records/')?{...value,value:{...value.value,fingerprint:'corrupted'}}:value,options)});
 await assert.rejects(archiveShop(),{status:503});assert.deepEqual(await getClientSite('shop'),before);
});
test('a repeated delayed-payment failure safely projects its already archived released reservation',async t=>{
 const f=fixture(t,3);await prepareReservation(f);assert.equal((await webhook(asyncCheckoutRequest('evt_failed_before_archive'))).status,200);await ageInventoryJournal();assert.equal((await archiveShop()).archivedReservations,1);
 assert.equal((await webhook(asyncCheckoutRequest('evt_failed_after_archive'))).status,200);
 const site=await getClientSite('shop');assert.equal(Object.keys(site.stockReservations).length,0);assert.equal(site.catalog[0].inventory,3);assert.equal((await clientCommerceStore().get(commerceKey('shop','transactions','txn_shop'))).paymentStatus,'failed');
});

test('cashier cannot bypass POS adjustment permissions in direct or idempotent sale; no stock or marker writes',async t=>{
 const f=fixture(t,5);f.site.members[0].role='cashier';await f.prepare();
 for(const handler of [sale,idempotentSale,posCheckout,terminalSale])for(const field of ['discountCents','tipCents']){
  const response=await handler(new Request('https://webfactorypr.com/.netlify/functions/client-pos-sale',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',saleAttemptId:'permissions-12345',items:[{id:'last-item',quantity:1}],paymentMethod:'cash',[field]:100})}));
  assert.equal(response.status,403);
 }
 assert.equal((await getClientSite('shop')).catalog[0].inventory,5);assert.equal([...f.rows.keys()].filter(key=>/pos-attempts|transactions|receipts/.test(key)).length,0);
});

async function placeKioskCounterOrder(site, paymentProvider, configuration) {
 const {kioskCheckoutPayload}=await import('./kiosk.mjs');
 const {performCheckout}=await import('../functions/create-client-checkout.mjs');
 const request=inPersonCheckoutRequest();
 const payload=kioskCheckoutPayload(site,{}, {...await request.json(),paymentProvider},configuration);
 const placed=await performCheckout(new Request(request.url,{
   method:'POST',headers:request.headers,body:JSON.stringify(payload)
 }),{kiosk:true,kioskQr:true});
 assert.equal(placed.status,200);
 return (await placed.json()).transactionId;
}

test('manual ATH kiosk orders stay unpaid until collection and retain their method after retry',async t=>{
 const f=fixture(t,2);
 f.site.servicePlan={billingModel:'complimentary'};
 f.site.paymentRules.productPayment='online';
 await f.prepare();
 const id=await placeKioskCounterOrder(f.site,'manual_ath',{orderMethods:['manual_ath']});
 const read=()=>clientCommerceStore().get(commerceKey('shop','orders',id));
 const pending=await read();
 assert.equal(pending.paymentMethod,'manual_ath');
 assert.equal(pending.paymentStatus,'due');
 assert(!pending.receiptId);
 for(let attempt=0;attempt<2;attempt++){
   const request=orderAction(id,'mark_paid');
   const body={...await request.json(),cash:true};
   const result=await commerceAdmin(new Request(request.url,{method:'POST',headers:request.headers,body:JSON.stringify(body)}));
   assert.equal(result.status,200);
 }
 const paid=await read();
 assert.equal(paid.paymentMethod,'manual_ath');
 assert.equal(paid.paymentStatus,'paid_in_person');
 assert(paid.cashConfirmedBy);
 assert(paid.receiptId);
 assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
 assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,1);
});

test('authorized kiosk cash confirmation audits the collector and settles the original stock and receipt only once',async t=>{
 const f=fixture(t,2);await preparePayAtBusiness(f);
 const id=await placeKioskCounterOrder(f.site,'in_person');
 const request=()=>new Request('https://webfactorypr.com/.netlify/functions/client-commerce-admin',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',kind:'order',transactionId:id,action:'mark_paid',cash:true})});
 const results=await Promise.all([commerceAdmin(request()),commerceAdmin(request())]);assert(results.some(r=>r.status===200));assert(results.every(r=>[200,409].includes(r.status)));assert.equal((await commerceAdmin(request())).status,200);const record=await clientCommerceStore().get(commerceKey('shop','orders',id));assert.equal(record.paymentStatus,'paid_in_person');assert.equal(record.paymentMethod,'cash');assert(record.cashConfirmedBy);assert(record.receiptId);assert(record.inventoryAppliedAt);assert.equal((await getClientSite('shop')).catalog[0].inventory,1);assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,1);
});
test('kiosk booking cash receipt recovery preserves confirmed payment and creates one receipt',async t=>{
 const f=fixture(t);await f.prepare();const store=clientCommerceStore(),id='booking-cash-qr',record={siteId:'shop',transactionId:id,kind:'booking',channel:'kiosk',status:'confirmed',paymentStatus:'due',bookingTotalCents:100,amountTotal:100,subtotal:100,tax:0,items:[{name:'Service',quantity:1,unitAmount:100}],customer:{name:'Fixture',email:'fixture@example.invalid'},createdAt:new Date().toISOString()};await store.setJSON(commerceKey('shop','bookings',id),record);
 const {savePointsRules,customerPoints}=await import('./points.mjs'),shop=await getClientSite('shop');await savePointsRules(store,shop,{enabled:true,perDollar:10,rewardPoints:100,rewardCents:100,expiryMonths:0},Date.now()-1000);
 const proto=Object.getPrototypeOf(store),save=proto.setJSON;let failReceipt=true;t.mock.method(proto,'setJSON',async function(key,value,options){if(failReceipt&&key.includes('/v3/receipts/'))throw Error('Isolated receipt storage failure');return save.call(this,key,value,options)});
 const req=()=>new Request('https://webfactorypr.com/.netlify/functions/client-commerce-admin',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',kind:'booking',transactionId:id,action:'mark_paid',cash:true})});
 assert.equal((await commerceAdmin(req())).status,500);let row=await store.get(commerceKey('shop','bookings',id));assert.equal(row.paymentStatus,'paid_in_person');assert.equal(row.cashReceiptPending,true);const paidAt=row.paidAt;failReceipt=false;assert.equal((await commerceAdmin(req())).status,200);assert.equal((await commerceAdmin(req())).status,200);row=await store.get(commerceKey('shop','bookings',id));assert.equal(row.paidAt,paidAt);assert(row.receiptId);assert.equal(row.cashReceiptPending,false);assert.equal((await customerPoints(store,shop,record.customer)).balance,10,'an appointment paid at the business earns once');assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,1);
});


test('legacy null or invalid catalog prices cannot create a free POS sale or receipt',async t=>{
 const f=fixture(t,5);
 for(const price of [null,'not-a-number','1e309',-1,{}]){
  f.site.catalog[0].price=price;await f.prepare();
  assert.equal((await sale(saleRequest())).status,409);
  assert.equal((await getClientSite('shop')).catalog[0].inventory,5);
  assert.equal([...f.rows.keys()].filter(key=>key.includes('/v3/receipts/')).length,0);
 }
 f.site.catalog[0].price=0;await f.prepare();assert.equal((await sale(saleRequest())).status,200,'An intentionally free item remains valid');
});

test('an order with extras charges them, lowers one stock, and prints them on the receipt',async t=>{
 const f=fixture(t,4);f.site.paymentRules={productPayment:'in_person'};f.site.servicePlan={billingModel:'complimentary'};
 f.site.catalog[0]={...f.site.catalog[0],price:10,modifiers:[{id:'add',nameEn:'Extras',nameEs:'Extras',min:0,max:0,options:[{id:'cheese',nameEn:'Cheese',nameEs:'Queso',price:1.5},{id:'plain',nameEn:'No onion',nameEs:'Sin cebolla',price:0}]}]};await f.prepare();
 const {performCheckout}=await import('../functions/create-client-checkout.mjs'),store=clientCommerceStore(),items=[{id:'last-item',quantity:1},{id:'last-item',quantity:2,modifiers:['plain','cheese']}];
 const order=(lines)=>performCheckout(new Request('https://webfactorypr.com/.netlify/functions/create-client-checkout',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',lang:'es',items:lines,customer:{name:'Fixture',email:'fixture@example.invalid'}})}));
 assert.equal((await order([...items,{id:'last-item',quantity:2,modifiers:['plain']}])).status,409,'five units of four');assert.equal((await order([items[1],items[1]])).status,400);assert.equal((await order([{id:'last-item',quantity:1,modifiers:['other']}])).status,409);
 const placed=await order(items);assert.equal(placed.status,200,await placed.clone().text());const record=await store.get(commerceKey('shop','orders',(await placed.json()).transactionId));
 assert.deepEqual(record.items.map(item=>[item.name,item.quantity,item.unitAmount]),[['Product',1,1000],['Product (Queso, Sin cebolla)',2,1150]]);assert.equal(record.subtotal,3300);
 assert.equal((await commerceAdmin(orderAction(record.transactionId,'mark_paid'))).status,200);assert.equal((await getClientSite('shop')).catalog[0].inventory,1);
 assert.equal((await sale(saleRequest([{id:'last-item',quantity:1},{id:'last-item',quantity:1,modifiers:['cheese']}]))).status,409);
 assert.equal((await sale(saleRequest([{id:'last-item',quantity:1,modifiers:['cheese']}]))).status,200);assert.equal((await getClientSite('shop')).catalog[0].inventory,0);
 const receipts=[...f.rows.entries()].filter(([key])=>key.includes('/v3/receipts/')).map(([,row])=>row.data.items.map(item=>item.name));assert.deepEqual(receipts.flat().sort(),['Product','Product (Cheese)','Product (Queso, Sin cebolla)']);
});

test('an order for a table reaches the kitchen from the page and the counter, in any kind of business',async t=>{
 const f=fixture(t,5);f.site.paymentRules={productPayment:'in_person'};f.site.servicePlan={billingModel:'complimentary'};f.site.settings={tables:{enabled:true,count:6},fulfillment:{pickup:true}};await f.prepare();
 const {performCheckout}=await import('../functions/create-client-checkout.mjs'),store=clientCommerceStore();
 const order=extra=>performCheckout(new Request('https://webfactorypr.com/.netlify/functions/create-client-checkout',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',lang:'es',items:[{id:'last-item',quantity:1}],customer:{name:'Fixture',email:'fixture@example.invalid'},...extra})}));
 assert.equal((await order({tableNumber:7})).status,409);assert.equal((await order({})).status,409,'Without a table the usual method is required');
 const placed=await order({tableNumber:4});assert.equal(placed.status,200,await placed.clone().text());const id=(await placed.json()).transactionId,read=()=>store.get(commerceKey('shop','orders',id));
 let record=await read();assert.equal(record.tableNumber,4);assert.equal(record.fulfillment,undefined);assert.equal(record.queueNumber,undefined,'The kitchen waits for the payment');
 assert.equal((await commerceAdmin(orderAction(id,'mark_paid'))).status,200);record=await read();assert.equal(record.kitchenStatus,'received');assert.match(record.queueNumber,/^Q\d+$/);assert.equal(record.tableNumber,4);
 const counter=async extra=>sale(new Request('https://webfactorypr.com/.netlify/functions/client-pos-sale',{method:'POST',headers:{Origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({siteId:'shop',items:[{id:'last-item',quantity:1}],paymentMethod:'cash',...extra})}));
 assert.equal((await counter({tableNumber:9})).status,409);assert.equal((await getClientSite('shop')).catalog[0].inventory,4,'A wrong table sells nothing');
 assert.equal((await counter({tableNumber:2})).status,200);assert.equal((await counter({})).status,200);
 const sold=[...f.rows.entries()].filter(([key])=>key.includes('/shop/orders/')).map(([,row])=>row.data).filter(row=>row.source!=='in_person_order');
 assert.deepEqual(sold.map(row=>[row.tableNumber||0,row.kitchenStatus]).sort(),[[0,undefined],[2,'received']]);
 const receipts=[...f.rows.entries()].filter(([key])=>key.includes('/v3/receipts/')).map(([,row])=>row.data.tableNumber||0).sort();assert.deepEqual(receipts,[0,2,4]);
});
