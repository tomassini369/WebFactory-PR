// Fixed monthly expenses (rent, power, internet). The ledger keeps one record of
// what repeats; each month's expense is worked out from it, so nothing has to run
// on a schedule and a month is never written twice or skipped.
const pad=value=>String(value).padStart(2,'0')
const lastDay=(year,month)=>new Date(Date.UTC(year,month,0)).getUTCDate()
/** The day it is paid in a month; the 31st falls on the last day of shorter months. */
const payday=(year,month,day)=>`${year}-${pad(month)}-${pad(Math.min(day,lastDay(year,month)))}`
const next=(year,month)=>month===12?[year+1,1]:[year,month+1]

/** Every repeating expense, with the date from which it no longer counts. */
function plans(entries) {
  const ends=new Map()
  for(const entry of entries) {
    // A change of amount replaces the plan from that day; a stop still counts that day.
    if(entry.type==='recurring'&&entry.replacesId)ends.set(entry.replacesId,entry.date)
    if(entry.type==='recurring_stop')ends.set(entry.targetId,entry.date+'~')
  }
  return entries.filter(entry=>entry.type==='recurring').map(plan=>({plan,end:ends.get(plan.id)}))
}

/** The ledger plus the monthly expenses that are due up to today. */
export function withRecurring(entries,today) {
  const due=plans(entries).flatMap(({plan,end})=>{
    const rows=[]
    let [year,month]=plan.date.split('-').map(Number)
    for(;;) {
      const date=payday(year,month,plan.dayOfMonth)
      if(date>today||(end&&date>=end))break
      // Started from an expense that was already written: that one counts by itself.
      if(date>plan.date||(date===plan.date&&!plan.fromId))rows.push({id:`${plan.id}_${date.slice(0,7)}`,type:'expense',category:'operations',date,createdAt:plan.createdAt,createdBy:plan.createdBy,note:'',description:plan.description,amountCents:plan.amountCents,reference:'',itemId:'',quantity:0,unitCostCents:0,recurringId:plan.id})
      ;[year,month]=next(year,month)
    }
    return rows
  })
  return due.length?[...entries,...due]:entries
}

/** What keeps repeating, with the next date it will be counted. */
export function activeRecurring(entries,today) {
  return plans(entries).filter(({end})=>!end).map(({plan})=>{
    let [year,month]=(plan.date>today?plan.date:today).split('-').map(Number),date=payday(year,month,plan.dayOfMonth)
    if(date<=today||date<plan.date){[year,month]=next(year,month);date=payday(year,month,plan.dayOfMonth)}
    return {id:plan.id,description:plan.description,cents:plan.amountCents,day:plan.dayOfMonth,next:date}
  }).sort((a,b)=>b.cents-a.cents)
}
