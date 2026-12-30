import {openStatus} from '../shared/open-hours.mjs'
import {serviceCoverageLabel} from '../shared/service-mode.mjs'
import CalleFranja from './calle-boricua/CalleFranja'
import DirectionsSheet from './DirectionsSheet'
import {BusinessToggle,useBusinessActions} from './BusinessActions'
import {businessShareUrl,shareMarketplaceLink} from './marketplace-share'
import MarketplaceIconDisc from './MarketplaceIconDisc'
import MarketplaceBottomNav from './MarketplaceBottomNav'
import MarketplaceBusinessName from './MarketplaceBusinessName'
import {useMarketplaceAudience} from './marketplace-audience'
import {useConsumerNavigation} from './ConsumerReturn'
import {businessLink} from './consumer-navigation'
import MarketplaceChat from './MarketplaceChat'
import {PortalSessionContext} from './portal-session'
import MarketplaceReviews from './MarketplaceReviews'
import {useEffect,useRef,useState} from 'react'
import {CalendarDays,ChevronDown,Clock,Globe,Images,MapPin,MessageCircle,Share2,ShoppingBag,Truck,X} from 'lucide-react'
import MarketplaceHeader from './MarketplaceHeader'
import {businessName,type DirectoryBusiness} from './marketplace-api'
import {marketplaceCategories} from './marketplace-model'
import {startVisiblePolling} from './visible-polling'
import './marketplace.css'
import './marketplace-explore.css'
import './marketplace-ficha.css'

