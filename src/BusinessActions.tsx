import {useEffect,useRef,useState} from 'react'
import {Bookmark,Check,ChevronRight,Store,UserRoundPlus} from 'lucide-react'
import {businessLink} from './consumer-navigation'
import MarketplaceIconDisc from './MarketplaceIconDisc'
import MarketplaceBusinessName from './MarketplaceBusinessName'
import {businessName,marketplaceRequest,type ConsumerProfile,type DirectoryBusiness} from './marketplace-api'

type Change=(slug:string,saved:boolean)=>void
type Action='follow'|'favorite'

// One read per session and page, independent of the number of posts.
export function useBusinessActions(userId:string|null|undefined,es:boolean){
 const [snapshot,setSnapshot]=useState<{owner:string;profile?:ConsumerProfile}>()
 const [saving,setSaving]=useState(false)
 const [failed,setFailed]=useState(false)
 const request=useRef<AbortController|null>(null)
 const current=userId&&snapshot?.owner===userId?snapshot:undefined
 const profile=current?.profile
 const ready=profile&&!profile.restricted&&!profile.needsAcceptance
 useEffect(()=>{
  setSnapshot(undefined)
  setSaving(false)
  setFailed(false)
  if(!userId)return
  const read=async()=>{
   if(request.current)return
   const controller=new AbortController()
   request.current=controller
   try{
    const result=await marketplaceRequest('profile',undefined,controller.signal)
    if(!controller.signal.aborted)setSnapshot({owner:userId,profile:result.profile})
   }catch{
    if(!controller.signal.aborted)setSnapshot({owner:userId})
   }finally{if(request.current===controller)request.current=null}
  }
  const restore=(event:PageTransitionEvent)=>{if(event.persisted)void read()}
  const visible=()=>{if(document.visibilityState==='visible')void read()}
  void read()
  window.addEventListener('pageshow',restore)
  document.addEventListener('visibilitychange',visible)
  return ()=>{
   request.current?.abort()
   request.current=null
   window.removeEventListener('pageshow',restore)
   document.removeEventListener('visibilitychange',visible)
  }
 },[userId])
 const change=(action:Action):Change=>async(slug,saved)=>{
  if(!userId||!ready||!profile||saving)return
  request.current?.abort()
  const controller=new AbortController()
  request.current=controller
  setSaving(true)
  setFailed(false)
  try{
   const result=await marketplaceRequest('profile',{action,slug,saved,revision:profile.revision},controller.signal)
   if(!controller.signal.aborted)setSnapshot({owner:userId,profile:result.profile})
  }catch(error){
   if(controller.signal.aborted)return
   setFailed(true)
   if((error as {status?:number}).status===409){
    try{
     const result=await marketplaceRequest('profile',undefined,controller.signal)
     if(!controller.signal.aborted)setSnapshot({owner:userId,profile:result.profile})
    }catch{ /* Preserve confirmed selections until refresh. */ }
   }
  }finally{
   if(request.current===controller){request.current=null;setSaving(false)}
  }
 }
 return {
  onProfile:(next:ConsumerProfile)=>{if(userId)setSnapshot({owner:userId,profile:next})},
  controls:{profile:ready?profile:undefined,busy:saving||userId===undefined||Boolean(userId&&!current),
   onFollow:ready?change('follow'):undefined,onSave:ready?change('favorite'):undefined},
  notice:failed?(es?'No se pudo guardar el cambio. Inténtalo de nuevo.':'Could not save this change. Try again.'):''
 }
}

export function BusinessToggle({action,slug,active,busy,change,es}:{
 action:Action;slug:string;active:boolean;busy?:boolean;change?:Change;es:boolean
}){
 const follow=action==='follow'
 const label=follow?(active?(es?'Siguiendo':'Following'):(es?'Seguir':'Follow'))
  :(active?(es?'Guardado':'Saved'):(es?'Guardar':'Save'))
 const icon=follow?(active?<Check/>:<UserRoundPlus/>):<Bookmark fill={active?'currentColor':'none'}/>
 return <button type="button" data-action={action} disabled={busy} aria-pressed={active}
  onClick={()=>change?change(slug,!active):location.assign('/cuenta?accion='+(follow?'seguir':'guardar')+'&negocio='+encodeURIComponent(slug))}>
  <MarketplaceIconDisc>{icon}</MarketplaceIconDisc><small>{label}</small>
 </button>
}

export function BusinessRow({business,slug,lang,profile,busy,onFollow,onSave,action}:{
 business?:DirectoryBusiness;slug:string;lang:'es'|'en';profile:ConsumerProfile;busy:boolean;onFollow:Change;onSave:Change;action?:Action
}){
 const es=lang==='es'
 return <article className="mk-collection-row">
  <a className="mk-profile-link" href={businessLink('/negocios/'+encodeURIComponent(slug))}>
   {business?.logoUrl?<img src={business.logoUrl} alt="" loading="lazy"/>:<Store aria-hidden="true"/>}
   <span><strong><MarketplaceBusinessName name={business?businessName(business,lang):slug}/></strong>
    <small>{[business?.municipalities.join(', '),es?'Ver perfil del negocio':'View business profile'].filter(Boolean).join(' · ')}</small>
   </span><MarketplaceIconDisc><ChevronRight/></MarketplaceIconDisc>
  </a>
  <div className="mk-business-tools">
   {action!=='favorite'&&<BusinessToggle action="follow" slug={slug} es={es} busy={busy} active={profile.following.includes(slug)} change={onFollow}/>}
   {action!=='follow'&&<BusinessToggle action="favorite" slug={slug} es={es} busy={busy} active={profile.favorites.includes(slug)} change={onSave}/>}
  </div>
 </article>
}

