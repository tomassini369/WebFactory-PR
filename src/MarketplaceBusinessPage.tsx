import {serviceCoverageLabel} from '../shared/service-mode.mjs'
import DirectionsSheet from './DirectionsSheet'
import {BusinessToggle,useBusinessActions} from './BusinessActions'
import {ExpandSearch,matchesText} from './ConsumerControls'
import {businessShareUrl,shareMarketplaceLink} from './marketplace-share'
import MarketplaceIconDisc from './MarketplaceIconDisc'
import MarketplaceBusinessName from './MarketplaceBusinessName'
import {useMarketplaceAudience} from './marketplace-audience'
import {useConsumerNavigation} from './ConsumerReturn'
import {businessLink} from './consumer-navigation'
import MarketplaceChat from './MarketplaceChat'
import {PortalSessionContext} from './portal-session'
import MarketplaceReviews from './MarketplaceReviews'
import {useEffect,useRef,useState} from 'react'
import {ArrowRight,ChevronRight,Clock,Globe,LayoutGrid,MessageCircle,Images,MapPin,Share2,X} from 'lucide-react'
import MarketplaceHeader from './MarketplaceHeader'
import {businessName,catalogItemUrl,type DirectoryBusiness} from './marketplace-api'
import {marketplaceCategories} from './marketplace-model'
import {startVisiblePolling} from './visible-polling'
import './marketplace.css'

function BusinessImage({business,lang}:{business:DirectoryBusiness;lang:'es'|'en'}){
 const [failed,setFailed]=useState<string[]>([])
 const src=[business.logoUrl,business.heroUrl].find(url=>url&&!failed.includes(url))
 const name=businessName(business,lang)
 if(!src)return <div className="mk-image-empty" aria-hidden="true">{name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('')}</div>
 const logo=src===business.logoUrl
 return <img key={src} className={logo?'mk-business-logo':undefined} src={src} alt={logo?(lang==='es'?'Logo de ':'Logo of ')+name:''} onError={()=>setFailed(previous=>[...previous,src])}/>
}
function CatalogCard({item,slug,es}:{item:DirectoryBusiness['services'][number];slug:string;es:boolean}){
 const name=(es?item.nameEs:item.nameEn)||item.name
 const appointment=item.requiresAppointment
 const walkIn=/(?:^|\s)·\s*(sin cita|walk[ -]?ins?|no appointment(?: required)?)$/i
 const label=!appointment&&item.type==='service'&&name.match(walkIn)?.[1]
 return <article>
  {item.imageUrl&&<img src={item.imageUrl} alt="" loading="lazy"/>}
  <div>
   <div className="mk-item-title">
    <h3>{label?name.replace(walkIn,'').trim()||name:name}</h3>
    {item.price!==null&&<p>{new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(item.price)}</p>}
   </div>
   {label&&<span className="mk-item-note"><Clock size={16} aria-hidden="true"/>{label}</span>}
   <a className="mk-primary-action" href={businessLink(catalogItemUrl(slug,item.id))}>
    {appointment?(es?'Reservar':'Book'):(es?'Ver en catálogo':'View in catalog')}<ArrowRight aria-hidden="true"/>
   </a>
  </div>
 </article>
}

