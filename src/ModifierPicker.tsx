import {useId} from 'react'
import {PICKED_LIMIT,modifierGroups,modifierName,type ModifierGroup} from '../shared/modifiers.mjs'
import './variant-picker.css'

/** Extras of one item. A group with one choice replaces it; the rest add up to their limit. */
export function ModifierPicker({item,lang,picked,onPick,price}:{item:{modifiers?:ModifierGroup[];requiresAppointment?:boolean};lang:'es'|'en';picked:string[];onPick:(ids:string[])=>void;price:(cents:number)=>string}){
 const es=lang==='es',id=useId()
 return <div className="wf-modifiers">{modifierGroups(item).map(group=>{
  const own=group.options.filter(option=>picked.includes(option.id)),others=picked.filter(entry=>!own.some(option=>option.id===entry)),single=group.max===1
  const toggle=(option:string)=>picked.includes(option)?single&&group.min?undefined:onPick(picked.filter(entry=>entry!==option)):onPick(single?[...others,option]:[...picked,option])
  const rule=group.min?group.min===group.max?es?`Elige ${group.min}`:`Choose ${group.min}`:es?`Elige de ${group.min} a ${group.max}`:`Choose ${group.min} to ${group.max}`:single?es?'Opcional':'Optional':group.max<group.options.length?es?`Hasta ${group.max}`:`Up to ${group.max}`:es?'Opcional':'Optional'
  return <fieldset key={group.id} className="wf-modifier-group" aria-describedby={id+group.id}>
   <legend>{modifierName(group,lang)}</legend><small id={id+group.id} data-needed={own.length<group.min||undefined}>{rule}{group.min>0&&(es?' · obligatorio':' · required')}</small>
   {group.options.map(option=>{const on=picked.includes(option.id),full=!on&&!single&&(own.length>=group.max||picked.length>=PICKED_LIMIT);return <button key={option.id} type="button" role={single&&group.min?'radio':'checkbox'} aria-checked={on} data-single={single||undefined} disabled={full} onClick={()=>toggle(option.id)}>
    <i aria-hidden="true"/><span>{modifierName(option,lang)}</span>{option.price>0&&<b>+{price(Math.round(option.price*100))}</b>}</button>})}
  </fieldset>})}</div>
}
