// Extras and choices of one item ("Extra cheese", "No onion"). They belong to the item, raise its
// price and never have stock of their own. A cart line keeps only option IDs; the server names and
// prices them. The same item with other extras is another line, so `lineKey` identifies a line.
export const GROUP_LIMIT=10
export const CHOICE_LIMIT=20
export const PICKED_LIMIT=15
export const LINE_NAME_LIMIT=900

const cents=price=>Math.round((Number(price)||0)*100)
const word=(row,lang)=>(lang==='es'?row.nameEs||row.nameEn:row.nameEn||row.nameEs)||''
export const modifierName=word
const idsOf=line=>Array.isArray(line?.modifiers)?line.modifiers.map(entry=>typeof entry==='string'?entry:String(entry?.id??'')):[]
/** Identifies a cart or order line: the item plus what was chosen, in any order. */
export const lineKey=line=>[line?.id,...idsOf(line).sort()].join('+')
export const hasRepeatedLine=lines=>new Set(lines.map(lineKey)).size!==lines.length
/** Units of one item across its lines, for stock. */
export const unitsOf=(lines,id)=>lines.reduce((sum,line)=>line.id===id?sum+Number(line.quantity??1):sum,0)

/** Groups a person can use now: an option marked unavailable is not offered or required. */
export const modifierGroups=item=>item?.requiresAppointment?[]:(item?.modifiers||[]).map(group=>{
  const options=group.options.filter(option=>option.active!==false),max=Math.min(group.max||options.length,options.length)
  return {...group,options,max,min:Math.min(group.min||0,max)}
}).filter(group=>group.options.length)
export const hasModifiers=item=>modifierGroups(item).length>0
/** What was chosen, in the order of the menu. Unknown IDs are left out. */
export const pickedModifiers=(item,ids)=>{const wanted=new Set(ids||[]);return modifierGroups(item).flatMap(group=>group.options.filter(option=>wanted.has(option.id)))}
export const missingGroup=(item,ids)=>{const wanted=new Set(ids||[]);return modifierGroups(item).find(group=>group.options.filter(option=>wanted.has(option.id)).length<group.min)}
export const modifiersValid=(item,ids=[])=>{
  const picked=pickedModifiers(item,ids)
  return ids.length<=PICKED_LIMIT&&new Set(ids).size===ids.length&&picked.length===ids.length&&!missingGroup(item,ids)&&
    modifierGroups(item).every(group=>group.options.filter(option=>ids.includes(option.id)).length<=group.max)
}
export const lineUnitCents=(item,line)=>cents(item?.price)+pickedModifiers(item,idsOf(line)).reduce((sum,option)=>sum+cents(option.price),0)
export const modifierText=(item,ids,lang)=>pickedModifiers(item,ids).map(option=>word(option,lang)).join(', ')
export const withModifiers=(name,text)=>text?`${name} (${text})`:name

const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})}
/** The name, price and choices of one requested line, always from the saved catalog. */
export function pricedLine(item,line,lang='en'){
  const raw=line?.modifiers,name=((lang==='es'?item.nameEs||item.nameEn||item.name:item.nameEn||item.name||item.nameEs)||'').slice(0,220)
  if(raw!==undefined&&(!Array.isArray(raw)||raw.length>PICKED_LIMIT||raw.some(id=>typeof id!=='string')))fail(`Choose up to ${PICKED_LIMIT} extras per item. / Escoge hasta ${PICKED_LIMIT} extras por artículo.`)
  const ids=raw||[],missing=missingGroup(item,ids)
  if(missing)fail(`Choose "${word(missing,'en')}" for ${name}. / Elige «${word(missing,'es')}» para ${name}.`)
  if(!modifiersValid(item,ids))fail(`The choices for ${name} changed. Add it again. / Las opciones de ${name} cambiaron. Añádelo otra vez.`,409)
  const picked=pickedModifiers(item,ids)
  return {name:withModifiers(name,modifierText(item,ids,lang)),unitAmount:lineUnitCents(item,line),
    ...(picked.length?{baseName:name,modifiers:picked.map(option=>({id:option.id,name:word(option,lang),unitAmount:cents(option.price)}))}:{})}
}

const clean=(value,limit)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,limit):''
/** Rules for saving. Returns undefined when the item has none. */
export function cleanModifiers(item){
  const raw=item?.modifiers
  if(raw===undefined||raw===null||Array.isArray(raw)&&!raw.length||item.type==='service'&&item.requiresAppointment)return undefined
  if(!Array.isArray(raw)||raw.length>GROUP_LIMIT)fail(`An item can have up to ${GROUP_LIMIT} groups of extras. / Un artículo puede tener hasta ${GROUP_LIMIT} grupos de extras.`)
  const used=new Set(),id=value=>{if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,60}$/.test(value)||used.has(value))fail('Invalid extras. / Extras inválidos.');used.add(value);return value}
  const names=(row,what)=>{const nameEn=clean(row?.nameEn,40),nameEs=clean(row?.nameEs,40);if(!nameEn&&!nameEs)fail(what);return {nameEn,nameEs}}
  return raw.map(group=>{
    const groupNames=names(group,'Name every group of extras. / Ponle nombre a cada grupo de extras.')
    if(!Array.isArray(group.options)||!group.options.length||group.options.length>CHOICE_LIMIT)fail(`"${word(groupNames,'en')}" needs 1 to ${CHOICE_LIMIT} options. / «${word(groupNames,'es')}» necesita de 1 a ${CHOICE_LIMIT} opciones.`)
    const options=group.options.map(option=>{
      // A price Factory AI left for the owner is not zero: it has to be confirmed or removed first.
      if(option?.unpriced)fail('Confirm the price of every extra, or remove it. / Confirma el precio de cada extra o quítalo.')
      const price=Number(option?.price??0)
      if(!Number.isFinite(price)||price<0||price>10000)fail('Check the price of each extra. / Revisa el precio de cada extra.')
      return {id:id(option.id),...names(option,'Name every option. / Ponle nombre a cada opción.'),price:cents(price)/100,...(option.active===false?{active:false}:{})}
    })
    const min=Number(group.min??0),max=Number(group.max??0)
    if(!Number.isInteger(min)||!Number.isInteger(max)||min<0||max<0||min>options.length||max&&min>max)fail('Check how many options can be chosen. / Revisa cuántas opciones se pueden escoger.')
    return {id:id(group.id),...groupNames,min,max:Math.min(max,options.length),options}
  })
}
