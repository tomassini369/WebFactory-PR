import './press-motion.css'
import './confirmation.css'
import {skeletonHandoff} from './skeleton-handoff'
import WebFactoryIntro from './loader/WebFactoryIntro'
import {PortalDestination} from './PortalChatgptAuthorization'
import MarketplaceSkeleton from './MarketplaceSkeleton'
import MarketplaceHeader from './MarketplaceHeader'
import RouteErrorBoundary from './RouteErrorBoundary'
import ConsumerAccessLoading from './ConsumerAccessLoading'
import PortalLoadingCard from './PortalLoadingCard'
import {usePortalLanguage} from './portal-language'
import {updatePublicPageMetadata} from './public-page-metadata'
import './public-route-loading.css'
import PortalReturnHome from './PortalReturnHome'
import MarketplaceReturn from './MarketplaceReturn'
import PublicHeaderMenu from './PublicHeaderMenu'
import {usePortalNavigation} from './portal-navigation'
import { Suspense, lazy, useEffect, type ReactNode } from 'react'
import { AdaptiveLogo, ThemeToggle } from './theme'
const HomePage = lazy(() => import('./HomePage'))
const MarketplacePage = lazy(() => import('./MarketplacePage'))
const ConsumerPage = lazy(() => import('./ConsumerPage'))
const MarketplaceBusinessPage = lazy(() => import('./MarketplaceBusinessPage'))
const MfaGate = lazy(() => import('./MfaAccess').then(module => ({default:module.MfaGate})))
import { useFeedbackExperience } from './feedback/FeedbackExperience'

const TemplatePreview = lazy(() => import('./TemplatePreview'))
const TemplatesPage = lazy(() => import('./TemplatesPage'))
const WebFactoryBuilder = lazy(() => import('./WebFactoryBuilder'))
const ChatgptControlPage = lazy(() => import('./ChatgptControlPage'))
const ClientAdminPage = lazy(() => import('./ClientAdminPage'))
const KioskMobileReceipt=lazy(()=>import('./KioskMobileReceipt'))
const Kiosk = lazy(() => import('./Kiosk'))
let kioskPairing=''
if(/^\/kiosk\/?$/.test(window.location.pathname)){kioskPairing=new URLSearchParams(window.location.hash.slice(1)).get('pair')||'';if(window.location.hash||window.location.search)window.history.replaceState(window.history.state,'',window.location.pathname)}
const CustomerDisplay = lazy(() => import('./CustomerDisplay'))
let displayPairing=''
if(/^\/customer-display\/?$/.test(window.location.pathname)){displayPairing=new URLSearchParams(window.location.hash.slice(1)).get('pair')||'';if(window.location.hash)window.history.replaceState(window.history.state,'',window.location.pathname)}
const ClientStorefront = lazy(() => import('./ClientStorefront'))
const WebFactoryAdminPage = lazy(() => import('./WebFactoryAdminPage'))
const PasswordRecoveryPage = lazy(() => import('./PasswordRecoveryPage'))
const LegalPage = lazy(() => import('./LegalPage'))
const PaymentLinkPage = lazy(() => import('./PaymentLinkPage'))
const OrderTrackingPage = lazy(() => import('./OrderTrackingPage'))
const SiteRedesignBuilder = lazy(() => import('./SiteRedesignBuilder'))
// Preview-only visual comparison. Compiled out of production builds (see vite.config.ts).
const PreviewReviewPage = typeof __WF_PREVIEW_REVIEW__ !== 'undefined' && __WF_PREVIEW_REVIEW__ ? lazy(() => import('./PreviewReviewPage')) : null

const GlissePreview = __WF_PREVIEW_REVIEW__ ? lazy(() => import('./GlissePreview')) : null

const ShadcnPreview = __WF_PREVIEW_REVIEW__ ? lazy(() => import('./ShadcnPreview')) : null

const TemplateParityReview = __WF_PREVIEW_REVIEW__ ? lazy(() => import('./TemplateParityReview')) : null

