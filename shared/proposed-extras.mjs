// What Factory AI may propose for the dishes of a food business: choices, ingredients to leave out
// and paid extras. Names are a proposal. A price is used only when the owner wrote it; any other paid
// extra stays `unpriced` until the owner confirms it, and nothing unpriced can be published.
import {defaultPageStyle,isFoodStyle} from './page-styles.mjs'
import {CHOICE_LIMIT,GROUP_LIMIT} from './modifiers.mjs'

export const EXTRA_KINDS={
  remove:{nameEn:'Leave out',nameEs:'Quitar ingredientes'},
  add:{nameEn:'Add extras',nameEs:'Añadir extras'},
}
const FOOD=new Set(['restaurant','food truck','bakery','catering'])
/** The template decides; the category decides for a page without one. */
export const isFoodBusiness=({templateSlug='',category=''}={})=>isFoodStyle(defaultPageStyle(templateSlug))||FOOD.has(String(category||'').trim().toLowerCase())
export const canHaveExtras=item=>Boolean(item)&&!item.requiresAppointment

const clean=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,40):''
const same=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()
const matches=(a,b)=>Boolean(same(a.nameEs)&&same(a.nameEs)===same(b.nameEs)||same(a.nameEn)&&same(a.nameEn)===same(b.nameEn))
const money=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1000?Math.round(value*100)/100:null

/** Amounts written by the owner: "$1.50", "1,50", "75 centavos". */
export function statedAmounts(text){
  const found=new Set()
  for(const [,number,unit] of String(text||'').matchAll(/(?<![\d.,])(\d{1,4}(?:[.,]\d{1,2})?)(?![\d])\s*(¢|centavos?|chavos?|cents?\b)?/gi)){
    const value=Number(number.replace(',','.'));found.add(unit?Math.round(value)/100:value)
  }
  return found
}

/** Reads the model's compact answer. `indexOf` turns a position of its catalog into the accepted one (or -1). */
export function readProposedExtras(raw,{indexOf=()=>-1,ids=new Set(),stated=''}={}){
  const amounts=statedAmounts(stated),ownerPrice=value=>{const price=money(value);return price!==null&&amounts.has(price)?price:null}
  const extras=(Array.isArray(raw?.extras)?raw.extras:[]).slice(0,120).map(row=>{
    const kind=['remove','add','choose'].includes(row?.kind)?row.kind:'',names=EXTRA_KINDS[kind]||{nameEn:clean(row?.nameEn),nameEs:clean(row?.nameEs)}
    const targets=[...new Set((Array.isArray(row?.for)?row.for:[]).slice(0,100).map(entry=>Number.isInteger(entry)?indexOf(entry):typeof entry==='string'&&ids.has(entry)?entry:-1))].filter(entry=>entry!==-1)
    if(!kind||!names.nameEn&&!names.nameEs||!targets.length||!Array.isArray(row.options))return null
    const options=[]
    for(const entry of row.options.slice(0,CHOICE_LIMIT)){
      const option=Array.isArray(entry)?{nameEn:clean(entry[0]),nameEs:clean(entry[1])}:{nameEn:clean(entry?.nameEn),nameEs:clean(entry?.nameEs)},asked=money(Array.isArray(entry)?entry[2]:entry?.price)
      if(!option.nameEn&&!option.nameEs||options.some(other=>matches(other,option)))continue
      // Leaving something out never costs; a choice without a mentioned price is included in the dish.
      const price=kind==='remove'||kind==='choose'&&!asked?0:ownerPrice(asked)
      options.push({...option,price})
    }
    return {targets,kind,...names,options}
  }).filter(Boolean)
  const extraPrices=(Array.isArray(raw?.extraPrices)?raw.extraPrices:[]).slice(0,60).map(row=>({name:clean(row?.name),price:ownerPrice(row?.price)})).filter(row=>row.name&&row.price!==null)
  return {...(extras.length?{extras}:{}),...(extraPrices.length?{extraPrices}:{})}
}

