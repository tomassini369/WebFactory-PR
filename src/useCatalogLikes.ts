import {getUser} from './portal-auth'
import {requestJson} from '../shared/http-client.mjs'
import {useEffect,useRef,useState} from 'react'
import {marketplaceRequest,type ConsumerProfile} from './marketplace-api'

export function useCatalogLikes(storefront:{siteId:string;slug:string}|undefined,es:boolean){
 const [demo,setDemo]=useState<string[]>([])
 const [profile,setProfile]=useState<ConsumerProfile|null>(null)
 const [message,setMessage]=useState('')
 const [busy,setBusy]=useState(false)
 const saving=useRef(false)
 const request=useRef<AbortController|null>(null)
 const siteId=storefront?.siteId
 useEffect(()=>{
  if(!siteId)return
  const refresh=()=>{
   if(document.hidden||saving.current)return
   request.current?.abort()
   const controller=new AbortController()
   request.current=controller
   // Passive storefront reads must never renew a session or write during receipt display.
   void requestJson('/.netlify/functions/portal-session',{method:'GET',credentials:'same-origin',cache:'no-store',signal:controller.signal},{requireOk:true})
    .then(session=>session.user&&!controller.signal.aborted?marketplaceRequest('profile',undefined,controller.signal):null).then(r=>{
    if(!controller.signal.aborted)setProfile(r?.profile||null)
   }).catch(()=>{if(!controller.signal.aborted)setProfile(null)})
  }
  refresh()
  document.addEventListener('visibilitychange',refresh)
  const restore=(e:PageTransitionEvent)=>{if(e.persisted)refresh()}
  window.addEventListener('pageshow',restore)
  return ()=>{request.current?.abort();document.removeEventListener('visibilitychange',refresh);window.removeEventListener('pageshow',restore)}
 },[siteId])
 const favorites=storefront?(profile?.likedItems||[]).filter(i=>i.siteId===siteId).map(i=>i.itemId):demo
 async function toggleFavorite(itemId:string){
  if(!storefront){setDemo(ids=>ids.includes(itemId)?ids.filter(id=>id!==itemId):[...ids,itemId]);return}
  if(saving.current)return
  saving.current=true
  request.current?.abort()
  setBusy(true)
  setMessage('')
  const login=()=>location.assign('/cuenta#me-gusta')
  try{
   if(!profile&&!(await getUser())){login();return}
   const current:ConsumerProfile=profile||(await marketplaceRequest('profile')).profile
   if(!current||current.needsAcceptance||current.restricted){login();return}
   setProfile(current)
   const saved=!current.likedItems?.some(i=>i.siteId===siteId&&i.itemId===itemId)
   if(saved&&(current.likedItems?.length||0)>=100){
    setMessage(es?'Ya tienes 100 artículos en Me gusta. Quita uno para añadir otro.':'Remove one of your 100 liked items to add another.')
    return
   }
   const result=await marketplaceRequest('profile',{action:'like_item',...storefront,itemId,saved,revision:current.revision})
   setProfile(result.profile)
  }catch(error){
   const status=(error as {status?:number}).status
   if(status===401||status===403){login();return}
   if(status===409)setProfile(null)
   setMessage(es?'No se pudo actualizar Me gusta. Vuelve a intentarlo.':'Could not update likes. Try again.')
  }finally{saving.current=false;setBusy(false)}
 }
 return {favorites,toggleFavorite,busy,message}
}
