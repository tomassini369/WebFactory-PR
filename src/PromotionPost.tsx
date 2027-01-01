import {serviceCoverageLabel} from '../shared/service-mode.mjs'
import {shareMarketplaceLink} from './marketplace-share'
import {adEvent,watchAd} from './ad-events'
import MarketplaceIconDisc from './MarketplaceIconDisc'
import MarketplaceActionLabel from './MarketplaceActionLabel'
import {businessLink} from './consumer-navigation'
// Publication layout adapted from FallenDeity/InstagramClone (MIT, see licenses/).
import {useCallback,useEffect,useRef,useState,type CSSProperties,type MouseEvent,type PointerEvent} from 'react'
import useEmblaCarousel from 'embla-carousel-react'
import {MediaController,MediaControlBar,MediaPlayButton,MediaMuteButton,MediaSeekBackwardButton,MediaSeekForwardButton,MediaTimeRange} from 'media-chrome/react'
import {MapPin,Heart,Bookmark,Share2,UserRoundPlus,UserRoundCheck,ChevronLeft,ChevronRight} from 'lucide-react'
import './promotion-post.css'
export type PostMedia={url:string;type:string;coverTime?:number}
export type PromotionPostData={locations?:import("./ExploreCard").ExploreLocation[];adId?:string;advertiserKey?:string;catalogItem?:{id:string;type:string;price?:number|null};serviceMode?:import('../shared/service-mode.mjs').ServiceMode;internationalService?:boolean;serviceMunicipalities?:string[];slug?:string;municipalities?:string[];category?:string;keywords?:string;id:string;brand:string;title:string;body:string;media:PostMedia[];href?:string;cta?:string;sponsored?:boolean;published?:number;ends?:number}
const soundChoice=()=>{try{return sessionStorage.getItem('wf-promo-sound')}catch{return null}}
/** In the feed a video plays muted while it is on screen; full screen turns the sound on unless the person muted it. */
const mutedNow=(loud:boolean)=>loud?soundChoice()==='off':soundChoice()!=='on'
const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||Boolean((navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData)
function Clip({src,active,loud}:{src:string;active:boolean;loud:boolean}){
 const ref=useRef<HTMLVideoElement>(null)
 const latest=useRef({active,loud}),visible=useRef(false)
 const update=useCallback(()=>{
  const video=ref.current;if(!video)return
  const {active,loud}=latest.current
  if(!active||!visible.current||document.hidden){video.pause();return}
  video.muted=mutedNow(loud)
  if(video.dataset.held||still())return
  void video.play().catch(()=>{if(visible.current&&latest.current.active&&!document.hidden&&!video.muted){video.muted=true;void video.play().catch(()=>{})}})
 },[])
 useEffect(()=>{latest.current={active,loud};update()},[active,loud,update])
 useEffect(()=>{
  const video=ref.current;if(!video)return
  const observer=new IntersectionObserver(([e])=>{visible.current=e.intersectionRatio>=.6;if(!visible.current)delete video.dataset.held;update()},{threshold:[0,.6,1]})
  observer.observe(video);document.addEventListener('visibilitychange',update)
  return ()=>{observer.disconnect();document.removeEventListener('visibilitychange',update);video.pause()}
 },[src,update])
 return <MediaController gesturesDisabled onClickCapture={event=>{/* A custom element hands over the browser's own event, not React's. */const path=(event.nativeEvent||event as unknown as Event).composedPath(),video=ref.current;if(video&&path.some(node=>node instanceof Element&&node.localName==='media-play-button')){if(video.paused)delete video.dataset.held;else video.dataset.held='1'}}}><video onLoadedMetadata={({currentTarget:v})=>v.toggleAttribute('data-wide',v.videoWidth>v.videoHeight*1.2)} ref={ref} slot="media" src={src} playsInline muted loop preload="metadata"/><MediaSeekBackwardButton className="mp-seek mp-seek-back" seekOffset={10}/>
  <MediaPlayButton className="mp-play"/>
  <MediaSeekForwardButton className="mp-seek mp-seek-forward" seekOffset={10}/><MediaMuteButton className="mp-mute" onClick={()=>requestAnimationFrame(()=>{try{sessionStorage.setItem('wf-promo-sound',ref.current?.muted?'off':'on')}catch{}})}/><MediaControlBar><MediaTimeRange/></MediaControlBar></MediaController>
}
export function PostGallery({files,es,full=false,label,onSlide}:{files:PostMedia[];es:boolean;full?:boolean;label?:string;onSlide?:(slide:number)=>void}){
 const [ref,api]=useEmblaCarousel({loop:false}),[slide,setSlide]=useState(0)
 useEffect(()=>{if(!api)return;const sync=()=>{const next=api.selectedScrollSnap();setSlide(next);onSlide?.(next)};sync();api.on('select',sync).on('reInit',sync);return()=>{api.off('select',sync).off('reInit',sync)}},[api,onSlide])
 if(!files.length)return null
 return <div className="mp-gallery"><div ref={ref} className="mp-window"><div className="mp-track">{files.map((f,i)=>{const video=f.type.startsWith('video/');return <div key={i+f.url} className="mp-slide" data-active={i===slide||undefined} style={video?undefined:{'--mp-shot':`url(${JSON.stringify(f.url)})`} as CSSProperties}>{video?<Clip src={f.coverTime?f.url+'#t='+f.coverTime:f.url} active={i===slide} loud={full}/>:<img onLoad={({currentTarget:i})=>i.toggleAttribute('data-wide',i.naturalWidth>i.naturalHeight*1.2)} src={f.url} alt={label||(es?'Imagen de la promoción':'Promotion image')} loading="lazy"/>}</div>})}</div></div>{files.length>1&&<div className="mp-carousel-tools"><button type="button" aria-label={es?'Anterior':'Previous'} disabled={!slide} onClick={()=>api?.scrollPrev()}><ChevronLeft/></button><span>{slide+1} / {files.length}</span><button type="button" aria-label={es?'Siguiente':'Next'} disabled={slide===files.length-1} onClick={()=>api?.scrollNext()}><ChevronRight/></button></div>}</div>
}
/** Touch behaviour of the photo or video: one tap opens it full screen, a double tap likes it, and full screen taps pause or resume. */
export function useMediaTaps({full=false,onExpand,onDouble}:{full?:boolean;onExpand?:()=>void;onDouble?:()=>void}){
 const lastTap=useRef<{time:number;x:number;y:number}|null>(null)
 const start=useRef<{x:number;y:number}|null>(null)
 const pendingTap=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 useEffect(()=>()=>clearTimeout(pendingTap.current),[])
 function single(visual:HTMLElement){
  const video=visual.querySelector<HTMLVideoElement>('.mp-slide[data-active] video')
  if(full){
   if(!video)return
   if(video.paused){delete video.dataset.held;void video.play().catch(()=>{})}else{video.dataset.held='1';video.pause()}
   return
  }
  // Safari only allows sound from the tap itself, so it is switched on here and not after React renders.
  if(video&&!video.paused)video.muted=mutedNow(true)
  onExpand?.()
 }
 return {
  onPointerDown:(e:PointerEvent<HTMLElement>)=>{start.current=e.isPrimary&&e.button===0?{x:e.clientX,y:e.clientY}:null},
  onPointerCancel:()=>{start.current=null;lastTap.current=null},
  onClickCapture:(event:MouseEvent<HTMLElement>)=>{
   const origin=start.current,visual=event.currentTarget
   start.current=null
   if(!origin||Math.hypot(event.clientX-origin.x,event.clientY-origin.y)>10)return
   const path=event.nativeEvent.composedPath()
   if(path.some(node=>node instanceof Element&&node.matches('button,a,input,media-control-bar,media-time-range,media-mute-button,media-play-button,media-seek-forward-button,media-seek-backward-button')))return
   if(!onExpand&&!onDouble&&!full)return
   event.stopPropagation()
   if(!onDouble){single(visual);return}
   const now=performance.now(),previous=lastTap.current
   clearTimeout(pendingTap.current)
   if(previous&&now-previous.time<320&&Math.hypot(event.clientX-previous.x,event.clientY-previous.y)<20){lastTap.current=null;onDouble()}
   else{lastTap.current={time:now,x:event.clientX,y:event.clientY};pendingTap.current=setTimeout(()=>single(visual),320)}
  }
 }
}
export function PromotionPost({post,es,saved,liked,following,onFollow,onLike,onSave,onExpand,reading=false,onCaption,full=false,preview=false}:{post:PromotionPostData;full?:boolean;es:boolean;following?:boolean;onFollow?:()=>void;saved?:boolean;liked?:boolean;onExpand?:()=>void;reading?:boolean;onCaption?:()=>void;onLike?:()=>void;onSave?:()=>void;preview?:boolean}){
 const [notice,setNotice]=useState('')
 const captionButton=useRef<HTMLButtonElement>(null)
 const closeButton=useRef<HTMLButtonElement>(null)
 const dragY=useRef<number|null>(null)
 useEffect(()=>{if(reading){closeButton.current?.focus({preventScroll:true});return ()=>captionButton.current?.focus({preventScroll:true})}},[reading])
 const burst=useRef<HTMLSpanElement>(null)
 const requestedLike=useRef(0)
 function like(){
  requestedLike.current=liked?0:Date.now()
  onLike?.()
 }
 useEffect(()=>{
  if(liked&&Date.now()-requestedLike.current<5000&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   burst.current?.animate([{opacity:1,transform:'scale(.35)'},{opacity:0,transform:'scale(1.25)'}],{duration:380,easing:'ease-out'})
  }
  requestedLike.current=0
 },[liked])
 const taps=useMediaTaps({full,onExpand,onDouble:onLike?()=>{if(!liked)like()}:undefined})
 const share=async()=>{const url=new URL('/',location.origin);url.searchParams.set('promo',post.id);url.hash='promociones'
  if(await shareMarketplaceLink(url,post.title,es,setNotice))adEvent(post.adId,'shares')
 }
 const brand=post.slug&&!preview?<a href={businessLink('/negocios/'+encodeURIComponent(post.slug),undefined,post.id)}>{post.brand}</a>:post.brand
 return <article ref={watchAd(post.adId)} className="mp-post" data-reading={reading||undefined} id={preview?undefined:'post-'+post.id}><header><div><strong>{brand}</strong>{!!post.municipalities?.length&&<div className="mp-town"><MapPin size={14} aria-hidden="true"/>{es?'Ubicado en ':'Located in '}{post.municipalities.join(' · ')}</div>}{!!post.serviceMunicipalities?.length&&<div className="mp-town">{serviceCoverageLabel(post,es,true)}</div>}</div>{onFollow&&<button type="button" className="mp-author-follow" onClick={onFollow} aria-pressed={!!following}>{following?(es?'Siguiendo':'Following'):(es?'Seguir':'Follow')}</button>}{post.sponsored&&<small>{es?'Patrocinado':'Sponsored'}</small>}</header><div className="mp-visual" {...taps}><PostGallery files={post.media} es={es} full={full}/>{onExpand&&post.media.length>0&&<button type="button" className="mp-expand" aria-label={es?'Ampliar publicación':'Expand post'} onClick={onExpand}/>}</div>{!preview&&<div className="mp-actions"><button type="button" aria-label={es?'Me gusta':'Like'} aria-pressed={!!liked} onClick={like}><span className="wf-heart-burst" aria-hidden="true" ref={burst}/><MarketplaceIconDisc><Heart fill={liked?'currentColor':'none'}/></MarketplaceIconDisc><small>{es?'Me gusta':'Like'}</small></button> {onFollow&&<button className="mp-action-follow" type="button" aria-label={following?(es?'Dejar de seguir':'Unfollow'):(es?'Seguir negocio':'Follow business')} aria-pressed={!!following} onClick={onFollow}><MarketplaceIconDisc>{following?<UserRoundCheck/>:<UserRoundPlus/>}</MarketplaceIconDisc><small>{following?(es?'Siguiendo':'Following'):(es?'Seguir':'Follow')}</small></button>}<button type="button" aria-label={es?'Compartir':'Share'} onClick={()=>void share()}><MarketplaceIconDisc><Share2/></MarketplaceIconDisc><small>{es?'Compartir':'Share'}</small></button><button type="button" aria-label={es?'Guardar':'Save'} aria-pressed={!!saved} onClick={onSave}><MarketplaceIconDisc><Bookmark fill={saved?'currentColor':'none'}/></MarketplaceIconDisc><small>{saved?(es?'Guardado':'Saved'):(es?'Guardar':'Save')}</small></button></div>}<div className="mp-copy">{reading&&<><button className="mp-sheet-close" ref={closeButton} type="button" aria-label={es?'Cerrar descripción':'Close description'} onClick={onCaption} onPointerDown={e=>{dragY.current=e.clientY;e.currentTarget.setPointerCapture(e.pointerId)}} onPointerUp={e=>{if(dragY.current!==null&&e.clientY-dragY.current>32){e.preventDefault();onCaption?.()}dragY.current=null}}><span/></button><div className="mp-sheet-brand"><strong>{brand}</strong>{onFollow&&<button onClick={onFollow}>{following?(es?'Siguiendo':'Following'):(es?'Seguir':'Follow')}</button>}</div></>}<h3>{post.title}</h3>{onCaption&&post.body&&!reading?<div className="mp-snippet"><span>{post.body}</span><button type="button" ref={captionButton} onClick={onCaption} aria-expanded={false}>{es?'Más':'More'}</button></div>:<p>{post.body}</p>}{post.ends&&<small>{es?'Hasta el ':'Until '}{new Date(post.ends).toLocaleDateString(es?'es-PR':'en-US',{timeZone:'America/Puerto_Rico'})}</small>}</div><footer>{post.href&&(preview?<span>{post.cta}</span>:<a onClick={()=>adEvent(post.adId,'clicks')} href={businessLink(post.href,undefined,post.id)} rel="noopener noreferrer sponsored"><MarketplaceActionLabel text={post.cta||(es?'Ver oferta':'View offer')}/></a>)}</footer>{notice&&<p role="status">{notice}</p>}</article>
}

