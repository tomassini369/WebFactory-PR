import {useLayoutEffect,useRef,type ReactNode,type MouseEvent} from 'react'
import {ArrowLeft,LogOut,Search,UserRound,Store,BriefcaseBusiness,LogIn,UserPlus} from 'lucide-react'
import {AdaptiveLogo} from './theme'
import PublicHeaderMenu from './PublicHeaderMenu'
import './marketplace.css'
export function MarketplaceSignOut({lang,onSignOut,busy=false}:{lang:'es'|'en';onSignOut:()=>void;busy?:boolean}){
 return <button className="mk-profile-row mk-profile-signout" type="button" disabled={busy} onClick={onSignOut}>
  <LogOut size={18} aria-hidden="true"/>{lang==='es'?'Cerrar sesión':'Sign out'}
 </button>
}
export default function MarketplaceHeader({lang,setLang,signedIn=false,onSignOut,busy=false,auth=false,restricted=false,discovery}:{discovery?:{search:ReactNode;backHref:string;onBack?:(event:MouseEvent<HTMLAnchorElement>)=>void;tabs?:ReactNode;branded?:boolean};auth?:boolean;restricted?:boolean;signedIn?:boolean|null;onSignOut?:()=>void;busy?:boolean;lang:'es'|'en';setLang?:(lang:'es'|'en')=>void}){
 const branded=!!discovery?.branded
 const es=lang==='es',header=useRef<HTMLElement>(null)
 const accountLabel=signedIn?(es?'Mi perfil':'My profile'):'Log In'
 useLayoutEffect(()=>{const node=header.current,root=node?.closest<HTMLElement>('.mk-root');if(!node||!root)return;const measure=()=>root.style.setProperty('--mk-header-height',`${node.getBoundingClientRect().height}px`);measure();const observer=new ResizeObserver(measure);observer.observe(node);return()=>{observer.disconnect();root.style.removeProperty('--mk-header-height')}},[])
 return <header ref={header} className={`mk-header${discovery?" mk-explore-header"+(branded?" mk-branded-explore":""):""}`} aria-busy={signedIn===null}><div className="mk-shell mk-header-inner">
  {discovery&&!branded?<><a className="mk-explore-back" href={discovery.backHref} onClick={discovery.onBack} aria-label={es?'Volver a la portada':'Back to home'}><ArrowLeft size={23}/></a><div className="mk-explore-search-slot">{discovery.search}</div></>:<a className="mk-brand" href="/" aria-label="WebFactory PR Marketplace"><AdaptiveLogo alt="WebFactory PR"/></a>}

  {branded&&signedIn===false&&<a className="mk-login mk-explore-login" href="/cuenta"><span className="wf-login-inner"><UserRound size={16}/> Log In</span></a>}
  {!auth&&!discovery&&<><div className="mk-header-account"><a className="mk-header-search" href="/#buscar" aria-label={es?'Buscar negocios':'Search businesses'}><Search size={19}/></a>{signedIn===false&&<a className="mk-login" href="/cuenta"><span className="wf-login-inner"><UserRound size={16} aria-hidden="true"/> {accountLabel}</span></a>}{signedIn===false&&<a className="mk-signup" href="/cuenta?modo=crear"><span>{es?'Crear cuenta':'Create account'}</span></a>}</div>
  {signedIn===false&&<a className="mk-phone-account" href="/cuenta"><span className="wf-login-inner"><UserRound size={16} aria-hidden="true"/><span>{accountLabel}</span></span></a>}</>}
  <PublicHeaderMenu lang={lang} setLang={setLang} preferencesInMenu>
    <a href="/"><Store size={18}/>Marketplace</a>
    {!restricted&&signedIn===false&&<a href="/client-admin"><BriefcaseBusiness size={18}/>{es?'Administra tu negocio':'Manage your business'}</a>}
    {!restricted&&signedIn!==null&&<a href={signedIn?'/cuenta#mi-perfil':'/cuenta'}>{signedIn?<UserRound size={18}/>:<LogIn size={18}/>} {accountLabel}</a>}{!restricted&&signedIn===false&&<a href="/cuenta?modo=crear"><UserPlus size={18}/>{es?'Crear cuenta':'Create account'}</a>}
    {signedIn&&onSignOut&&<MarketplaceSignOut lang={lang} busy={busy} onSignOut={onSignOut}/>}
  </PublicHeaderMenu>
 {branded&&discovery&&<><a className="mk-explore-back" href={discovery.backHref} onClick={discovery.onBack} aria-label={es?"Volver a la portada":"Back to home"}><ArrowLeft size={23}/></a><div className="mk-explore-search-slot">{discovery.search}</div></>}
 {discovery?.tabs&&<div className="mk-explore-tabs-slot">{discovery.tabs}</div>}
 </div></header>
}

export function PortalAccessHeader({lang,setLang,signedIn=false,restricted=false}:{lang:'es'|'en';setLang?:(v:'es'|'en')=>void;signedIn?:boolean|null;restricted?:boolean}){
 return <div className="mk-root wf-portal-access-header"><MarketplaceHeader auth restricted={restricted} signedIn={signedIn} lang={lang} setLang={setLang}/></div>
}
export function RememberEmailSwitch({es,checked,onChange,disabled=false}:{es:boolean;checked:boolean;onChange:(v:boolean)=>void;disabled?:boolean}){
 return <label className="portal-remember"><span className="wf-switch"><input type="checkbox" checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/><span className="wf-slider" aria-hidden="true"/></span><span>{es?'Recordarme':'Remember me'}</span></label>
}
