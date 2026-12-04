import MarketplaceActionLabel from './MarketplaceActionLabel'
import MarketplaceSearch from './MarketplaceSearch'
import {PromotionFeed} from './OrganicPromotions'
import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react'
import {ArrowRight,CarFront,ChevronLeft,ChevronRight,Flower2,HeartPulse,MapPin,PawPrint,Search,BriefcaseBusiness,Scissors,Store,Tag,UtensilsCrossed,Home,UserRound,X,Check,Compass} from 'lucide-react'
import {AdaptiveLogo} from './theme'
import MarketplaceHeader from './MarketplaceHeader'
import MarketplaceBusinessCard from './MarketplaceBusinessCard'
import {FeedbackPreferences} from './feedback/FeedbackPreferences'
import {businessName,matchesBusiness,marketplaceRequest,type DirectoryBusiness} from './marketplace-api'
import {emptyMarketplaceFilters,marketplaceCategories,marketplaceQuery,municipalities,normalizeMarketplaceFilters,readMarketplaceFilters,type MarketplaceFilters} from './marketplace-model'
import './marketplace.css'
type Language='es'|'en'
const categoryIcons=[Scissors,Flower2,UtensilsCrossed,Store,HeartPulse,BriefcaseBusiness,CarFront,PawPrint]
const fold=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
export default function MarketplacePage({lang,setLang}:{lang:Language;setLang:(lang:Language)=>void}){
 const es=lang==='es'
 const [filters,setFilters]=useState(()=>readMarketplaceFilters(window.location.search)),[draft,setDraft]=useState(filters)
 const [entries,setEntries]=useState<DirectoryBusiness[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[truncated,setTruncated]=useState(false),[attempt,setAttempt]=useState(0),[photoFailed,setPhotoFailed]=useState(false)
 const results=useRef<HTMLHeadingElement>(null),queryInput=useRef<HTMLInputElement>(null),rail=useRef<HTMLDivElement>(null)
 useEffect(()=>{let active=true;setLoading(true);setError(false);void marketplaceRequest(filters.q?'directory?'+new URLSearchParams({q:filters.q}):'directory').then(r=>{if(active){setEntries(r.entries);setTruncated(r.truncated)}}).catch(()=>{if(active)setError(true)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[attempt,filters.q])
 useEffect(()=>{const restore=()=>{const value=readMarketplaceFilters(window.location.search);setFilters(value);setDraft(value)};window.addEventListener('popstate',restore);return()=>window.removeEventListener('popstate',restore)},[])
 function apply(value:MarketplaceFilters,scroll=true){
  const next=normalizeMarketplaceFilters(value);setFilters(next);setDraft(next)
  window.history.replaceState(window.history.state,'','/'+marketplaceQuery(next)+(scroll?'#descubrir':''))
  if(scroll)requestAnimationFrame(()=>{results.current?.focus({preventScroll:true});results.current?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})})
 }
 const submit=(event:FormEvent)=>{event.preventDefault();apply(draft)}
 const visible=useMemo(()=>entries.filter(b=>matchesBusiness(filters,b)),[entries,filters])
 const publicTowns=useMemo(()=>Array.from(new Set(entries.flatMap(b=>b.municipalities))).filter(town=>municipalities.some(value=>value===town)).sort((a,b)=>a.localeCompare(b,lang)),[entries,lang])
 const filtered=Boolean(filters.q||filters.municipio||filters.categoria),selectedCategory=marketplaceCategories.find(item=>item.id===filters.categoria)
 return <div className="mk-root">
  <a className="mk-skip" href="#marketplace-content">{es?'Ir al contenido':'Skip to content'}</a>
  <MarketplaceHeader lang={lang} setLang={setLang}/>
  <main id="marketplace-content" tabIndex={-1}>
   <section className="mk-hero" aria-labelledby="mk-title"><figure className="mk-hero-photo">{!photoFailed&&<img src="/marketplace/old-san-juan-1800.webp" srcSet="/marketplace/old-san-juan-960.webp 960w, /marketplace/old-san-juan-1800.webp 1800w" sizes="100vw" width={1800} height={1349} alt={es?'La Fortaleza y el Paseo de la Princesa en el Viejo San Juan, Puerto Rico':'La Fortaleza and Paseo de la Princesa in Old San Juan, Puerto Rico'} decoding="async" fetchPriority="high" onError={()=>setPhotoFailed(true)}/>}</figure>
    <div className="mk-shell"><div className="mk-hero-layout"><div className="mk-hero-content"><div className="mk-hero-copy"><h1 id="mk-title">{es?'Descubre negocios':'Discover businesses'}<span>{es?'cerca de ti.':'near you.'}</span></h1></div>
    {photoFailed&&<p className="mk-photo-error" role="note">{es?'No se pudo cargar la fotografía. Puedes seguir explorando.':'The photograph could not load. You can keep exploring.'}</p>}
    <section className="mk-discovery" aria-label={es?'Buscar negocios y servicios':'Search businesses and services'} id="buscar"><MarketplaceSearch es={es} draft={draft} setDraft={setDraft} submit={submit} queryInput={queryInput}/></section></div>
    <aside className="mk-support-local"><h2>{es?'Apoya lo local':'Support local'}</h2><p>{es?'Conecta con negocios de todo Puerto Rico.':'Connect with businesses across Puerto Rico.'}</p><a href="#descubrir"><MarketplaceActionLabel text={es?'Explorar ahora':'Explore now'}/></a></aside></div>
    <section className="mk-categories" aria-labelledby="mk-categories-title"><h2 className="mk-sr-only" id="mk-categories-title">{es?'Explora por categoría':'Explore by category'}</h2><div className="mk-category-list" role="group" aria-label={es?'Categorías':'Categories'}><button type="button" aria-pressed={!filters.categoria} onClick={()=>apply({...draft,categoria:''},false)}><Compass size={19}/>{es?'Todas':'All'}</button>{marketplaceCategories.map((category,index)=>{const Icon=categoryIcons[index];return <button type="button" key={category.id} aria-pressed={filters.categoria===category.id} onClick={()=>apply({...draft,categoria:filters.categoria===category.id?'':category.id},false)}><Icon size={19} aria-hidden="true"/>{category[lang]}</button>})}</div></section>
    </div></section>
   <div className={'mk-shell mk-main-content'+(filtered?' mk-search-results-first':'')}>   <div className="mk-community-grid"><section id="promociones" className="mk-promotions" aria-labelledby="mk-promotions-title"><div className="mk-section-heading"><div><h2 id="mk-promotions-title">{es?'Promociones':'Promotions'}</h2><p>{es?'Ofertas de los negocios de Puerto Rico.':'Offers from Puerto Rico businesses.'}</p></div><Tag size={24}/></div><PromotionFeed es={es} filters={filters}/></section>
    <aside className="mk-local-context" aria-labelledby="mk-local-title">
     <MapPin size={24}/><h2 id="mk-local-title">{es?'Explora por municipio':'Explore by municipality'}</h2>
     {!loading&&!error&&publicTowns.length>0&&<ul className="mk-town-links">{publicTowns.map(town=><li key={town}><a href={'/'+marketplaceQuery({...emptyMarketplaceFilters,municipio:town})+'#descubrir'}>{town}</a></li>)}</ul>}
     <a href="/cuenta#siguiendo">{es?'Ver los negocios que sigo':'View businesses I follow'}<ArrowRight size={16}/></a>
    </aside></div>
<section className="mk-featured" aria-labelledby="descubrir"><div className="mk-section-heading"><div><h2 ref={results} id="descubrir" tabIndex={-1}>{es?'Negocios en ':'Businesses in '}{filters.municipio||'Puerto Rico'}</h2><p>{es?'Descubre servicios y productos publicados por los negocios.':'Discover services and products published by businesses.'}</p></div><a href="#buscar">{es?'Ver todos':'View all'}<ArrowRight size={16}/></a></div>
    {filtered&&<div className="mk-applied"><div aria-label={es?'Selección actual':'Current selection'}>{filters.q&&<span>“{filters.q}”</span>}{filters.municipio&&<span><MapPin size={16}/>{filters.municipio}</span>}{selectedCategory&&<span>{selectedCategory[lang]}</span>}</div><button type="button" onClick={()=>{apply(emptyMarketplaceFilters,false);requestAnimationFrame(()=>queryInput.current?.focus())}}><X size={17}/>{es?'Limpiar filtros':'Clear filters'}</button></div>}
    {loading?<div className="mk-loading" role="status"><div/><div/><div/><span>{es?'Cargando negocios…':'Loading businesses…'}</span></div>:error?<div className="mk-empty" role="alert"><Store size={30}/><h3>{es?'No se pudo cargar el directorio':'The directory could not load'}</h3><p>{es?'Intenta de nuevo para consultar los negocios publicados.':'Try again to see published businesses.'}</p><button onClick={()=>setAttempt(attempt+1)}>{es?'Reintentar':'Try again'}</button></div>:visible.length?<div className="mk-business-carousel"><div ref={rail} className="mk-business-rail">{visible.map(b=><MarketplaceBusinessCard key={b.slug} business={b} lang={lang} matches={filters.q ? b.services.filter(item=>fold([item.name,item.nameEs,item.nameEn].join(' ')).includes(fold(filters.q))) : []}/>)}</div>{visible.length>1&&<div className="mk-carousel-controls"><button aria-label={es?'Negocios anteriores':'Previous businesses'} onClick={()=>rail.current?.scrollBy({left:-320,behavior:'smooth'})}><ChevronLeft size={21}/></button><button aria-label={es?'Más negocios':'More businesses'} onClick={()=>rail.current?.scrollBy({left:320,behavior:'smooth'})}><ChevronRight size={21}/></button></div>}</div>:<div className="mk-empty mk-business-empty"><Store aria-hidden="true" size={32}/><div><h3>{es?(filtered?'No encontramos negocios con estos filtros.':'Los negocios locales tendrán su espacio aquí.'):(filtered?'No businesses match these filters.':'A place for local businesses.')}</h3><p role="status">{es?(filtered?'Prueba otro municipio, categoría o búsqueda.':'Todavía no hay negocios públicos disponibles en el directorio.'):(filtered?'Try another municipality, category or search.':'There are no public businesses available in the directory yet.')}</p></div><a className="mk-create-link" href="/crear">{es?'Crear mi página':'Create my website'}<ArrowRight size={17}/></a></div>}
    {truncated&&<p className="mk-directory-note" role="note">{es?'Se muestra una selección limitada del directorio; los filtros se aplican a los negocios cargados.':'A limited directory selection is shown; filters apply to loaded businesses.'}</p>}
   </section>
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
  <nav className="mk-bottom-nav" aria-label={es?'Navegación móvil':'Mobile navigation'}><a href="/" aria-current="page"><Home size={21}/>{es?'Inicio':'Home'}</a><a href="#buscar"><Search size={21}/>{es?'Buscar':'Search'}</a><a href="#promociones"><Tag size={21}/>{es?'Ofertas':'Offers'}</a><a href="/crear"><Store size={21}/>{es?'Mi negocio':'My business'}</a><a href="/cuenta"><UserRound size={21}/>{es?'Cuenta':'Account'}</a></nav>
 </div>
}
