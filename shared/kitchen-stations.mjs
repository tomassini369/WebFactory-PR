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

// Use stable keys for dispatch. Display names can change without moving active tickets.
export function normalizeKitchenRouting(site,input){
 if(!input||typeof input.enabled!=='boolean'||!Array.isArray(input.routes)||input.routes.length>100)invalid()
 const {minutes,labels}=input
 if(!Number.isInteger(minutes)||minutes<1||minutes>240||!labels||typeof labels!=='object'||Array.isArray(labels))invalid()
 const names={},used=new Set()
 for(const [key,value] of Object.entries(labels)){
  if(!Object.hasOwn(stations,key)||typeof value!=='string'||value.length>36||/[\x00-\x1f<>]/.test(value))invalid()
  if(value.trim())names[key]=value.trim()
 }
 for(const locale of [0,1]){
  const values=Object.keys(stations).map(key=>(names[key]||stations[key][locale]).normalize('NFC').toLowerCase())
  if(new Set(values).size!==values.length)invalid()
 }
 const products=new Set((site.catalog||[]).filter(item=>item.type==='product').map(item=>item.id))
 const routes=input.routes.map(row=>{
  const {id,station}=row||{}
  if(typeof id!=='string'||!products.has(id)||used.has(id)||typeof station!=='string'||!Object.hasOwn(stations,station))invalid()
  used.add(id)
  return {id,station}
 })
 return {enabled:input.enabled,minutes,labels:names,routes}
}

// Called at queue creation, never on a read. Preserve assignments on settlement retries.
export function routeKitchenTicket(site,order){
 const config=site.kitchenRouting
 if(config?.enabled!==true||!Array.isArray(config.routes)||order.kitchenWork||order.kind!=='order'||
    !order.queueNumber||order.kitchenStatus!=='received'||!['paid','paid_in_person'].includes(order.paymentStatus)||
    !Array.isArray(order.items)||!order.items.length||order.siteId!==site.siteId||order.source==='booking_balance')return order
 const routes=new Map()
 for(const row of config.routes){
  if(typeof row?.id==='string'&&typeof row.station==='string'&&Object.hasOwn(stations,row.station))routes.set(row.id,row.station)
 }
 return {...order,kitchenWork:{version:1,lines:order.items.map(item=>({station:routes.get(item?.id)||'kitchen',state:'received'}))}}
}