function RouteView({children,portal=false,marketplace=false}:{children:ReactNode;portal?:boolean;marketplace?:boolean}){
  const [lang,setLang]=usePortalLanguage()
  const es=lang==='es'
  const fallback=marketplace?<div data-skeleton="page" ref={skeletonHandoff} className="mk-root"><MarketplaceHeader signedIn={null} lang={lang} setLang={setLang}/><main className="mk-shell mk-route-skeleton"><div className="mk-search-placeholder" aria-hidden="true"/><MarketplaceSkeleton label={es?'Cargando promociones…':'Loading promotions…'} rail="sponsor"/><MarketplaceSkeleton label={es?'Cargando negocios…':'Loading businesses…'} rail="directory"/></main></div>:portal?(/^\/cuenta\/?$/.test(location.pathname)?<ConsumerAccessLoading lang={lang} setLang={setLang}/>:<PortalLoadingCard lang={lang} setLang={setLang}/>):<div data-skeleton="page" ref={skeletonHandoff} className="public-route-loading" aria-busy="true"><div aria-hidden="true"><span/><span/></div><p role="status">{es?'Cargando página…':'Loading page…'}</p></div>
  return <RouteErrorBoundary key={location.pathname} lang={lang}><Suspense fallback={fallback}>{children}</Suspense></RouteErrorBoundary>
}

