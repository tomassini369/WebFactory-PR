import {useState,type ReactNode} from 'react'
import {NumberField} from './DefaultFields'
import {OPTION_LIMIT,ROW_LIMIT,VARIANT_LIMIT,productKey,productOptions,renameOption,setProductOptions,variantLabel,variantWord,type ProductOption,type VariantRow} from '../shared/variants.mjs'
import './variant-picker.css'

type Row=VariantRow&{price:number;inventory:number|null;active:boolean;trackInventory?:boolean;sku?:string}
const newId=()=>'item_'+crypto.randomUUID().replace(/-/g,'').slice(0,16)

/** Saves when the person leaves the field, so a half-written word never merges two variants. */
function WordField({value,label,taken,onSave,list}:{value:string;label:string;taken:string[];onSave:(value:string)=>void;list?:string}){
 const [draft,setDraft]=useState<string|null>(null)
 const save=()=>{const next=(draft??'').trim();setDraft(null);if(draft!==null&&next&&next!==value&&!taken.some(word=>word.toLocaleLowerCase()===next.toLocaleLowerCase()))onSave(next)}
 return <input aria-label={label} list={list} maxLength={40} value={draft??value} onChange={event=>setDraft(event.target.value)} onBlur={save} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();event.currentTarget.blur()}}}/>
}
export function VariantEditor<T extends Row>({catalog,item,lang,busy,onCatalog,photo}:{catalog:T[];item:T;lang:'es'|'en';busy:boolean;onCatalog:(catalog:T[])=>void;photo:(row:T)=>ReactNode}){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b,key=productKey(item)
 const rows=catalog.filter(row=>productKey(row)===key),options=item.variant?productOptions(rows):[]
 const [adding,setAdding]=useState(false),[name,setName]=useState(''),[values,setValues]=useState(''),[more,setMore]=useState<Record<string,string>>({}),[error,setError]=useState('')
 const words=(text:string)=>{const seen=new Set<string>();return text.split(',').map(word=>word.trim().slice(0,40)).filter(word=>word&&!seen.has(word.toLocaleLowerCase())&&seen.add(word.toLocaleLowerCase()))}
 const apply=(next:ProductOption[])=>{
  const total=next.filter(option=>option.values.length).reduce((count,option)=>count*option.values.length,1)
  if(total>VARIANT_LIMIT||catalog.length-rows.length+total>ROW_LIMIT){setError(t(`Son ${total} combinaciones. El máximo es ${VARIANT_LIMIT} por producto y ${ROW_LIMIT} en todo el catálogo.`,`That makes ${total} combinations. The limit is ${VARIANT_LIMIT} per product and ${ROW_LIMIT} in the catalog.`));return false}
  setError('');onCatalog(setProductOptions(catalog,key,next,newId));return true
 }
 const addOption=()=>{
  const label=name.trim(),list=words(values)
  if(!label||!list.length){setError(t('Escribe el nombre y al menos un valor.','Enter a name and at least one value.'));return}
  if(options.some(option=>option.name.toLocaleLowerCase()===label.toLocaleLowerCase())){setError(t('Esa opción ya existe.','That option already exists.'));return}
  if(apply([...options,{name:label,values:list}])){setAdding(false);setName('');setValues('')}
 }
 const addValues=(index:number)=>{
  const option=options[index],known=option.values.map(value=>value.toLocaleLowerCase()),list=words(more[option.name]||'').filter(value=>!known.includes(value.toLocaleLowerCase()))
  if(list.length&&!apply(options.map((entry,at)=>at===index?{...entry,values:[...entry.values,...list]}:entry)))return
  setMore({...more,[option.name]:''})
 }
 const drop=(next:ProductOption[],what:string)=>{if(window.confirm(t(`¿Quitar ${what}? Al guardar se borran esas variantes con su precio e inventario.`,`Remove ${what}? Saving deletes those variants with their price and stock.`)))apply(next)}
 const change=(id:string,patch:Partial<Row>)=>onCatalog(catalog.map(row=>row.id===id?{...row,...patch}:row))
 const list='wf-option-names'
 return <div className="wide wf-variant-editor" data-variants={key}>
  <strong>{t('Variantes','Variants')}{item.variant?` · ${rows.length}`:''}</strong>
  {!item.variant&&<p>{t('Para vender el mismo producto en varias tallas, colores o tamaños, cada uno con su precio e inventario.','To sell one product in several sizes or colors, each with its own price and stock.')}</p>}
  <datalist id={list}>{(es?['Talla','Color','Tamaño','Material','Sabor','Estilo']:['Size','Color','Material','Flavor','Style']).map(word=><option key={word} value={word}/>)}</datalist>
  <div className="wf-variant-fields">
   {options.map((option,index)=><fieldset className="wf-variant-field" key={index} disabled={busy}>
    <div><label>{t('Opción','Option')}<WordField list={list} label={t('Nombre de la opción','Option name')} value={option.name} taken={options.map(entry=>entry.name)} onSave={to=>onCatalog(renameOption(catalog,key,index,null,to))}/></label>
     <button type="button" onClick={()=>drop(options.filter((_,at)=>at!==index),variantWord(option.name,lang))}>{t('Quitar opción','Remove option')}</button></div>
    <div>{option.values.map(value=><span className="wf-variant-value" key={value}><WordField label={`${option.name} · ${value}`} value={value} taken={option.values} onSave={to=>onCatalog(renameOption(catalog,key,index,value,to))}/>
     {option.values.length>1&&<button type="button" aria-label={t(`Quitar ${value}`,`Remove ${value}`)} onClick={()=>drop(options.map((entry,at)=>at===index?{...entry,values:entry.values.filter(word=>word!==value)}:entry),value)}>×</button>}</span>)}</div>
    <div><label>{t('Añadir valores, separados por coma','Add values, separated by commas')}<input value={more[option.name]||''} placeholder={index?t('Rojo, Azul','Red, Blue'):'L, XL'} onChange={event=>setMore({...more,[option.name]:event.target.value})} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();addValues(index)}}}/></label><button type="button" disabled={!(more[option.name]||'').trim()} onClick={()=>addValues(index)}>{t('Añadir','Add')}</button></div>
   </fieldset>)}
   {adding&&<fieldset className="wf-variant-field" disabled={busy}><div><label>{t('Opción','Option')}<input autoFocus list={list} maxLength={40} value={name} placeholder={t('Talla','Size')} onChange={event=>setName(event.target.value)}/></label><label>{t('Valores, separados por coma','Values, separated by commas')}<input value={values} placeholder="S, M, L" onChange={event=>setValues(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();addOption()}}}/></label></div>
    <div><button type="button" onClick={addOption}>{t('Crear variantes','Create variants')}</button><button type="button" onClick={()=>{setAdding(false);setError('')}}>{t('Cancelar','Cancel')}</button></div></fieldset>}
  </div>
  {error&&<p role="alert">{error}</p>}
  {!adding&&options.length<OPTION_LIMIT&&<div><button type="button" disabled={busy} data-variants-add onClick={()=>{setError('');setAdding(true)}}>{item.variant?t('+ Otra opción','+ Another option'):t('+ Añadir variantes (talla, color…)','+ Add variants (size, color…)')}</button></div>}
  {item.variant&&<ul className="wf-variant-rows">{rows.map((row,index)=>{const label=variantLabel(row,lang);return <li key={row.id} data-variant={row.id}>
   <strong>{label}</strong>
   <label>{t('Precio USD','Price USD')}<NumberField aria-label={`${t('Precio','Price')} · ${label}`} min="0" step="0.01" placeholder="0.00" value={row.price} onChange={price=>change(row.id,{price})}/></label>
   <label>{t('Inventario','Inventory')}<input aria-label={`${t('Inventario','Inventory')} · ${label}`} type="number" inputMode="numeric" min="0" value={row.inventory??''} placeholder={t('Sin límite','Unlimited')} onChange={event=>change(row.id,{inventory:event.target.value===''?null:Number(event.target.value)})}/></label>
   <label>SKU<input aria-label={`SKU · ${label}`} maxLength={120} value={row.sku||''} onChange={event=>change(row.id,{sku:event.target.value})}/></label>
   <label className="check"><input type="checkbox" aria-label={`${t('Visible','Visible')} · ${label}`} checked={row.active!==false} onChange={event=>change(row.id,{active:event.target.checked})}/> {t('Visible','Visible')}</label>
   {index>0&&<details><summary>{t('Foto propia','Own photo')}</summary>{photo(row)}</details>}
  </li>})}</ul>}
 </div>
}
