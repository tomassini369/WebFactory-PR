import test from 'node:test';
import assert from 'node:assert/strict';
import {storefrontFulfillmentSettings,normalizeFulfillmentSettings,resolveStorefrontFulfillment,updatePickupStatus,publicPickup} from '../../shared/storefront-fulfillment.mjs';
const site={business:{name:'QA',address:'Calle A, San Juan',locations:[]},settings:{fulfillment:{pickup:true}}};
test('pickup is disabled by default and existing checkout flows remain unchanged',()=>{
 assert.deepEqual(storefrontFulfillmentSettings({}),{pickup:false});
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
 assert.deepEqual(normalizeFulfillmentSettings(site,{pickup:false}),{pickup:false});
});
test('pickup tracks fulfillment separately from verified payment and canonical order status',()=>{
 const order={kind:'order',channel:'storefront',paymentStatus:'paid',status:'confirmed',amountTotal:2000,fulfillment:resolveStorefrontFulfillment(site,{kind:'order'})};
 const preparing=updatePickupStatus(order,'preparing');
 assert.equal(preparing.status,'confirmed');assert.equal(preparing.amountTotal,2000);assert.equal(preparing.paymentStatus,'paid');
 assert.equal(updatePickupStatus(preparing,'ready').fulfillment.status,'ready');
 assert.throws(()=>updatePickupStatus(order,'completed'),{status:409});
 assert.throws(()=>updatePickupStatus({...order,paymentStatus:'due'},'preparing'),{status:409});
 assert.throws(()=>updatePickupStatus({...order,queueNumber:'X'},'preparing'),{status:409});
 assert.equal(publicPickup({...order,queueNumber:'X',kitchenStatus:'ready'}).status,'ready');
 assert.equal(publicPickup({kind:'order'}),undefined);
});
