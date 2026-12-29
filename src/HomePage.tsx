import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AdaptiveLogo } from './theme'
import PublicHeaderMenu from './PublicHeaderMenu'
import { FeedbackPreferences } from './feedback/FeedbackPreferences'
import MembershipPlans from './MembershipPlans'
import { observePortalUser, logout } from './portal-auth'
import { Store, Layers, Route, PlayCircle, CreditCard, CircleHelp, LayoutTemplate, UserRound, BriefcaseBusiness, LogOut, Monitor, ShoppingCart, MessageCircle, UserPlus } from 'lucide-react'
import markup from './landing/content.html?raw'
import { localizeLanding } from './landing/language.js'
import './landing/header.css'
import './landing/style.css'
import './landing/plans.css'

type Language = 'es' | 'en'
const landingMarkup = {__html:markup}

// This document owns the supplied scroll film and its WebGL lifecycle. The existing
// public header, auth state, language, theme and membership component are shared.
export default function HomePage({ lang, setLang }: { lang: Language, setLang: (value: Language) => void }) {
  const es = lang === 'es'
  const [signedIn,setSignedIn] = useState<boolean|null>(null)
  const [signingOut,setSigningOut] = useState(false)
  const [signOutError,setSignOutError] = useState(false)
  const [runtimeReady,setRuntimeReady] = useState(false)
  const [planMount,setPlanMount] = useState<HTMLElement|null>(null)
  const [plansOpen,setPlansOpen] = useState(false)
  const [feedbackMount,setFeedbackMount] = useState<HTMLElement|null>(null)
  const header = useRef<HTMLElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const runtime = useRef<typeof import('./landing/main.js') | null>(null)
  const currentLang = useRef(lang)
  currentLang.current = lang

  useEffect(()=>observePortalUser({onUser:user=>setSignedIn(Boolean(user&&(!user.mfa?.required||user.mfa.verified))),onError:()=>setSignedIn(false)}),[])
  async function signOut() {
    setSigningOut(true);setSignOutError(false)
    try { await logout();setSignedIn(false) } catch { setSignOutError(true) } finally { setSigningOut(false) }
  }

  useLayoutEffect(()=>{
    const root=document.documentElement
    root.setAttribute('data-wf-landing','')
    const resize=()=>root.style.setProperty('--nav',`${header.current?.offsetHeight || 84}px`)
    resize()
    const observer=new ResizeObserver(resize)
    if(header.current)observer.observe(header.current)
    const plansDialog=content.current?.querySelector<HTMLDialogElement>('#planes')
    const syncPlansOpen=()=>setPlansOpen(Boolean(plansDialog?.open))
    const plansObserver=new MutationObserver(syncPlansOpen)
    if(plansDialog)plansObserver.observe(plansDialog,{attributes:true,attributeFilter:['open']})
    syncPlansOpen()
    setPlanMount(content.current?.querySelector<HTMLElement>('#landing-plan-mount') ?? null)
    setFeedbackMount(content.current?.querySelector<HTMLElement>('#landing-feedback-mount') ?? null)
    return()=>{observer.disconnect();plansObserver.disconnect();root.removeAttribute('data-wf-landing');root.style.removeProperty('--nav')}
  },[])
  useEffect(()=>{
    let active=true
    // /crear is a fresh document in both directions. No animation engine runs on
    // the Marketplace, Builder, storefronts or authenticated workspaces.
    import('./landing/main.js').then(module=>{
      if(!active)return
      runtime.current=module
      module.setLandingLanguage(currentLang.current)
      setRuntimeReady(true)
    }).catch(error=>{
      document.documentElement.classList.remove('scrolly','js')
      console.error('Landing visual demo unavailable',error)
    })
    return()=>{active=false}
  },[])
  useLayoutEffect(()=>{
    // Localize before paint, even while the animation bundle is loading.
    if(runtime.current) runtime.current.setLandingLanguage(lang)
    else localizeLanding(content.current,lang)
  },[lang,runtimeReady])

  return <>
    <div className="wf-premium-home wf-landing-header-shell">
      <header ref={header} className="wf-h-header">
        <div className="wf-h-header-inner">
          <a href="/" className="wf-h-logo"><AdaptiveLogo alt="WebFactory PR"/></a>
          <div className="wf-h-actions">
            {signedIn===false&&<a className="wf-public-login" href="/client-admin"><span className="wf-login-inner"><UserRound size={16} aria-hidden="true"/>{es?'Iniciar sesión':'Log In'}</span></a>}
            <PublicHeaderMenu lang={lang} setLang={setLang} preferencesInMenu>
              <a href="/"><Store size={18} aria-hidden="true"/>Marketplace</a>
              <a href="#herramientas"><Layers size={18} aria-hidden="true"/>{es?'Plataforma':'Platform'}</a>
              <a href="#inicio"><Route size={18} aria-hidden="true"/>{es?'Recorrido':'Tour'}</a>
              <button type="button" data-auto disabled={!runtimeReady} aria-pressed="false"><PlayCircle size={18} aria-hidden="true"/><span data-auto-caption>{es?'Reproducir la historia':'Play the story'}</span></button>
              <button type="button" data-tour="0" disabled={!runtimeReady}><Layers size={18} aria-hidden="true"/>Factory AI</button>
              <button type="button" data-tour="1" disabled={!runtimeReady}><Monitor size={18} aria-hidden="true"/>Business Control Center</button>
              <button type="button" data-tour="2" disabled={!runtimeReady}><Store size={18} aria-hidden="true"/>{es?'Cómo funciona Marketplace':'Marketplace tour'}</button>
              <button type="button" data-tour="3" disabled={!runtimeReady}><MessageCircle size={18} aria-hidden="true"/>MCP · ChatGPT</button>
              <a href="#operacion"><ShoppingCart size={18} aria-hidden="true"/>{es?'Operación comercial':'Commercial operations'}</a>
              <a href="/templates"><LayoutTemplate size={18} aria-hidden="true"/>{es?'Plantillas':'Templates'}</a>
              <a href="#planes"><CreditCard size={18} aria-hidden="true"/>{es?'Precios':'Pricing'}</a>
              <a href="#faq"><CircleHelp size={18} aria-hidden="true"/>{es?'Preguntas frecuentes':'FAQ'}</a>
              <a href="/builder"><UserPlus size={18} aria-hidden="true"/>{es?'Crear negocio':'Create business'}</a>
              {signedIn===false&&<a href="/cuenta?modo=crear"><UserRound size={18} aria-hidden="true"/>{es?'Crear cuenta Marketplace':'Create Marketplace account'}</a>}
              {signedIn&&<a href="/client-admin"><BriefcaseBusiness size={18} aria-hidden="true"/>{es?'Administra tu negocio':'Manage your business'}</a>}
              {signedIn&&<a href="/cuenta#mi-perfil"><UserRound size={18} aria-hidden="true"/>{es?'Mi perfil':'My profile'}</a>}
              {signedIn&&<button type="button" disabled={signingOut} onClick={()=>void signOut()}><LogOut size={18} aria-hidden="true"/>{es?'Cerrar sesión':'Sign out'}</button>}
            </PublicHeaderMenu>
          </div>
        </div>
      </header>
    </div>
    {signOutError&&<p className="wf-home-session-error" role="alert">{es?'No se pudo cerrar sesión. Intenta de nuevo.':'Could not sign out. Please try again.'}</p>}
    <div className="wf-landing-content" ref={content} dangerouslySetInnerHTML={landingMarkup}/>
    {planMount&&createPortal(<MembershipPlans lang={lang} disclosed={plansOpen} singleSlideOnMobile/>,planMount)}
    {feedbackMount&&createPortal(<FeedbackPreferences lang={lang}/>,feedbackMount)}
  </>
}
