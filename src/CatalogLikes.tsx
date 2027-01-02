import {CollectionEmpty,ExpandSearch,matchesText} from './ConsumerControls'
import {useEffect,useState} from 'react'
import {Heart} from 'lucide-react'
import {businessLink} from './consumer-navigation'
import {marketplaceRequest,catalogItemUrl,type ConsumerProfile} from './marketplace-api'

type RefItem={siteId:string;itemId:string}
type Row=RefItem & {card:null|{name:string;nameEn:string;nameEs:string;business:string;businessEn:string;businessEs:string;slug:string;price:number|null;priceFrom?:boolean;image:string;action:'book'|'buy'|'view'}}

export default function CatalogLikes({es,profile,busy,onProfile,remove}:{es:boolean;profile:ConsumerProfile;busy:boolean;onProfile:(p:ConsumerProfile)=>void;remove:(item:RefItem)=>void}){
 const [query,search]=useState('')
 const count=profile.likedItems?.length||0
 const [page,setPage]=useState(0)
 const [rows,setRows]=useState<Row[]>([])
 const [failed,setFailed]=useState(false)
 const [retry,setRetry]=useState(0)
 const [loading,setLoading]=useState(false)
 const offset=Math.min(page,Math.max(0,Math.ceil(count/10)-1))*10
 useEffect(()=>{
  const controller=new AbortController()
  const refresh=()=>{
   if(document.hidden)return
   void marketplaceRequest('profile',undefined,controller.signal).then(r=>{
    if(!controller.signal.aborted&&r.profile.revision!==profile.revision)onProfile(r.profile)
   }).catch(()=>{if(!controller.signal.aborted)setFailed(true)})
  }
  const restore=(e:PageTransitionEvent)=>{if(e.persisted)refresh()}
  document.addEventListener('visibilitychange',refresh)
  window.addEventListener('pageshow',restore)
  setFailed(false)
  setRows([])
  setLoading(Boolean(count))
  if(count)void marketplaceRequest('profile?likedItems='+offset,undefined,controller.signal).then(r=>{
   if(controller.signal.aborted)return
   if(r.revision!==profile.revision){refresh();return}
   setRows(r.items)
  }).catch(()=>{if(!controller.signal.aborted)setFailed(true)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
  return ()=>{controller.abort();document.removeEventListener('visibilitychange',refresh);window.removeEventListener('pageshow',restore)}
 },[offset,count,profile.revision,retry,onProfile])
 const results=rows.filter(({card})=>matchesText(query,card?.name,card?.nameEs,card?.nameEn,card?.business,card?.businessEs,card?.businessEn))
 const labels=es?{book:'Reservar',buy:'Comprar',view:'Ver artículo'}:{book:'Book',buy:'Buy',view:'View item'}
 const currency=new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'})
 return <section className="cs-liked-items">
  {!!count&&<ExpandSearch es={es} label={count>10?(es?'Buscar en esta página':'Search this page'):(es?'Buscar artículos':'Search items')} value={query} change={search}/>}
  {failed?<p role="alert">{es?'No se pudieron cargar tus artículos.':'Could not load your items.'} <button className="mk-account-button" onClick={()=>setRetry(n=>n+1)}>{es?'Reintentar':'Retry'}</button></p>
   :loading?<p role="status">{es?'Cargando artículos…':'Loading items…'}</p>
   :!count?<CollectionEmpty es={es} icon={Heart} title={es?'Aún no hay Me gusta':'No likes yet'}>{es?'Toca el corazón en los destacados de un negocio para verlos aquí.':'Tap the heart on a featured item to see it here.'}</CollectionEmpty>
   :results.length===0?<p role="status">{es?'Sin resultados':'No matches'}</p>:results.map(({siteId,itemId,card})=>{
    const title=card?((es?card.nameEs:card.nameEn)||card.name):(es?'Artículo no disponible':'Item unavailable')
    const brand=card&&((es?card.businessEs:card.businessEn)||card.business)
    return <article key={JSON.stringify([siteId,itemId])}>
     {card?<a href={businessLink(catalogItemUrl(card.slug,itemId))}>
      {card.image&&<img src={card.image} loading="lazy" alt=""/>}
      <span><small>{brand}</small><strong>{title}</strong>{card.price!==null&&(card.priceFrom?(es?'Desde ':'From '):'')+currency.format(card.price)} <u>{labels[card.action]}</u></span>
     </a>:<span>{title}</span>}
     <button type="button" className="mk-account-button" disabled={busy} aria-label={(es?'Quitar de Me gusta':'Unlike')+' · '+title} onClick={()=>remove({siteId,itemId})}><Heart aria-hidden="true" size={19} fill="currentColor"/></button>
    </article>
   })}
  {count>10&&<nav aria-label={es?'Artículos que te gustan':'Liked items'}>
   <button className="mk-account-button" disabled={!offset||loading} onClick={()=>setPage(offset/10-1)}>{es?'Anterior':'Previous'}</button>
   <span>{offset/10+1} / {Math.ceil(count/10)}</span>
   <button className="mk-account-button" disabled={offset+10>=count||loading} onClick={()=>setPage(offset/10+1)}>{es?'Siguiente':'Next'}</button>
  </nav>}
 </section>
}
