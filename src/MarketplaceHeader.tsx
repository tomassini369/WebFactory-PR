import {useLayoutEffect,useRef} from 'react'
import {LogOut,Search,UserRound} from 'lucide-react'
import {AdaptiveLogo} from './theme'
import PublicHeaderMenu from './PublicHeaderMenu'
export function MarketplaceSignOut({lang,onSignOut,busy=false}:{lang:'es'|'en';onSignOut:()=>void;busy?:boolean}){
 return <button className="mk-profile-row mk-profile-signout" type="button" disabled={busy} onClick={onSignOut}>
  <LogOut size={18} aria-hidden="true"/>{lang==='es'?'Cerrar sesión':'Sign out'}
 </button>
}
export default function MarketplaceHeader({lang,setLang,signedIn=false,onSignOut,busy=false}:{signedIn?:boolean;onSignOut?:()=>void;busy?:boolean;lang:'es'|'en';setLang:(lang:'es'|'en')=>void}){
 const es=lang==='es',header=useRef<HTMLElement>(null)
 useLayoutEffect(()=>{const node=header.current,root=node?.closest<HTMLElement>('.mk-root');if(!node||!root)return;const measure=()=>root.style.setProperty('--mk-header-height',`${node.getBoundingClientRect().height}px`);measure();const observer=new ResizeObserver(measure);observer.observe(node);return()=>{observer.disconnect();root.style.removeProperty('--mk-header-height')}},[])
 return <header ref={header} className="mk-header"><div className="mk-shell mk-header-inner">
  <a className="mk-brand" href="/" aria-label="WebFactory PR Marketplace"><AdaptiveLogo alt="WebFactory PR"/></a>

  <div className="mk-header-account"><a className="mk-header-search" href="/#buscar" aria-label={es?'Buscar negocios':'Search businesses'}><Search size={19}/></a><a className="mk-login" href={signedIn?'/cuenta#mi-perfil':'/cuenta'}><span className="wf-login-inner"><UserRound size={16} aria-hidden="true"/> {signedIn?(es?'Mi perfil':'My profile'):es?'Iniciar sesión':'Sign in'}</span></a>{!signedIn&&<a className="mk-signup" href="/cuenta?modo=crear"><span>{es?'Crear cuenta':'Create account'}</span></a>}</div>
  <a className="mk-phone-account" href={signedIn?'/cuenta#mi-perfil':'/cuenta'} ><span className="wf-login-inner"><UserRound size={16} aria-hidden="true"/><span>{signedIn?(es?'Mi perfil':'My profile'):es?'Entrar':'Sign in'}</span></span></a>
  <PublicHeaderMenu lang={lang} setLang={setLang}>
    <a href="/">Marketplace</a>
    <a href="/#descubrir">{es?'Negocios':'Businesses'}</a>
    <a href="/#promociones">{es?'Promociones':'Promotions'}</a>
    <a href="/#mk-categories-title">{es?'Categorías':'Categories'}</a>
    <a href="/crear">{es?'Mi negocio':'My business'}</a>
    <a href={signedIn?'/cuenta#mi-perfil':'/cuenta'}>{signedIn?(es?'Mi perfil':'My profile'):es?'Iniciar sesión':'Sign in'}</a>{!signedIn&&<a href="/cuenta?modo=crear">{es?'Crear cuenta':'Create account'}</a>}
    {signedIn&&onSignOut&&<MarketplaceSignOut lang={lang} busy={busy} onSignOut={onSignOut}/>}
  </PublicHeaderMenu>
 </div></header>
}
