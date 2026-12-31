import assert from 'node:assert/strict'
import test from 'node:test'
import {orderProgress} from '../../shared/order-progress.mjs'
import {publicStorefrontFulfillment,updateStorefrontFulfillment} from '../../shared/storefront-fulfillment.mjs'

const order=(method,status,extra={})=>({kind:'order',channel:'storefront',status:'confirmed',paymentStatus:'paid',fulfillment:{method,status},...extra})

test('every step a business can record has its place on the line, and the last one is the end',()=>{
 for(const [method,states] of Object.entries({pickup:['received','preparing','ready','completed'],delivery:['received','preparing','out_for_delivery','completed'],shipping:['received','preparing','shipped']})){
  let record=order(method,'received')
  states.forEach((state,i)=>{
   if(i)record=updateStorefrontFulfillment(record,state,'https://tools.usps.com/go/demo')
   assert.deepEqual(orderProgress({...record,fulfillment:publicStorefrontFulfillment(record)}),{state,steps:states,step:i})
  })
  assert.throws(()=>updateStorefrontFulfillment(record,'returned'))
 }
})
test('a queue order without pickup details follows the kitchen',()=>{
 assert.equal(orderProgress({status:'confirmed',paymentStatus:'paid_in_person',kitchenStatus:'ready'}).step,2)
})
test('nothing moves before the payment, after a refund or once cancelled',()=>{
 for(const [paymentStatus,status,state] of [['due','confirmed','due'],['pending','payment_pending','confirming'],['refunded','confirmed','refunded'],['paid','refunded','refunded'],['paid','cancelled','cancelled'],['failed','payment_pending','cancelled']])
  assert.deepEqual(orderProgress(order('pickup','received',{paymentStatus,status})),{state,steps:[],step:-1})
})
test('a partial refund keeps the order moving and an unknown step claims nothing',()=>{
 assert.equal(orderProgress(order('delivery','out_for_delivery',{paymentStatus:'partially_refunded'})).step,2)
 assert.deepEqual(orderProgress({status:'confirmed',paymentStatus:'paid',kitchenStatus:''}),{state:'paid',steps:[],step:-1})
})