const option=(row,newId)=>({id:newId('opt'),nameEn:row.nameEn,nameEs:row.nameEs,price:row.price??0,...(row.price===null?{unpriced:true}:{})})
const setPrice=(row,price)=>{const {unpriced:_,...rest}=row;return {...rest,price}}
/** Adds a proposal to a draft. A group the dish already has is replaced, keeping its IDs and the prices already confirmed. */
export function applyProposedExtras(catalog,proposal,idAt,newId){
  let next=catalog
  for(const row of proposal.extras||[]){
    const ids=new Set(row.targets.map(target=>typeof target==='number'?idAt(target):target))
    next=next.map(item=>{
      if(!ids.has(item.id)||!canHaveExtras(item))return item
      const groups=item.modifiers||[],at=groups.findIndex(group=>matches(group,row)),old=groups[at]
      if(!row.options.length)return old?{...item,modifiers:groups.filter(group=>group!==old)}:item
      if(!old&&groups.length>=GROUP_LIMIT)return item
      const options=row.options.map(entry=>{
        const known=old?.options.find(other=>matches(other,entry))
        if(!known)return option(entry,newId)
        return {...(entry.price===null||row.kind==='choose'&&entry.price===0?known:setPrice(known,entry.price)),nameEn:entry.nameEn||known.nameEn,nameEs:entry.nameEs||known.nameEs}
      })
      const group=old?{...old,options,min:Math.min(old.min,options.length),max:Math.min(old.max,options.length)}:{id:newId('grp'),nameEn:row.nameEn,nameEs:row.nameEs,min:row.kind==='choose'?1:0,max:row.kind==='choose'?1:0,options}
      return {...item,modifiers:old?groups.map(entry=>entry===old?group:entry):row.kind==='choose'?[group,...groups]:[...groups,group]}
    })
  }
  for(const {name,price} of proposal.extraPrices||[])next=priceExtra(next,name,price)
  return next
}

const named=(row,name)=>same(row.nameEs)===same(name)||same(row.nameEn)===same(name)
const mapOptions=(catalog,change)=>catalog.map(item=>{
  if(!item.modifiers?.length)return item
  let touched=false
  const modifiers=item.modifiers.map(group=>{
    const options=group.options.map(row=>change(row,group)).filter(Boolean)
    if(options.length===group.options.length&&options.every((row,index)=>row===group.options[index]))return group
    touched=true;return {...group,options,min:Math.min(group.min,options.length),max:Math.min(group.max,options.length)}
  }).filter(group=>group.options.length)
  return touched?{...item,modifiers}:item
})
const removes=group=>matches(group,EXTRA_KINDS.remove)
/** One price for the same extra in every dish that has it. */
export const priceExtra=(catalog,name,price)=>mapOptions(catalog,(row,group)=>!removes(group)&&named(row,name)?setPrice(row,price):row)
/** Takes the extras still without a price out of the draft: one by name, or all of them. */
export const dropUnpriced=(catalog,name)=>mapOptions(catalog,row=>row.unpriced&&(name===undefined||named(row,name))?null:row)
/** The paid extras of the draft, once each, with the dishes that offer them. */
export function pricedExtras(catalog){
  const rows=[]
  for(const item of catalog)for(const group of item.modifiers||[])for(const entry of group.options){
    if(!entry.unpriced&&!(matches(group,EXTRA_KINDS.add)||entry.price>0))continue
    let row=rows.find(other=>matches(other,entry))
    if(!row)rows.push(row={nameEn:entry.nameEn,nameEs:entry.nameEs,price:entry.price,unpriced:false,mixed:false,items:[]})
    if(entry.unpriced)row.unpriced=true
    else if(entry.price!==row.price){if(row.unpriced)row.price=entry.price;else row.mixed=true}
    if(!row.items.includes(item))row.items.push(item)
  }
  return rows
}
export const unpricedCount=catalog=>pricedExtras(catalog).filter(row=>row.unpriced).length
/** The same compact form the model answers with, so it can read what the draft already has. */
export const compactExtras=modifiers=>(Array.isArray(modifiers)?modifiers:[]).slice(0,GROUP_LIMIT).map(group=>{
  const kind=Object.keys(EXTRA_KINDS).find(key=>matches(group,EXTRA_KINDS[key]))||'choose'
  return {kind,...(kind==='choose'?{nameEn:clean(group?.nameEn),nameEs:clean(group?.nameEs)}:{}),options:(Array.isArray(group?.options)?group.options:[]).slice(0,CHOICE_LIMIT).map(row=>[clean(row?.nameEn),clean(row?.nameEs),...(kind==='remove'?[]:[row?.unpriced?null:money(row?.price)])])}
})
