import {useEffect,useRef,useState,useImperativeHandle,type Ref,type ReactNode} from 'react'
import {ArrowLeft,ChevronRight,Search,Store,X,type LucideIcon} from 'lucide-react'
import MarketplaceIconDisc from './MarketplaceIconDisc'
import './consumer-controls.css'
import './factory-press-motion.css'

export function AccountPanel({title,icon:Icon,caption,children,locked=false,onClose}:{
 title:string;icon:LucideIcon;caption?:ReactNode;children:ReactNode;locked?:boolean;onClose?:()=>void
}){
 const dialog=useRef<HTMLDialogElement>(null)
 return <>
  <button type="button" className="cc-row" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}>
   <Icon/><span>{title}{caption}</span><ChevronRight/>
  </button>
  <dialog ref={dialog} className="cc-panel" aria-label={title} onCancel={e=>{if(locked)e.preventDefault()}} onClose={onClose}>
   <button className="cc-back" type="button" disabled={locked} onClick={()=>dialog.current?.close()}><ArrowLeft/>{title}</button>
   {children}
  </dialog>
 </>
}

export function CollectionTabs({es,title,first,counts,children}:{es:boolean;title:string;first:string;counts:number[];children:[ReactNode,ReactNode]}){
 const [tab,select]=useState(()=>new URLSearchParams(location.search).has('promo')?1:0)
 return <>
  <h2><a className="cc-back" href="#mi-perfil"><ArrowLeft/>{title}</a></h2>
  <nav className="cc-tabs" aria-label={title}>{[first,es?'Promociones':'Promotions'].map((label,i)=>
   <button type="button" key={i} className="factory-motion-surface" data-activated={i===tab||undefined} aria-pressed={i===tab} onClick={()=>select(i)}>{label}<small>{counts[i]}</small></button>)}</nav>
  <div className="cc-view" key={tab}>{children[tab]}</div>
 </>
}

export function CollectionEmpty({es,icon:Icon,title,children}:{es:boolean;icon:LucideIcon;title:string;children:ReactNode}){
 return <div className="cc-empty">
  <MarketplaceIconDisc><Icon/></MarketplaceIconDisc><strong>{title}</strong><p>{children}</p>
  <a href="#inicio"><Store/>{es?'Explorar Marketplace':'Explore Marketplace'}<ChevronRight/></a>
 </div>
}

export function matchesText(query:string,...values:(string|undefined)[]){
 const clean=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
 return clean(values.join(' ')).includes(clean(query))
}

export function ExpandSearch({es,label,value,change,always=false,integrated=false,inputRef,placeholder}:{integrated?:boolean;inputRef?:Ref<HTMLInputElement>;placeholder?:string;es:boolean;label:string;value:string;change:(next:string)=>void;always?:boolean}){
 const [active,setActive]=useState(false)
 const input=useRef<HTMLInputElement>(null),trigger=useRef<HTMLButtonElement>(null)
 useImperativeHandle(inputRef,()=>input.current!,[])
 const expanded=always||active||!!value
 function open(){
  setActive(true)
  input.current?.focus()
 }
 function dismiss(){
  if(value){change('');open()}
  else{setActive(false);if(integrated)input.current?.blur();else trigger.current?.focus()}
 }
 useEffect(()=>{
  function shortcut(e:KeyboardEvent){
   if(!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='k'||document.querySelector('dialog[open]'))return
   const fields=Array.from(document.querySelectorAll<HTMLElement>('.cc-search')).filter(el=>el.offsetWidth)
   const closest=fields.sort((a,b)=>Math.abs(a.getBoundingClientRect().top)-Math.abs(b.getBoundingClientRect().top))[0]
   if(closest&&closest===input.current?.parentElement){e.preventDefault();open()}
  }
  document.addEventListener('keydown',shortcut)
  return()=>document.removeEventListener('keydown',shortcut)
 },[])
 return <div className={integrated?"cc-search cc-search-integrated":"cc-search"} data-expanded={expanded} data-active={active} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setActive(false)}}
  onKeyDown={e=>{if(e.key==='Escape'&&expanded){e.preventDefault();dismiss()}}}>
  <button type="button" ref={trigger} aria-label={label} aria-expanded={expanded} onClick={open}><Search size={19}/></button>
  <input ref={input} aria-label={label} tabIndex={expanded?0:-1} aria-hidden={!expanded} type="search" placeholder={placeholder||label} name={integrated?"q":undefined} maxLength={integrated?120:undefined} autoComplete={integrated?"off":undefined} onFocus={()=>setActive(true)} value={value} onChange={e=>change(e.target.value)}/>
  {expanded&&<>{!value&&<kbd>{/Mac/.test(navigator.platform)?'⌘ K':'Ctrl K'}</kbd>}{(!always||!!value)&&<button type="button" aria-label={es?(value?'Limpiar':'Cerrar'):(value?'Clear':'Close')} onClick={dismiss}><X size={18}/></button>}</>}
 </div>
}

