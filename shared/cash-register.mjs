// One set of rules for the cash register. A shift starts with counted cash and
// ends with counted cash. Everything in between comes from saved payments and
// written movements, so the expected amount can always be rebuilt.
import {METHODS,amounts,byMethod} from './business-analytics.mjs'
export const MOVEMENTS=['in','withdrawal','expense','refund']
const MAX_CENTS=100_000_00,MAX_MOVEMENTS=200

const fail=(message,status=400)=>Object.assign(new Error(message),{status})
const cents=value=>Math.max(0,Math.round(Number(value)||0))
const text=(value,max)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,max):''
const add=(rows,key)=>rows.reduce((total,row)=>total+row[key],0)
function amount(value,minimum=0) {
  if(!Number.isSafeInteger(value)||value<minimum||value>MAX_CENTS)throw fail('Check the amount. / Revisa la cantidad.')
  return value
}
const identifier=value=>{
  if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{8,120}$/.test(value))throw fail('Invalid request. / Solicitud no válida.')
  return value
}

// Bills received. Card refunds never take cash out of the drawer, so the part
// paid in cash stays whole; cash given back is written down as a movement.
function cashReceived(record) {
  if(record.paymentMethod==='cash_ath')return cents(record.cashCents)
  if(record.splitMethod)return record.splitMethod==='cash'?cents(record.manualCents):0
  return record.paymentMethod==='cash'?cents(record.amountTotal):0
}
function payments(records,{locationId='',locations=[]}={}) {
  const known=new Set(locations),several=known.size>1
  return [...new Map(records.map(record=>[record.transactionId,record])).values()].flatMap(record=>{
    const value=(record.currency||'usd').toLowerCase()==='usd'&&amounts(record),at=record.paidAt||record.createdAt
    if(!value||!Number.isFinite(Date.parse(at)))return []
    const unassigned=several&&!known.has(record.locationId)
    if(several&&!unassigned&&record.locationId!==locationId)return []
    return [{id:record.transactionId,at,name:record.customer?.name||'',kind:record.kind==='booking'||record.source==='booking_balance'?'booking':'order',unassigned,
      cashCents:cashReceived(record),netCents:value.net,methods:byMethod(record,value.gross,value.net),
      unspecified:record.paymentStatus==='paid_in_person'&&!record.paymentMethod&&!record.splitMethod}]
  })
}
const group=rows=>({count:rows.length,cents:add(rows,'cents')})

export function shiftTotals(shift,records,{until,...scope}) {
  const start=Date.parse(shift.openedAt),rows=payments(records,scope).filter(row=>Date.parse(row.at)>=start&&Date.parse(row.at)<=until)
  const mine=rows.filter(row=>!row.unassigned),cash=mine.filter(row=>row.cashCents>0)
  const inCents=add(shift.movements.filter(row=>row.kind==='in'),'cents'),outCents=add(shift.movements.filter(row=>row.kind!=='in'),'cents')
  const cashCents=add(cash,'cashCents')
  return {cashCents,inCents,outCents,expectedCents:shift.openingCents+cashCents+inCents-outCents,count:mine.filter(row=>row.netCents>0).length,
    methods:Object.fromEntries(METHODS.map(key=>[key,mine.reduce((total,row)=>total+row.methods[key],0)])),
    // Money that needs a person to look at it; it is never added on its own.
    unspecified:group(mine.filter(row=>row.unspecified).map(row=>({cents:row.netCents}))),
    unassigned:group(rows.filter(row=>row.unassigned&&row.cashCents>0).map(row=>({cents:row.cashCents}))),
    sales:cash.map(({id,at,name,kind,cashCents})=>({id,at,name,kind,cashCents})).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))}
}
// Cash that no shift counted: taken after the last closing with the register
// closed, or saved while that closing was being made.
function outside(register,records,{now,...scope}) {
  const last=register?.last
  if(!last)return {count:0,cents:0}
  const counted=new Set(last.saleIds),start=Date.parse(last.openedAt),end=register.open?Date.parse(register.open.openedAt):now+1
  return group(payments(records,scope).filter(row=>!row.unassigned&&row.cashCents>0&&!counted.has(row.id)&&Date.parse(row.at)>=start&&Date.parse(row.at)<end).map(row=>({cents:row.cashCents})))
}

/** Applies one change. Repeating a request returns the same register. */
export function changeRegister(register,input,{records=[],now,actor,...scope}) {
  const current=register||{revision:0,open:null,last:null},at=new Date(now).toISOString(),by={id:actor.id,name:text(actor.name,160)}
  const save=next=>({changed:true,register:{...current,...next,revision:current.revision+1}}),same={changed:false,register:current}
  const id=identifier(input.requestId)
  if(input.action==='open') {
    if(current.open?.id===id||current.last?.id===id)return same
    if(current.open)throw fail('The register is already open. / La caja ya está abierta.',409)
    return save({open:{id,openedAt:at,openedBy:by,openingCents:amount(input.amountCents),movements:[]}})
  }
  if(input.action==='close'&&current.last?.id===input.shiftId&&current.last.requestId===id)return same
  if(!current.open||current.open.id!==input.shiftId)throw fail('The register changed. Review it again. / La caja cambió. Revísala de nuevo.',409)
  const shift=current.open
  if(input.action==='movement') {
    if(shift.movements.some(row=>row.id===id))return same
    if(!MOVEMENTS.includes(input.kind))throw fail('Choose what happened with the cash. / Elige qué pasó con el efectivo.')
    if(shift.movements.length>=MAX_MOVEMENTS)throw fail('Close this shift to keep writing movements. / Cierra este turno para seguir anotando movimientos.',409)
    const note=text(input.note,160)
    if(!note)throw fail('Write the reason. / Escribe el motivo.')
    return save({open:{...shift,movements:[...shift.movements,{id,at,by,kind:input.kind,cents:amount(input.amountCents,1),note}]}})
  }
  if(input.action==='close') {
    const countedCents=amount(input.amountCents),{sales,...totals}=shiftTotals(shift,records,{until:now,...scope})
    if(input.expectedCents!==totals.expectedCents)throw fail('Another payment or movement came in. Review the total. / Entró otro cobro o movimiento. Revisa el total.',409)
    return save({open:null,last:{...shift,...totals,outside:outside(current,records,{now,...scope}),requestId:id,closedAt:at,closedBy:by,countedCents,differenceCents:countedCents-totals.expectedCents,note:text(input.note,300),saleIds:sales.map(row=>row.id)}})
  }
  throw fail('Invalid request. / Solicitud no válida.')
}

const movementView=({by,...row})=>({...row,by:by.name})
export function closingView({saleIds,requestId,openedBy,closedBy,movements,...closing}) {
  return {...closing,openedBy:openedBy.name,closedBy:closedBy.name,movements:movements.map(movementView)}
}
// Everyone who counts sees the cash that should be there and the difference.
// Customer names and card or ATH totals stay with the owner.
const cashOnly=({sales,methods,count,...totals})=>totals
/** What one person may see of the register. */
export function registerView(register,{records=null,now,manager=false,...scope}) {
  const open=register?.open,last=register?.last,totals=records&&open?shiftTotals(open,records,{until:now,...scope}):null
  return {manager,
    open:open?{id:open.id,openedAt:open.openedAt,openedBy:open.openedBy.name,openingCents:open.openingCents,movements:open.movements.map(movementView)}:null,
    last:last?manager?closingView(last):cashOnly(closingView(last)):null,
    totals:totals&&!manager?cashOnly(totals):totals,
    outside:records?outside(register,records,{now,...scope}):null}
}
