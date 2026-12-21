/* From Uiverse.io by 00Kubi - https://uiverse.io/00Kubi/smooth-termite-31
MIT License, Copyright (c) 00Kubi (Kubi) */
import {useId,useState,type ReactNode} from 'react'
import {Monitor,Tablet,Smartphone} from 'lucide-react'
import './factory-view-control.css'
import './factory-press-motion.css'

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
    <span className="factory-radio-name factory-motion-surface">{option.label}</span>
   </label>)}
  </div>
  {/* Reset is a momentary action, not a radio selection. */}
  <button className="factory-radio-name factory-radio-reset" type="button" disabled={resetDisabled} onClick={onReset}>{es?'Reiniciar':'Reset'}</button>
 </div>
}

/** Momentary action: reuse the radio's visual surface and motion without changing button semantics. */
export function FactoryActionButton({children,primary=false,disabled,onClick}:{children:ReactNode;primary?:boolean;disabled:boolean;onClick:()=>void}){
 const [activation,setActivation]=useState(0)
 return <button type="button" className={`factory-action-button${primary?' factory-action-primary':''}`} disabled={disabled} onClick={()=>{setActivation(value=>value+1);onClick()}}>
  <span key={activation} className="factory-radio-name factory-action-name factory-motion-surface" data-activated={activation>0?'true':undefined}>{children}</span>
 </button>
}

type PreviewDevice='desktop'|'tablet'|'mobile'
export function FactoryDeviceControls({lang,device,onDevice}:{lang:'es'|'en';device:PreviewDevice;onDevice:(device:PreviewDevice)=>void}){
 const es=lang==='es'
 const [activation,setActivation]=useState<{device:PreviewDevice;count:number}|null>(null)
 const choices=[{value:'desktop',Icon:Monitor,label:es?'Escritorio':'Desktop'},{value:'tablet',Icon:Tablet,label:es?'Tableta':'Tablet'},{value:'mobile',Icon:Smartphone,label:es?'Móvil':'Mobile'}] as const
 return <div className="wf-device-switcher factory-device-controls" role="group" aria-label={es?'Dispositivo':'Device'}>
  {choices.map(({value,Icon,label})=><button key={value} type="button" className={device===value?'selected':undefined} aria-label={label} title={label} aria-pressed={device===value} onClick={()=>{setActivation(previous=>({device:value,count:(previous?.count??0)+1}));onDevice(value)}}>
   <span key={activation?.device===value?activation.count:0} className="factory-device-surface factory-motion-surface" data-activated={activation?.device===value?'true':undefined}>
    <Icon aria-hidden="true" focusable="false" strokeWidth={2}/>
    <span className="factory-device-label">{label}</span>
   </span>
  </button>)}
 </div>
}
