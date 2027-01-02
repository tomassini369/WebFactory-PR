import {cardRefundLeft,manualRefundLeft} from '../../shared/refunds.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {businessAnalytics} from '../../shared/business-analytics.mjs'
import {createAnalyticsHandler} from '../functions/client-analytics.mjs'

const timeZone='America/Puerto_Rico',now=Date.parse('2026-12-30T16:00:00Z')
let next=0
const sale=(extra={})=>({siteId:'a',transactionId:'t'+ ++next,kind:'order',status:'completed',paymentStatus:'paid',amountTotal:1000,createdAt:'2026-12-30T14:00:00Z',customer:{email:'ana@example.invalid'},items:[{name:'Cut',quantity:1,unitAmount:1000}],...extra})
const booking=(extra={})=>sale({kind:'booking',status:'confirmed',start:'2026-12-30T18:00:00Z',...extra})
const report=(records,from='2026-12-30',to=from)=>businessAnalytics(records,{from,to,timeZone,now})

test('refunds lower sales however the refund was recorded',()=>{
  const {totals}=report([sale(),sale({status:'partially_refunded',refundedAmount:400}),sale({status:'refunded',refundedAmount:1000}),sale({paymentStatus:'refunded'}),sale({paymentStatus:'due'}),sale({paymentStatus:'pending'})])
  assert.deepEqual(totals,{netCents:1600,refundCents:2400,count:2,averageCents:800})
})
test('days follow the business time zone and duplicates count once',()=>{
  const late=sale({paidAt:'2026-12-31T03:30:00Z'})
  assert.equal(report([late,late]).totals.netCents,1000)
  assert.equal(report([late],'2026-12-31').totals.netCents,0)
})
test('an unfinished day is compared with the same time of the day before',()=>{
  const {previous,partial}=report([sale({createdAt:'2026-12-29T14:00:00Z'}),sale({createdAt:'2026-12-29T22:00:00Z'})])
  assert.equal(partial,true);assert.equal(previous.netCents,1000)
  const full=report([sale({createdAt:'2026-12-27T22:00:00Z'})],'2026-12-28','2026-12-29')
  assert.deepEqual([full.partial,full.previous.from,full.previous.to,full.previous.netCents],[false,'2026-12-26','2026-12-27',1000])
})
test('payment methods keep split parts and always add up to net sales',()=>{
  const {methods,totals}=report([
    sale({paymentMethod:'cash'}),sale({paymentMethod:'manual_ath'}),sale({paymentProvider:'ath_movil'}),sale({stripePaymentIntentId:'pi_fixture'}),sale({paymentStatus:'paid_in_person'}),
    sale({paymentMethod:'cash_ath',cashCents:300,athCents:700,refundedAmount:500}),sale({paymentMethod:'cash_qr',splitMethod:'cash',manualCents:400,stripeCents:600})])
  assert.equal(methods.cash+methods.ath+methods.card+methods.other,totals.netCents)
  assert.deepEqual(methods,{card:1600,ath:2350,cash:1550,other:1000})
})
test('a card refund never lowers the part paid by hand',()=>{
  const split=extra=>sale({paymentMethod:'cash_qr',splitMethod:'cash',manualCents:400,stripeCents:600,status:'partially_refunded',...extra})
  assert.deepEqual(report([split({refundedAmount:600})]).methods,{card:0,ath:0,cash:400,other:0})
  assert.deepEqual(report([split({refundedAmount:250})]).methods,{card:350,ath:0,cash:400,other:0})
  assert.deepEqual(report([split({refundedAmount:900})]).methods,{card:0,ath:0,cash:100,other:0})
})
test('a refund by hand lowers the way it went back, and never the card part first',()=>{
  const split=extra=>sale({paymentMethod:'cash_qr',splitMethod:'cash',manualCents:400,stripeCents:600,status:'partially_refunded',...extra})
  assert.deepEqual(report([split({refundedAmount:150,manualRefunds:{cash:150,ath:0}})]).methods,{card:600,ath:0,cash:250,other:0})
  assert.deepEqual(report([split({refundedAmount:350,manualRefunds:{cash:0,ath:150}})]).methods,{card:400,ath:0,cash:250,other:0})
  assert.deepEqual(report([sale({paymentMethod:'cash_ath',cashCents:300,athCents:700,refundedAmount:400,manualRefunds:{cash:400,ath:0}})]).methods,{card:0,ath:600,cash:0,other:0})
  assert.deepEqual(report([sale({paymentMethod:'cash',status:'refunded',refundedAmount:1000,manualRefunds:{cash:1000,ath:0}})]).methods,{card:0,ath:0,cash:0,other:0})
})
test('what can be refunded by hand and by card never overlaps',()=>{
  const paid={paymentStatus:'paid_in_person',paymentMethod:'cash',amountTotal:1000},card={paymentStatus:'paid',amountTotal:1000},split={...card,splitMethod:'cash',manualCents:400,stripeCents:600}
  assert.deepEqual([manualRefundLeft(paid),cardRefundLeft(paid)],[1000,0]);assert.deepEqual([manualRefundLeft(card),cardRefundLeft(card)],[0,1000]);assert.deepEqual([manualRefundLeft({...card,paymentProvider:'ath_movil'}),cardRefundLeft({...card,paymentProvider:'ath_movil'})],[1000,0])
  assert.deepEqual([manualRefundLeft({...split,refundedAmount:350,manualRefunds:{cash:150}}),cardRefundLeft({...split,refundedAmount:350,manualRefunds:{cash:150}})],[250,400]);assert.equal(manualRefundLeft({...paid,paymentStatus:'due'}),0)
})
test('bookings are grouped by result and count only what was not collected',()=>{
  const {bookings,appointments}=report([
    booking(),booking({status:'completed'}),booking({start:'2026-12-30T13:00:00Z'}),
    booking({status:'no_show',paymentStatus:'due',bookingTotalCents:4000}),booking({status:'no_show',amountTotal:1000,bookingTotalCents:4000}),
    booking({status:'cancelled',paymentStatus:'cancelled'}),booking({status:'payment_pending',paymentStatus:'pending'}),
    booking({status:'partially_refunded',completedAt:'2026-12-30T15:00:00Z',refundedAmount:200,start:'2026-12-30T14:00:00Z'})])
  assert.deepEqual(bookings,{completed:2,upcoming:1,open:1,cancelled:1,no_show:2,total:7,cancelledCents:1000,noShowCents:7000})
  assert.equal(appointments.length,bookings.total)
})
test('a customer is new only without earlier activity',()=>{
  const at=createdAt=>({createdAt}),who=(email,phone='')=>({customer:{email,phone}})
  const {customers,sales}=report([sale({...at('2026-11-01T14:00:00Z'),...who('Old@example.invalid')}),sale(who('old@example.invalid')),sale(who('','787-555-0101')),sale(who('','(787) 555-0101')),sale(who(''))])
  assert.deepEqual(customers,{new:1,returning:1,unidentified:1})
  assert.deepEqual(sales.map(row=>row.customer),['returning','new','new',''])
  assert(!JSON.stringify(sales).includes('example.invalid'),'Contact details stay on the server')
})
test('busy hours use the appointment time and never count a booking payment twice',()=>{
  const {busy}=report([sale(),booking(),booking({status:'cancelled'}),sale({source:'booking_balance'})])
  assert.equal(busy.flat().reduce((a,b)=>a+b,0),2)
  assert.deepEqual([busy[3][10],busy[3][14]],[1,1])
})
test('chart points cover the whole period and add up to its total',()=>{
  const records=['2026-01-01','2026-06-15','2026-12-30'].map(day=>sale({createdAt:day+'T14:00:00Z'}))
  for(const [from,unit,size] of [['2026-12-30','hour',11],['2026-12-01','day',30],['2026-08-01','week',22],['2026-01-01','month',12]]) {
    const {chart,totals}=report(records,from,'2026-12-30')
    assert.deepEqual([chart.unit,chart.points.length],[unit,size]);assert.equal(chart.points.reduce((sum,point)=>sum+point.netCents,0),totals.netCents);assert.equal(chart.points.at(-1).to,'2026-12-30')
  }
})
test('items lose their share of a refund and other currencies are left out',()=>{
  const result=report([sale({refundedAmount:500}),sale({currency:'eur'})])
  assert.deepEqual(result.items,[{name:'Cut',quantity:1,netCents:500}]);assert.equal(result.otherCurrency,1)
})
test('dates are validated',()=>{
  for(const [from,to] of [['2026-02-30','2026-03-01'],['2026-12-31','2026-12-30'],['2025-01-01','2026-12-30'],[null,'2026-12-30']])assert.throws(()=>businessAnalytics([],{from,to,timeZone,now}),{status:400})
})
test('the endpoint needs the analytics permission, reads every page and never shows a partial total',async()=>{
  const url='https://example.com/?siteId=a&from=2026-12-01&to=2026-12-30',records={'a/orders/1':sale(),'a/orders/2':sale(),'a/bookings/3':booking()}
  const store={list:async function*({prefix}){for(const key of Object.keys(records))if(key.startsWith(prefix))yield {blobs:[{key}]}},get:async key=>records[key]}
  const asked=[],handler=createAnalyticsHandler({authorize:async(...args)=>{asked.push(args);return {site:{siteId:'a',settings:{timezone:timeZone}}}},getStore:()=>store,clock:()=>now})
  const response=await handler(new Request(url)),body=await response.json()
  assert.deepEqual(asked,[['a','analytics']]);assert.equal(body.report.totals.netCents,3000);assert.match(response.headers.get('cache-control'),/no-store/)
  const denied=createAnalyticsHandler({authorize:async()=>{throw Object.assign(new Error('Forbidden'),{status:403})},getStore:()=>{throw new Error('Storage must not be reached')}})
  assert.equal((await denied(new Request(url))).status,403)
  assert.equal((await handler(new Request('https://example.com/?siteId=a&from=x&to=y'))).status,400)
  assert.equal((await handler(new Request(url,{method:'POST'}))).status,405)
  records['a/orders/2']={siteId:'b'};assert.equal((await handler(new Request(url))).status,409)
})
