import {BusinessToggle} from './BusinessActions'
import {businessShareUrl,shareMarketplaceLink} from './marketplace-share'
import MarketplaceIconDisc from './MarketplaceIconDisc'
import MarketplaceBusinessName from './MarketplaceBusinessName'
import MarketplaceSkeleton from './MarketplaceSkeleton'
import {businessLink,profileViews} from './consumer-navigation'
import {useEffect,useState} from 'react'
import {startFeedAt} from './promotion-order'
import {MessageCircle,Star,Heart,Bookmark,Grid3X3,MapPin,Megaphone,ChevronRight,Store,ChevronDown,ArrowUpRight,Share2} from 'lucide-react'
import {marketplaceRequest,businessName,catalogItemUrl,type ConsumerProfile,type DirectoryBusiness} from './marketplace-api'
import CalleBoricuaBackdrop from './calle-boricua/CalleBoricuaBackdrop'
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
export function ConsumerIdentity({lang,profile,view}:{view:ReturnType<typeof currentView>}&Props){
  const es=lang==='es'
  const [unread,setUnread]=useState(0)
  useEffect(()=>{let active=true;const controller=new AbortController();const load=async()=>{if(document.visibilityState!=='visible')return;try{const r=await marketplaceRequest('messages?scope=inbox',undefined,controller.signal);if(active)setUnread((r.conversations||[]).reduce((n:number,t:{unread?:number})=>n+(t.unread||0),0))}catch{}};void load();window.addEventListener('wf-consumer-chat-read',load);const timer=setInterval(()=>void load(),60000);return()=>{window.removeEventListener('wf-consumer-chat-read',load);active=false;controller.abort();clearInterval(timer)}},[view])
  useEffect(()=>{
    if(window.location.hash==='#'+view && window.matchMedia('(max-width:849px)').matches){
      window.scrollTo(0,0)
    }
  },[view])
  const name=profile.name.trim()||(es?'Cuenta':'Account')
  const initials=name.split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase()
  const links=[
    {key:'inicio',label:es?'Para ti':'For you',Icon:Grid3X3},
    {key:'favoritos',label:es?'Guardados':'Saved',Icon:Bookmark,count:profile.favorites.length+(profile.savedPromotions?.length||0)},
    {key:'me-gusta',label:es?'Me gusta':'Likes',Icon:Heart,count:(profile.likedPromotions?.length||0)+(profile.likedItems?.length||0)},
    {key:'siguiendo',label:es?'Siguiendo':'Following',Icon:Store,count:profile.following.length},
    {key:'mensajes',label:es?'Mensajes':'Messages',Icon:MessageCircle},
    {key:'resenas',label:es?'Mis reseñas':'My reviews',Icon:Star},
    {key:'publicidad',label:es?'Publicidad':'Advertising',Icon:Megaphone},
  ]
  const inbox=links.find(link=>link.key==='mensajes')!
  const tabs=[links[0],inbox,links[1],{key:'publicidad',label:es?'Publicidad':'Advertising'},{key:'mi-perfil',label:es?'Mi perfil':'My profile'}]
  const unreadBadge=unread>0&&<strong className="cs-message-count" aria-label={unread+' '+(es?'mensajes no leídos':'unread messages')}>{new Intl.NumberFormat(es?'es-PR':'en-US',{notation:'compact',maximumFractionDigits:1}).format(unread)}</strong>
  return <header className="mc-profile" data-overview={view==='mi-perfil'}>
    <div className="mc-cover">{view!=='inicio'&&<CalleBoricuaBackdrop/>}</div>
    <div className="mc-body">
      <div className="mc-profile-summary">
      <div className="mc-avatar" aria-hidden="true">{profile.photo?<img src={profile.photo} alt=""/>:initials}</div>
      <h1>{name}</h1>
      {profile.municipality&&<p className="mc-place"><MapPin size={16}/>{profile.municipality}, PR</p>}
      <div className="mc-stats">{links.filter(link=>link.key==='siguiendo'||link.key==='favoritos').reverse().map(({key,label,Icon,count})=><a key={key} href={'#'+key}><Icon/><span>{label}<strong>{count}</strong></span></a>)}</div>
      <a className="mc-action mc-primary" href="#perfil"><i className="mc-edit-icon" aria-hidden="true"/>{es?'Editar perfil':'Edit profile'}</a>
      <a className="mc-action" href="#mensajes"><MessageCircle size={18}/>{inbox.label}{unreadBadge}</a>
      </div>
      <div className="mc-profile-settings">
      <h2 className="mc-settings-title">{es?'Ajustes del perfil':'Profile settings'}</h2>
      <nav className="mc-menu" aria-label={es?'Actividad del perfil':'Profile activity'}>
        {links.filter(link=>['me-gusta','resenas','publicidad'].includes(link.key)).map(({key,label,Icon,count})=><a key={key} href={'#'+key} aria-current={view===key?'page':undefined}><Icon size={21}/><span>{label}{count!==undefined&&' · '+count}</span><ChevronRight size={17}/></a>)}
      </nav>
      </div>
    </div>
    <nav className="mc-tabs" aria-label={es?'Secciones del perfil':'Profile sections'}>{tabs.map(({key,label})=><a key={key} href={'#'+key} aria-label={label} title={label} aria-current={view===key||(key==='inicio'&&view.startsWith('explorar'))||(key==='mi-perfil'&&view==='perfil')?'page':undefined}>{key==='publicidad'?<Megaphone size={23} aria-hidden="true"/>:<i className="mc-tab-icon" aria-hidden="true"/>}<span className="mc-tab-label">{label}</span>{key==='mensajes'&&unreadBadge}</a>)}</nav>
  </header>
}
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
   <a href={businessLink(url)} className="cs-feature">{photo&&<img src={photo} alt="" loading="lazy"/>}<span>{item?((es?item.nameEs:item.nameEn)||item.name):(es?'Ver negocio':'View business')}{showPrice&&typeof item?.price==='number'&&' · '+new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(item.price)}<ArrowUpRight size={18}/></span></a>
   <footer className="mp-actions">
    <BusinessToggle action="follow" slug={b.slug} active={!!following} busy={busy} change={onFollow} es={es}/>
    <button type="button" onClick={()=>void shareBusiness()}><MarketplaceIconDisc><Share2/></MarketplaceIconDisc><small>{es?'Compartir':'Share'}</small></button>
    <BusinessToggle action="favorite" slug={b.slug} active={!!saved} busy={busy} change={onSave} es={es}/>
   </footer>
   <p className="cs-place"><MapPin aria-hidden="true" size={16}/>{[b.categoryLabel,b.municipalities.length?(es?'Ubicado en ':'Located in ')+b.municipalities.join(', '):'',b.serviceMunicipalities?.length?(es?'Atiende en ':'Serves ')+b.serviceMunicipalities.join(', '):''].filter(Boolean).join(' · ')}</p>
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

