import ReturnToPage from './ReturnToPage'
import {useLayoutEffect,useRef,type ReactNode,type MouseEvent} from 'react'
import {ArrowLeft,LogOut,Search,UserRound,BriefcaseBusiness,LogIn,UserPlus} from 'lucide-react'
import {PlatformHeaderFrame,PlatformHeaderBrand,PlatformHeaderLogin} from './PlatformHeader'
import PublicHeaderMenu from './PublicHeaderMenu'
import './marketplace.css'
export function MarketplaceSignOut({lang,onSignOut,busy=false}:{lang:'es'|'en';onSignOut:()=>void;busy?:boolean}){
 return <button className="mk-profile-row mk-profile-signout" type="button" disabled={busy} onClick={onSignOut}>
  <LogOut size={18} aria-hidden="true"/>{lang==='es'?'Cerrar sesión':'Sign out'}
 </button>
}
export default function MarketplaceHeader({lang,setLang,signedIn=false,onSignOut,busy=false,auth=false,restricted=false,discovery,account}:{account?:{title:string;back?:boolean;tools?:ReactNode};discovery?:{search:ReactNode;backHref:string;onBack?:(event:MouseEvent<HTMLAnchorElement>)=>void;tabs?:ReactNode;scene?:ReactNode;branded?:boolean};auth?:boolean;restricted?:boolean;signedIn?:boolean|null;onSignOut?:()=>void;busy?:boolean;lang:'es'|'en';setLang?:(lang:'es'|'en')=>void}){
 const branded=!!discovery?.branded
 const es=lang==='es',header=useRef<HTMLElement>(null)
 const accountLabel=signedIn?(es?'Mi cuenta':'My account'):(es?'Iniciar sesión':'Log In')
 useLayoutEffect(()=>{const node=header.current,root=node?.closest<HTMLElement>('.mk-root');if(!node||!root)return;const measure=()=>root.style.setProperty('--mk-header-height',`${node.getBoundingClientRect().height}px`);measure();/* Next frame: changing page measurements inside the callback makes Safari report a resize loop. */let frame=0;const observer=new ResizeObserver(()=>{frame||=requestAnimationFrame(()=>{frame=0;measure()})});observer.observe(node);return()=>{observer.disconnect();cancelAnimationFrame(frame);root.style.removeProperty('--mk-header-height')}},[])
 return <PlatformHeaderFrame headerRef={header} className={`mk-header${discovery?" mk-explore-header"+(branded?" mk-branded-explore":""):account?" mk-account-header":""}`} innerClassName="mk-shell mk-header-inner" busy={signedIn===null}>
  {discovery&&!branded?<><ReturnToPage className="mk-explore-back" href={discovery.backHref} onClick={discovery.onBack} lang={lang} iconOnly destination={es?'Volver a la portada':'Back to home'}/><div className="mk-explore-search-slot">{discovery.search}</div></>:<PlatformHeaderBrand className="mk-brand" label="WebFactory PR Marketplace"/>}

  {account&&<>{account.back&&<a className="mk-account-back" href="#mi-perfil" aria-label={es?'Volver a mi cuenta':'Back to my account'}><ArrowLeft size={22} aria-hidden="true"/></a>}<h1 className="mk-account-title">{account.title}</h1>
   <nav className="mk-account-places" aria-label="Marketplace"><a href="/#explorar">{es?'Explorar':'Explore'}</a><a href="/#feed-ofertas">{es?'Ofertas':'Offers'}</a><a href="/#feed-negocios">{es?'Negocios':'Businesses'}</a></nav>{account.tools}</>}
  {branded&&signedIn===false&&<PlatformHeaderLogin lang={lang} href="/cuenta" className="mk-login mk-explore-login"/>}
  {!auth&&!discovery&&!account&&<><div className="mk-header-account"><a className="mk-header-search" href="/#buscar" aria-label={es?'Buscar negocios':'Search businesses'}><Search size={19}/></a>{signedIn===false&&<PlatformHeaderLogin lang={lang} href="/cuenta" className="mk-login"/>}{signedIn===false&&<a className="mk-signup" href="/cuenta?modo=crear"><span>{es?'Crear cuenta':'Create account'}</span></a>}</div>
  {signedIn===false&&<PlatformHeaderLogin lang={lang} href="/cuenta" className="mk-phone-account"/>}</>}
  <PublicHeaderMenu lang={lang} setLang={setLang} preferencesInMenu>
    <a href="/">Marketplace</a>
    {!restricted&&signedIn===false&&<a href="/client-admin"><BriefcaseBusiness size={18}/>{es?'Administra tu negocio':'Manage your business'}</a>}
    {!restricted&&signedIn!==null&&<a href={signedIn?'/cuenta#mi-perfil':'/cuenta'}>{signedIn?<UserRound size={18}/>:<LogIn size={18}/>} {accountLabel}</a>}{!restricted&&signedIn===false&&<a href="/cuenta?modo=crear"><UserPlus size={18}/>{es?'Crear cuenta':'Create account'}</a>}
    {signedIn&&onSignOut&&<MarketplaceSignOut lang={lang} busy={busy} onSignOut={onSignOut}/>}
  </PublicHeaderMenu>
 {branded&&discovery?.scene&&<div className="mk-explore-scene">{discovery.scene}</div>}
 {branded&&discovery&&<><ReturnToPage className="mk-explore-back" href={discovery.backHref} onClick={discovery.onBack} lang={lang} iconOnly destination={es?'Volver a la portada':'Back to home'}/><div className="mk-explore-search-slot">{discovery.search}</div></>}
 {discovery?.tabs&&<div className="mk-explore-tabs-slot">{discovery.tabs}</div>}
 </PlatformHeaderFrame>
}

export function PortalAccessHeader({lang,setLang,signedIn=false,restricted=false}:{lang:'es'|'en';setLang?:(v:'es'|'en')=>void;signedIn?:boolean|null;restricted?:boolean}){
 return <div className="mk-root wf-portal-access-header"><MarketplaceHeader auth restricted={restricted} signedIn={signedIn} lang={lang} setLang={setLang}/></div>
}
export function RememberEmailSwitch({es,checked,onChange,disabled=false}:{es:boolean;checked:boolean;onChange:(v:boolean)=>void;disabled?:boolean}){
 return <label className="portal-remember"><span className="wf-switch"><input type="checkbox" checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/><span className="wf-slider" aria-hidden="true"/></span><span>{es?'Recordarme':'Remember me'}</span></label>
}
