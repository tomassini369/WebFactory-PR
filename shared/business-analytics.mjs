// One set of rules for the business results screen. Amounts are payments less
// refunds in USD cents, dated by payment in the business time zone. Bookings
// are counted by appointment date. Every figure can be rebuilt from its rows.
import {teamBookingId} from './team-booking.mjs'
const PAID=['paid','paid_in_person','partially_refunded','refunded']
export const NOT_BOOKED=['failed','expired','pending','payment_pending','reservation_pending']
const DAY=864e5
export const MAX_DAYS=366
export const METHODS=['card','ath','cash','other']

const fail=message=>Object.assign(new Error(message),{status:400})
const cents=value=>Math.max(0,Math.round(Number(value)||0))
const add=(rows,key)=>rows.reduce((total,row)=>total+row[key],0)
export const shiftDay=(day,amount)=>new Date(Date.parse(day+'T12:00:00Z')+amount*DAY).toISOString().slice(0,10)
export const daysBetween=(from,to)=>Math.round((Date.parse(to+'T12:00:00Z')-Date.parse(from+'T12:00:00Z'))/DAY)+1

export function localClock(timeZone='America/Puerto_Rico') {
  const format=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  return value=>{
    const time=new Date(value)
    if(!value||!Number.isFinite(time.getTime()))return null
    const part=Object.fromEntries(format.formatToParts(time).map(item=>[item.type,item.value])),day=`${part.year}-${part.month}-${part.day}`
    return {day,hour:Number(part.hour),minute:Number(part.hour)*60+Number(part.minute),weekday:new Date(day+'T12:00:00Z').getUTCDay()}
  }
}
function validDay(value) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value||'')||new Date(value+'T12:00:00Z').toString()==='Invalid Date'||shiftDay(value,0)!==value)throw fail('Check the dates. / Revisa las fechas.')
  return value
}

// A refund updates the amount, and sometimes only the status, of the original sale.
export function amounts(record) {
  if(!PAID.includes(record.paymentStatus))return null
  const gross=cents(record.amountTotal)
  const refund=[record.status,record.paymentStatus].includes('refunded')?gross:Math.min(gross,cents(record.refundedAmount))
  return {gross,refund,net:gross-refund}
}
// Split payments keep both parts. Only the card part can be refunded by Stripe,
// so a refund lowers it first; anything left over lowers the rest in proportion.
export function byMethod(record,gross,net) {
  const parts={card:0,ath:0,cash:0,other:0},method=record.paymentMethod||''
  if(method==='cash_ath'){parts.cash=cents(record.cashCents);parts.ath=cents(record.athCents)}
  else if(record.splitMethod){parts[record.splitMethod==='cash'?'cash':'ath']=cents(record.manualCents);parts.card=cents(record.stripeCents)}
  else if(method==='cash')parts.cash=gross
  else if(['manual_ath','ath_movil'].includes(method)||[record.paymentProvider,record.source].includes('ath_movil'))parts.ath=gross
  else if(record.stripePaymentIntentId||record.stripeSessionId||record.stripeAccountId||['stripe','stripe_terminal'].includes(record.paymentProvider))parts.card=gross
  else parts.other=gross
  // Money the business gave back itself: from the way it went back first, then from the rest received by hand.
  if(record.manualRefunds&&gross>net) {
    let spill=0
    for(const key of ['cash','ath']){const back=cents(record.manualRefunds[key]),taken=Math.min(parts[key],back);parts[key]-=taken;spill+=back-taken}
    for(const key of ['cash','ath','other','card']){const taken=Math.min(parts[key],spill);parts[key]-=taken;spill-=taken}
    if(parts.card+parts.ath+parts.cash+parts.other<=net)return parts
  }
  if(record.splitMethod&&parts.card&&gross>net){
    const manual=parts.cash+parts.ath
    if(net>=manual){parts.card=net-manual;return parts}
    parts.card=0
  }
  const used=METHODS.filter(key=>parts[key]>0),total=used.reduce((sum,key)=>sum+parts[key],0)
  let left=net
  used.forEach((key,index)=>{parts[key]=index===used.length-1?left:Math.round(net*parts[key]/total);left-=parts[key]})
  return parts
}
export function identity(customer={}) {
  const email=String(customer?.email||'').trim().toLowerCase(),phone=String(customer?.phone||'').replace(/\D/g,'').slice(-10)
  return email?'e:'+email:phone.length>=7?'p:'+phone:''
}

