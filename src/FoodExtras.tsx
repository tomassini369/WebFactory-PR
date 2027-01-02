import {useState} from 'react'
import {NumberField} from './DefaultFields'
import {ModifierEditor} from './ModifierEditor'
import {modifierName,type ModifierGroup} from '../shared/modifiers.mjs'
import {catalogProducts,patchProduct,productKey} from '../shared/variants.mjs'
import {canHaveExtras,dropUnpriced,isFoodBusiness,priceExtra,pricedExtras,unpricedCount} from '../shared/proposed-extras.mjs'
import type {BuilderState} from './WebFactoryBuilder'
import './food-extras.css'

type Catalog=BuilderState['catalog']
const titleOf=(item:Catalog[number],es:boolean)=>{const row=item.variant||item;return (es?row.nameEs||row.nameEn||row.name:row.nameEn||row.name||row.nameEs)||(es?'Sin nombre':'Untitled')}
const isFood=(state:BuilderState)=>isFoodBusiness({templateSlug:state.design.templateSlug,category:state.business.category})
export const extrasReady=(catalog:Catalog)=>unpricedCount(catalog)===0

/** What guests can change in each dish. The owner confirms here the prices Factory AI left open. */
export function FoodExtras({state,lang,busy=false,start=false,onChange,onAsk}:{state:BuilderState;lang:'es'|'en';busy?:boolean;start?:boolean;onChange:(catalog:Catalog)=>void;onAsk?:(request:string)=>void}){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b,[dish,setDish]=useState(''),[open,setOpen]=useState(start)
 const products=catalogProducts(state.catalog).filter(({item})=>canHaveExtras(item)),some=products.some(({item})=>item.modifiers?.length)
 if(!some&&(!products.length||!isFood(state)))return null
 const paid=pricedExtras(state.catalog),waiting=paid.filter(row=>row.unpriced).length,without=products.filter(({item})=>!item.modifiers?.length)
 const others=products.filter(({item})=>item.modifiers?.length).map(({key,item})=>({key,name:titleOf(item,es),groups:item.modifiers as ModifierGroup[]}))
 return <details className="wf-food-extras" open={open} onToggle={event=>{if(event.target===event.currentTarget)setOpen(event.currentTarget.open)}}>
  <summary><strong>{t('Ingredientes y extras','Ingredients and extras')}</strong><small data-waiting={waiting>0||undefined}>{waiting?t(`${waiting} ${waiting===1?'precio':'precios'} por confirmar`,`${waiting} ${waiting===1?'price':'prices'} to confirm`):without.length?t(`${without.length} de ${products.length} sin opciones`,`${without.length} of ${products.length} without choices`):t('Listo','Ready')}</small></summary>
  {paid.length>0&&<><p>{t('Lo que cuesta cada extra. Escribe 0 si es gratis.','What each extra costs. Type 0 if it is free.')}</p>
   <ul>{paid.map(row=>{const name=modifierName(row,lang),key=row.nameEs||row.nameEn||'',dishes=new Set(row.items.map(productKey)).size;return <li key={key} data-extra={key}>
    <span><strong>{name}</strong><small>{t(`En ${dishes} ${dishes===1?'plato':'platos'}`,`In ${dishes} ${dishes===1?'dish':'dishes'}`)}{!row.unpriced&&!row.mixed&&row.price===0?t(' · gratis',' · free'):''}</small></span>
    {row.mixed?<em>{t('Varía por plato','Varies by dish')}</em>:<label><i aria-hidden="true">$</i><NumberField aria-label={t(`Precio de ${name}`,`Price of ${name}`)} disabled={busy} min="0" max="10000" step="0.01" keep placeholder={t('Precio','Price')} value={row.unpriced?undefined:row.price} onChange={price=>{if(Number.isFinite(price)&&price>=0)onChange(priceExtra(state.catalog,key,price))}}/></label>}
    {row.unpriced&&<button type="button" disabled={busy} aria-label={t(`Quitar ${name}`,`Remove ${name}`)} onClick={()=>onChange(dropUnpriced(state.catalog,key))}>×</button>}
   </li>})}</ul>
   {waiting>1&&<button type="button" disabled={busy} onClick={()=>onChange(dropUnpriced(state.catalog))}>{t('Quitar los que no tienen precio','Remove the ones without a price')}</button>}</>}
  {onAsk&&without.length>0&&<button type="button" data-ask-extras disabled={busy} onClick={()=>onAsk(t('Propón qué ingredientes se pueden quitar y qué extras se pueden añadir en los platos que todavía no tienen opciones.','Propose which ingredients can be left out and which extras can be added for the dishes that have no choices yet.'))}>{t('Pedir propuesta a Factory AI','Ask Factory AI for a proposal')}</button>}
  <label className="wf-food-dish">{t('Cambiar un plato','Change a dish')}<select value={products.some(({key})=>key===dish)?dish:''} disabled={busy} onChange={event=>setDish(event.target.value)}><option value="">{t('Elegir…','Choose…')}</option>{products.map(({key,item})=><option key={key} value={key}>{titleOf(item,es)}{item.modifiers?.length?'':t(' · sin opciones',' · no choices')}</option>)}</select></label>
  {products.filter(({key})=>key===dish).map(({key,item})=><ModifierEditor key={key} groups={item.modifiers} others={others.filter(row=>row.key!==key)} lang={lang} busy={busy} onChange={modifiers=>onChange(patchProduct(state.catalog,key,{modifiers}))}/>)}
 </details>
}
