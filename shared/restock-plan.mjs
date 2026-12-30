// What to order next. Pace comes from the units sold in the last 28 days, or since
// the first sale of a newer product, and never from fewer than 7 days.
import {amounts} from './business-analytics.mjs'

export const COVER_DAYS=[14,30,60]
export const WINDOW=28
const DAY=864e5,LEAST=7

export function restockPlan(site,records,{cover=30,now=Date.now(),costs={}}={}) {
  if(!COVER_DAYS.includes(cover))throw Object.assign(new Error('Choose a period from the list. / Elige un período de la lista.'),{status:400})
  const products=(site.catalog||[]).filter(item=>item.type==='product'),sales=new Map()
  for(const record of new Map(records.map(row=>[row.transactionId,row])).values()) {
    const at=Date.parse(record.paidAt||record.createdAt)
    // A full refund puts its units back, so it is not demand.
    if(!(amounts(record)?.net>0)||!Number.isFinite(at)||at>now)continue
    for(const line of record.items||[]) {
      const units=Number(line.quantity)
      if(!line.id||!(units>0))continue
      const entry=sales.get(line.id)||{first:at,units:0}
      entry.first=Math.min(entry.first,at)
      if(now-at<WINDOW*DAY)entry.units+=units
      sales.set(line.id,entry)
    }
  }
  const held=new Map()
  for(const reservation of Object.values(site.stockReservations||{}))if(reservation.state==='held')
    for(const line of reservation.lines||[])held.set(line.id,(held.get(line.id)||0)+Number(line.quantity))
  const counted=products.filter(item=>item.trackInventory&&item.inventory!=null)
  const items=counted.map(item=>{
    const sale=sales.get(item.id),units=sale?.units||0,days=sale?Math.max(LEAST,Math.min(WINDOW,Math.ceil((now-sale.first)/DAY))):WINDOW
    const stock=Number(item.inventory)-(held.get(item.id)||0),minimum=Number(item.lowStockThreshold)||0,perDay=units/days
    const daysLeft=perDay?Math.max(0,Math.floor(stock/perDay)):null,order=Math.max(0,Math.ceil(perDay*cover-1e-9)+minimum-stock)
    const state=stock<=0?'out':stock<=minimum||daysLeft!==null&&daysLeft<=LEAST?'soon':order?'later':'fine'
    return {id:item.id,name:{es:item.nameEs||item.name||item.nameEn||item.id,en:item.nameEn||item.name||item.nameEs||item.id},active:item.active!==false,
      stock,minimum,sold:units,soldDays:days,daysLeft,order,state,costCents:costs[item.id]==null?null:costs[item.id]*order}
  // Something hidden that nobody buys is not worth ordering.
  }).filter(item=>item.state!=='fine'&&(item.active||item.sold))
  const rank={out:0,soon:1,later:2}
  items.sort((a,b)=>Boolean(b.sold)-Boolean(a.sold)||rank[a.state]-rank[b.state]||(a.daysLeft??Infinity)-(b.daysLeft??Infinity)||b.sold-a.sold||a.name.en.localeCompare(b.name.en))
  return {cover,tracked:counted.length,items,
    uncounted:products.filter(item=>item.trackInventory&&item.inventory==null).length,
    untracked:products.filter(item=>!item.trackInventory&&item.active!==false).length}
}

/** Last recorded purchase cost of each product. */
export function lastCosts(entries=[]) {
  const voided=new Set(entries.filter(entry=>entry.type==='void').map(entry=>entry.targetId)),latest=new Map()
  for(const entry of entries) {
    if(entry.type!=='expense'||entry.category!=='inventory_purchase'||!entry.itemId||!(entry.quantity>0)||!Number.isSafeInteger(entry.unitCostCents)||voided.has(entry.id))continue
    const key=`${entry.date} ${entry.createdAt}`
    if(!latest.has(entry.itemId)||key>latest.get(entry.itemId).key)latest.set(entry.itemId,{key,cents:entry.unitCostCents})
  }
  return Object.fromEntries([...latest].map(([id,value])=>[id,value.cents]))
}
