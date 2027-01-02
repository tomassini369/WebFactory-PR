import test from 'node:test'
import assert from 'node:assert/strict'
import {bookingsToday,byRelevance,lowStock,needsReview,upcomingForEmployee} from '../../shared/portal-today.mjs'

const zone='America/Puerto_Rico',now=Date.parse('2026-12-30T14:20:00Z')
test('today follows the business time zone and ignores inactive bookings',()=>{
  const rows=[
    {transactionId:'late',status:'confirmed',start:'2026-12-31T03:30:00Z'},
    {transactionId:'done',status:'completed',start:'2026-12-30T13:00:00Z'},
    {transactionId:'next',status:'confirmed',start:'2026-12-30T15:00:00Z'},
    {transactionId:'cancelled',status:'cancelled',start:'2026-12-30T16:00:00Z'},
    {transactionId:'yesterday',status:'confirmed',start:'2026-12-30T03:30:00Z'},
    {transactionId:'invalid',status:'confirmed',start:'not a date'},
  ]
  const day=bookingsToday(rows,zone,now)
  assert.deepEqual([day.total,day.done,day.next.transactionId],[3,1,'next'])
  assert.deepEqual(bookingsToday([],zone,now),{total:0,done:0,next:null})
  assert.equal(bookingsToday(undefined,zone,now).total,0)
})
test('review covers only records with a pending decision',()=>{
  const rows=[{status:'confirmed',paymentStatus:'due'},{status:'payment_review_required'},{status:'pending_approval'},{status:'confirmed',paymentStatus:'paid'},{status:'cancelled',paymentStatus:'due'}]
  assert.deepEqual(rows.map(needsReview),[true,true,true,false,false])
})
test('low stock counts tracked products at or under their alert',()=>{
  const item=(id,inventory,extra={})=>({id,type:'product',active:true,trackInventory:true,inventory,lowStockThreshold:3,...extra})
  const {tracked,low}=lowStock([item('low',3),item('out',0),item('ok',4),item('untracked',0,{trackInventory:false}),{id:'service',type:'service'}])
  assert.equal(tracked,3)
  assert.deepEqual(low.map(row=>row.id),['low','out'])
})
test('an employee keeps only their own open future bookings, nearest first',()=>{
  const row=(transactionId,start,extra={})=>({transactionId,employeeId:'one',status:'confirmed',start,...extra})
  const rows=[row('later','2027-01-02T14:00:00Z'),row('soon','2026-12-30T18:00:00Z'),row('past','2026-12-29T14:00:00Z'),row('gone','2027-01-03T14:00:00Z',{status:'cancelled'}),row('other','2027-01-03T14:00:00Z',{employeeId:'two'})]
  assert.deepEqual(upcomingForEmployee(rows,'one',now).map(item=>item.transactionId),['soon','later'])
  assert.deepEqual(upcomingForEmployee([{employeeId:'',status:'confirmed',start:'2027-01-03T14:00:00Z'}],'',now),[])
})
test('activity starts with the nearest upcoming date',()=>{
  const rows=['2027-01-02T00:00:00Z','2026-12-28T00:00:00Z','2026-12-30T18:00:00Z','2026-12-30T10:00:00Z'].map(date=>({date}))
  assert.deepEqual(rows.sort(byRelevance(now)).map(row=>row.date.slice(0,13)),['2026-12-30T18','2027-01-02T00','2026-12-30T10','2026-12-28T00'])
})
