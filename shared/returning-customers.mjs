// Customers who stopped coming. A visit is a paid order on its payment day or a
// kept appointment on its date, once per day. Anyone with an appointment ahead is left out.
import {NOT_BOOKED,amounts,daysBetween,identity,localClock} from './business-analytics.mjs'

export const AWAY_DAYS=[30,60,90,180]
export const SHOWN=50
const CANCELLED=['cancelled','canceled','refunded','no_show']
const phoneOf=customer=>{const digits=String(customer?.phone||'').replace(/\D/g,'').slice(-10);return digits.length===10?digits:''}

export function awayCustomers(records,{days=60,timeZone='America/Puerto_Rico',now=Date.now(),contacted={},idOf}) {
  if(!AWAY_DAYS.includes(days))throw Object.assign(new Error('Choose a period from the list. / Elige un período de la lista.'),{status:400})
  const clock=localClock(timeZone),today=clock(now).day,people=new Map(),phones=new Map()
  const rows=[...new Map(records.map(record=>[record.transactionId,record])).values()].flatMap(record=>{
    const who=identity(record.customer),phone=phoneOf(record.customer)
    if(!who)return []
    if(who.startsWith('e:')&&phone)phones.set(phone,(phones.get(phone)||new Set()).add(who))
    return [{record,who,phone}]
  })
  for(const {record,who,phone} of rows) {
    // A sale with only a phone belongs to whoever gave that phone with an email,
    // so nobody is listed as away after a counter visit.
    const shared=who.startsWith('p:')&&phones.get(phone),owners=shared?[...shared]:[who],solo=owners.length===1
    const usd=(record.currency||'usd').toLowerCase()==='usd',value=amounts(record),booking=record.kind==='booking',stamp=booking?record.start:record.paidAt||record.createdAt,at=clock(stamp)
    const off=NOT_BOOKED.includes(record.status)||CANCELLED.includes(record.status)||Boolean(record.noShowAt)
    const ahead=booking&&at&&Date.parse(stamp)>now&&!CANCELLED.includes(record.status)&&!['failed','expired'].includes(record.status)
    const visit=at&&!ahead&&(booking?!off&&Date.parse(stamp)<=now:value?.net>0&&record.source!=='booking_balance')
    for(const owner of owners) {
      const person=people.get(owner)||{who:owner,name:'',email:'',phone:'',seen:'',visits:new Set(),spentCents:0,ahead:false}
      people.set(owner,person)
      const recent=String(record.createdAt||stamp||'')
      for(const field of ['name','email','phone']) {
        const text=String(record.customer?.[field]||'').trim()
        if(text&&solo&&(recent>=person.seen||!person[field]))person[field]=text
      }
      if(recent>person.seen)person.seen=recent
      // The visit counts for everyone sharing the phone; the money is not repeated.
      if(solo&&usd&&value)person.spentCents+=value.net
      if(ahead)person.ahead=true
      if(visit)person.visits.add(at.day)
    }
  }
  const all=[...people.values()].filter(person=>person.visits.size).map(person=>{
    const visits=[...person.visits].sort(),last=visits.at(-1),id=idOf(person.who)
    const gaps=visits.slice(1).map((day,index)=>daysBetween(visits[index],day)-1).sort((a,b)=>a-b)
    return {id,name:person.name,email:person.email,phone:person.phone,last,away:daysBetween(last,today)-1,visits:visits.length,
      everyDays:gaps.length>1?gaps[Math.floor(gaps.length/2)]:null,spentCents:person.spentCents,ahead:person.ahead,contactedAt:contacted[id]||null}
  })
  const back=all.filter(person=>person.contactedAt&&(person.ahead||person.last>clock(person.contactedAt).day)).length
  const list=all.filter(person=>!person.ahead&&person.away>=days).map(({ahead:_ahead,...person})=>person)
    // Not contacted yet first, then the most frequent customers.
    .sort((a,b)=>Boolean(a.contactedAt)-Boolean(b.contactedAt)||b.visits-a.visits||b.spentCents-a.spentCents||(a.last<b.last?1:-1))
  return {days,total:list.length,pending:list.filter(person=>!person.contactedAt).length,back,customers:list.slice(0,SHOWN)}
}
