import assert from 'node:assert/strict'
import test from 'node:test'
import {confirmStripeCheckout} from './checkout-confirmation.mjs'
import {readBuyerReceipt} from './buyer-receipt-access.mjs'
import {createReceiptRecord} from './webfactory-v3-domain.mjs'
import {createHash} from 'node:crypto'

let n=0
function fixture(change={},saved={}){
 const id='txn-'+ ++n,record={siteId:'shop',transactionId:id,paymentStatus:'pending',stripeAccountId:'acct_shop',stripeSessionId:'cs_'+n,amountTotal:1200,...saved}
 const session={id:record.stripeSessionId,status:'complete',payment_status:'paid',currency:'usd',amount_total:1200,metadata:{flow:'webfactory_client_commerce',site_id:'shop',transaction_id:id},
  payment_intent:{id:'pi_1',status:'succeeded',amount_received:1200,latest_charge:{paid:true,refunded:false,amount_refunded:0,disputed:false,created:1798700000}}}
 change.call?.(null,session)
 const calls=[],settled=[],locks=new Map()
 const store={setJSON:async(key,value,options)=>options?.onlyIfNew&&locks.has(key)?{modified:false}:(locks.set(key,value),{modified:true}),get:async key=>locks.get(key)||null,getWithMetadata:async key=>({data:locks.get(key),etag:'x'}),delete:async key=>{locks.delete(key)}}
 const options={store,client:{checkout:{sessions:{retrieve:async(...args)=>{calls.push(args);return session}}}},finalize:async input=>{settled.push(input);record.paymentStatus='paid'},clock:()=>1e6}
 return {record,calls,settled,locks,options,run:(more={})=>confirmStripeCheckout(record,{...options,...more})}
}
test('a payment Stripe confirms is settled once, on the business account and with its real time',async()=>{
 const f=fixture();assert.equal(await f.run(),true)
 assert.deepEqual(f.calls[0].slice(0,1).concat(f.calls[0][2]),[f.record.stripeSessionId,{stripeAccount:'acct_shop'}])
 assert.equal(f.settled.length,1);assert.equal(f.settled[0].session.payment_intent,'pi_1');assert.equal(f.settled[0].account,'acct_shop');assert.equal(f.settled[0].created,1798700000);assert.equal(f.locks.size,0)
 assert.equal(await f.run({clock:()=>9e6}),false,'A paid sale never asks again');assert.equal(f.calls.length,1)
})
test('anything that does not match the saved sale stays pending',async t=>{
 t.mock.method(console,'error',()=>{})
 for(const change of [s=>s.payment_status='unpaid',s=>s.status='open',s=>s.id='cs_other',s=>s.amount_total=1,s=>s.currency='eur',s=>s.metadata.site_id='other',s=>s.metadata.transaction_id='other',s=>s.metadata.flow='x',s=>s.payment_intent=null,
  s=>s.payment_intent.status='processing',s=>s.payment_intent.amount_received=1,s=>s.payment_intent.latest_charge.refunded=true,s=>s.payment_intent.latest_charge.amount_refunded=5,s=>s.payment_intent.latest_charge.disputed=true]){
  const f=fixture(change);assert.equal(await f.run(),false);assert.equal(f.settled.length,0)
 }
})
test('only a pending card sale is asked about, and not on every poll',async()=>{
 for(const saved of [{paymentStatus:'paid'},{paymentStatus:'due'},{paymentStatus:'failed'},{stripeSessionId:''},{stripeAccountId:''}]){const f=fixture({},saved);assert.equal(await f.run(),false);assert.equal(f.calls.length,0)}
 const f=fixture(s=>s.payment_status='unpaid');await f.run();await f.run({clock:()=>1e6+2000});assert.equal(f.calls.length,1);await f.run({clock:()=>1e6+4000});assert.equal(f.calls.length,2)
})
test('a split sale compares only the card part',async()=>{
 const f=fixture(s=>{s.amount_total=700;s.payment_intent.amount_received=700},{stripeCents:700});assert.equal(await f.run(),true)
})
test('a notice in progress wins and a Stripe outage changes nothing',async t=>{
 const f=fixture();f.locks.set('locks/commerce/shop',{owner:'webhook',expiresAt:Date.now()+60000});assert.equal(await f.run(),true);assert.equal(f.settled.length,0)
 const log=t.mock.method(console,'error',()=>{}),down=fixture();assert.equal(await down.run({client:{checkout:{sessions:{retrieve:async()=>{throw new Error('secret detail')}}}}}),false);assert(!JSON.stringify(log.mock.calls[0].arguments).includes('secret'))
})
test('the waiting page gets the receipt as soon as Stripe confirms it',async()=>{
 const token='b'.repeat(32),f=fixture({}, {buyerReceiptHash:createHash('sha256').update('b'.repeat(32)).digest('hex'),customer:{email:'a@example.invalid'},receiptId:'r'})
 const store={get:async key=>key.startsWith('buyer-receipts/')?{siteId:'shop',transactionId:f.record.transactionId,expiresAt:Date.now()+1e6}:f.record}
 const read=confirm=>readBuyerReceipt(token,{store,confirm,slug:'shop',readSite:async()=>({siteId:'shop',slug:'shop',business:{name:'Shop'},catalog:[],employees:[]}),readReceipt:async()=>({siteId:'shop',transactionId:f.record.transactionId,receiptId:'r',paymentStatus:'paid',total:1200,customer:{email:'a@example.invalid'},items:[]})})
 assert.deepEqual(await read(),{status:'pending'})
 const result=await read(record=>confirmStripeCheckout(record,f.options));assert.equal(result.status,'ready');assert.equal(result.receipt.total,1200)
 await assert.rejects(readBuyerReceipt('c'.repeat(32),{store,confirm:()=>assert.fail('asked without a valid link')}),{status:404})
})
test('a card receipt names the card, not the state of the payment',()=>{
 const base={transactionId:'t',paymentStatus:'paid',items:[]},method=extra=>createReceiptRecord({siteId:'s',transaction:{...base,...extra}}).paymentMethod
 assert.equal(method({stripePaymentIntentId:'pi_1'}),'card');assert.equal(method({paymentMethod:'ath_movil'}),'ath_movil');assert.equal(method({paymentMethod:'cash_qr',stripePaymentIntentId:'pi_1'}),'cash_qr')
})
