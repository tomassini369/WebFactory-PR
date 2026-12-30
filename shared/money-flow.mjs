// Money in against money out, month by month. Money in is payments less refunds,
// without the tax and tips that are not the business's to keep. Money out is what
// was written down as paid. Material used from the shelf was already paid for when
// it was bought, so it is reported apart and never deducted twice.
import {amounts,localClock} from './business-analytics.mjs'
import {activeRecurring,withRecurring} from './recurring-expenses.mjs'

export const MONTHS=6
const fail=message=>Object.assign(new Error(message),{status:400})
const cents=value=>Math.max(0,Math.round(Number(value)||0))
const add=(rows,key)=>rows.reduce((total,row)=>total+row[key],0)
export const shiftMonth=(month,amount)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7))-1+amount,1)).toISOString().slice(0,7)
/** Identifier of the expense made from a cash register movement, so it is added once. */
export const cashEntryId=id=>'cash-'+id

/** First and last month shown. Months run up to the current one. */
export function monthRange(end,{timeZone='America/Puerto_Rico',now=Date.now()}={}) {
  const current=localClock(timeZone)(now).day.slice(0,7),last=end||current
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(last)||last>current||last<'2015-01')throw fail('Choose another month. / Elige otro mes.')
  return {current,last,first:shiftMonth(last,1-MONTHS)}
}

export function moneyFlow(records,ledger=[],{end,cash=[],timeZone='America/Puerto_Rico',now=Date.now()}={}) {
  const {current,last,first}=monthRange(end,{timeZone,now}),clock=localClock(timeZone),today=clock(now).day,entries=withRecurring(ledger,today)
  const voided=new Set(entries.filter(entry=>entry.type==='void').map(entry=>entry.targetId)),active=entries.filter(entry=>!voided.has(entry.id))
  const unique=[...new Map(records.map(record=>[record.transactionId,record])).values()],usd=unique.filter(record=>(record.currency||'usd').toLowerCase()==='usd')
  const sales=usd.flatMap(record=>{
    const value=amounts(record),paid=value&&clock(record.paidAt||record.createdAt)
    if(!paid)return []
    // Refunds do not say which part they return, so tax and tips drop in proportion.
    const kept=part=>value.gross?Math.round(Math.min(value.gross,cents(part))*value.net/value.gross):0
    const taxCents=kept(record.tax),tipCents=Math.min(value.net-taxCents,kept(record.tip))
    return [{month:paid.day.slice(0,7),booking:record.kind==='booking'||record.source==='booking_balance',taxCents,tipCents,refundCents:value.refund,inCents:value.net-taxCents-tipCents}]
  })
  const work=new Map(entries.filter(entry=>entry.type==='work').map(entry=>[entry.id,entry]))
  const paid=active.flatMap(entry=>{
    if(entry.type==='expense')return [{id:entry.id,date:entry.date,description:entry.description,category:entry.category,cents:cents(entry.amountCents),fixable:true,fixed:Boolean(entry.recurringId)}]
    if(entry.type!=='payment')return []
    // Tips handed to the team were never counted as money in.
    const job=work.get(entry.targetId),share=job?.amountCents?1-cents(job.tipCents)/job.amountCents:1
    return [{id:entry.id,date:entry.date,description:entry.employeeName||'',category:'team',cents:Math.round(cents(entry.amountCents)*share),fixable:false,fixed:false}]
  })
  const written=new Set(entries.map(entry=>entry.id))
  const drawer=[...new Map(cash.map(row=>[row.id,row])).values()].flatMap(row=>{
    const at=row.kind==='expense'&&!written.has(cashEntryId(row.id))&&clock(row.at)
    return at?[{id:row.id,date:at.day,note:row.note,cents:cents(row.cents)}]:[]
  })
  const newest=(a,b)=>b.date.localeCompare(a.date)
  const months=Array.from({length:MONTHS},(_,index)=>{
    const month=shiftMonth(first,index),sold=sales.filter(row=>row.month===month),dated=paid.filter(row=>row.date.slice(0,7)===month)
    const expenses=dated.filter(row=>row.category!=='material_consumption').sort(newest),groups=new Map()
    for(const row of expenses) {
      const key=row.category==='team'?'team':row.category+':'+row.description.trim().toLowerCase(),group=groups.get(key)||{key,name:row.description.trim(),category:row.category,cents:0,count:0}
      group.cents+=row.cents;group.count++;groups.set(key,group)
    }
    const inCents=add(sold,'inCents'),outCents=add(expenses,'cents')
    return {month,partial:month===current,inCents,outCents,leftCents:inCents-outCents,
      orderCents:add(sold.filter(row=>!row.booking),'inCents'),bookingCents:add(sold.filter(row=>row.booking),'inCents'),
      taxCents:add(sold,'taxCents'),tipCents:add(sold,'tipCents'),refundCents:add(sold,'refundCents'),
      usedCents:add(dated.filter(row=>row.category==='material_consumption'),'cents'),
      groups:[...groups.values()].sort((a,b)=>b.cents-a.cents),expenses,cash:drawer.filter(row=>row.date.slice(0,7)===month).sort(newest)}
  })
  return {first,last,current,otherCurrency:unique.length-usd.length,recurring:activeRecurring(ledger,today),months}
}
