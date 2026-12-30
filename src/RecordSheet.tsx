import {useEffect,useId,type ReactNode,type RefObject} from 'react'
import {createPortal} from 'react-dom'
import './record-sheet.css'

export type Tone='good'|'bad'|'wait'
const small=/^(de|del|el|la|las|los|y|of|the|and)$/i
export function Avatar({name}:{name:string}){
  const words=(name||'?').trim().split(/\s+/).filter((word,i)=>!i||!small.test(word)).slice(0,2)
  return <span className="wf-rs-avatar" aria-hidden="true">{words.map(word=>Array.from(word)[0]).join('').toUpperCase()}</span>
}
export const Badge=({tone,children}:{tone:Tone;children:ReactNode})=><span className="wf-rs-badge" data-tone={tone}>{children}</span>
export function Facts({title,rows}:{title:string;rows:Array<[string,ReactNode]>}){
  return rows.length?<section><h3>{title}</h3><dl>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>:null
}
/** Side panel on wide screens, bottom sheet on phones. The list behind it keeps its place. */
export function RecordSheet({sheet,title,name,subtitle,badge,lang,busy=false,onClose,children}:{sheet:RefObject<HTMLDialogElement|null>;title:string;name:string;subtitle?:string;badge?:ReactNode;lang:'es'|'en';busy?:boolean;onClose:()=>void;children:ReactNode}){
  const id=useId(),close=()=>sheet.current?.close()
  useEffect(()=>{if(!sheet.current?.open)sheet.current?.showModal()},[sheet])
  return createPortal(<dialog ref={sheet} className="wf-rs" aria-labelledby={id} onCancel={event=>{if(busy)event.preventDefault()}} onClose={onClose} onClick={event=>{if(event.target===event.currentTarget&&!busy)close()}}>
    <div>
      <header><Avatar name={name}/><div><h2 id={id}>{title}</h2>{subtitle&&<p>{subtitle}</p>}{badge}</div>
        <button type="button" className="wf-rs-close" aria-label={lang==='es'?'Cerrar':'Close'} disabled={busy} onClick={close}>×</button></header>
      {children}
    </div>
  </dialog>,document.body)
}
