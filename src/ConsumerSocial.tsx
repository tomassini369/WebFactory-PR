import {businessLink,profileViews} from './consumer-navigation'
import {useEffect,useState} from 'react'
import {MessageCircle,Star,Heart,Bookmark,Grid3X3,MapPin,Megaphone,Pencil,Store,UserRoundPlus,Check,ArrowUpRight,Share2} from 'lucide-react'
import {marketplaceRequest,businessName,catalogItemUrl,type ConsumerProfile,type DirectoryBusiness} from './marketplace-api'
import './consumer-social.css'

function currentView(){
  return profileViews.find(view=>'#'+view===window.location.hash)||(new URLSearchParams(window.location.search).has('marketplaceAd')?'publicidad':'inicio')
}
export function useConsumerView(){
  const [view,setView]=useState(currentView)
  useEffect(()=>{
    const change=()=>setView(currentView())
    window.addEventListener('hashchange',change)
    return ()=>window.removeEventListener('hashchange',change)
  },[])
  return view
}
type Props={lang:'es'|'en';profile:ConsumerProfile}
export function ConsumerIdentity({lang,profile,view}:{view:ReturnType<typeof currentView>}&Props){
  const es=lang==='es'
  const [unread,setUnread]=useState(0)
  useEffect(()=>{let active=true;const controller=new AbortController();const load=async()=>{if(document.visibilityState!=='visible')return;try{const r=await marketplaceRequest('messages?scope=inbox',undefined,controller.signal);if(active)setUnread((r.conversations||[]).reduce((n:number,t:{unread?:number})=>n+(t.unread||0),0))}catch{}};void load();window.addEventListener('wf-consumer-chat-read',load);const timer=setInterval(()=>void load(),60000);return()=>{window.removeEventListener('wf-consumer-chat-read',load);active=false;controller.abort();clearInterval(timer)}},[view])
  const name=profile.name.trim()||(es?'Mi perfil':'My profile')
  const initials=name.split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase()
  const links=[
    {key:'inicio',label:es?'Para ti':'For you',Icon:Grid3X3},
    {key:'favoritos',label:es?'Guardados':'Saved',Icon:Bookmark,count:profile.favorites.length+(profile.savedPromotions?.length||0)},
    {key:'me-gusta',label:es?'Me gusta':'Likes',Icon:Heart,count:profile.likedPromotions?.length||0},
    {key:'siguiendo',label:es?'Siguiendo':'Following',Icon:Store,count:profile.following.length},
    {key:'mensajes',label:es?'Mensajes':'Messages',Icon:MessageCircle},
    {key:'resenas',label:es?'Mis reseñas':'My reviews',Icon:Star},
    {key:'publicidad',label:es?'Publicidad':'Advertising',Icon:Megaphone},
  ]
  return <header className="cs-identity">

    <div className="cs-intro"><div className="cs-avatar" aria-hidden="true">{profile.photo?<img src={profile.photo} alt=""/>:initials}</div>
      <div className="cs-summary"><h1>{name}</h1><div className="cs-stats">{links.filter(link=>link.count!==undefined).map(link=><a key={link.key} href={'#'+link.key}><strong>{link.count}</strong>{link.label}</a>)}</div>{profile.municipality&&<p><MapPin size={16}/>{profile.municipality}, PR</p>}</div>
      <a className="cs-edit" href="#perfil" aria-current={view==='perfil'?'page':undefined}><Pencil size={16}/>{es?'Editar perfil':'Edit profile'}</a>
    </div>
    <nav className="cs-nav" aria-label={es?'Secciones del perfil':'Profile sections'}>{links.map(({key,label,Icon})=><a key={key} href={'#'+key} aria-current={view===key?'page':undefined}><Icon size={17}/>{label}{key==='mensajes'&&unread>0&&<strong className="cs-message-count" aria-label={unread+' '+(es?'mensajes no leídos':'unread messages')}>{new Intl.NumberFormat(es?'es-PR':'en-US',{notation:'compact',maximumFractionDigits:1}).format(unread)}</strong>}</a>)}</nav>
  </header>
}
export function ConsumerFeed({searching,lang,profile,directory,busy,loading,onFollow,onSave}:Props&{
  searching:boolean;directory:DirectoryBusiness[];busy:boolean;loading:boolean;onFollow:(slug:string,saved:boolean)=>void;onSave:(slug:string,saved:boolean)=>void
}){
  const es=lang==='es'
  const rank=(b:DirectoryBusiness)=>profile.following.includes(b.slug)?2:b.municipalities.includes(profile.municipality)?1:0
  const entries=searching?directory:[...directory].sort((a,b)=>rank(b)-rank(a)).slice(0,6)
  return <section><div className="cs-heading"><h2>{searching?(es?'Negocios encontrados':'Business results'):(es?'Negocios para ti':'Businesses for you')}</h2>{!searching&&<a href="/#descubrir">{es?'Explorar todo':'Explore all'} ↗</a>}</div>
    {loading&&<p role="status">{es?'Cargando negocios…':'Loading businesses…'}</p>}
    {!loading&&!entries.length&&<p>{searching?(es?'Ningún negocio coincide con tu búsqueda.':'No businesses match your search.'):es?'Todavía no hay negocios para mostrar.':'There are no businesses to show yet.'}</p>}
    <div className="cs-feed">{entries.map(b=><BusinessFeedPost key={b.slug} business={b} lang={lang} profile={profile} busy={busy} onFollow={onFollow} onSave={onSave}/>)}</div></section>
}

