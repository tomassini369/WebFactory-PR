import ExploreResults,{ExploreViewSwitch} from './ExploreResults'
import {useBusinessActions} from './BusinessActions'
import MarketplaceSkeleton from './MarketplaceSkeleton'
import CalleViva from './calle-boricua/CalleViva'
import MarketplaceBottomNav from './MarketplaceBottomNav'
import MarketplaceSearch,{serviceModes,useMarketplaceAvailability,type ServiceModeFilter} from './MarketplaceSearch'
import {createPromotionOrder,startFeedAt} from './promotion-order'
import type {PromotionPostData} from './PromotionPost'
import {matchesDiscovery} from './marketplace-model'
import {PromotionFeed} from './OrganicPromotions'
import {useEffect,useLayoutEffect,useMemo,useRef,useState,type FormEvent,type MouseEvent} from 'react'
import {ChevronRight,MapPin,Store,Tag,X} from 'lucide-react'
import {AdaptiveLogo} from './theme'
import {observePortalUser,logout} from './portal-auth'
import MarketplaceHeader from './MarketplaceHeader'
import BusinessReels from './BusinessReels'
import {ExploreExtras,FeedEnd,FollowingEnd} from './ExploreExtras'
import './calle-boricua/calle-boricua.css'
import CalleFranja from './calle-boricua/CalleFranja'
import {FeedbackPreferences} from './feedback/FeedbackPreferences'
import {matchingBusinessItems,matchesBusiness,marketplaceRequest,type DirectoryBusiness} from './marketplace-api'
import {matchesCatalog,directorySearchQuery,priceRangeLabel,emptyMarketplaceFilters,marketplaceCategories,marketplaceQuery,normalizeMarketplaceFilters,readMarketplaceFilters,type MarketplaceFilters} from './marketplace-model'
import './marketplace.css'
import './marketplace-explore.css'
import {useNearbyDiscovery} from './use-nearby-discovery'
import {promotionLocations,rankNearby} from '../shared/marketplace-nearby.mjs'
type Language='es'|'en'
export default function MarketplacePage({lang,setLang,onReady}:{onReady?:()=>void;lang:Language;setLang:(lang:Language)=>void}){
 const [userId,setUserId]=useState<string|null>()
 const signedIn=Boolean(userId)
 // Anonymous session resolution (undefined → null) must not reset an active GPS filter.
 const nearby=useNearbyDiscovery(userId??null)
 const [signingOut,setSigningOut]=useState(false),[signOutError,setSignOutError]=useState(false)
 async function signOut(){setSigningOut(true);setSignOutError(false);try{await logout();setUserId(null)}catch{setSignOutError(true)}finally{setSigningOut(false)}}
 useEffect(()=>observePortalUser({
  onUser:user=>setUserId(user?.mfa?.required&&!user.mfa.verified?null:user?.id??null),
  onError:()=>setUserId(null)
 }),[])
 const {controls,notice,onProfile}=useBusinessActions(userId,lang==='es')
 const bottomNav=useRef<HTMLElement>(null)
 const [hash,setHash]=useState(()=>location.hash)
 const [organic,setOrganic]=useState<PromotionPostData[]>([]),[posts,setPosts]=useState<PromotionPostData[]>([])
 const [exploreMode,setExploreMode]=useState<"list"|"map">("list")
 const [serviceMode,setServiceMode]=useState<ServiceModeFilter>('all')
 // A GPS radius only works with places on the map, so picking a mode turns it off.
 const chooseMode=(mode:ServiceModeFilter)=>{if(mode!=='all')nearby.clear();setServiceMode(mode)}
 useEffect(()=>{if(nearby.search)setServiceMode('all')},[nearby.search])
 const [promotionState,setPromotionState]=useState<"loading"|"ready"|"error">("loading"),[promotionAttempt,setPromotionAttempt]=useState(0)
 const [orderBusinesses]=useState(()=>createPromotionOrder())
 const [route,anchor]=hash.slice(1).split('/')
 const offers=route==='feed-ofertas',businesses=route==='feed-negocios'
 const explore=route==='explorar'||route==='descubrir'||route==='promociones'||(!route&&Boolean(marketplaceQuery(readMarketplaceFilters(location.search))))
 const following=route==='feed-siguiendo'
 const inFeed=offers||businesses||explore||following
 // A business stays on screen until the person leaves, even if they stop following it there.
 const [kept,setKept]=useState<string[]>([])
 const follows=controls.profile?.following
 useEffect(()=>{setKept(old=>following&&follows?[...new Set([...old,...follows])]:old.length?[]:old)},[following,follows])
 // The businesses wait for the offers above them, so the feed always opens on its first post.
 useLayoutEffect(()=>{if(following)setPromotionState('loading')},[following])
 const followed=useMemo(()=>follows&&[...new Set([...kept,...follows])],[kept,follows])
 useLayoutEffect(()=>{
  const nav=bottomNav.current
  const root=nav?.closest<HTMLElement>('.mk-street-page')
  if(!nav||!root)return
  const measure=()=>root.style.setProperty('--mk-bottom-nav-height',nav.getBoundingClientRect().height+'px')
  measure()
  // Next frame, like the header: Safari reports page changes made inside the callback as a resize loop.
  let frame=0
  const observer=new ResizeObserver(()=>{frame||=requestAnimationFrame(()=>{frame=0;measure()})})
  observer.observe(nav,{box:'border-box'})
  return ()=>{observer.disconnect();cancelAnimationFrame(frame);root.style.removeProperty('--mk-bottom-nav-height')}
 },[inFeed])
 let selected=''
 try{selected=decodeURIComponent(anchor||'')}catch{}
 useEffect(()=>{
  const change=()=>{setHash(location.hash);if(location.hash.startsWith('#feed-')||location.hash==='#explorar'){window.scrollTo({top:0,behavior:'instant'});document.getElementById('marketplace-content')?.scrollTo({top:0,behavior:'instant'})}}
  window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change)
 },[])
 const es=lang==='es'
 const [filters,setFilters]=useState(()=>readMarketplaceFilters(window.location.search)),[draft,setDraft]=useState(filters)
 const [entries,setEntries]=useState<DirectoryBusiness[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[truncated,setTruncated]=useState(false),[attempt,setAttempt]=useState(0)
 const queryInput=useRef<HTMLInputElement>(null)
 useEffect(()=>{if(!loading)onReady?.()},[loading,onReady])
 useEffect(()=>{let active=true;setLoading(true);setError(false);void marketplaceRequest(directorySearchQuery(filters)?'directory?'+directorySearchQuery(filters):'directory').then(r=>{if(active){setEntries(r.entries);setTruncated(r.truncated)}}).catch(()=>{if(active)setError(true)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[attempt,filters.q,filters.categoria,filters.min,filters.max])
 useEffect(()=>{const restore=()=>{const value=readMarketplaceFilters(window.location.search);if(value.municipio)nearby.clear();setFilters(value);setDraft(value);setHash(location.hash)};window.addEventListener('popstate',restore);return()=>window.removeEventListener('popstate',restore)},[])
 function apply(value:MarketplaceFilters,scroll=true){
  const next=normalizeMarketplaceFilters(value);setFilters(next);setDraft(next)
  const nextRoute=following?'feed-siguiendo':offers?'feed-ofertas':businesses?'feed-negocios':'explorar'
  const url='/'+marketplaceQuery(next)+'#'+nextRoute
  if(!inFeed)window.history.pushState(window.history.state,'',url)
  else window.history.replaceState(window.history.state,'',url)
  setHash(location.hash)
  if(!inFeed||scroll)requestAnimationFrame(()=>{window.scrollTo({top:0,behavior:'instant'});document.getElementById('mk-explore-title')?.focus({preventScroll:true})})
 }
 function goHome(event:MouseEvent<HTMLAnchorElement>){
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return
  event.preventDefault();history.pushState(history.state,'','/');setHash('');setExploreMode("list");setServiceMode('all');nearby.clear();setFilters(emptyMarketplaceFilters);setDraft(emptyMarketplaceFilters)
  window.scrollTo({top:0,behavior:'instant'})
  requestAnimationFrame(()=>document.getElementById('mk-title')?.focus({preventScroll:true}))
 }
 const clearFeed=()=>{nearby.clear();apply(emptyMarketplaceFilters,false);document.getElementById('marketplace-content')?.scrollTo({top:0,behavior:'instant'})}
 const submit=(event:FormEvent)=>{event.preventDefault();apply(draft)}
 const availability=useMarketplaceAvailability(filters,entries,es)
 const eligibleOffers=useMemo(()=>organic.filter(p=>(!p.ends||p.ends>Date.now())&&matchesCatalog(filters,p.slug,p.catalogItem)&&matchesDiscovery(filters,{...p,text:[p.brand,p.title,p.body,p.keywords].join(' ')})),[organic,filters])
 const visible=useMemo(()=>{
  const eligible=entries.filter(b=>matchesBusiness(filters,b)||eligibleOffers.some(p=>p.slug===b.slug))
  const ranked=orderBusinesses(eligible.map(b=>({id:b.slug,b}))).map(row=>row.b)
  return startFeedAt(rankNearby(ranked,nearby.search,b=>b.locations),businesses?selected:undefined,b=>b.slug)
 },[entries,filters,eligibleOffers,orderBusinesses,businesses,selected,nearby.search])
 const explorePosts=useMemo(()=>posts.filter(p=>p.sponsored&&(!p.ends||p.ends>Date.now())&&matchesCatalog(filters,p.slug,p.catalogItem)&&matchesDiscovery(filters,{...p,text:[p.brand,p.title,p.body,p.keywords].join(" ")})),[posts,filters])
 const offersLeft=useMemo(()=>{const eligible=posts.filter(p=>(!p.ends||p.ends>Date.now())&&matchesCatalog(filters,p.slug,p.catalogItem)&&matchesDiscovery(filters,{...p,text:[p.brand,p.title,p.body,p.keywords].join(' ')}));return nearby.search?rankNearby(eligible,nearby.search,p=>promotionLocations(p,entries)).length:eligible.length},[posts,filters,nearby.search,entries])
 const followedBusinesses=useMemo(()=>visible.filter(b=>followed?.includes(b.slug)),[visible,followed])
 const followedLeft=useMemo(()=>posts.some(p=>!!p.slug&&followed?.includes(p.slug)&&(!p.ends||p.ends>Date.now())&&matchesCatalog(filters,p.slug,p.catalogItem)&&matchesDiscovery(filters,{...p,text:[p.brand,p.title,p.body,p.keywords].join(' ')})),[posts,followed,filters])
 const focusedPromotion=route==="promociones"&&Boolean(new URLSearchParams(location.search).get("promo"))
 const search=<MarketplaceSearch entries={entries} es={es} draft={draft} setDraft={setDraft} applyFilters={value=>apply(value,false)} submit={submit} queryInput={queryInput} compact={inFeed} explore={explore} nearby={nearby} serviceMode={explore?serviceMode:undefined} onServiceMode={explore?chooseMode:undefined}/>
 const tabs=<nav className="mk-explore-tabs" aria-label={es?'Explorar Marketplace':'Explore Marketplace'}>{[
  {href:'#explorar',active:explore,label:es?'Explorar':'Explore'},
  {href:'#feed-ofertas',active:offers,label:es?'Ofertas':'Offers'},
  {href:'#feed-negocios',active:businesses,label:es?'Negocios':'Businesses'},
  {href:'#feed-siguiendo',active:following,label:es?'Siguiendo':'Following'}
 ].map(tab=><a key={tab.href} href={tab.href} aria-current={tab.active?'page':undefined}>{tab.label}</a>)}</nav>
 const mode=explore&&serviceMode!=='all'?serviceModes(es).find(([id])=>id===serviceMode)?.[1]:undefined
 const filtered=Boolean(marketplaceQuery(filters)||nearby.search||mode),selectedCategory=marketplaceCategories.find(item=>item.id===filters.categoria)
 return <div className={`mk-root mk-street-page${offers||businesses||following?" mk-wide-feed":""}${inFeed?" mk-exploration":""}${explore&&!focusedPromotion?" mk-explore-viewport":""}`} data-explore-view={explore&&!focusedPromotion?exploreMode:undefined}>
  <a className="mk-skip" href="#marketplace-content" onClick={event=>{if(inFeed){event.preventDefault();document.getElementById('marketplace-content')?.focus({preventScroll:true});document.getElementById('marketplace-content')?.scrollIntoView({block:'start'})}}}>{es?'Ir al contenido':'Skip to content'}</a>
  <MarketplaceHeader signedIn={userId===undefined?null:signedIn} lang={lang} setLang={setLang} onSignOut={()=>void signOut()} busy={signingOut} discovery={inFeed?{search,backHref:'/',onBack:goHome,tabs,scene:explore&&!focusedPromotion&&exploreMode==='list'?<CalleFranja/>:undefined,branded:inFeed}:undefined}/>{signOutError&&<p role="alert">{es?'No se pudo cerrar sesión. Intenta nuevamente.':'Could not sign out. Try again.'}</p>}
  {(offers||following)&&<nav className="mk-feed-switch" aria-label={es?'Publicaciones':'Posts'}><div><a href="#feed-ofertas" aria-current={offers?'page':undefined}>{es?'Ofertas':'Offers'}</a><a href="#feed-siguiendo" aria-current={following?'page':undefined}>{es?'Siguiendo':'Following'}</a></div></nav>}
  <main id="marketplace-content" tabIndex={-1}>
   {!inFeed&&<section className="mk-hero" aria-labelledby="mk-title">
    <div className="mk-shell"><div className="mk-hero-layout mk-hero-centered"><div className="mk-hero-content"><div className="mk-hero-copy"><h1 id="mk-title" tabIndex={-1}><span className="mk-hero-primary">{es?'Descubre':'Discover'}<span className="mk-hero-noun"> {es?'negocios':'businesses'}</span></span><span className="mk-hero-accent">{es?'cerca de ti.':'near you.'}</span></h1><p className="mk-lead">{es?'Servicios, productos, ofertas y mucho más.':'Services, products, offers and much more.'}<br/>{es?'Todo el talento local, en un solo lugar.':'All local talent, in one place.'}</p></div>
    <section className="mk-discovery" aria-label={es?'Buscar negocios y servicios':'Search businesses and services'} id="buscar">{search}</section></div>
    </div>
    </div></section>}
   <div className="mk-shell mk-main-content mk-feed-home">
    {inFeed&&<h1 className="mk-sr-only" id="mk-explore-title" tabIndex={-1}>{es?'Explorar Marketplace':'Explore Marketplace'}</h1>}
    {inFeed&&filtered&&<div className="mk-applied"><div aria-label={es?'Selección actual':'Current selection'}>{filters.q&&<span>“{filters.q}”</span>}{filters.municipio&&<span><MapPin size={16}/>{filters.municipio}</span>}{selectedCategory&&<span>{selectedCategory[lang]}</span>}{priceRangeLabel(filters,es)&&<span>{priceRangeLabel(filters,es)}</span>}{mode&&<span>{mode}</span>}</div><button type="button" onClick={()=>{nearby.clear();setServiceMode('all');apply(emptyMarketplaceFilters,false);requestAnimationFrame(()=>queryInput.current?.focus())}}><X size={17}/>{es?'Limpiar filtros':'Clear filters'}</button></div>}
    {inFeed&&!following&&<section id="promociones" hidden={businesses||(explore&&!focusedPromotion)} className="mk-promotions" aria-labelledby="mk-promotions-title">
     <div className={offers?"mk-sr-only":"mk-section-heading"}><h2 id="mk-promotions-title">{offers?(es?'Ofertas':'Offers'):(es?'Patrocinados':'Sponsored')}</h2>{!offers&&<a href="#feed-ofertas" aria-label={es?'Ver ofertas':'View offers'}><ChevronRight/></a>}</div>
     {availability.available?<PromotionFeed es={es} filters={filters} nearby={nearby.search} directory={entries} key={promotionAttempt} layout={offers?'offers':explore&&!focusedPromotion?'data':'rail'} selected={offers?selected:undefined} onOrganic={setOrganic} onPosts={setPosts} onAvailability={setPromotionState}/>:availability.notice}
    </section>}
    {explore&&!focusedPromotion&&<section className="wf-explore-route" aria-label={es?"Explorar negocios y ofertas":"Explore businesses and offers"}>{loading?<MarketplaceSkeleton label={es?"Cargando negocios…":"Loading businesses…"}/>:error?<div role="alert"><p>{es?"No se pudo cargar el directorio":"The directory could not load"}</p><button type="button" onClick={()=>setAttempt(a=>a+1)}>{es?"Reintentar":"Retry"}</button></div>:availability.available?<><ExploreResults entries={visible} posts={explorePosts} lang={lang} filters={filters} mode={exploreMode} serviceMode={serviceMode} nearby={nearby.search} nearbyControl={{...nearby,request:()=>{apply({...filters,municipio:''},false);nearby.request()}}} directory={entries} switcher={<ExploreViewSwitch mode={exploreMode} onMode={setExploreMode} lang={lang}/>}/>{promotionState==="loading"&&<p role="status">{es?"Cargando patrocinados…":"Loading sponsored listings…"}</p>}{promotionState==="error"&&<p role="status">{es?"No se pudieron actualizar los patrocinados.":"Could not refresh sponsored listings."} <button type="button" onClick={()=>{setPromotionState("loading");setPromotionAttempt(a=>a+1)}}>{es?"Reintentar":"Retry"}</button></p>}</>:availability.notice}{truncated&&<p role="note">{es?"Se muestra una selección limitada del directorio.":"A limited directory selection is shown."}</p>}{exploreMode==='list'&&<ExploreExtras es={es}/>}</section>}
    {offers&&availability.available&&promotionState==='ready'&&<FeedEnd es={es} offers empty={!offersLeft} filtered={filtered} onClear={clearFeed}/>}
    {following&&<section className="mk-featured" aria-labelledby="mk-following-title"><h2 id="mk-following-title" className="mk-sr-only" tabIndex={-1}>{es?'Siguiendo':'Following'}</h2>
     {notice&&<p role="status" className="mk-feed-note">{notice}</p>}
     {userId===null?<FollowingEnd es={es} state="signed-out" filtered={false} onClear={clearFeed}/>:!followed?controls.busy?<MarketplaceSkeleton label={es?'Cargando a quién sigues…':'Loading who you follow…'}/>:<FollowingEnd es={es} state="unavailable" filtered={false} onClear={clearFeed}/>
     :!followed.length?<FollowingEnd es={es} state="none" filtered={false} onClear={clearFeed}/>:!availability.available?availability.notice:<>
      <PromotionFeed es={es} layout="offers" following={followed} filters={filters} nearby={nearby.search} directory={entries} accountProfile={controls.profile} onProfile={onProfile} onOrganic={setOrganic} onPosts={setPosts} onAvailability={setPromotionState}/>
      {promotionState==='loading'?null:loading?<MarketplaceSkeleton label={es?'Cargando negocios…':'Loading businesses…'}/>:error?<div className="mk-empty" role="alert"><Store size={30}/><h3>{es?'No se pudo cargar el directorio':'The directory could not load'}</h3><button onClick={()=>setAttempt(attempt+1)}>{es?'Reintentar':'Try again'}</button></div>:followedBusinesses.length>0&&<BusinessReels es={es} controls={controls} entries={followedBusinesses} itemsOf={b=>matchingBusinessItems(filters,b)} extraOf={()=>null}/>}
      {!loading&&!error&&promotionState!=='loading'&&<FollowingEnd es={es} state={followedBusinesses.length||followedLeft?'end':'empty'} filtered={filtered} onClear={clearFeed}/>}</>}
    </section>}
    {businesses&&<section className="mk-featured" aria-labelledby="descubrir"><h2 id="descubrir" className="mk-sr-only" tabIndex={-1}>{es?'Negocios':'Businesses'}</h2>
    {notice&&<p role="status" className="mk-feed-note">{notice}</p>}
    {loading?<MarketplaceSkeleton label={es?'Cargando negocios…':'Loading businesses…'}/>:error?<div className="mk-empty" role="alert"><Store size={30}/><h3>{es?'No se pudo cargar el directorio':'The directory could not load'}</h3><p>{es?'Intenta de nuevo para consultar los negocios publicados.':'Try again to see published businesses.'}</p><button onClick={()=>setAttempt(attempt+1)}>{es?'Reintentar':'Try again'}</button></div>:!availability.available?availability.notice:<>
     {visible.length>0&&<BusinessReels es={es} controls={controls} entries={visible} itemsOf={b=>matchingBusinessItems(filters,b)} extraOf={b=>eligibleOffers.filter(p=>p.slug===b.slug).slice(0,2).map(p=><a className="mk-organic-link" key={p.id} href={'/?promo='+encodeURIComponent(p.id)+'#promociones'}><Tag size={16} aria-hidden="true"/>{p.title}<ChevronRight size={18} aria-hidden="true"/></a>)}/>}
     <FeedEnd es={es} offers={false} empty={!visible.length} filtered={filtered} onClear={clearFeed}/></>}
    {truncated&&<p className="mk-directory-note" role="note">{es?'Se muestra una selección limitada del directorio; los filtros se aplican a los negocios cargados.':'A limited directory selection is shown; filters apply to loaded businesses.'}</p>}
   </section>}
   </div></main>
  {!inFeed&&<CalleViva es={es}/>}
  <footer hidden={inFeed} className="mk-shell mk-footer"><div><a href="/" className="mk-footer-logo"><AdaptiveLogo alt="WebFactory PR"/></a><p>{es?'Conecta con lo que se hace aquí.':'Connect with what is made here.'}</p><small>© 2026 WebFactory PR</small></div><nav aria-label={es?'Información y enlaces':'Information and links'}><a href="/crear">{es?'Crear mi página':'Create my website'}</a><a href="/client-admin">{es?'Portal del negocio':'Business portal'}</a><a href="/privacy">{es?'Privacidad':'Privacy'}</a><a href="/terms">{es?'Términos':'Terms'}</a><a href="/refund-policy">{es?'Reembolsos':'Refunds'}</a><a href="/copyright">{es?'Copyright y reclamaciones':'Copyright complaints'}</a><a href="mailto:info@webfactorypr.com">info@webfactorypr.com</a><FeedbackPreferences lang={lang}/></nav></footer>
  <MarketplaceBottomNav navRef={bottomNav} es={es} signedIn={signedIn} current={explore?'explore':offers||following?'offers':businesses?'businesses':'home'} onHome={goHome}/>
 </div>
}