function buckets(from,to,sales) {
  const length=daysBetween(from,to)
  if(length===1) {
    const hours=sales.map(row=>row.hour),first=Math.min(8,...hours),last=Math.max(18,...hours)
    return {unit:'hour',points:Array.from({length:last-first+1},(_,index)=>{
      const rows=sales.filter(row=>row.hour===first+index)
      return {key:String(first+index),from,to,netCents:add(rows,'netCents'),count:rows.length}
    })}
  }
  const unit=length<=31?'day':length<=186?'week':'month',points=[]
  for(let start=from;start<=to;) {
    const nextMonth=new Date(Date.UTC(Number(start.slice(0,4)),Number(start.slice(5,7)),1,12)).toISOString().slice(0,10)
    const next=unit==='day'?shiftDay(start,1):unit==='week'?shiftDay(start,7):nextMonth
    const end=shiftDay(next,-1)<to?shiftDay(next,-1):to,rows=sales.filter(row=>row.day>=start&&row.day<=end)
    points.push({key:start,from:start,to:end,netCents:add(rows,'netCents'),count:rows.length})
    start=next
  }
  return {unit,points}
}

/** Sales and appointments of each person. An assignment written by the Owner goes before the saved one. */
function teamOf({employees=[],members=[],ledger}) {
  const entries=ledger?.entries||[],voided=new Set(entries.filter(entry=>entry.type==='void').map(entry=>entry.targetId))
  const written=new Map(entries.filter(entry=>entry.type==='allocation'&&!voided.has(entry.id)).map(entry=>[entry.transactionId,entry]))
  const known=new Set(employees.map(person=>person.id)),logins=new Map(members.filter(member=>known.has(member.employeeId)).map(member=>[String(member.email||'').toLowerCase(),member.employeeId]))
  const row=record=>{
    const own=written.get(record.transactionId),entry=own||written.get(record.bookingTransactionId),saved=record.employeeId===teamBookingId?'':record.employeeId||''
    const employee=entry?.employeeId||saved
    // Whoever charged is only offered as an answer: that person may not have attended.
    return {employee,allocation:own?.id||'',...(employee?{}:{suggested:logins.get(String(record.createdBy||'').toLowerCase())||'',what:(record.items||[]).map(item=>item.name).filter(Boolean).slice(0,3).join(', ').slice(0,160)})}
  }
  const report=(sales,prior,dated)=>{
    const ids=[...new Set([...employees.filter(person=>person.active!==false).map(person=>person.id),...sales.map(item=>item.employee),...dated.map(item=>item.employee)])].filter(Boolean)
    const count=(id,state)=>dated.filter(item=>item.employee===id&&item.state===state).length
    const people=ids.map(id=>{
      const own=sales.filter(item=>item.employee===id),person=employees.find(item=>item.id===id)
      return {id,name:person?.name||person?.nameEs||person?.nameEn||entries.find(entry=>entry.employeeId===id)?.employeeName||'',active:Boolean(person)&&person.active!==false,netCents:add(own,'netCents'),tipCents:add(own,'tipCents'),
        count:own.filter(item=>item.netCents>0).length,previousCents:add(prior.filter(item=>item.employee===id),'netCents'),completed:count(id,'completed'),noShow:count(id,'no_show')}
    }).sort((a,b)=>b.netCents-a.netCents||b.completed-a.completed||a.name.localeCompare(b.name))
    const open=sales.filter(item=>!item.employee&&item.netCents>0)
    return {revision:ledger?.revision||0,people,unassigned:{netCents:add(open,'netCents'),count:open.length}}
  }
  return {row,report}
}

