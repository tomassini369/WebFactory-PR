// What the merchant has to act on now. Pure helpers shared by the portal home,
// its record lists and the team editor, so every number opens the same rows.
import {pendingNotice} from './commerce-notices.mjs'

const INACTIVE=['cancelled','canceled','failed','refunded','expired']
const DONE=['completed','no_show']

export const needsReview=record=>Boolean(pendingNotice(record,false))

export function dayInZone(value,timeZone='America/Puerto_Rico') {
  const time=new Date(value)
  if(!Number.isFinite(time.getTime()))return ''
  return new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(time)
}

export function bookingsToday(bookings,timeZone,now=Date.now()) {
  const today=dayInZone(now,timeZone)
  const rows=(bookings||[]).filter(row=>row.start&&!INACTIVE.includes(row.status)&&dayInZone(row.start,timeZone)===today)
    .sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))
  return {
    total:rows.length,
    done:rows.filter(row=>DONE.includes(row.status)).length,
    next:rows.find(row=>!DONE.includes(row.status)&&Date.parse(row.start)>=now)||null,
  }
}

export function lowStock(catalog) {
  const tracked=(catalog||[]).filter(item=>item.type==='product'&&item.trackInventory)
  return {tracked:tracked.length,low:tracked.filter(item=>Number(item.inventory??0)<=Number(item.lowStockThreshold??0))}
}

export function upcomingForEmployee(bookings,employeeId,now=Date.now()) {
  if(!employeeId)return []
  return (bookings||[]).filter(row=>row.employeeId===employeeId&&['confirmed','pending_approval','payment_pending'].includes(row.status)&&Date.parse(row.start)>=now)
    .sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))
}

// Nearest upcoming date first, then the most recent past activity.
export function byRelevance(now=Date.now()) {
  return (a,b)=>{
    const first=Date.parse(a.date),second=Date.parse(b.date),firstNext=first>=now,secondNext=second>=now
    if(firstNext!==secondNext)return firstNext?-1:1
    return firstNext?first-second:second-first
  }
}
