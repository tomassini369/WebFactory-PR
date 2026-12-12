import {useMarketplaceAudience} from './marketplace-audience'
import {useConsumerReturn} from './ConsumerReturn'
import {businessLink} from './consumer-navigation'
import MarketplaceChat from './MarketplaceChat'
import {usePortalSession} from './portal-session'
import MarketplaceReviews from './MarketplaceReviews'
import {useEffect,useRef,useState} from 'react'
import {ArrowRight,Bookmark,Images,MapPin,Share2,X} from 'lucide-react'
import MarketplaceHeader from './MarketplaceHeader'
import {businessName,catalogItemUrl,type DirectoryBusiness} from './marketplace-api'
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
 const user=usePortalSession(),[chatOpen,setChatOpen]=useState(false)
 const returnLink=useConsumerReturn(lang,true)
 const url='/sites/'+slug,images=business?[business.heroUrl,...business.galleryUrls].filter(Boolean):[]
 return <div className="mk-root"><MarketplaceHeader lang={lang} setLang={setLang}/><main className="mk-shell mk-business-page">{returnLink}
 {loading?<p className="mk-account-message" role="status">{es?'Cargando negocio…':'Loading business…'}</p>:error||!business?<section className="mk-empty" role="alert"><h1>{es?'Negocio no disponible':'Business unavailable'}</h1><button onClick={()=>setAttempt(attempt+1)}>{es?'Reintentar':'Try again'}</button></section>:<>
 <section className="mk-profile-hero"><div className="mk-profile-image"><BusinessImage key={JSON.stringify([slug,business.logoUrl,business.heroUrl])} business={business} lang={lang}/>{images.length>0&&<button className="mk-gallery-open" onClick={()=>gallery.current?.showModal()}><Images size={18}/>{es?'Abrir galería':'Open gallery'}</button>}</div><div className="mk-profile-intro"><h1>{businessName(business,lang)}</h1><p>{business.categoryLabel}{business.municipalities.length>0&&(es?' · Ubicado en ':' · Located in ')+business.municipalities.join(', ')}</p>{!!business.serviceMunicipalities?.length&&<p>{es?'Atiende en ':'Serves '}{business.serviceMunicipalities.join(', ')}</p>}<div className="mk-profile-actions">{user?<button onClick={()=>{setChatOpen(true);requestAnimationFrame(()=>document.getElementById("mensajes")?.scrollIntoView({behavior:"smooth"}))}}>{es?"Enviar mensaje":"Send message"}</button>:<a href={"/cuenta?negocio="+encodeURIComponent(slug)+"#mensajes"}>{es?"Enviar mensaje":"Send message"}</a>}<a href={'/cuenta?accion=guardar&negocio='+encodeURIComponent(slug)}><Bookmark size={18}/>{es?'Guardar':'Save'}</a><a href={'/cuenta?accion=seguir&negocio='+encodeURIComponent(slug)}>{es?'Seguir negocio':'Follow business'}</a><button onClick={()=>{void navigator.clipboard.writeText(window.location.origin+'/negocios/'+slug).then(()=>setMessage(es?'Enlace copiado.':'Link copied.')).catch(()=>setMessage(es?'No se pudo copiar. Copia el enlace desde tu navegador.':'Could not copy. Copy the link from your browser.'))}}><Share2 size={18}/>{es?'Compartir':'Share'}</button><a href={businessLink(url)}>{es?'Visitar website':'Visit website'}<ArrowRight size={17}/></a></div></div></section>
 <nav className="mk-profile-tabs" aria-label={es?'Secciones del negocio':'Business sections'}><a href="#servicios">{es?'Servicios y productos':'Services and products'}</a><a href="#informacion">{es?'Información':'Information'}</a></nav>
 <section className="mk-profile-body" id="servicios"><div className="mk-section-heading"><h2>{es?'Servicios y productos':'Services and products'}</h2><a href={businessLink(url)}>{es?'Ver catálogo completo':'View full catalog'}<ArrowRight size={16}/></a></div>{business.services.length?<div className="mk-service-grid">{business.services.map(i=><article key={i.id}>{i.imageUrl&&<img src={i.imageUrl} alt="" loading="lazy"/>}<div><h3>{(es?i.nameEs:i.nameEn)||i.name}</h3>{i.price!==null&&<p>{new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(i.price)}</p>}<a href={businessLink(catalogItemUrl(slug,i.id))}>{i.requiresAppointment?(es?'Reservar':'Book'):(es?'Ver en catálogo':'View in catalog')}</a></div></article>)}</div>:<p>{es?'El negocio aún no ha publicado su catálogo.':'The business has not published its catalog yet.'}</p>}</section>
 <section className="mk-profile-body" id="informacion"><h2>{es?'Información del negocio':'Business information'}</h2><p>{(es?business.descriptionEs:business.descriptionEn)||business.description}</p>{business.locations.map((l,i)=><div data-audience-location={l.id} className="mk-location-detail" key={i}><MapPin size={20}/><div><strong>{l.name}</strong><p>{l.address}</p>{l.mapsUrl&&<a href={l.mapsUrl} target="_blank" rel="noopener noreferrer">{es?'Cómo llegar':'Get directions'}</a>}</div></div>)}</section>
 {user&&chatOpen&&<MarketplaceChat slug={slug} lang={lang}/>}
 <MarketplaceReviews slug={slug} lang={lang}/>
 <dialog className="mk-gallery-dialog" ref={gallery}><button aria-label={es?'Cerrar galería':'Close gallery'} onClick={()=>gallery.current?.close()}><X size={22}/></button><h2>{es?'Galería del negocio':'Business gallery'}</h2>{images.map((src,i)=><img key={src+i} src={src} alt={(es?'Foto del negocio ':'Business photo ')+(i+1)}/>)}</dialog>
 </>}{message&&<p role="status" className="mk-account-message">{message}</p>}</main></div>
}
