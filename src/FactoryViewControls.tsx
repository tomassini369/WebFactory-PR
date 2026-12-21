/* From Uiverse.io by 00Kubi - https://uiverse.io/00Kubi/smooth-termite-31
MIT License, Copyright (c) 00Kubi (Kubi) */
import {useId} from 'react'
import './factory-view-control.css'

type View='chat'|'preview'|'split'
type Props={
 lang:'es'|'en'
 narrow:boolean
 view:View
 onView:(view:View)=>void
 onReset:()=>void
 resetDisabled:boolean
}

export default function FactoryViewControls({lang,narrow,view,onView,onReset,resetDisabled}:Props){
 const name=useId(),es=lang==='es'
 const options:{value:View;label:string}[]=[
  {value:'chat',label:'Chat'},
  {value:'preview',label:es?'Vista previa':'Preview'},
 ]
 if(!narrow)options.push({value:'split',label:es?'Chat y vista previa':'Chat and preview'})
 return <div className="factory-view-controls" role="group" aria-label={es?'Controles de trabajo':'Workspace controls'}>
  <div className="factory-radio-options" role="radiogroup" aria-label={es?'Vista de trabajo':'Workspace view'}>
   {options.map(option=><label className="factory-radio" key={option.value}>
    <input type="radio" name={name} value={option.value} checked={view===option.value} onChange={()=>onView(option.value)}/>
    <span className="factory-radio-name">{option.label}</span>
   </label>)}
  </div>
  {/* Reset is a momentary action, not a radio selection. */}
  <button className="factory-radio-name factory-radio-reset" type="button" disabled={resetDisabled} onClick={onReset}>{es?'Reiniciar':'Reset'}</button>
 </div>
}
