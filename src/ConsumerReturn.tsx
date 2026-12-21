import {useEffect,useState} from 'react'
import {ChevronLeft} from 'lucide-react'
import {consumerSection} from './consumer-navigation'
import {observePortalUser,type User} from './portal-auth'
import './consumer-return.css'

export function useConsumerReturn(lang:'es'|'en',listing=false,enabled=true){
 return useConsumerNavigation(lang,listing,enabled).returnLink
}

// Public business pages have no MfaGate. Share the return link's session read.
export function useConsumerNavigation(lang:'es'|'en',listing=false,enabled=true){
 const page=enabled&&typeof window!=='undefined'?new URL(window.location.href):null
 const section=page?consumerSection(page):null
 const visible=Boolean(page&&(listing||section||page.searchParams.get('desde')==='marketplace'))
 const [user,setUser]=useState<User|null>()
 useEffect(()=>{
   if(!visible)return
   return observePortalUser({
     onUser:next=>setUser(next?.mfa?.required&&!next.mfa.verified?null:next),
     onError:()=>setUser(null)
   })
 },[visible])
 const signedIn=Boolean(user)
 const returnLink=!visible||user===undefined?null:<a className="wf-consumer-return" href={signedIn?'/cuenta#'+(section||'inicio'):'/'}>
   <ChevronLeft size={22} aria-hidden="true"/>{signedIn?(lang==='es'?'Mi perfil':'My profile'):'Marketplace'}
 </a>
 return {user,returnLink}
}
