import test from 'node:test';
import assert from 'node:assert/strict';
import {storefrontFulfillmentSettings,normalizeFulfillmentSettings,resolveStorefrontFulfillment,normalizeDeliveryAddress,normalizeTrackingUrl,updateStorefrontFulfillment,publicStorefrontFulfillment} from '../../shared/storefront-fulfillment.mjs';
const site={business:{name:'QA',address:'Calle A, San Juan',locations:[]},settings:{fulfillment:{pickup:true}}};
test('pickup is disabled by default and existing checkout flows remain unchanged',()=>{
 assert.deepEqual(storefrontFulfillmentSettings({}),{pickup:false,shipping:false,delivery:false,onsite:false});
 assert.equal(resolveStorefrontFulfillment({}, {kind:'order'}),undefined);
 assert.equal(resolveStorefrontFulfillment(site,{kind:'booking'}),undefined);
 assert.equal(resolveStorefrontFulfillment(site,{kind:'order',kiosk:true}),undefined);
 assert.throws(()=>resolveStorefrontFulfillment({}, {kind:'order',requested:{method:'pickup'}}),{status:409});
});
test('pickup uses authorized merchant address, not client-supplied address',()=>{
 const record=resolveStorefrontFulfillment(site,{kind:'order',requested:{method:'pickup',address:'untrusted'}});
 assert.deepEqual(record,{method:'pickup',status:'received',locationId:'',locationName:'QA',address:'Calle A, San Juan'});
 assert.throws(()=>resolveStorefrontFulfillment(site,{kind:'order',requested:{method:'shipping'}}),{status:400});
 const branches={...site,business:{...site.business,locations:[{id:'a',name:'A',address:'A Street'},{id:'b',active:false,address:'B Street'}]}};
 assert.equal(resolveStorefrontFulfillment(branches,{kind:'order',locationId:'a'}).address,'A Street');
 assert.throws(()=>resolveStorefrontFulfillment(branches,{kind:'order',locationId:'b'}),{status:409});
 assert.throws(()=>normalizeFulfillmentSettings({business:{locations:[{id:'x'}]}},{pickup:true}),{status:400});
 assert.deepEqual(normalizeFulfillmentSettings(site,{pickup:false}),{pickup:false,shipping:false,delivery:false,onsite:false});
});
test('pickup tracks fulfillment separately from verified payment and canonical order status',()=>{
 const order={kind:'order',channel:'storefront',paymentStatus:'paid',status:'confirmed',amountTotal:2000,fulfillment:resolveStorefrontFulfillment(site,{kind:'order'})};
 const preparing=updateStorefrontFulfillment(order,'preparing');
 assert.equal(preparing.status,'confirmed');assert.equal(preparing.amountTotal,2000);assert.equal(preparing.paymentStatus,'paid');
 assert.equal(updateStorefrontFulfillment(preparing,'ready').fulfillment.status,'ready');
 assert.throws(()=>updateStorefrontFulfillment(order,'completed'),{status:409});
 assert.throws(()=>updateStorefrontFulfillment({...order,paymentStatus:'due'},'preparing'),{status:409});
 assert.throws(()=>updateStorefrontFulfillment({...order,queueNumber:'X'},'preparing'),{status:409});
 assert.equal(publicStorefrontFulfillment({...order,queueNumber:'X',kitchenStatus:'ready'}).status,'ready');
 assert.equal(publicStorefrontFulfillment({kind:'order'}),undefined);
});

test('shipping and delivery are explicit opt-in and validate PR destination without exposing it publicly',()=>{
 const merchant={...site,settings:{fulfillment:{pickup:true,shipping:true,delivery:true}},paymentRules:{productPayment:'online'}};
 const address={street:'Calle A',municipality:'San Juan',postalCode:'00901',country:'PR'};
 assert.throws(()=>resolveStorefrontFulfillment(merchant,{kind:'order'}),{status:400});
 assert.throws(()=>resolveStorefrontFulfillment(merchant,{kind:'order',productsOnly:false,requested:{method:'shipping',address}}),{status:400});
 const f=resolveStorefrontFulfillment(merchant,{kind:'order',requested:{method:'shipping',address}});
 assert.equal(f.destination.postalCode,'00901');
 assert.deepEqual(publicStorefrontFulfillment({fulfillment:f}),{method:'shipping',status:'received'});
 assert.throws(()=>normalizeDeliveryAddress({...address,country:'US'}),{status:400});
 assert.throws(()=>normalizeDeliveryAddress({...address,municipality:'Unknown'}),{status:400});
 assert.throws(()=>normalizeDeliveryAddress({...address,postalCode:'90210'}),{status:400});
 const order={kind:'order',channel:'storefront',paymentStatus:'paid',status:'confirmed',fulfillment:f};
 const preparing=updateStorefrontFulfillment(order,'preparing');
 assert.throws(()=>updateStorefrontFulfillment(preparing,'shipped','javascript:alert(1)'),{status:400});
 const sent=updateStorefrontFulfillment(preparing,'shipped','https://carrier.example/track/1');
 assert.deepEqual(publicStorefrontFulfillment(sent),{method:'shipping',status:'shipped',trackingUrl:'https://carrier.example/track/1'});
 assert.throws(()=>updateStorefrontFulfillment(sent,'completed'),{status:409});
 assert.throws(()=>normalizeTrackingUrl('https://name:password@carrier.example/track'),{status:400});
});

