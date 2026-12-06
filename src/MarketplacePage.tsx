import CalleBoricuaBackdrop from './calle-boricua/CalleBoricuaBackdrop'
import MarketplaceActionLabel from './MarketplaceActionLabel'
import MarketplaceSearch,{useMarketplaceAvailability} from './MarketplaceSearch'
import {createPromotionOrder,startFeedAt} from './promotion-order'
import type {PromotionPostData} from './PromotionPost'
import {matchesDiscovery} from './marketplace-model'
import {PromotionFeed} from './OrganicPromotions'
import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react'
import {ArrowRight,ChevronLeft,ChevronRight,MapPin,Search,Store,Tag,Home,UserRound,X,Check} from 'lucide-react'
import {AdaptiveLogo} from './theme'
import MarketplaceHeader from './MarketplaceHeader'
import MarketplaceBusinessCard from './MarketplaceBusinessCard'
import {FeedbackPreferences} from './feedback/FeedbackPreferences'
import {businessName,matchesBusiness,marketplaceRequest,type DirectoryBusiness} from './marketplace-api'
import {matchesCatalog,emptyMarketplaceFilters,marketplaceCategories,marketplaceQuery,municipalities,normalizeMarketplaceFilters,readMarketplaceFilters,type MarketplaceFilters} from './marketplace-model'
import './marketplace.css'
type Language='es'|'en'
export default function MarketplacePage({lang,setLang}:{lang:Language;setLang:(lang:Language)=>void}){
 const [hash,setHash]=useState(()=>location.hash)
 const [organic,setOrganic]=useState<PromotionPostData[]>([])
 const [orderBusinesses]=useState(()=>createPromotionOrder())
 const [route,anchor]=hash.slice(1).split('/')
 const offers=route==='feed-ofertas',businesses=route==='feed-negocios',inFeed=offers||businesses
 let selected=''
 try{selected=decodeURIComponent(anchor||'')}catch{}
 useEffect(()=>{
  const change=()=>{setHash(location.hash);if(location.hash.startsWith('#feed-'))window.scrollTo({top:0,behavior:'instant'})}
  window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change)
 },[])
 const es=lang==='es'
 const [filters,setFilters]=useState(()=>readMarketplaceFilters(window.location.search)),[draft,setDraft]=useState(filters)
 const [entries,setEntries]=useState<DirectoryBusiness[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[truncated,setTruncated]=useState(false),[attempt,setAttempt]=useState(0)
 const results=useRef<HTMLHeadingElement>(null),queryInput=useRef<HTMLInputElement>(null)
 useEffect(()=>{let active=true;setLoading(true);setError(false);void marketplaceRequest(filters.q||filters.categoria?'directory?'+new URLSearchParams({q:filters.q,categoria:filters.categoria}):'directory').then(r=>{if(active){setEntries(r.entries);setTruncated(r.truncated)}}).catch(()=>{if(active)setError(true)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[attempt,filters.q,filters.categoria])
 useEffect(()=>{const restore=()=>{const value=readMarketplaceFilters(window.location.search);setFilters(value);setDraft(value)};window.addEventListener('popstate',restore);return()=>window.removeEventListener('popstate',restore)},[])
 function apply(value:MarketplaceFilters,scroll=true){
  const next=normalizeMarketplaceFilters(value);setFilters(next);setDraft(next)
  window.history.replaceState(window.history.state,'','/'+marketplaceQuery(next)+(inFeed?'#'+route:scroll?'#descubrir':''))
  setHash(location.hash)
  if(scroll&&!inFeed)requestAnimationFrame(()=>{results.current?.focus({preventScroll:true});results.current?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})})
 }
 const submit=(event:FormEvent)=>{event.preventDefault();apply(draft)}
 const availability=useMarketplaceAvailability(filters,entries,es)
 const eligibleOffers=useMemo(()=>organic.filter(p=>(!p.ends||p.ends>Date.now())&&matchesCatalog(filters,p.slug,p.catalogItem)&&matchesDiscovery(filters,{...p,text:[p.brand,p.title,p.body,p.keywords].join(' ')})),[organic,filters])
 const visible=useMemo(()=>{
  const eligible=entries.filter(b=>matchesBusiness(filters,b)||eligibleOffers.some(p=>p.slug===b.slug))
  const ranked=orderBusinesses(eligible.map(b=>({id:b.slug,b}))).map(row=>row.b)
  return startFeedAt(ranked,businesses?selected:undefined,b=>b.slug)
 },[entries,filters,eligibleOffers,orderBusinesses,businesses,selected])
 const publicTowns=useMemo(()=>Array.from(new Set(entries.flatMap(b=>b.municipalities))).filter(town=>municipalities.some(value=>value===town)).sort((a,b)=>a.localeCompare(b,lang)),[entries,lang])
 const filtered=Boolean(filters.q||filters.municipio||filters.categoria),selectedCategory=marketplaceCategories.find(item=>item.id===filters.categoria)
 return <div className="mk-root mk-street-page">
  <CalleBoricuaBackdrop/>
  <a className="mk-skip" href="#marketplace-content">{es?'Ir al contenido':'Skip to content'}</a>
  <MarketplaceHeader lang={lang} setLang={setLang}/>
  <main id="marketplace-content" tabIndex={-1}>
   <section className="mk-hero" aria-labelledby="mk-title">
    <div className="mk-shell"><div className="mk-hero-layout"><div className="mk-hero-content"><div className="mk-hero-copy"><h1 id="mk-title">{es?'Descubre negocios':'Discover businesses'}<span>{es?'cerca de ti.':'near you.'}</span></h1></div>
    <section className="mk-discovery" aria-label={es?'Buscar negocios y servicios':'Search businesses and services'} id="buscar"><MarketplaceSearch entries={entries} es={es} draft={draft} setDraft={setDraft} applyFilters={value=>apply(value,false)} submit={submit} queryInput={queryInput}/></section></div>
    <aside className="mk-support-local"><h2>{es?'Apoya lo local':'Support local'}</h2><p>{es?'Conecta con negocios de todo Puerto Rico.':'Connect with businesses across Puerto Rico.'}</p><a href="#descubrir"><MarketplaceActionLabel text={es?'Explorar ahora':'Explore now'}/></a></aside></div>
    </div></section>
   <div className="mk-shell mk-main-content mk-feed-home">
    {filtered&&<div className="mk-applied"><div aria-label={es?'Selección actual':'Current selection'}>{filters.q&&<span>“{filters.q}”</span>}{filters.municipio&&<span><MapPin size={16}/>{filters.municipio}</span>}{selectedCategory&&<span>{selectedCategory[lang]}</span>}</div><button type="button" onClick={()=>{apply(emptyMarketplaceFilters,false);requestAnimationFrame(()=>queryInput.current?.focus())}}><X size={17}/>{es?'Limpiar filtros':'Clear filters'}</button></div>}
    {inFeed&&<a className="mk-feed-back" href="#marketplace-content"><ChevronLeft size={20}/> Marketplace</a>}
    <section id="promociones" hidden={businesses} className="mk-promotions" aria-labelledby="mk-promotions-title">
     <div className="mk-section-heading"><h2 id="mk-promotions-title">{es?'Patrocinados':'Sponsored'}</h2>{!offers&&<a href="#feed-ofertas" aria-label={es?'Ver ofertas':'View offers'}><ChevronRight/></a>}</div>
     {availability.available?<PromotionFeed es={es} filters={filters} layout={offers?'offers':'rail'} selected={offers?selected:undefined} onOrganic={setOrganic}/>:availability.notice}
    </section>
    <section hidden={offers} className="mk-featured" aria-labelledby="descubrir"><div className="mk-section-heading"><h2 ref={results} id="descubrir" tabIndex={-1}>{es?'Negocios':'Businesses'}</h2>{!businesses&&<a href="#feed-negocios" aria-label={es?'Ver negocios':'View businesses'}><ChevronRight/></a>}</div>

    {loading?<div className="mk-loading" role="status"><div/><div/><div/><span>{es?'Cargando negocios…':'Loading businesses…'}</span></div>:error?<div className="mk-empty" role="alert"><Store size={30}/><h3>{es?'No se pudo cargar el directorio':'The directory could not load'}</h3><p>{es?'Intenta de nuevo para consultar los negocios publicados.':'Try again to see published businesses.'}</p><button onClick={()=>setAttempt(attempt+1)}>{es?'Reintentar':'Try again'}</button></div>:!availability.available?availability.notice:visible.length?(businesses?<div className="mk-directory-feed">{visible.map(b=><div key={b.slug}><MarketplaceBusinessCard business={b} lang={lang} matches={b.services.filter(i=>matchesCatalog(filters,b.slug,i))}/>
      {eligibleOffers.filter(p=>p.slug===b.slug).map(p=><a className="mk-organic-link" key={p.id} href={'/?promo='+encodeURIComponent(p.id)+'#promociones'}>{p.title}<ChevronRight size={18}/></a>)}</div>)}</div>:
     <div className="mk-feed-rail mk-directory-rail">{visible.map(b=>{
      const img=b.heroUrl||b.services.find(i=>i.imageUrl)?.imageUrl||b.logoUrl
      return <a className="mk-feed-tile" key={b.slug} href={'#feed-negocios/'+encodeURIComponent(b.slug)}>{img?<img src={img} loading="lazy" alt=""/>:<span className="mk-no-media"><Store/></span>}<strong>{businessName(b,lang)}</strong>{!!b.municipalities.length&&<small><MapPin size={13}/>{b.municipalities.join(' · ')}</small>}</a>
     })}</div>):<div className="mk-empty mk-business-empty"><Store aria-hidden="true" size={32}/><div><h3>{es?(filtered?'No encontramos negocios con estos filtros.':'Los negocios locales tendrán su espacio aquí.'):(filtered?'No businesses match these filters.':'A place for local businesses.')}</h3><p role="status">{es?(filtered?'Prueba otro municipio, categoría o búsqueda.':'Todavía no hay negocios públicos disponibles en el directorio.'):(filtered?'Try another municipality, category or search.':'There are no public businesses available in the directory yet.')}</p></div><a className="mk-create-link" href="/crear">{es?'Crear mi página':'Create my website'}<ArrowRight size={17}/></a></div>}
    {truncated&&<p className="mk-directory-note" role="note">{es?'Se muestra una selección limitada del directorio; los filtros se aplican a los negocios cargados.':'A limited directory selection is shown; filters apply to loaded businesses.'}</p>}
   </section>
   {!inFeed&&<aside className="mk-local-context"><h2>{es?'Explora por municipio':'Explore by municipality'}</h2><ul className="mk-town-links">{publicTowns.map(town=><li key={town}><a href={'/'+marketplaceQuery({...emptyMarketplaceFilters,municipio:town})+'#descubrir'}>{town}</a></li>)}</ul><a href="/cuenta#siguiendo">{es?'Ver los negocios que sigo':'View businesses I follow'}</a></aside>}
   <section className="mk-business-cta" aria-labelledby="mk-business-title"><div><h2 id="mk-business-title">{es?'¿Tienes un negocio?':'Have a business?'}</h2><p>{es?'Elige una plantilla y personaliza la página de tu negocio en el Builder.':'Choose a template and customize your business website in the Builder.'}</p></div><ul><li><Check size={16}/>{es?'Página web profesional':'Professional website'}</li><li><Check size={16}/>{es?'Catálogo de servicios y productos':'Service and product catalog'}</li><li><Check size={16}/>{es?'Reservas, pagos y más':'Bookings, payments and more'}</li></ul><a href="/crear"><MarketplaceActionLabel text={es?'Crear mi página web':'Create my website'}/></a></section>
   <section className="mk-local-context" aria-labelledby="mk-advertisers">
    <h2 id="mk-advertisers">{es?'Publicidad para marcas externas':'Advertising for external brands'}</h2>
    <p>{es?'¿Te interesa anunciar tu marca en el Marketplace? Escríbenos con el nombre de tu marca y los municipios que quieres alcanzar.':'Interested in advertising on the Marketplace? Tell us your brand name and the municipalities you want to reach.'}</p>
    <a href="/cuenta#publicidad">{es?'Gestionar campañas':'Manage campaigns'}<ArrowRight size={16}/></a>
    <a href={'mailto:info@webfactorypr.com?subject='+encodeURIComponent(es?'Consulta de publicidad en el Marketplace':'Marketplace advertising inquiry')}>{es?'Consultar por correo':'Email an inquiry'}<ArrowRight size={16}/></a>
   </section>
   {visible.some(b=>b.locations.some(l=>l.mapsUrl))&&<section className="mk-location-list" aria-label={es?'Ubicaciones de negocios':'Business locations'}>{visible.flatMap(b=>b.locations.filter(l=>l.mapsUrl).map((l,i)=><a key={b.slug+i} href={l.mapsUrl} target="_blank" rel="noopener noreferrer"><MapPin size={18}/><span>{businessName(b,lang)}<small>{l.address||l.name}</small></span><ArrowRight size={17}/></a>))}</section>}
   </div></main>
  <footer className="mk-shell mk-footer"><div><a href="/" className="mk-footer-logo"><AdaptiveLogo alt="WebFactory PR"/></a><p>{es?'Conecta con lo que se hace aquí.':'Connect with what is made here.'}</p><small>© 2026 WebFactory PR</small></div><nav aria-label={es?'Información y enlaces':'Information and links'}><a href="/crear">{es?'Crear mi página':'Create my website'}</a><a href="/client-admin">{es?'Portal del negocio':'Business portal'}</a><a href="/privacy">{es?'Privacidad':'Privacy'}</a><a href="/terms">{es?'Términos':'Terms'}</a><a href="/refund-policy">{es?'Reembolsos':'Refunds'}</a><a href="/copyright">{es?'Copyright y reclamaciones':'Copyright complaints'}</a><a href="mailto:info@webfactorypr.com">info@webfactorypr.com</a><FeedbackPreferences lang={lang}/></nav></footer>
  <nav className="mk-bottom-nav" aria-label={es?'Navegación móvil':'Mobile navigation'}><a href="#marketplace-content" aria-current={!inFeed?"page":undefined}><Home size={21}/>{es?'Inicio':'Home'}</a><a href="#buscar"><Search size={21}/>{es?'Buscar':'Search'}</a><a href="#feed-ofertas" aria-current={offers?"page":undefined}><Tag size={21}/>{es?'Ofertas':'Offers'}</a><a href="#feed-negocios" aria-current={businesses?"page":undefined}><Store size={21}/>{es?'Negocios':'Businesses'}</a><a href="/cuenta"><UserRound size={21}/>{es?'Cuenta':'Account'}</a></nav>
 </div>
}
