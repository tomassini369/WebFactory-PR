import {ArrowLeft} from 'lucide-react'
import type {MouseEventHandler} from 'react'
import './return-to-page.css'

/** Explicit parent route. Never depends on browser history (a direct link must work too). */
export default function ReturnToPage({lang,href,destination,className='',iconOnly=false,onClick}:{
 lang:'es'|'en';href:string;destination?:string;className?:string;iconOnly?:boolean;onClick?:MouseEventHandler<HTMLAnchorElement>
}){
 const label=lang==='es'?'Volver a la página':'Return to page'
 return <a href={href} className={`wf-return-to-page ${className}`.trim()} aria-label={iconOnly?(destination||label):undefined} title={destination||label} onClick={onClick}>
  <ArrowLeft size={20} aria-hidden="true"/>{!iconOnly&&<span>{label}</span>}
 </a>
}