function App(){
  useFeedbackExperience()
  const pathname=usePortalNavigation()
  const [lang,setLang]=usePortalLanguage()
  useEffect(()=>{
    if(!/^\/(?:sites|templates)\/[^/]+\/?$/.test(pathname))document.documentElement.lang=lang
  },[lang,pathname])
  useEffect(()=>{
    if(/^\/templates\/?$/.test(pathname))document.title='WebFactory PR | Plataforma de comercio y reservas'
    updatePublicPageMetadata(pathname,lang)
  },[lang,pathname])

  const templateMatch = pathname.match(/^\/templates\/([^/]+)\/?$/)
    const templatesRoute = /^\/templates\/?$/.test(pathname)
    const clientAdminRoute = /^\/client-admin\/?$/.test(pathname)
  const webFactoryAdminRoute = /^\/webfactory-admin\/?$/.test(pathname)
  const identityInviteRoute = /^#invite_token=/.test(window.location.hash)
  const identityRecoveryRoute = /^#recovery_token=/.test(window.location.hash) || /^\/password-recovery\/?$/.test(pathname)
  const clientSiteMatch = pathname.match(/^\/sites\/([^/]+)\/?$/)
  const paymentLinkMatch = pathname.match(/^\/pay\/([^/]+)\/([^/]+)\/?$/)
  const trackingMatch = pathname.match(/^\/track\/([^/]+)\/?$/)
  const builderRoute = /^\/builder\/?$/.test(pathname)
  const builderEditSiteId = builderRoute ? new URLSearchParams(window.location.search).get('edit') || '' : ''
  const privacyRoute = /^\/privacy\/?$/.test(pathname)
  const termsRoute = /^\/terms\/?$/.test(pathname)
  const refundRoute = /^\/refund-policy\/?$/.test(pathname)

  if (/^\/kiosk-receipt\/?$/.test(pathname)) return <RouteView><KioskMobileReceipt lang={lang} setLang={setLang}/></RouteView>
  if (/^\/kiosk\/?$/.test(pathname)) return <RouteView><Kiosk allowFullscreen lang={lang} setLang={setLang} pairing={kioskPairing}/></RouteView>
  if (/^\/customer-display\/?$/.test(pathname)) return <RouteView><CustomerDisplay allowFullscreen lang={lang} setLang={setLang} pairing={displayPairing}/></RouteView>
  if (GlissePreview && /^\/glisse-preview\/?$/.test(pathname)) return <RouteView><GlissePreview/></RouteView>
  if (ShadcnPreview && /^\/shadcn-preview\/?$/.test(pathname)) return <RouteView><ShadcnPreview/></RouteView>
  if (TemplateParityReview && /^\/template-parity-preview\/?$/.test(pathname)) return <RouteView><TemplateParityReview/></RouteView>
  if (PreviewReviewPage && /^\/preview-review\/?$/.test(pathname)) return <RouteView><PreviewReviewPage lang={lang} setLang={setLang} /></RouteView>
  if (/^\/chatgpt\/?$/.test(pathname) && !new URLSearchParams(location.search).has('proposal') && !new URLSearchParams(location.search).has('review')) return <PortalDestination es={lang==='es'}/>
  if (/^\/chatgpt\/?$/.test(pathname)) return <RouteView portal><MfaGate><ChatgptControlPage lang={lang} setLang={setLang} /></MfaGate></RouteView>
  if (identityRecoveryRoute) return <RouteView portal><PasswordRecoveryPage /></RouteView>
  if (/^\/cuenta\/?$/.test(pathname)||/^#(?:confirmation|email_change)_token=/.test(window.location.hash)) return <RouteView portal><ConsumerPage lang={lang} setLang={setLang}/></RouteView>
  const marketplaceBusiness=pathname.match(/^\/negocios\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/)
  if(marketplaceBusiness)return <RouteView><MarketplaceBusinessPage slug={marketplaceBusiness[1]} lang={lang} setLang={setLang}/></RouteView>
  if (privacyRoute) return <RouteView><LegalPage kind="privacy" /></RouteView>
  if (termsRoute) return <RouteView><LegalPage kind="terms" /></RouteView>
  if (/^\/copyright\/?$/.test(pathname)) return <RouteView><LegalPage kind="copyright" /></RouteView>
  if (refundRoute) return <RouteView><LegalPage kind="refund" /></RouteView>
  if (webFactoryAdminRoute || identityInviteRoute) return <RouteView portal><MfaGate><WebFactoryAdminPage /></MfaGate></RouteView>
  if (clientAdminRoute) return <RouteView portal><MfaGate><ClientAdminPage /></MfaGate></RouteView>
  if (clientSiteMatch) return <RouteView><ClientStorefront slug={decodeURIComponent(clientSiteMatch[1])} /></RouteView>
  if (paymentLinkMatch) return <RouteView><PaymentLinkPage slug={decodeURIComponent(paymentLinkMatch[1])} token={decodeURIComponent(paymentLinkMatch[2])} /></RouteView>
  if (trackingMatch) return <RouteView><OrderTrackingPage token={decodeURIComponent(trackingMatch[1])} /></RouteView>
  if (templateMatch) return <RouteView><TemplatePreview slug={templateMatch[1]} /></RouteView>
  if (templatesRoute) return <><header className="header"><a href="/" className="logo"><AdaptiveLogo alt="WebFactory PR"/></a><div className="header-actions"><a className="btn secondary desktop-cta" href="/client-admin">Log In</a><PortalReturnHome lang={lang}/><div className="langs"><button className={lang==='en'?'active':''} onClick={()=>setLang('en')}>EN</button><button className={lang==='es'?'active':''} onClick={()=>setLang('es')}>ES</button><ThemeToggle/></div></div></header><RouteView><TemplatesPage lang={lang}/></RouteView></>
  if (builderRoute) return <div className={builderEditSiteId?undefined:"factory-creation-route"}><header className="header wf-creation-header"><a href="/" className="logo"><AdaptiveLogo alt="WebFactory PR"/></a>{builderEditSiteId?<div className="header-actions"><a className="btn secondary desktop-cta" href="/client-admin">Log In</a><MarketplaceReturn lang={lang}/><div className="langs"><button className={lang==='en'?'active':''} onClick={()=>setLang('en')}>EN</button><button className={lang==='es'?'active':''} onClick={()=>setLang('es')}>ES</button><ThemeToggle/></div></div>:<div className="header-actions"><PublicHeaderMenu lang={lang} setLang={setLang} preferencesInMenu><a href="/" aria-label={lang==='es'?'Volver al Marketplace':'Return to Marketplace'}>Marketplace</a><a href="/client-admin">{lang==='es'?'Iniciar sesión':'Log In'}</a></PublicHeaderMenu></div>}</header><main className="standalone-builder">{builderEditSiteId?<section className="section white builder"><div className="shell"><RouteView><SiteRedesignBuilder lang={lang} siteId={builderEditSiteId}/></RouteView></div></section>:<RouteView><WebFactoryBuilder lang={lang}/></RouteView>}</main></div>

  if(/^\/crear\/?$/.test(pathname))return <RouteView><HomePage lang={lang} setLang={setLang}/></RouteView>

  if(pathname!=='/')return <main className="cs-state"><h1>404 · {lang==='es'?'Página no encontrada':'Page not found'}</h1><p>{lang==='es'?'El enlace no existe o cambió.':'This link does not exist or has changed.'}</p><a className="btn" href="/">{lang==='es'?'Volver a WebFactory PR':'Return to WebFactory PR'}</a></main>
  return <WebFactoryIntro lang={lang}>{onReady=>(
    <RouteView marketplace><MarketplacePage lang={lang} setLang={setLang} onReady={onReady}/></RouteView>
  )}</WebFactoryIntro>
}

export default App


