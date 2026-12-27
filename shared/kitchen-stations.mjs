// The index refers to the immutable sale line, including duplicate products.
export const stations={
 kitchen:['Cocina','Kitchen'],grill:['Plancha','Grill'],fryer:['Freidora','Fryer'],
 drinks:['Bebidas','Drinks'],bar:['Barra','Bar'],dessert:['Postres','Desserts'],packing:['Empaque','Packing']
}
const conflict=()=>{throw Object.assign(new Error('Kitchen ticket changed. Refresh and retry. / El turno cambió. Actualiza e intenta de nuevo.'),{status:409})}
const invalid=()=>{throw Object.assign(new Error('Invalid kitchen operation. / Operación de cocina inválida.'),{status:400})}

export function assertKitchenReady(order){
 if(!order.kitchenWork)return
 const lines=order.kitchenWork.lines
 if(!Array.isArray(lines)||!lines.length||lines.length!==order.items?.length||!lines.every(l=>l?.state==='ready')){
  throw Object.assign(new Error('Finish every station before dispatch. / Completa todas las estaciones antes de despachar.'),{status:409})
 }
}

export function updateKitchen(order,payload){
 const {kitchenEdit:edit,kitchenStatus:target}=payload
 const work=order.kitchenWork
 const state=order.kitchenStatus||'received'
 if(edit===undefined){
  if(!['received','preparing','ready','completed'].includes(target))invalid()
  if(work){
   assertKitchenReady(order)
   if(target!=='completed'||state!=='ready')conflict()
  }
  return {...order,kitchenStatus:target}
 }
 if(!edit||typeof edit!=='object'||target!==undefined)invalid()
 if(!order.items?.length||state==='completed'||edit.version!==(work?.version??0)||edit.expected!==state)conflict()
 const lines=work?work.lines.slice():order.items.map(()=>({station:'kitchen',state}))
 if(lines.length!==order.items.length)conflict()
 if(edit.action==='split'){
  if(work||!['received','preparing'].includes(state))conflict()
 }else{
  if(!work||!Number.isSafeInteger(edit.index)||edit.index<0||edit.index>=lines.length)invalid()
  const line=lines[edit.index]
  if(edit.action==='assign'){
   if(typeof edit.station!=='string'||!Object.hasOwn(stations,edit.station))invalid()
   if(line.state==='ready')conflict()
   lines[edit.index]={station:edit.station,state:'received'}
  }else if(edit.action==='advance'){
   if(line.state==='ready')conflict()
   lines[edit.index]={...line,state:line.state==='received'?'preparing':'ready'}
  }else if(edit.action==='reopen'){
   if(line.state!=='ready')conflict()
   lines[edit.index]={...line,state:'preparing'}
  }else invalid()
 }
 const kitchenStatus=lines.every(l=>l.state==='ready')?'ready':lines.some(l=>l.state!=='received')?'preparing':'received'
 return {...order,kitchenStatus,kitchenWork:{version:edit.version+1,lines}}
}

// Subtract a calendar day after localizing, even across daylight saving changes.
export function kitchenDay(format,time,previous=false){
 const parts=Object.fromEntries(format.formatToParts(time).map(p=>[p.type,p.value]))
 return new Date(Date.UTC(+parts.year,+parts.month-1,+parts.day-Number(previous))).toISOString().slice(0,10)
}
