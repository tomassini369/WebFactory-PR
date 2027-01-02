import {useId,useState} from 'react'
import {ChevronDown,ChevronUp} from 'lucide-react'
import {PICKED_LIMIT,modifierGroups,modifierName,type ModifierGroup} from '../shared/modifiers.mjs'
import './variant-picker.css'

/** Extras of one item, one drop-down per group. A group with one choice replaces it and closes; the rest add up to their limit. */
export function ModifierPicker({item,lang,picked,onPick,price}:{item:{modifiers?:ModifierGroup[];requiresAppointment?:boolean};lang:'es'|'en';picked:string[];onPick:(ids:string[])=>void;price:(cents:number)=>string}){
 const es=lang==='es',id=useId(),[open,setOpen]=useState('')
 return <div className="wf-modifiers">{modifierGroups(item).map(group=>{
  const own=group.options.filter(option=>picked.includes(option.id)),others=picked.filter(entry=>!own.some(option=>option.id===entry)),single=group.max===1
  const toggle=(option:string)=>picked.includes(option)?single&&group.min?undefined:onPick(picked.filter(entry=>entry!==option)):onPick(single?[...others,option]:[...picked,option])
  const rule=group.min?group.min===group.max?es?`Elige ${group.min}`:`Choose ${group.min}`:es?`Elige de ${group.min} a ${group.max}`:`Choose ${group.min} to ${group.max}`:single?es?'Opcional':'Optional':group.max<group.options.length?es?`Hasta ${group.max}`:`Up to ${group.max}`:es?'Opcional':'Optional'
  const shown=open===group.id,name=modifierName(group,lang),chosen=own.map(option=>modifierName(option,lang)).join(', '),extra=own.reduce((sum,option)=>sum+Math.round(option.price*100),0)
  return <div key={group.id} className="wf-modifier-group">
   <button type="button" data-modifier-toggle aria-expanded={shown} aria-controls={id+group.id} onClick={()=>setOpen(shown?'':group.id)}>
    <span><strong>{name}</strong><small data-needed={own.length<group.min||undefined}>{chosen||rule+(group.min>0?es?' · obligatorio':' · required':'')}</small></span>{extra>0&&<b>+{price(extra)}</b>}{shown?<ChevronUp aria-hidden="true"/>:<ChevronDown aria-hidden="true"/>}</button>
   {shown&&<div id={id+group.id} role={single&&group.min?'radiogroup':'group'} aria-label={`${name} · ${rule}`}>
    {group.options.map(option=>{const on=picked.includes(option.id),full=!on&&!single&&(own.length>=group.max||picked.length>=PICKED_LIMIT);return <button key={option.id} type="button" role={single&&group.min?'radio':'checkbox'} aria-checked={on} disabled={full} onClick={event=>{toggle(option.id);if(single&&(!on||group.min)){event.currentTarget.closest('.wf-modifier-group')?.querySelector('button')?.focus();setOpen('')}}}>
     <i aria-hidden="true"/><span>{modifierName(option,lang)}</span>{option.unpriced?<b>{es?'Por confirmar':'To confirm'}</b>:option.price>0&&<b>+{price(Math.round(option.price*100))}</b>}</button>})}
   </div>}
  </div>})}</div>
}