const days=[['Monday','Lunes'],['Tuesday','Martes'],['Wednesday','Miércoles'],['Thursday','Jueves'],['Friday','Viernes'],['Saturday','Sábado'],['Sunday','Domingo']]
type Hours=DirectoryBusiness['locations'][number]['hours']
function WeekHours({hours,es}:{hours:Hours;es:boolean}){
 const today=new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:'America/Puerto_Rico'}).format(new Date())
 const known=days.filter(([key])=>hours?.[key])
 if(!known.length)return null
 return <details className="mk-ficha-hours"><summary><Clock size={20} aria-hidden="true"/><strong>{openStatus(hours,es)||(es?'Horario':'Hours')}</strong><ChevronDown size={18} aria-hidden="true"/></summary>
  <dl>{known.map(([key,label])=>{const day=hours![key];return <div key={key} data-today={key===today||undefined}><dt>{es?label:key}</dt><dd>{!day.enabled?(es?'Cerrado':'Closed'):day.open&&day.close?clock(day.open,es)+' – '+clock(day.close,es):'—'}</dd></div>})}</dl></details>
}
const clock=(value:string,es:boolean)=>{const [hour,minute]=value.split(':').map(Number);return new Intl.DateTimeFormat(es?'es-PR':'en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'}).format(new Date(Date.UTC(2000,0,1,hour,minute)))}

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
 const {user,returnLink}=useConsumerNavigation(lang,true)
 const {controls,notice}=useBusinessActions(user===undefined?undefined:user?.id??null,es)
 const [chatOpen,setChatOpen]=useState(false)
 useEffect(()=>setChatOpen(false),[user?.id,slug])
 const [broken,setBroken]=useState<string[]>([])
 const url='/sites/'+slug,name=business?businessName(business,lang):''
 const photos=business?[...new Set([business.heroUrl,...business.galleryUrls])].filter(src=>src&&!broken.includes(src)):[]
 const logo=business?.logoUrl&&!broken.includes(business.logoUrl)?business.logoUrl:'',cover=photos.find(src=>src!==logo)||''
 const fail=(src:string)=>setBroken(list=>[...list,src])
 const books=business?.services.some(item=>item.requiresAppointment),sells=business?.services.some(item=>item.type==='product')
 const category=business&&(marketplaceCategories.find(item=>item.id===business.category)?.[lang]||business.categoryLabel)
 const about=business&&((es?business.descriptionEs:business.descriptionEn)||business.description)
 const status=business?.locations.length===1?openStatus(business.locations[0].hours,es):''
 return <div className="mk-root mk-street-page mk-exploration mk-ficha"><MarketplaceHeader signedIn={user===undefined?null:Boolean(user)} lang={lang} setLang={setLang}/><main className="mk-shell mk-business-page">{returnLink}
 {loading?<p className="mk-account-message" role="status">{es?'Cargando negocio…':'Loading business…'}</p>:error||!business?<section className="mk-empty" role="alert"><h1>{es?'Negocio no disponible':'Business unavailable'}</h1><button onClick={()=>setAttempt(attempt+1)}>{es?'Reintentar':'Try again'}</button></section>:<>
 <section className="mk-profile-hero">
  <div className="mk-profile-image" data-photo={Boolean(cover)}>{cover?<img src={cover} alt="" onError={()=>fail(cover)}/>:<CalleFranja/>}
   {photos.length>0&&<button className="mk-gallery-open" onClick={()=>gallery.current?.showModal()}><Images size={18} aria-hidden="true"/>{es?'Ver fotos':'View photos'}</button>}</div>
  <div className="mk-profile-intro">
   <div className="mk-ficha-logo">{logo?<img src={logo} alt={(es?'Logo de ':'Logo of ')+name} onError={()=>fail(logo)}/>:<span aria-hidden="true">{name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('')}</span>}</div>
   <h1><MarketplaceBusinessName name={name}/></h1>
   <p className="mk-ficha-place">{category}{business.municipalities.length>0&&<><MapPin size={17} aria-hidden="true"/>{business.municipalities.join(', ')}</>}</p>
   {status&&<p className="mk-ficha-status">{status}</p>}
   <div className="mk-profile-actions">
    <a className="mk-ficha-main" href={businessLink(url)}>{books?<CalendarDays size={20} aria-hidden="true"/>:sells?<ShoppingBag size={20} aria-hidden="true"/>:<Globe size={20} aria-hidden="true"/>}{books?(es?'Reservar':'Book'):sells?(es?'Ver tienda':'View store'):(es?'Ver su página':'View website')}</a>
    {user?<button className="mk-ficha-message" onClick={()=>{
     setChatOpen(true)
     requestAnimationFrame(()=>document.getElementById("mensajes")?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}))
    }}><MessageCircle size={20} aria-hidden="true"/>{es?"Enviar mensaje":"Send message"}</button>
    :<a className="mk-ficha-message" href={"/cuenta?negocio="+encodeURIComponent(slug)+"#mensajes"}><MessageCircle size={20} aria-hidden="true"/>{es?"Enviar mensaje":"Send message"}</a>}
    <div className="mk-business-tools">
     <BusinessToggle action="follow" slug={slug} es={es} active={!!controls.profile?.following.includes(slug)} busy={controls.busy} change={controls.onFollow}/>
     <BusinessToggle action="favorite" slug={slug} es={es} active={!!controls.profile?.favorites.includes(slug)} busy={controls.busy} change={controls.onSave}/>
     <button type="button" data-action="share" onClick={()=>void shareMarketplaceLink(businessShareUrl(slug),name,es,setMessage)}><MarketplaceIconDisc><Share2/></MarketplaceIconDisc>{es?'Compartir':'Share'}</button>
    </div>
    {notice&&<p role="status">{notice}</p>}
    {message&&<p role="status">{message}</p>}
   </div>
  </div>
 </section>
 {user&&chatOpen&&<MarketplaceChat key={user.id} slug={slug} lang={lang}/>}
 {(about||business.locations.length>0||!!business.serviceMunicipalities?.length)&&<section className="mk-profile-body" id="informacion"><h2>{es?'Información':'Information'}</h2>
  {about&&<p className="mk-ficha-about">{about}</p>}
  {!!business.serviceMunicipalities?.length&&<p className="mk-ficha-line"><Truck size={20} aria-hidden="true"/><span>{serviceCoverageLabel(business,es,false)}</span></p>}
  {business.locations.map((l,i)=><div data-audience-location={l.id} className="mk-location-detail" key={i}>
   <div className="mk-ficha-line"><MapPin size={20} aria-hidden="true"/><div><strong>{l.name}</strong><p>{l.address}</p></div></div>
   <WeekHours hours={l.hours} es={es}/>
   <DirectionsSheet lang={lang} name={name} locations={[l]} image={business.heroUrl||business.logoUrl||business.services.find(item=>item.imageUrl)?.imageUrl}/></div>)}</section>}
 <PortalSessionContext.Provider value={user}>
   <MarketplaceReviews key={JSON.stringify([slug,user?.id])} slug={slug} lang={lang}/>
 </PortalSessionContext.Provider>
 <dialog className="mk-gallery-dialog" ref={gallery}><button aria-label={es?'Cerrar galería':'Close gallery'} onClick={()=>gallery.current?.close()}><X size={22}/></button><h2>{es?'Fotos del negocio':'Business photos'}</h2>{photos.map((src,i)=><img key={src} src={src} alt={(es?'Foto del negocio ':'Business photo ')+(i+1)} loading="lazy"/>)}</dialog>
 </>}</main><MarketplaceBottomNav es={es} signedIn={Boolean(user)} base="/"/></div>
}
