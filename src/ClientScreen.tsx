import {useState,type ReactNode} from 'react'
import CalleFranja from './calle-boricua/CalleFranja'
import {AdaptiveLogo,ThemeToggle} from './theme'
import './marketplace.css'
import './consumer-account.css'
import './client-screen.css'

type Lang='es'|'en'
/** Pages a customer opens from a link: paying, following an order, or a page that is no longer there. They wear the Marketplace look. */
export function ClientScreen({lang,setLang,logo=false,mark='auto',theme=true,locked=false,className='',children}:{lang:Lang;setLang:(lang:Lang)=>void;logo?:boolean;mark?:'auto'|'light'|'dark';theme?:boolean;locked?:boolean;className?:string;children:ReactNode}){
 const es=lang==='es'
 return <div className={`mk-root mk-account-page client-screen ${className}`.trim()}>
  <header className="client-top">{logo&&<a href="/" aria-label="WebFactory PR"><AdaptiveLogo alt="" variant={mark}/></a>}<div>
   <button type="button" lang={es?'en':'es'} disabled={locked} aria-label={es?'Switch to English':'Cambiar a español'} onClick={()=>setLang(es?'en':'es')}>{es?'EN':'ES'}</button>{theme&&<ThemeToggle lang={lang}/>}</div></header>
  <main className="client-main">{children}</main>
 </div>
}
/** The business comes first; without a logo, its initial. */
export function ClientBusiness({name,logo,detail}:{name:string;logo?:string;detail?:string}){
 const [failed,setFailed]=useState('')
 return <div className="client-business"><span aria-hidden="true">{logo&&failed!==logo?<img src={logo} alt="" onError={()=>setFailed(logo)}/>:name.trim().charAt(0).toUpperCase()}</span><div><b>{name}</b>{detail&&<small>{detail}</small>}</div></div>
}
/** A page that cannot be shown always says why and offers a way out. */
export function ClientMissing({title,text,children}:{title:string;text:string;children:ReactNode}){
 return <section className="mac-card client-card client-missing"><CalleFranja parked/><h1>{title}</h1><p>{text}</p><div className="client-actions">{children}</div></section>
}
