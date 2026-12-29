import type {ReactNode,Ref} from 'react'
import {AdaptiveLogo} from './theme'
import PublicHeaderMenu from './PublicHeaderMenu'
import {LogIn} from 'lucide-react'
import './platform-header.css'

type Language='es'|'en'

/** The shared platform chrome. Context-specific search, account and navigation
 * controls remain owned by their routes; tenant storefronts retain their branding. */
export function PlatformHeaderFrame({children,headerRef,className='',innerClassName='',busy}:{children:ReactNode;headerRef?:Ref<HTMLElement>;className?:string;innerClassName?:string;busy?:boolean}){
 return <header ref={headerRef} className={`wf-platform-header ${className}`} aria-busy={busy}>
  <div className={`wf-platform-header-inner ${innerClassName}`}>{children}</div>
 </header>
}

export function PlatformHeaderBrand({className='',label='WebFactory PR'}:{className?:string;label?:string}){
 return <a href="/" className={`wf-platform-brand ${className}`} aria-label={label}><AdaptiveLogo alt="WebFactory PR"/></a>
}

export function PlatformHeaderLogin({lang,href='/client-admin',className=''}:{lang:Language;href?:string;className?:string}){
 return <a className={`wf-platform-login ${className}`} href={href}><span className="wf-login-inner"><LogIn size={16} aria-hidden="true"/>{lang==='es'?'Iniciar sesión':'Log In'}</span></a>
}

export default function PlatformHeader({lang,setLang,children,actions,headerRef,className='',busy}:{lang:Language;setLang?:(lang:Language)=>void;children:ReactNode;actions?:ReactNode;headerRef?:Ref<HTMLElement>;className?:string;busy?:boolean}){
 return <PlatformHeaderFrame headerRef={headerRef} className={className} busy={busy}>
  <PlatformHeaderBrand/>
  {actions&&<div className="wf-platform-header-actions">{actions}</div>}
  <PublicHeaderMenu lang={lang} setLang={setLang} preferencesInMenu>{children}</PublicHeaderMenu>
 </PlatformHeaderFrame>
}