export function businessAnalytics(records,{from,to,timeZone='America/Puerto_Rico',now=Date.now(),team:staff=null}) {
  validDay(from);validDay(to)
  if(from>to)throw fail('The start date must come first. / La fecha inicial debe ir primero.')
  const length=daysBetween(from,to)
  if(length>MAX_DAYS)throw fail('Choose up to one year. / Elige hasta un año.')
  const clock=localClock(timeZone),current=clock(now),unique=[...new Map(records.map(record=>[record.transactionId,record])).values()]
  const usd=unique.filter(record=>(record.currency||'usd').toLowerCase()==='usd')
  const known=new Map(),sales=[],bookings=[],team=staff&&teamOf(staff)
  const seen=(who,day)=>{if(who&&(!known.has(who)||day<known.get(who)))known.set(who,day)}
  for(const record of usd) {
    const who=identity(record.customer),name=record.customer?.name||'',value=amounts(record),paidAt=record.paidAt||record.createdAt,paid=value&&clock(paidAt)
    if(paid) {
      seen(who,paid.day)
      const booking=record.kind==='booking'||record.source==='booking_balance'
      sales.push({id:record.transactionId,kind:booking?'booking':'order',name,who,at:paidAt,...paid,grossCents:value.gross,refundCents:value.refund,netCents:value.net,
        methods:byMethod(record,value.gross,value.net),link:record.source==='payment_link',balance:record.source==='booking_balance',items:record.items||[],
        ...(team?{...team.row(record),tipCents:value.gross?Math.min(value.net,Math.round(cents(record.tip)*value.net/value.gross)):0}:{})})
    }
    const start=record.kind==='booking'&&!NOT_BOOKED.includes(record.status)&&clock(record.start)
    if(start) {
      const state=record.status==='cancelled'||record.status==='canceled'?'cancelled':record.status==='no_show'||record.noShowAt?'no_show':record.status==='completed'||record.completedAt?'completed':record.status==='refunded'?'cancelled':Date.parse(record.start)>now?'upcoming':'open'
      if(state==='completed')seen(who,start.day)
      bookings.push({id:record.transactionId,kind:'booking',name,who,at:record.start,...start,state,
        lostCents:['cancelled','no_show'].includes(state)?Math.max(0,(cents(record.bookingTotalCents)||cents(record.amountTotal))-(value?.net||0)):0,...(team?{employee:team.row(record).employee}:{})})
    }
  }
  const within=(rows,start,end)=>rows.filter(row=>row.day>=start&&row.day<=end)
  const selected=within(sales,from,to),dated=within(bookings,from,to)
  // An unfinished day is compared with the same time of day, never with a full one.
  const partial=current.day===to,priorTo=shiftDay(from,-1),priorFrom=shiftDay(from,-length)
  const prior=within(sales,priorFrom,priorTo).filter(row=>!partial||row.day<priorTo||row.minute<=current.minute)
  const totals=rows=>{
    const paying=rows.filter(row=>row.netCents>0),netCents=add(rows,'netCents')
    return {netCents,refundCents:add(rows,'refundCents'),count:paying.length,averageCents:paying.length?Math.round(netCents/paying.length):0}
  }
  const paying=selected.filter(row=>row.netCents>0),people=new Map()
  for(const row of [...paying,...dated.filter(row=>row.state==='completed')])if(row.who)people.set(row.who,known.get(row.who)<from?'returning':'new')
  const items=new Map()
  for(const row of paying)for(const item of row.items) {
    const key=item.baseName||item.name||'—',entry=items.get(key)||{name:key,quantity:0,netCents:0}
    entry.quantity+=Number(item.quantity)||0
    entry.netCents+=Math.round(cents(Number(item.quantity)*Number(item.unitAmount))*row.netCents/row.grossCents)
    items.set(key,entry)
  }
  const activity=[...paying.filter(row=>row.kind==='order'),...dated.filter(row=>row.state!=='cancelled')]
  const publicRow=({who,items:_items,minute:_minute,...row})=>({...row,customer:people.get(who)||''})
  const states=Object.fromEntries(['completed','upcoming','open','cancelled','no_show'].map(state=>[state,dated.filter(row=>row.state===state).length]))
  return {
    from,to,timeZone,partial,otherCurrency:unique.length-usd.length,
    totals:totals(selected),previous:{from:priorFrom,to:priorTo,...totals(prior)},chart:buckets(from,to,selected),
    busy:Array.from({length:7},(_,weekday)=>Array.from({length:24},(_,hour)=>activity.filter(row=>row.weekday===weekday&&row.hour===hour).length)),
    bookings:{...states,total:dated.length,cancelledCents:add(dated.filter(row=>row.state==='cancelled'),'lostCents'),noShowCents:add(dated.filter(row=>row.state==='no_show'),'lostCents')},
    customers:{new:[...people.values()].filter(type=>type==='new').length,returning:[...people.values()].filter(type=>type==='returning').length,unidentified:paying.filter(row=>!row.who).length},
    methods:Object.fromEntries(METHODS.map(key=>[key,selected.reduce((total,row)=>total+row.methods[key],0)])),
    channels:{orders:add(selected.filter(row=>row.kind==='order'),'netCents'),bookings:add(selected.filter(row=>row.kind==='booking'),'netCents'),links:paying.filter(row=>row.link).length},
    items:[...items.values()].sort((a,b)=>b.netCents-a.netCents).slice(0,5),
    ...(team?{team:team.report(selected,prior,dated)}:{}),
    sales:selected.map(publicRow),appointments:dated.map(publicRow),
  }
}
