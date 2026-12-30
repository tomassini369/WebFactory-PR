import test from 'node:test'
import assert from 'node:assert/strict'
import {businessAnalytics} from '../../shared/business-analytics.mjs'
import {teamBookingId} from '../../shared/team-booking.mjs'
import {createAnalyticsHandler} from '../functions/client-analytics.mjs'
import {accountingReport,appendEntry,emptyLedger} from './business-accounting.mjs'
import {employeeSiteView} from './commercial-access.mjs'
import {saleProfessional} from './pos-permissions.mjs'

const now=Date.parse('2026-12-30T16:00:00Z'),employees=[{id:'ana',name:'Ana'},{id:'leo',name:'Leo'},{id:'out',name:'Sol',active:false}]
let next=0
const sale=(extra={})=>({siteId:'a',transactionId:'t'+ ++next,kind:'order',status:'completed',paymentStatus:'paid',amountTotal:1000,createdAt:'2026-12-30T14:00:00Z',items:[{name:'Gel',quantity:1,unitAmount:1000}],...extra})
const team=(records,{ledger,members}={},from='2026-12-30')=>businessAnalytics(records,{from,to:'2026-12-30',now,team:{employees,ledger,members}})
const assign=(ledger,transactionId,employeeId,id='assign-'+transactionId)=>appendEntry(ledger,{id,type:'allocation',transactionId,employeeId,date:'2026-12-30',revision:ledger.revision},{employees},'o')
const row=(report,id)=>report.team.people.find(person=>person.id===id)

test('appointments, register sales and balances count for whoever attended',()=>{
  const report=team([sale({kind:'booking',employeeId:'ana',status:'completed',start:'2026-12-30T13:00:00Z',tip:200}),sale({employeeId:'ana',source:'pos',refundedAmount:400}),sale({employeeId:'leo',source:'booking_balance',bookingTransactionId:'x'}),
    sale({kind:'booking',employeeId:'leo',status:'no_show',paymentStatus:'due',start:'2026-12-30T13:00:00Z'}),sale({employeeId:'ana',createdAt:'2026-12-29T14:00:00Z'}),sale()])
  assert.deepEqual(report.team.people.map(({id,netCents,tipCents,count,previousCents,completed,noShow})=>[id,netCents,tipCents,count,previousCents,completed,noShow]),[['ana',1600,200,2,1000,1,0],['leo',1000,0,1,0,0,1]])
  assert.deepEqual(report.team.unassigned,{netCents:1000,count:1})
  assert.equal(report.team.people.reduce((sum,person)=>sum+person.netCents,0)+report.team.unassigned.netCents,report.totals.netCents)
})
test('the Owner can assign, correct and see people who left',()=>{
  const one=sale({employeeId:teamBookingId,kind:'booking',status:'completed',start:'2026-12-30T13:00:00Z'}),old=sale({employeeId:'gone'}),off=sale({employeeId:'out'})
  assert.equal(team([one]).team.unassigned.count,1,'A shared agenda is nobody in particular')
  const ledger=assign(emptyLedger(),one.transactionId,'leo'),report=team([one,old,off],{ledger})
  assert.deepEqual([row(report,'leo').netCents,row(report,'leo').completed,report.sales[0].allocation],[1000,1,'assign-'+one.transactionId])
  assert.deepEqual([row(report,'gone').name,row(report,'gone').active,row(report,'out').name,row(report,'out').active],['',false,'Sol',false])
  const fixed=appendEntry(ledger,{id:'void-0001',type:'void',targetId:'assign-'+one.transactionId,note:'x',date:'2026-12-30',revision:1},{employees},'o')
  assert.equal(team([one],{ledger:fixed}).team.unassigned.count,1)
  // The downloads name the same person for the sale.
  assert.equal(accountingReport(ledger,[one],{employees},'2026-12-30','2026-12-30').sales[0].employeeId,'leo')
})
test('whoever charged is offered, never assumed',()=>{
  const report=team([sale({createdBy:'LEO@example.invalid'})],{members:[{email:'leo@example.invalid',employeeId:'leo'}]})
  assert.deepEqual([report.sales[0].employee,report.sales[0].suggested,report.sales[0].what,row(report,'leo').netCents],['','leo','Gel',0])
})
test('only the Owner receives sales by person',async()=>{
  const record=sale({employeeId:'ana',createdBy:'leo@example.invalid'}),reads=[]
  const store={async *list({prefix}){yield {blobs:prefix==='a/orders/'?[{key:'a/orders/1'}]:[]}},async get(key){reads.push(key);return key==='a/orders/1'?record:null}}
  const ask=role=>createAnalyticsHandler({getStore:()=>store,clock:()=>now,authorize:async()=>({site:{siteId:'a',employees},membership:{role}})})(new Request('https://example.invalid/?siteId=a&from=2026-12-30&to=2026-12-30')).then(response=>response.json())
  const other=await ask('manager');assert.equal(other.report.totals.netCents,1000);assert(!JSON.stringify(other).match(/"team"|employee|suggested|ana|leo/));assert.deepEqual(reads,['a/orders/1'])
  assert.equal((await ask('owner')).report.team.people[0].id,'ana')
})
test('a register sale names an active person; whoever does not collect only themselves',()=>{
  const check=(employeeId,membership={role:'owner'})=>saleProfessional({employees},membership,{employeeId})
  assert.deepEqual([check(undefined),check(''),check('ana'),check('ana',{role:'employee',employeeId:'ana'})],['','','ana','ana'])
  for(const id of ['out','nobody',{},7])assert.throws(()=>check(id),{status:400})
  assert.throws(()=>check('leo',{role:'employee',employeeId:'ana'}),{status:403});assert.throws(()=>check('leo',{role:'employee'}),{status:403})
})
test('whoever collects may name anyone in their branches and sees only the names',()=>{
  const people=[{id:'ana',name:'Ana',calendarId:'private',locationIds:['one']},{id:'leo',name:'Leo',phone:'private'},{id:'far',name:'Mar',locationIds:['two']},{id:'out',name:'Sol',active:false}]
  const site={siteId:'a',employees:people,business:{locations:[]}},desk={role:'employee',locationIds:['one'],permissions:{pos:true,collect:true}}
  assert.deepEqual(employeeSiteView(site,desk).posTeam,[{id:'ana',name:'Ana'},{id:'leo',name:'Leo'}]);assert.deepEqual(employeeSiteView(site,desk).employees,[])
  assert.equal(saleProfessional(site,desk,{employeeId:'leo'}),'leo');assert.throws(()=>saleProfessional(site,desk,{employeeId:'far'}),{status:403});assert.throws(()=>saleProfessional(site,desk,{employeeId:'out'}),{status:400})
  for(const permissions of [{pos:true},{collect:true},{}]) {
    const other={...desk,employeeId:'ana',permissions};assert.equal(employeeSiteView(site,other).posTeam,undefined)
    assert.equal(saleProfessional(site,other,{employeeId:'ana'}),'ana');assert.throws(()=>saleProfessional(site,other,{employeeId:'leo'}),{status:403})
  }
})
