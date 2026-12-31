import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {createPublicOrderTrackingHandler} from '../functions/public-order-tracking.mjs';

const token='a'.repeat(32);
const hash=crypto.createHash('sha256').update(token).digest('hex');
function fixture({fail=false, wrongSite=false, wrongRecord=false}={}){
 let reads=0;
 const handler=createPublicOrderTrackingHandler({
  getStore:()=>({get:async key=>key===`tracking/${hash}.json`?{siteId:'merchant-a',transactionId:'order-1'}:key.startsWith('merchant-a/orders/')?{siteId:wrongRecord?'merchant-b':'merchant-a',transactionId:'order-1',kind:'order',trackingHash:hash,status:'received',paymentStatus:'paid',items:[{name:'Item',quantity:1,privateField:'hidden'}]}:null}),
  getSite:async()=>{reads++;if(fail)throw new Error('unavailable');return {siteId:wrongSite?'merchant-b':'merchant-a',business:{name:'Merchant',logoAssetKey:'logo.png',privateField:'hidden'}}}
 });
 return {handler,reads:()=>reads};
}
const request=(query='')=>new Request(`https://example.test/tracking?token=${token}${query}`);
test('optional merchant brand is scoped to validated tracking token',async()=>{
 const f=fixture();
 const result=await f.handler(request('&brand=1'));
 const data=await result.json();
 assert.equal(result.status,200);
 assert.deepEqual(data.business,{name:'Merchant',logo:'/.netlify/functions/client-asset?siteId=merchant-a&key=logo.png',design:{templateSlug:'',primary:'',secondary:'',templateOverrides:[]}});
 assert.deepEqual(data.order.items,[{name:'Item',quantity:1}]);
 assert.equal(f.reads(),1);
});
test('old callers and invalid records do not trigger branding lookups',async()=>{
 const f=fixture();
 assert.equal('business' in await (await f.handler(request())).json(),false);
 assert.equal((await f.handler(new Request('https://example.test/tracking?token=invalid&brand=1'))).status,404);
 assert.equal(f.reads(),0);
 const other=fixture({wrongRecord:true});
 assert.equal((await other.handler(request('&brand=1'))).status,404);
 assert.equal(other.reads(),0);
});
test('branding outage and mismatched site leave tracking available',async()=>{
 for(const options of [{fail:true},{wrongSite:true}]){
  const f=fixture(options);
  const response=await f.handler(request('&brand=1'));
  assert.equal(response.status,200);
  assert.equal((await response.json()).business,null);
 }
});
