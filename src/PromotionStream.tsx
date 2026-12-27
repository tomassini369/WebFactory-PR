import {CollectionEmpty,ExpandSearch,matchesText} from './ConsumerControls'
import {Tag} from 'lucide-react'
import {watchAd} from './ad-events'
import {alternateAdvertisers,createPromotionOrder,startFeedAt} from './promotion-order'
import {useEffect,useRef,useState} from 'react'
import {catalogItemUrl,marketplaceRequest,type ConsumerProfile,type DirectoryBusiness} from './marketplace-api'
import {Clapperboard,ChevronLeft} from 'lucide-react'
import {startVisiblePolling} from './visible-polling'
import {PromotionPost,type PromotionPostData,type PostMedia} from './PromotionPost'
import {emptyMarketplaceFilters,matchesCatalog,matchesDiscovery,type MarketplaceFilters} from './marketplace-model'
import {rankNearby,promotionLocations,type NearbyFilter} from '../shared/marketplace-nearby.mjs'
type SearchFields=Pick<PromotionPostData,'internationalService'|'serviceMode'|'serviceMunicipalities'|'category'|'municipalities'|'keywords'>
type Offer=SearchFields & {business:string;slug:string;itemId:string;title:string;name:string;price:number;terms:string;end:number;image?:string;book:boolean;buy:boolean}
type Ad=SearchFields & {locations?:PromotionPostData["locations"];advertiserKey?:string;catalogItem?:PromotionPostData["catalogItem"];id:string;brand?:string;business?:SearchFields & {locations?:PromotionPostData["locations"];nameEs?:string;nameEn?:string;slug:string;name:string;heroUrl?:string};title:string;body:string;endsAt:number;cta?:string;destination?:string;promotion?:string;media:PostMedia[]}
const organicId=(slug:string,item:string)=>'p-'+encodeURIComponent(slug+'/'+item)
export default function PromotionStream({es,collection,accountProfile,onProfile,filters=emptyMarketplaceFilters,layout,selected,onOrganic,onPosts,onAvailability,nearby,directory=[]}:{layout?:'rail'|'offers'|'data';selected?:string;nearby?:NearbyFilter|null;directory?:DirectoryBusiness[];onOrganic?:(posts:PromotionPostData[])=>void;onPosts?:(posts:PromotionPostData[])=>void;onAvailability?:(state:"loading"|"ready"|"error")=>void;filters?:MarketplaceFilters;es:boolean;collection?:"likedPromotions"|"savedPromotions";accountProfile?:ConsumerProfile;onProfile?:(profile:ConsumerProfile)=>void}){
 const [posts,setPosts]=useState<PromotionPostData[]|null>(null),[localProfile,setProfile]=useState<ConsumerProfile|null>(null),[error,setError]=useState(''),[attempt,retry]=useState(0),[focus,setFocus]=useState(()=>accountProfile?'':new URLSearchParams(location.search).get('promo')||'')
 useEffect(()=>{
  if(layout==='offers' && focus)setFocus('')
 },[layout,focus])
 const profile=accountProfile||localProfile
 const inlineFeed=!accountProfile||layout==='offers'
 const onlySaved=collection==='savedPromotions',onlyLiked=collection==='likedPromotions'
 const viewer=useRef<HTMLDialogElement>(null)
 const [caption,setCaption]=useState('')
 const [expanded,setExpanded]=useState(false)
 function expand(id:string){
  const panel=viewer.current
  if(!panel)return
  panel.close();panel.showModal();setExpanded(true)
  requestAnimationFrame(()=>document.getElementById('post-'+id)?.scrollIntoView({block:'start',behavior:'instant'}))
 }
 function collapse(){
  setCaption('')
  const panel=viewer.current
  if(!panel)return
  const post=Array.from(panel.querySelectorAll<HTMLElement>('article')).find(el=>el.getBoundingClientRect().bottom>panel.clientHeight/2)
  panel.close();if(inlineFeed)panel.show();setExpanded(false)
  if(post&&focus&&post.id!=='post-'+focus){
   setFocus('');const url=new URL(location.href);url.searchParams.delete('promo');history.replaceState(null,'',url)
  }
  if(!inlineFeed){requestAnimationFrame(()=>document.getElementById('tile-'+post?.id)?.focus());return}
  requestAnimationFrame(()=>{post?.scrollIntoView({block:'center',behavior:'instant'});post?.querySelector<HTMLButtonElement>('.mp-expand')?.focus({preventScroll:true})})
 }
 const saving=useRef(false)
 const [orderForVisit]=useState(()=>{
  let previous=''
  try{previous=sessionStorage.getItem('wf-feed-lead') || ''}catch{}
  return createPromotionOrder(Math.random,previous)
 })
 const rememberedLead=useRef(false)
 const initialProfile=useRef<Promise<ConsumerProfile|null>|null>(null)
 const currentProfile=useRef(profile)
 useEffect(()=>{currentProfile.current=profile},[profile])
 useEffect(()=>{
  if(accountProfile)return
  let alive=true
  const request=marketplaceRequest('profile').then(r=>r.profile as ConsumerProfile|null).catch(()=>null)
  initialProfile.current=request
  void request.then(value=>{if(alive&&value)setProfile(value)})
  return()=>{alive=false}
 },[attempt,Boolean(accountProfile)])
 useEffect(()=>{const poll=startVisiblePolling(async signal=>{
  try{
   const [organic,paid]=await Promise.all([marketplaceRequest('promotions',undefined,signal),marketplaceRequest('ads?scope=public&feed=1',undefined,signal)])
   const posts=new Map<string,PromotionPostData>()
   for(const o of organic.offers as Offer[]){const id=organicId(o.slug,o.itemId);posts.set(id,{id,serviceMode:o.serviceMode,internationalService:o.internationalService,serviceMunicipalities:o.serviceMunicipalities,catalogItem:{id:o.itemId,type:o.buy?"product":"service",price:o.price},slug:o.slug,category:o.category,municipalities:o.municipalities,keywords:o.keywords,brand:o.business,title:o.title,body:o.name+' · '+new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(o.price)+'\n'+o.terms,ends:o.end,href:catalogItemUrl(o.slug,o.itemId),cta:o.book?(es?'Reservar':'Book'):o.buy?(es?'Comprar':'Buy'):(es?'Ver oferta':'View offer'),media:o.image?[{type:'image',url:o.image}]:[]})}
   const promoted:PromotionPostData[]=[]
   for(const ad of paid.ads as Ad[]){const id=ad.promotion&&ad.business?organicId(ad.business.slug,ad.promotion):'p-'+ad.id,original=posts.get(id);if(ad.promotion&&!original)continue
    const fallback=ad.business?.heroUrl
    promoted.push({id,locations:ad.business?.locations||ad.locations,adId:ad.id,serviceMode:ad.business?.serviceMode??original?.serviceMode,internationalService:ad.business?.internationalService??original?.internationalService,serviceMunicipalities:ad.business?.serviceMunicipalities??original?.serviceMunicipalities,advertiserKey:ad.advertiserKey,catalogItem:original?.catalogItem||ad.catalogItem,slug:ad.business?.slug,category:ad.business?.category||ad.category,municipalities:ad.business?.municipalities||ad.municipalities,keywords:[ad.keywords,ad.business?.nameEs,ad.business?.nameEn,original?.title,original?.body,original?.keywords].join(' '),brand:ad.brand||ad.business?.name||'',title:ad.title,body:ad.body,media:ad.media?.length?ad.media:original?.media?.length?original.media:fallback?[{type:'image',url:fallback}]:[],sponsored:true,ends:Math.min(ad.endsAt,original?.ends||Infinity),href:original?.href||ad.destination||(ad.business?'/negocios/'+encodeURIComponent(ad.business.slug):undefined),cta:original?.cta||(ad.cta==='buy'?(es?'Comprar':'Buy'):ad.cta==='book'?(es?'Reservar':'Book'):(es?'Ver oferta':'View offer'))});posts.delete(id)}
   const candidates=[...promoted,...posts.values()]
   const interests=currentProfile.current || await initialProfile.current
   if(!signal.aborted){
    const ordered=collection ? candidates : orderForVisit(candidates,interests)
    if(!collection && ordered.length && !rememberedLead.current){
     rememberedLead.current=true
     try{sessionStorage.setItem('wf-feed-lead',ordered[0].id)}catch{}
    }
    onOrganic?.(ordered.filter(p=>!p.sponsored));onPosts?.(ordered);onAvailability?.("ready")
    setPosts(ordered)
    setError('')
   }
  }catch{if(!signal.aborted){setError(es?'No se pudieron actualizar las promociones.':'Could not refresh promotions.');onAvailability?.("error")}}
 },30000,{timeoutMs:15000,wakeIntervalMs:30000});return()=>poll.stop()},[es,attempt,collection,orderForVisit,onOrganic,onPosts,onAvailability])
 async function interact(id:string,action:"like_promotion"|"save_promotion"|"follow"){
  if(saving.current)return
  if(!profile||profile.needsAcceptance||profile.restricted){location.assign(action==='follow'?'/cuenta?accion=seguir&negocio='+encodeURIComponent(id):'/cuenta?promo='+encodeURIComponent(id)+(action==='like_promotion'?'#me-gusta':'#favoritos'));return}
  saving.current=true
  try{const r=await marketplaceRequest('profile',{action,revision:profile.revision,...(action==='follow'?{slug:id}:{post:id,adId:posts?.find(p=>p.id===id)?.adId}),saved:!profile[action==='follow'?'following':action==='like_promotion'?'likedPromotions':'savedPromotions']?.includes(id)});setProfile(r.profile);onProfile?.(r.profile)}catch{setError(es?'No se pudo actualizar. Recarga e intenta de nuevo.':'Could not update. Reload and try again.')}finally{saving.current=false}
 }
 const eligible=posts?.filter(p=>matchesCatalog(filters,p.slug,p.catalogItem)&&matchesDiscovery(filters,{...p,text:[p.brand,p.title,p.body,p.keywords].join(' ')})&&(!p.ends||p.ends>Date.now())&&(expanded||!focus||focus===p.id)&&(!collection||profile?.[collection]?.includes(p.id)))
 const ordered=eligible&&nearby?rankNearby(eligible,nearby,p=>promotionLocations(p,directory)):eligible&&!collection?alternateAdvertisers(eligible):eligible
 const sponsors=layout==='rail'&&!focus?ordered?.filter(p=>p.sponsored):ordered
 const [query,search]=useState('')
 const visible=sponsors&&startFeedAt(sponsors.filter(p=>!collection||matchesText(query,p.brand,p.title,p.body)),selected,p=>p.id)
 const rail=layout==='rail'&&!focus
 const pending=collection&&new URLSearchParams(location.search).get('promo')
 if(layout==="data")return null
 return <div className="mp-stream" data-ready={Boolean(visible?.length)||undefined}>{collection&&!!sponsors?.length&&<ExpandSearch es={es} label={es?'Buscar promociones':'Search promotions'} value={query} change={search}/>}{pending&&posts?.some(p=>p.id===pending)&&<a href={'/?promo='+encodeURIComponent(pending)+'#promociones'}>{es?'Volver a la promoción':'Return to promotion'}</a>}
 {error&&<p role="alert">{error} <button onClick={()=>retry(a=>a+1)}>{es?'Recargar':'Reload'}</button></p>}
 {focus&&<button onClick={()=>{setFocus('');const url=new URL(location.href);url.searchParams.delete('promo');history.replaceState(null,'',url)}}>{es?'Ver todas las promociones':'See all promotions'}</button>}
 {!posts&&!error&&<p role="status" className="mp-loading">{es?'Cargando promociones…':'Loading promotions…'}</p>}{visible&&!visible.length&&collection&&!sponsors?.length?<CollectionEmpty es={es} icon={Tag} title={es?'Sin promociones activas':'No active promotions'}>{onlyLiked?(es?'Aquí verás las promociones que te gustan.':'Promotions you like will appear here.'):(es?'Aquí verás las promociones guardadas.':'Saved promotions will appear here.')}</CollectionEmpty>:visible&&!visible.length&&<p role="status">{query?(es?'Sin resultados':'No matches'):nearby?(es?'No hay promociones con ubicaciones publicadas dentro del radio seleccionado.':'No promotions with published locations within this radius.'):filters.q||filters.categoria||filters.municipio?(es?'No hay promociones que coincidan con tu búsqueda.':'No promotions match your search.'):focus?(es?'Esta promoción ya no está disponible.':'This promotion is no longer available.'):onlyLiked?(es?'Aún no tienes promociones activas con Me gusta.':'No active liked promotions yet.'):onlySaved?(es?'Aún no tienes promociones activas guardadas.':'No active saved promotions yet.'):(es?'Aún no hay promociones activas.':'No active promotions yet.')}</p>}
 {rail&&visible&&visible.length>0&&<div className="mk-feed-rail mk-sponsor-rail">{visible.map(post=>{
  const media=post.media[0]
  return <a ref={watchAd(post.adId)} className="mk-feed-tile" key={post.id} href={'#feed-ofertas/'+encodeURIComponent(post.id)}>
   {media?.type.startsWith('video')?<video muted playsInline preload="metadata" src={media.url+'#t='+(media.coverTime||0.1)}/>:media?<img loading="lazy" alt="" src={media.url}/>:<span className="mk-no-media"><Clapperboard/></span>}
   <strong>{post.title}</strong><small>{[post.brand,...(post.municipalities||[])].filter(Boolean).join(' · ')}</small>
  </a>
 })}</div>}
 {accountProfile&&!inlineFeed&&<div className="cs-tiles">{visible?.map(post=>{
  const media=post.media[0],video=media?.type.startsWith('video')
  return <button ref={watchAd(post.adId)} key={post.id} id={'tile-post-'+post.id} type="button" aria-label={post.brand+' · '+post.title} onClick={()=>expand(post.id)}>
   {media&&(video?<video muted playsInline preload="metadata" src={media.url+'#t='+(media.coverTime||0.1)}/>:<img loading="lazy" src={media.url} alt=""/>)}
   {video&&<Clapperboard aria-hidden="true" size={18}/>}<span>{post.title}</span></button>
 })}</div>}
 {!rail&&<dialog open={inlineFeed?true:undefined} ref={viewer} className="mp-reader" data-reading={visible?.some(p=>p.id===caption)||undefined} aria-label={es?'Publicaciones':'Posts'} onCancel={e=>{if(expanded){e.preventDefault();if(caption)setCaption('');else collapse()}}}>
 {expanded&&<button className="mp-return" type="button" onClick={collapse} aria-label={es?'Volver al feed':'Back to feed'}><ChevronLeft aria-hidden="true"/>{es?'Promociones':'Promotions'}</button>}
 {(inlineFeed||expanded)&&visible?.map(post=><PromotionPost key={post.id} post={post} es={es} reading={caption===post.id} onCaption={()=>{if(caption===post.id){setCaption('');return}if(!expanded)expand(post.id);setCaption(post.id)}} onExpand={expanded?undefined:()=>expand(post.id)} saved={profile?.savedPromotions?.includes(post.id)} liked={profile?.likedPromotions?.includes(post.id)} following={!!post.slug&&profile?.following.includes(post.slug)} onFollow={post.slug?()=>void interact(post.slug!,'follow'):undefined} onLike={()=>void interact(post.id,'like_promotion')} onSave={()=>void interact(post.id,'save_promotion')}/>)}</dialog>}</div>
}
