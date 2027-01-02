import {useState} from 'react'
import {ChevronDown,ChevronUp} from 'lucide-react'
import {NumberField} from './DefaultFields'
import {CHOICE_LIMIT,GROUP_LIMIT,modifierName,type ModifierGroup,type ModifierOption} from '../shared/modifiers.mjs'
import './variant-picker.css'

const newId=(kind:string)=>kind+'_'+crypto.randomUUID().replace(/-/g,'').slice(0,12)
/** Extras of one product, such as "Choose your side" or "Add cheese +$1". */
export function ModifierEditor({groups=[],others,lang,busy,onChange}:{groups?:ModifierGroup[];others:{key:string;name:string;groups:ModifierGroup[]}[];lang:'es'|'en';busy:boolean;onChange:(groups:ModifierGroup[])=>void}){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b,field=es?'nameEs':'nameEn' as const
 const [error,setError]=useState(''),[open,setOpen]=useState('')
 const other=(row:{nameEn?:string;nameEs?:string})=>(es?row.nameEn:row.nameEs)||''
 const change=(id:string,patch:Partial<ModifierGroup>)=>onChange(groups.map(group=>{
  if(group.id!==id)return group
  const next={...group,...patch},count=next.options.length
  return {...next,max:Math.min(next.max,count),min:Math.min(next.min,next.max||count)}
 }))
 const option=(group:ModifierGroup,id:string,patch:Partial<ModifierOption>)=>change(group.id,{options:group.options.map(row=>row.id===id?{...row,...patch}:row)})
 const blank=():ModifierOption=>({id:newId('opt'),nameEn:'',nameEs:'',price:0})
 const copy=(key:string)=>{
  const source=others.find(row=>row.key===key);if(!source)return
  if(groups.length+source.groups.length>GROUP_LIMIT){setError(t(`El máximo es ${GROUP_LIMIT} grupos por producto.`,`The limit is ${GROUP_LIMIT} groups per product.`));return}
  setError('');onChange([...groups,...source.groups.map(group=>({...group,id:newId('grp'),options:group.options.map(row=>({...row,id:newId('opt')}))}))])
 }
 return <div className="wide wf-variant-editor wf-modifier-editor">
  <strong>{t('Extras y opciones','Extras and choices')}{groups.length?` · ${groups.length}`:''}</strong>
  {!groups.length&&<p>{t('Para que el cliente escoja acompañantes, añada extras con costo o quite ingredientes.','So customers can choose sides, add paid extras or leave ingredients out.')}</p>}
  {groups.map((group,index)=><fieldset key={group.id} className="wf-variant-field" data-modifier-group={group.id} disabled={busy}>
   <button type="button" className="wf-modifier-head" aria-expanded={open===group.id} onClick={()=>setOpen(open===group.id?'':group.id)}><span><strong>{modifierName(group,lang)||t('Grupo nuevo','New group')}</strong><small>{[t(`${group.options.length} ${group.options.length===1?'opción':'opciones'}`,`${group.options.length} ${group.options.length===1?'option':'options'}`),group.min>0?t('obligatorio','required'):t('opcional','optional')].join(' · ')}</small></span>{open===group.id?<ChevronUp aria-hidden="true"/>:<ChevronDown aria-hidden="true"/>}</button>
   {open===group.id&&<><div><label>{t('Nombre del grupo','Group name')}<input maxLength={40} value={group[field]||''} placeholder={other(group)||t('Escoge tu acompañante','Choose your side')} onChange={event=>change(group.id,{[field]:event.target.value})}/></label>
    <label>{t('El cliente puede escoger','Customers can choose')}<select value={group.max} onChange={event=>change(group.id,{max:Number(event.target.value),min:Math.min(group.min,1)})}><option value={0}>{t('Las que quiera','Any number')}</option>{group.options.map((_,at)=><option key={at} value={at+1}>{at?t(`Hasta ${at+1}`,`Up to ${at+1}`):t('Solo una','Only one')}</option>)}</select></label>
    <label className="check"><input type="checkbox" checked={group.min>0} onChange={event=>change(group.id,{min:event.target.checked?1:0})}/> {t('Obligatorio','Required')}</label></div>
   <ul className="wf-modifier-rows">{group.options.map(row=>{const name=modifierName(row,lang)||t('opción nueva','new option');return <li key={row.id}>
    <label>{t('Opción','Option')}<input maxLength={40} value={row[field]||''} placeholder={other(row)||t('Queso extra','Extra cheese')} onChange={event=>option(group,row.id,{[field]:event.target.value})}/></label>
    <label>{t('Costo extra USD','Extra cost USD')}<NumberField aria-label={`${t('Costo extra','Extra cost')} · ${name}`} min="0" step="0.01" placeholder={row.unpriced?t('Por confirmar','To confirm'):'0.00'} value={row.price} onChange={price=>option(group,row.id,{price,unpriced:undefined})}/></label>
    <label className="check"><input type="checkbox" aria-label={`${t('Disponible','Available')} · ${name}`} checked={row.active!==false} onChange={event=>option(group,row.id,{active:event.target.checked})}/> {t('Disponible','Available')}</label>
    {group.options.length>1&&<button type="button" aria-label={t(`Quitar ${name}`,`Remove ${name}`)} onClick={()=>change(group.id,{options:group.options.filter(entry=>entry.id!==row.id)})}>×</button>}
   </li>})}</ul>
   <div><button type="button" disabled={group.options.length>=CHOICE_LIMIT} onClick={()=>change(group.id,{options:[...group.options,blank()]})}>{t('+ Otra opción','+ Another option')}</button>
    <button type="button" onClick={()=>{if(window.confirm(t(`¿Quitar el grupo ${modifierName(group,lang)||index+1}?`,`Remove the group ${modifierName(group,lang)||index+1}?`)))onChange(groups.filter(entry=>entry.id!==group.id))}}>{t('Quitar grupo','Remove group')}</button></div></>}
  </fieldset>)}
  {error&&<p role="alert">{error}</p>}
  {groups.length<GROUP_LIMIT&&<div className="wf-modifier-add"><button type="button" disabled={busy} data-modifiers-add onClick={()=>{const id=newId('grp');setError('');setOpen(id);onChange([...groups,{id,nameEn:'',nameEs:'',min:0,max:0,options:[blank()]}])}}>{groups.length?t('+ Otro grupo','+ Another group'):t('+ Añadir extras u opciones','+ Add extras or choices')}</button>
   {others.length>0&&<label>{t('Copiar de otro producto','Copy from another product')}<select value="" disabled={busy} onChange={event=>copy(event.target.value)}><option value="">{t('Elegir…','Choose…')}</option>{others.map(row=><option key={row.key} value={row.key}>{row.name}</option>)}</select></label>}</div>}
 </div>
}