export default function MarketplaceBusinessPage({slug,lang,setLang}:{slug:string;lang:'es'|'en';setLang:(lang:'es'|'en')=>void}){
 useMarketplaceAudience(slug)
 const es=lang==='es',[business,setBusiness]=useState<DirectoryBusiness|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(false),[message,setMessage]=useState(''),[attempt,setAttempt]=useState(0),gallery=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  setLoading(true)
  setError(false)
  let loaded=false
  const poll=startVisiblePolling(async signal=>{
   try{
    const response=await fetch('/.netlify/functions/marketplace-business?slug='+encodeURIComponent(slug),{cache:'no-store',signal})
    if(response.status===404){loaded=false;setBusiness(null)}
    if(!response.ok)throw Error()
    const result=await response.json()
    if(signal.aborted)return
    setBusiness(result.business)
    setError(false)
    loaded=true
   }catch{if(!signal.aborted&&!loaded)setError(true)}
   finally{if(!signal.aborted)setLoading(false)}
  },30000)
  return poll.stop
 },[slug,attempt])
 useEffect(()=>{if(business){document.title=businessName(business,lang)+' | WebFactory PR';document.querySelector('link[rel="canonical"]')?.setAttribute('href','https://webfactorypr.com/sites/'+business.slug)}},[business,lang])
 const [query,search]=useState('')
 const services=business?.services.filter(i=>matchesText(query,i.name,i.nameEs,i.nameEn))||[]
 const {user,returnLink}=useConsumerNavigation(lang,true)
 const {controls,notice}=useBusinessActions(user===undefined?undefined:user?.id??null,es)
 const [chatOpen,setChatOpen]=useState(false)
 useEffect(()=>setChatOpen(false),[user?.id,slug])
 const url='/sites/'+slug,images=business?[business.heroUrl,...business.galleryUrls].filter(Boolean):[]
 return <div className="mk-root"><MarketplaceHeader signedIn={user===undefined?null:Boolean(user)} lang={lang} setLang={setLang}/><main className="mk-shell mk-business-page">{returnLink}
 {loading?<p className="mk-account-message" role="status">{es?'Cargando negocio…':'Loading business…'}</p>:error||!business?<section className="mk-empty" role="alert"><h1>{es?'Negocio no disponible':'Business unavailable'}</h1><button onClick={()=>setAttempt(attempt+1)}>{es?'Reintentar':'Try again'}</button></section>:<>
 <section className="mk-profile-hero"><div className="mk-profile-image"><BusinessImage key={JSON.stringify([slug,business.logoUrl,business.heroUrl])} business={business} lang={lang}/>{images.length>0&&<button aria-label={es?"Abrir galería":"Open gallery"} title={es?"Abrir galería":"Open gallery"} className="mk-gallery-open" onClick={()=>gallery.current?.showModal()}><Images size={18}/><span>{es?'Abrir galería':'Open gallery'}</span></button>}</div><div className="mk-profile-intro"><h1><MarketplaceBusinessName name={businessName(business,lang)}/></h1><p className="cs-place"><MapPin size={17} aria-hidden="true"/>{marketplaceCategories.find(category=>category.id===business.category)?.[lang]||business.categoryLabel}{business.municipalities.length>0&&(es?' · Ubicado en ':' · Located in ')+business.municipalities.join(', ')}</p>{!!business.serviceMunicipalities?.length&&<p>{serviceCoverageLabel(business,es,false)}</p>}
 <div className="mk-profile-actions">
  {user?<button className="mk-primary-action" onClick={()=>{
   setChatOpen(true)
   requestAnimationFrame(()=>document.getElementById("mensajes")?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}))
  }}><MessageCircle/>{es?"Enviar mensaje":"Send message"}</button>
  :<a className="mk-primary-action" href={"/cuenta?negocio="+encodeURIComponent(slug)+"#mensajes"}><MessageCircle/>{es?"Enviar mensaje":"Send message"}</a>}
  <div className="mk-business-tools">
   <BusinessToggle action="follow" slug={slug} es={es} active={!!controls.profile?.following.includes(slug)} busy={controls.busy} change={controls.onFollow}/>
   <BusinessToggle action="favorite" slug={slug} es={es} active={!!controls.profile?.favorites.includes(slug)} busy={controls.busy} change={controls.onSave}/>
   <button type="button" data-action="share" onClick={()=>void shareMarketplaceLink(businessShareUrl(slug),businessName(business,lang),es,setMessage)}><MarketplaceIconDisc><Share2/></MarketplaceIconDisc>{es?'Compartir':'Share'}</button>
   <a href={businessLink(url)}><MarketplaceIconDisc><Globe/></MarketplaceIconDisc>{es?'Sitio web':'Website'}</a>
  </div>
  {notice&&<p role="status">{notice}</p>}
  {message&&<p role="status">{message}</p>}
 </div></div></section>
 <nav className="mk-profile-tabs" aria-label={es?'Secciones del negocio':'Business sections'}><a href="#servicios">{es?'Servicios y productos':'Services and products'}</a><a href="#informacion">{es?'Información':'Information'}</a></nav>
 <section className="mk-profile-body" id="servicios"><div className="mk-section-heading"><h2>{es?'Servicios y productos':'Services and products'}</h2><a className="mk-catalog-link" href={businessLink(url)}>
  <LayoutGrid aria-hidden="true"/>{es?'Ver catálogo completo':'View full catalog'}<MarketplaceIconDisc><ChevronRight/></MarketplaceIconDisc>
 </a></div>{business.services.length?<><ExpandSearch es={es} label={es?'Buscar en el catálogo':'Search catalog'} value={query} change={search}/>
 {services.length===0&&<p role="status">{es?'Sin resultados':'No matches'}</p>}<div className="mk-service-grid">
  {services.map(i=><CatalogCard key={i.id} item={i} slug={slug} es={es}/>)}
 </div></>:<p>{es?'El negocio aún no ha publicado su catálogo.':'The business has not published its catalog yet.'}</p>}</section>
 <section className="mk-profile-body" id="informacion"><h2>{es?'Información del negocio':'Business information'}</h2><p>{(es?business.descriptionEs:business.descriptionEn)||business.description}</p>{business.locations.map((l,i)=><div data-audience-location={l.id} className="mk-location-detail" key={i}><MapPin size={20}/><div><strong>{l.name}</strong><p>{l.address}</p><DirectionsSheet lang={lang} name={businessName(business,lang)} locations={[l]} image={business.heroUrl||business.logoUrl||business.services.find(item=>item.imageUrl)?.imageUrl}/></div></div>)}</section>
 {user&&chatOpen&&<MarketplaceChat key={user.id} slug={slug} lang={lang}/>}
 <PortalSessionContext.Provider value={user}>
   <MarketplaceReviews key={JSON.stringify([slug,user?.id])} slug={slug} lang={lang}/>
 </PortalSessionContext.Provider>
 <dialog className="mk-gallery-dialog" ref={gallery}><button aria-label={es?'Cerrar galería':'Close gallery'} onClick={()=>gallery.current?.close()}><X size={22}/></button><h2>{es?'Galería del negocio':'Business gallery'}</h2>{images.map((src,i)=><img key={src+i} src={src} alt={(es?'Foto del negocio ':'Business photo ')+(i+1)}/>)}</dialog>
 </>}</main></div>
}