test('direct delivery has its own progression; in-person payment cannot activate delivery',()=>{
 const merchant={...site,paymentRules:{productPayment:'online'},settings:{fulfillment:{delivery:true}}};
 const address={street:'Calle A',municipality:'Dorado',postalCode:'00646',country:'PR'};
 const fulfillment=resolveStorefrontFulfillment(merchant,{kind:'order',requested:{method:'delivery',address}});
 const order={kind:'order',channel:'storefront',status:'confirmed',paymentStatus:'paid',fulfillment};
 const preparing=updateStorefrontFulfillment(order,'preparing');
 const dispatched=updateStorefrontFulfillment(preparing,'out_for_delivery');
 assert.equal(updateStorefrontFulfillment(dispatched,'completed').fulfillment.status,'completed');
 assert.deepEqual(publicStorefrontFulfillment(dispatched),{method:'delivery',status:'out_for_delivery'});
 assert.throws(()=>normalizeFulfillmentSettings({...merchant,paymentRules:{productPayment:'in_person'}},{delivery:true}),{status:400});
});

test('on-site appointment uses private destination only when opted in and never changes kiosk or ordinary bookings',()=>{
 const merchant={...site,settings:{fulfillment:{onsite:true}}};
 const address={street:'Calle A',municipality:'San Juan',postalCode:'00901',country:'PR'};
 assert.equal(resolveStorefrontFulfillment(merchant,{kind:'booking',requested:{method:'business'}}),undefined);
 assert.equal(resolveStorefrontFulfillment(merchant,{kind:'booking',kiosk:true,requested:{method:'onsite',address}}),undefined);
 assert.throws(()=>resolveStorefrontFulfillment(site,{kind:'booking',requested:{method:'onsite',address}}),{status:409});
 assert.deepEqual(resolveStorefrontFulfillment(merchant,{kind:'booking',requested:{method:'onsite',address}}).destination,normalizeDeliveryAddress(address));
 assert.equal(publicStorefrontFulfillment({fulfillment:{method:'onsite',destination:address}}),undefined);
});

test('confirmed pins are private and limited to opted-in direct fulfillment',()=>{
 const merchant={...site,paymentRules:{productPayment:'online'},settings:{fulfillment:{delivery:true,shipping:true,onsite:true}}};
 const address={street:'Calle A',municipality:'Dorado',postalCode:'00646',country:'PR'};
 const location={point:{lat:18.45,lng:-66.1},instructions:'Side entrance'};
 for(const [kind,method] of [['order','delivery'],['booking','onsite']]){
  const result=resolveStorefrontFulfillment(merchant,{kind,requested:{method,address,location}});
  assert.deepEqual(result.location,location);
  assert(!JSON.stringify(publicStorefrontFulfillment({fulfillment:result})||{}).includes('Side entrance'));
  assert(!JSON.stringify(publicStorefrontFulfillment({fulfillment:result})||{}).includes('18.45'));
  for(const bad of [{point:{lat:40,lng:-74}},{point:{lat:'18.45',lng:-66.1}},{point:location.point,instructions:'x'.repeat(501)}])assert.throws(()=>resolveStorefrontFulfillment(merchant,{kind,requested:{method,address,location:bad}}),{status:400});
 }
 assert.equal(resolveStorefrontFulfillment(merchant,{kind:'order',requested:{method:'shipping',address,location}}).location,undefined);
 assert.equal(resolveStorefrontFulfillment(merchant,{kind:'booking',kiosk:true,requested:{method:'onsite',address,location}}),undefined);
});
