import {useRef,useState,type InputHTMLAttributes} from 'react'

type Base=Omit<InputHTMLAttributes<HTMLInputElement>,'value'|'onChange'|'defaultValue'>
/** A number that can really be erased. Writing `value={0}` straight into an input
 * puts the zero back while the person types; here a zero is only a hint and the
 * field stays empty while editing. `keep` marks values that cannot be blank: an
 * erased field then returns to its last number when the person leaves it. */
export function NumberField({value,onChange,keep=false,placeholder='0',onBlur,...rest}:Base&{value:number|undefined;onChange:(value:number)=>void;keep?:boolean}){
 const [draft,setDraft]=useState<string|null>(null),sent=useRef(value)
 // A change from outside (language, undo, another item) replaces the draft.
 if(draft!==null&&value!==sent.current&&!(Number.isNaN(value)&&Number.isNaN(sent.current))){sent.current=value;setDraft(null)}
 const shown=draft??(value||keep&&value===0?String(value):'')
 return <input {...rest} type="number" inputMode={rest.inputMode||(rest.step&&String(rest.step)!=='1'?'decimal':'numeric')} placeholder={placeholder} value={shown}
  onChange={event=>{const text=event.target.value,next=Number(text);setDraft(text);if(text===''&&keep)return;sent.current=next;onChange(next)}}
  onBlur={event=>{setDraft(null);onBlur?.(event)}}/>
}
/** The name a new row is born with is a hint, not text the person must erase. */
export function NameField({value,starter,onChange,...rest}:Base&{value:string;starter:string[];onChange:(value:string)=>void}){
 const untouched=starter.includes(value)
 return <input {...rest} value={untouched?'':value} placeholder={untouched?value:rest.placeholder} onChange={event=>onChange(event.target.value)}/>
}