export function BusinessFeedPost({business:b,items=b.services,lang,profile,busy,onFollow,onSave}:{
 business:DirectoryBusiness;items?:DirectoryBusiness["services"];lang:'es'|'en';profile?:ConsumerProfile;busy?:boolean;
 onFollow?:(slug:string,saved:boolean)=>void;onSave?:(slug:string,saved:boolean)=>void
}){
 const es=lang==='es'
 const [showCaption,setShowCaption]=useState(false)
 const [shareNotice,setShareNotice]=useState('')
 const shareBusiness=async()=>{const url=new URL('/negocios/'+encodeURIComponent(b.slug),location.origin).href;try{if(navigator.share)await navigator.share({title:businessName(b,lang),url});else{await navigator.clipboard.writeText(url);setShareNotice(es?'Enlace copiado':'Link copied')}}catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setShareNotice(url)}}
 const name=businessName(b,lang),following=profile?.following.includes(b.slug),saved=profile?.favorites.includes(b.slug)
 const item=items.find(i=>i.imageUrl)||items[0]
 const photo=item?.imageUrl||b.heroUrl||b.logoUrl
 const url=item?catalogItemUrl(b.slug,item.id):'/negocios/'+encodeURIComponent(b.slug)
 return <article className="cs-card"><header><a href={businessLink('/negocios/'+encodeURIComponent(b.slug))}><strong>{name}</strong></a></header>
   <a href={businessLink(url)} className="cs-feature">{photo&&<img src={photo} alt="" loading="lazy"/>}<span>{item?((es?item.nameEs:item.nameEn)||item.name):(es?'Ver negocio':'View business')}<ArrowUpRight size={18}/></span></a>
   <footer className="mp-actions"><button disabled={busy} aria-pressed={!!following} onClick={()=>onFollow?onFollow(b.slug,!following):location.assign('/cuenta?accion=seguir&negocio='+encodeURIComponent(b.slug))}>{following?<Check size={17}/>:<UserRoundPlus size={17}/>} <small>{following?(es?'Siguiendo':'Following'):(es?'Seguir':'Follow')}</small></button><button type="button" onClick={()=>void shareBusiness()}><Share2 size={22}/><small>{es?'Compartir':'Share'}</small></button><button disabled={busy} aria-pressed={!!saved} onClick={()=>onSave?onSave(b.slug,!saved):location.assign('/cuenta?accion=guardar&negocio='+encodeURIComponent(b.slug))}><Bookmark size={17} fill={saved?'currentColor':'none'}/><small>{saved?(es?'Guardado':'Saved'):(es?'Guardar':'Save')}</small></button></footer><p className="cs-business-caption" data-expanded={showCaption||undefined}>{[b.categoryLabel,b.municipalities.length?(es?'Ubicado en ':'Located in ')+b.municipalities.join(', '):'',b.serviceMunicipalities?.length?(es?'Atiende en ':'Serves ')+b.serviceMunicipalities.join(', '):'',(es?b.descriptionEs:b.descriptionEn)||b.description].filter(Boolean).join(' · ')}</p><button className="cs-caption-toggle" type="button" aria-expanded={showCaption} onClick={()=>setShowCaption(v=>!v)}>{showCaption?(es?'Menos':'Less'):(es?'Más':'More')}</button>{shareNotice&&<p role="status">{shareNotice}</p>}
 </article>
}
