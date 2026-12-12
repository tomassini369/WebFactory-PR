import {useEffect,useState} from 'react'
import {ChevronLeft} from 'lucide-react'
import {consumerSection} from './consumer-navigation'
import {observePortalUser} from './portal-auth'
import './consumer-return.css'

export function useConsumerReturn(lang:'es'|'en',listing=false,enabled=true){
 const page=enabled&&typeof window!=='undefined'?new URL(window.location.href):null
 const section=page?consumerSection(page):null
 const visible=Boolean(page&&(listing||section||page.searchParams.get('desde')==='marketplace'))
 const [signedIn,setSignedIn]=useState<boolean|null>(null)
 useEffect(()=>{
   if(visible)return observePortalUser({onUser:user=>setSignedIn(Boolean(user)),onError:()=>setSignedIn(false)})
 },[visible])
 if(!visible||signedIn===null)return null
 return <a className="wf-consumer-return" href={signedIn?'/cuenta#'+(section||'inicio'):'/'}>
   <ChevronLeft size={22} aria-hidden="true"/>{signedIn?(lang==='es'?'Mi perfil':'My profile'):'Marketplace'}
 </a>
}
