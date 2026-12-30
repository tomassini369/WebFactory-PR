import test from 'node:test'
import assert from 'node:assert/strict'
import {accountingReport,appendEntry,emptyLedger} from './business-accounting.mjs'
import {activeRecurring,withRecurring} from '../../shared/recurring-expenses.mjs'
import {moneyFlow} from '../../shared/money-flow.mjs'

const site={employees:[],catalog:[],settings:{timezone:'America/Puerto_Rico'}},NOW='2026-12-30T14:00:00Z'
let count=0
const add=(ledger,input,now=NOW)=>appendEntry(ledger,{id:'fixture-'+ ++count,revision:ledger.revision,...input},site,'qa',now)
const dates=(ledger,today)=>withRecurring(ledger.entries,today).filter(row=>row.recurringId).map(row=>row.date+' '+row.amountCents)
const rent=(date,extra={})=>({type:'recurring',description:'Renta',amountCents:90000,date,...extra})

test('a fixed expense is counted once a month up to today',()=>{
  const ledger=add(emptyLedger(),rent('2026-10-05'))
  assert.deepEqual(dates(ledger,'2026-12-30'),['2026-10-05 90000','2026-11-05 90000','2026-12-05 90000'])
  assert.deepEqual(dates(ledger,'2026-12-04'),['2026-10-05 90000','2026-11-05 90000'])
  assert.deepEqual(dates(ledger,'2026-10-04'),[])
  assert.equal(activeRecurring(ledger.entries,'2026-12-05')[0].next,'2027-01-05')
  assert.equal(activeRecurring(ledger.entries,'2026-12-04')[0].next,'2026-12-05')
  assert.equal(activeRecurring(ledger.entries,'2026-09-01')[0].next,'2026-10-05')
})
test('the 31st falls on the last day of shorter months',()=>{
  const ledger=add(emptyLedger(),rent('2026-12-31'))
  assert.deepEqual(dates(ledger,'2027-04-30'),['2026-12-31 90000','2027-01-31 90000','2027-02-28 90000','2027-03-31 90000','2027-04-30 90000'])
  assert.equal(activeRecurring(ledger.entries,'2027-02-01')[0].next,'2027-02-28')
})
test('a new amount keeps the day and leaves earlier months alone',()=>{
  let ledger=add(emptyLedger(),rent('2026-10-31'));const first=ledger.entries[0].id
  ledger=add(ledger,{type:'recurring',replacesId:first,amountCents:95000,date:'2026-12-10'})
  assert.deepEqual(dates(ledger,'2027-01-31'),['2026-10-31 90000','2026-11-30 90000','2026-12-31 95000','2027-01-31 95000'])
  assert.deepEqual(activeRecurring(ledger.entries,'2026-12-30').map(row=>[row.description,row.cents,row.day]),[['Renta',95000,31]])
  assert.throws(()=>add(ledger,{type:'recurring',replacesId:first,amountCents:1,date:'2026-12-11'}),{status:409})
  // Changed on the payment day itself: that day counts once, with the new amount.
  let same=add(emptyLedger(),rent('2026-11-10'));same=add(same,{type:'recurring',replacesId:same.entries[0].id,amountCents:80000,date:'2026-12-10'})
  assert.deepEqual(dates(same,'2026-12-30'),['2026-11-10 90000','2026-12-10 80000'])
})
test('stopping keeps what was already written, that day included',()=>{
  let ledger=add(emptyLedger(),rent('2026-11-10'));ledger=add(ledger,{type:'recurring_stop',targetId:ledger.entries[0].id,date:'2026-12-10'})
  assert.deepEqual(dates(ledger,'2027-03-01'),['2026-11-10 90000','2026-12-10 90000'])
  assert.deepEqual(activeRecurring(ledger.entries,'2026-12-30'),[])
  assert.throws(()=>add(ledger,{type:'recurring_stop',targetId:ledger.entries[0].id,date:'2026-12-11'}),{status:409})
})
test('one month can be removed without stopping the rest',()=>{
  let ledger=add(emptyLedger(),rent('2026-11-01'));const id=ledger.entries[0].id
  assert.throws(()=>add(ledger,{type:'void',targetId:id,note:'x',date:'2026-12-30'}),{status:409})
  assert.throws(()=>add(ledger,{type:'void',targetId:id+'_2027-01',note:'x',date:'2026-12-30'}),{status:409})
  ledger=add(ledger,{type:'void',targetId:id+'_2026-12',note:'Mes gratis',date:'2026-12-30'})
  const now=Date.parse(NOW),flow=moneyFlow([],ledger.entries,{now})
  assert.deepEqual(flow.months.map(row=>row.outCents),[0,0,0,0,90000,0])
  assert.equal(flow.months[4].expenses[0].fixed,true);assert.equal(flow.recurring.length,1)
})
test('reports count fixed expenses and refuse impossible ones',()=>{
  let ledger=add(emptyLedger(),rent('2026-11-01'));ledger=add(ledger,{type:'expense',category:'operations',description:'Luz',amountCents:5000,quantity:0,date:'2026-12-04'})
  const report=accountingReport(ledger,[],site,'2026-11-01','2027-01-31','',NOW)
  assert.equal(report.summary.operatingCents,185000);assert.equal(report.expenses.length,3)
  assert.throws(()=>add(emptyLedger(),rent('2025-12-29')),/12 meses/)
  assert.throws(()=>add(emptyLedger(),rent('2026-12-01',{amountCents:0})))
  assert.throws(()=>add(emptyLedger(),rent('2026-12-01',{description:' '})))
  assert.throws(()=>add(emptyLedger(),{type:'recurring_stop',targetId:'missing-1',date:'2026-12-01'}),{status:409})
})
test('an expense already written starts repeating the next month',()=>{
  let ledger=add(emptyLedger(),{type:'expense',category:'operations',description:'Luz',amountCents:18500,quantity:0,date:'2026-12-04'});const id=ledger.entries[0].id
  ledger=add(ledger,{type:'recurring',fromId:id,date:'2026-12-30'})
  assert.deepEqual(dates(ledger,'2027-02-04'),['2027-01-04 18500','2027-02-04 18500'])
  assert.throws(()=>add(ledger,{type:'recurring',fromId:id,date:'2026-12-30'}),{status:409})
  assert.throws(()=>add(ledger,{type:'recurring',fromId:'missing-1',date:'2026-12-30'}),{status:404})
  ledger=add(ledger,{type:'recurring',replacesId:ledger.entries[1].id,amountCents:20000,date:'2026-12-04'})
  assert.deepEqual(dates(ledger,'2027-01-31'),['2027-01-04 20000'])
})
