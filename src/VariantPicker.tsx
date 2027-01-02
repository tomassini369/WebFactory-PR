import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react'
import {productName,productOptions,variantFor,variantLabel,variantWord,type VariantRow} from '../shared/variants.mjs'
import {ModifierPicker} from './ModifierPicker'
import {hasModifiers,lineUnitCents,missingGroup,modifierName,modifiersValid,type ModifierGroup} from '../shared/modifiers.mjs'
import './variant-picker.css'

/** Size, color and the like. Tells the parent the exact variant, or null while something is missing. */
export function VariantPicker<T extends VariantRow>({rows,lang,initial,soldOut,onPick}:{rows:T[];lang:'es'|'en';initial?:T|null;soldOut:(row:T)=>boolean;onPick:(row:T|null)=>void}){
 const es=lang==='es',options=productOptions(rows),id=useId()
 const [picked,setPicked]=useState<string[]>(()=>initial?.variant?.options.map(option=>option.value)||options.map(option=>option.values.length===1?option.values[0]:''))
 // A size that was hidden meanwhile is no longer a choice.
 const current=picked.map((value,index)=>options[index]?.values.includes(value)?value:'')
 const chosen=current.length&&current.every(Boolean)?variantFor(rows,current)||null:null
 const report=useRef(onPick);report.current=onPick
 useEffect(()=>{report.current(chosen)},[chosen])
 const having=(index:number,value:string,others:string[])=>rows.filter(row=>row.variant?.options.every((option,at)=>at===index?option.value===value:!others[at]||others[at]===option.value))
 const choose=(index:number,value:string)=>{
  // Another size may not come in the color already chosen: keep only what still fits.
  const next=options.map((_,at)=>at===index?value:'')
  options.forEach((_,at)=>{if(at!==index&&current[at]){next[at]=current[at];if(!having(index,value,next).some(row=>!soldOut(row)))next[at]=options[at].values.length===1?current[at]:''}})
  setPicked(next)
 }
 return <div className="wf-variants">{options.map((option,index)=><div key={option.name} role="group" aria-labelledby={id+index} className="wf-variant-option">
  <span id={id+index}>{variantWord(option.name,lang)}{current[index]&&<b> {variantWord(current[index],lang)}</b>}</span>
  <div>{option.values.map(value=>{const out=having(index,value,[]).every(soldOut),apart=!out&&!having(index,value,current).some(row=>!soldOut(row));return <button key={value} type="button" aria-pressed={current[index]===value} disabled={out} data-apart={apart||undefined} onClick={()=>choose(index,value)}>{variantWord(value,lang)}{out&&<span className="wf-variant-sr"> · {es?'agotado':'sold out'}</span>}</button>})}</div>
 </div>)}</div>
}
type Row=VariantRow&{modifiers?:ModifierGroup[];requiresAppointment?:boolean}
/** The same choice for the counter and the kiosk, over the screen being used. */
export function VariantSheet<T extends Row>({rows,lang,initial,soldOut,photo,price,left,onAdd,onClose}:{rows:T[];lang:'es'|'en';initial?:T|null;soldOut:(row:T)=>boolean;photo?:(row:T)=>string;price:(cents:number)=>string;left?:(row:T)=>string;onAdd:(row:T,modifiers:string[])=>void;onClose:()=>void}){
 const es=lang==='es',dialog=useRef<HTMLDialogElement>(null),title=useId()
 const [choice,setChoice]=useState<T|null>(initial||(rows[0].variant?null:rows[0])),[extras,setExtras]=useState<string[]>([]),shown=choice||rows[0],image=photo?.(shown)
 useLayoutEffect(()=>{const node=dialog.current;if(node&&!node.open)node.showModal();return()=>{if(node?.open)node.close()}},[])
 const needed=missingGroup(shown,extras),full=choice&&soldOut(choice),ready=choice&&!full&&modifiersValid(choice,extras),label=choice?.variant?variantLabel(choice,lang):''
 const missing=productOptions(rows).map(option=>variantWord(option.name,lang).toLocaleLowerCase(lang)).join(es?' y ':' and ')
 return <dialog ref={dialog} className="wf-variant-sheet" aria-labelledby={title} onCancel={event=>{event.preventDefault();onClose()}} onClick={event=>{if(event.target===event.currentTarget)onClose()}}>
  <section><header>{image&&<img src={image} alt=""/>}<div><h2 id={title}>{productName(rows[0],lang)}</h2><p aria-live="polite">{choice?<><b>{price(lineUnitCents(choice,{modifiers:extras}))}</b>{left?.(choice)&&<small>{left(choice)}</small>}</>:(es?'Elige ':'Choose ')+missing}</p></div><button type="button" className="wf-variant-close" aria-label={es?'Cerrar':'Close'} onClick={onClose}>×</button></header>
  {rows[0].variant&&<VariantPicker rows={rows} lang={lang} initial={initial} soldOut={soldOut} onPick={setChoice}/>}
  {hasModifiers(shown)&&<ModifierPicker item={shown} lang={lang} picked={extras} onPick={setExtras} price={price}/>}
  <button type="button" className="wf-variant-add" disabled={!ready} onClick={()=>ready&&onAdd(choice,extras)}>{full?(es?'Agotado':'Sold out'):choice&&needed?(es?'Elige: ':'Choose: ')+modifierName(needed,lang):(es?'Añadir':'Add')+(label&&' · '+label)}</button></section>
 </dialog>
}
