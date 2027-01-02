import {serviceCoverageLabel} from '../shared/service-mode.mjs'
import {BusinessToggle} from './BusinessActions'
import {businessShareUrl,shareMarketplaceLink} from './marketplace-share'
import MarketplaceIconDisc from './MarketplaceIconDisc'
import MarketplaceBusinessName from './MarketplaceBusinessName'
import MarketplaceSkeleton from './MarketplaceSkeleton'
import {businessLink,profileViews} from './consumer-navigation'
import {useEffect,useState} from 'react'
import {startFeedAt} from './promotion-order'
import {MapPin,ChevronRight,Store,ChevronDown,ArrowUpRight,Share2} from 'lucide-react'
import {businessName,catalogItemUrl,type ConsumerProfile,type DirectoryBusiness} from './marketplace-api'
import './consumer-social.css'

function currentView(){
  const params=new URLSearchParams(window.location.search)
  return profileViews.find(view=>'#'+view===window.location.hash.split('/')[0])||(params.has('marketplaceAd')?'publicidad':['q','municipio','categoria','item','date','min','max'].some(key=>params.has(key))?'explorar':window.location.search?'inicio':'mi-perfil')
}
export function useConsumerView(){
  const [view,setView]=useState(currentView)
  useEffect(()=>{
    const change=()=>setView(currentView())
    window.addEventListener('hashchange',change);window.addEventListener('popstate',change)
    return ()=>{window.removeEventListener('hashchange',change);window.removeEventListener('popstate',change)}
  },[])
  return view
}
type Props={lang:'es'|'en';profile:ConsumerProfile}
export function ConsumerFeed({all=false,showPrice=false,searching,lang,profile,directory,busy,loading,onFollow,onSave,selected}:Props&{
  all?:boolean;showPrice?:boolean;selected?:string;searching:boolean;directory:DirectoryBusiness[];busy:boolean;loading:boolean;onFollow:(slug:string,saved:boolean)=>void;onSave:(slug:string,saved:boolean)=>void
}){
  const es=lang==='es'
  const rank=(b:DirectoryBusiness)=>profile.following.includes(b.slug)?2:b.municipalities.includes(profile.municipality)?1:0
  const ranked=searching?directory:[...directory].sort((a,b)=>rank(b)-rank(a))
  const entries=startFeedAt(all||searching?ranked:ranked.slice(0,6),selected,b=>b.slug)
  return <section><div className="cs-heading"><h2>{searching?(es?'Negocios encontrados':'Business results'):(es?'Negocios para ti':'Businesses for you')}</h2>{!all&&!searching&&<a href="/#descubrir">{es?'Explorar todo':'Explore all'} <ArrowUpRight size={16} aria-hidden="true"/></a>}</div>
    {loading&&<MarketplaceSkeleton label={es?'Cargando negocios…':'Loading businesses…'} rail="directory"/>}
    {!loading&&!entries.length&&<p>{searching?(es?'Ningún negocio coincide con tu búsqueda.':'No businesses match your search.'):es?'Todavía no hay negocios para mostrar.':'There are no businesses to show yet.'}</p>}
    <div className="cs-feed">{entries.map(b=><BusinessFeedPost key={b.slug} business={b} showPrice={showPrice} lang={lang} profile={profile} busy={busy} onFollow={onFollow} onSave={onSave}/>)}</div></section>
}

export function BusinessFeedPost({business:b,items=b.services,showPrice=false,lang,profile,busy,onFollow,onSave}:{
 business:DirectoryBusiness;items?:DirectoryBusiness["services"];showPrice?:boolean;lang:'es'|'en';profile?:ConsumerProfile;busy?:boolean;
 onFollow?:(slug:string,saved:boolean)=>void;onSave?:(slug:string,saved:boolean)=>void
}){
 const es=lang==='es'
 const [showCaption,setShowCaption]=useState(false)
 const [shareNotice,setShareNotice]=useState('')
 const shareBusiness=()=>shareMarketplaceLink(businessShareUrl(b.slug),businessName(b,lang),es,setShareNotice)
 const name=businessName(b,lang),following=profile?.following.includes(b.slug),saved=profile?.favorites.includes(b.slug)
 const item=items.find(i=>i.imageUrl)||items[0]
 const photo=item?.imageUrl||b.heroUrl||b.logoUrl
 const url=item?catalogItemUrl(b.slug,item.id):'/negocios/'+encodeURIComponent(b.slug)
 const [failedLogo,setFailedLogo]=useState('')
 const description=(es?b.descriptionEs:b.descriptionEn)||b.description
 return <article className="cs-card">
   <header>
    <a className="mk-profile-link" href={businessLink('/negocios/'+encodeURIComponent(b.slug))}>
     {b.logoUrl&&failedLogo!==b.logoUrl
      ?<img src={b.logoUrl} loading="lazy" alt="" onError={()=>setFailedLogo(b.logoUrl)}/>
      :<Store aria-hidden="true"/>}
     <span><strong><MarketplaceBusinessName name={name}/></strong><small>{es?'Ver perfil del negocio':'View business profile'}</small></span>
     <MarketplaceIconDisc><ChevronRight/></MarketplaceIconDisc>
    </a>
   </header>
   <div className="cs-offer">
   <a href={businessLink(url)} className="cs-feature">{photo&&<img src={photo} alt="" loading="lazy"/>}<span>{item?((es?item.nameEs:item.nameEn)||item.name):(es?'Ver negocio':'View business')}{showPrice&&typeof item?.price==='number'&&' · '+(item.priceFrom?(es?'Desde ':'From '):'')+new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(item.price)}<ArrowUpRight size={18}/></span></a>
   <footer className="mp-actions">
    <BusinessToggle action="follow" slug={b.slug} active={!!following} busy={busy} change={onFollow} es={es}/>
    <button type="button" onClick={()=>void shareBusiness()}><MarketplaceIconDisc><Share2/></MarketplaceIconDisc><small>{es?'Compartir':'Share'}</small></button>
    <BusinessToggle action="favorite" slug={b.slug} active={!!saved} busy={busy} change={onSave} es={es}/>
   </footer>
   <p className="cs-place"><MapPin aria-hidden="true" size={16}/>{[b.categoryLabel,b.municipalities.length?(es?'Ubicado en ':'Located in ')+b.municipalities.join(', '):'',serviceCoverageLabel(b,es,true)].filter(Boolean).join(' · ')}</p>
   {description&&<>
    <p className="cs-business-caption" data-expanded={showCaption||undefined}>{description}</p>
    <button className="cs-caption-toggle" type="button" aria-expanded={showCaption} onClick={()=>setShowCaption(v=>!v)}>
     {showCaption?(es?'Menos':'Less'):(es?'Más':'More')}<ChevronDown aria-hidden="true" size={18}/>
    </button>
   </>}
   {shareNotice&&<p role="status">{shareNotice}</p>}
  </div>
 </article>
}

