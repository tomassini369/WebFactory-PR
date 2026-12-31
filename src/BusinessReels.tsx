import {useState,type ReactNode} from 'react'
import {ArrowLeft,ChevronRight,MapPin,Share2,Store} from 'lucide-react'
import {openStatus} from '../shared/open-hours.mjs'
import {serviceCoverageLabel} from '../shared/service-mode.mjs'
import {BusinessToggle} from './BusinessActions'
import MarketplaceIconDisc from './MarketplaceIconDisc'
import {PostGallery,useMediaTaps} from './PromotionPost'
import {businessLink} from './consumer-navigation'
import {businessName,catalogItemUrl,type ConsumerProfile,type DirectoryBusiness} from './marketplace-api'
import {businessShareUrl,shareMarketplaceLink} from './marketplace-share'
import {usePostReader} from './use-post-reader'

type Item=DirectoryBusiness['services'][number]
type Controls={profile?:ConsumerProfile;busy?:boolean;onFollow?:(slug:string,saved:boolean)=>void;onSave?:(slug:string,saved:boolean)=>void}
const PHOTOS=8
/** Each photo keeps the service or product it belongs to, so the text and the button follow the picture on screen. */
function slidesOf(b:DirectoryBusiness,items:Item[]):Array<{url:string;item?:Item}>{
 const own=items.filter(i=>i.imageUrl).slice(0,PHOTOS).map(item=>({url:item.imageUrl,item}))
 if(own.length)return own
 return [...new Set([b.heroUrl,...(b.galleryUrls||[]),b.logoUrl].filter(Boolean))].slice(0,PHOTOS).map(url=>({url,item:items[0]}))
}
function Reel({business:b,items,es,full,onExpand,extra,profile,busy,onFollow,onSave}:Controls&{business:DirectoryBusiness;items:Item[];es:boolean;full:boolean;onExpand:()=>void;extra?:ReactNode}){
 const [slide,setSlide]=useState(0),[more,setMore]=useState(false),[notice,setNotice]=useState('')
 const taps=useMediaTaps({full,onExpand})
 const lang=es?'es':'en',name=businessName(b,lang),slides=slidesOf(b,items)
 const item=(slides[slide]||slides[0])?.item||items[0]
 const title=item?(es?item.nameEs:item.nameEn)||item.name:b.categoryLabel||name
 const price=typeof item?.price==='number'?(item.priceFrom?(es?'Desde ':'From '):'')+new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD',minimumFractionDigits:Number.isInteger(item.price)?0:2}).format(item.price):''
 const status=b.locations?.length===1?openStatus(b.locations[0].hours,es):''
 const place=[b.municipalities.join(', '),serviceCoverageLabel(b,es,true)].filter(Boolean).join(' · ')
 const description=(es?b.descriptionEs:b.descriptionEn)||b.description
 const cta=!item?(es?'Ver negocio':'View business'):item.type==='product'?(es?'Ver producto':'View product'):(es?'Ver servicio':'View service')
 return <article className="mp-post mk-reel" id={'post-'+b.slug}>
  <header><a className="mk-reel-brand" href={businessLink('/negocios/'+encodeURIComponent(b.slug))} aria-label={(es?'Ver perfil del negocio: ':'View business profile: ')+name}><Store size={18} aria-hidden="true"/><strong>{name}</strong><ChevronRight size={18} aria-hidden="true"/></a></header>
  <div className="mp-visual" {...taps}>{slides.length?<PostGallery files={slides.map(s=>({url:s.url,type:'image'}))} es={es} full={full} label={name} onSlide={setSlide}/>:<div className="mk-reel-blank"><Store aria-hidden="true"/></div>}
   {!full&&slides.length>0&&<button type="button" className="mp-expand" aria-label={(es?'Ver en pantalla completa: ':'View full screen: ')+name} onClick={onExpand}/>}</div>
  <div className="mp-actions">
   <BusinessToggle action="follow" slug={b.slug} active={!!profile?.following.includes(b.slug)} busy={busy} change={onFollow} es={es}/>
   <BusinessToggle action="favorite" slug={b.slug} active={!!profile?.favorites.includes(b.slug)} busy={busy} change={onSave} es={es}/>
   <button type="button" data-action="share" onClick={()=>void shareMarketplaceLink(businessShareUrl(b.slug),name,es,setNotice)}><MarketplaceIconDisc><Share2/></MarketplaceIconDisc><small>{es?'Compartir':'Share'}</small></button>
  </div>
  <div className="mp-copy"><h3>{title}</h3>{price&&<strong className="mk-reel-price">{price}</strong>}
   {status&&<small>{status}</small>}
   {place&&<small className="mp-town"><MapPin size={14} aria-hidden="true"/>{place}</small>}
   {description&&<p className="mk-reel-about" data-open={more||undefined}><span>{description}</span><button type="button" aria-expanded={more} onClick={()=>setMore(v=>!v)}>{more?(es?'Menos':'Less'):(es?'Más':'More')}</button></p>}
   {extra}</div>
  <footer><a href={businessLink(item?catalogItemUrl(b.slug,item.id):'/negocios/'+encodeURIComponent(b.slug))}>{cta}</a></footer>
  {notice&&<p role="status">{notice}</p>}
 </article>
}
export default function BusinessReels({entries,itemsOf,extraOf,es,controls}:{entries:DirectoryBusiness[];itemsOf:(b:DirectoryBusiness)=>Item[];extraOf:(b:DirectoryBusiness)=>ReactNode;es:boolean;controls:Controls}){
 const {viewer,expanded,expand,collapse}=usePostReader({inline:true})
 return <div className="mk-directory-feed"><dialog open ref={viewer} tabIndex={-1} className="mp-reader" aria-label={es?'Negocios':'Businesses'} onCancel={e=>{if(expanded){e.preventDefault();collapse()}}}>
  {expanded&&<button className="mp-return" type="button" onClick={collapse} aria-label={es?'Volver al feed':'Back to feed'}><ArrowLeft aria-hidden="true"/></button>}
  {entries.map(b=><Reel key={b.slug} {...controls} business={b} items={itemsOf(b)} es={es} full={expanded} onExpand={()=>expand(b.slug)} extra={extraOf(b)}/>)}
 </dialog></div>
}
