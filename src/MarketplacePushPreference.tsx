import {useEffect,useState} from 'react'
import {marketplaceRequest} from './marketplace-api'

function applicationKey(value:string){
 const binary=atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'='))
 return Uint8Array.from(binary,c=>c.charCodeAt(0))
}

export default function MarketplacePushPreference({lang,siteId}:{lang:'es'|'en';siteId?:string}){
 const es=lang==='es',[key,setKey]=useState<string|null>(null),[sub,setSub]=useState<PushSubscription|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const supported=typeof window!=='undefined'&&'PushManager' in window&&'serviceWorker' in navigator&&'Notification' in window
 const query=siteId?'push?'+new URLSearchParams({scope:'owner',siteId}):'push'
 useEffect(()=>{
  if(!supported)return
  const c=new AbortController()
  void marketplaceRequest(query,undefined,c.signal).then(async data=>{
   if(c.signal.aborted)return
   setKey(data.publicKey||null)
   const registration=await navigator.serviceWorker.getRegistration()
   const existing=await registration?.pushManager.getSubscription()
   if(!existing||c.signal.aborted)return
   const status=await marketplaceRequest('push',{...(siteId?{scope:'owner',siteId}:{}),action:'status',subscription:existing.toJSON()},c.signal)
   if(!c.signal.aborted)setSub(status.subscribed?existing:null)
  }).catch(()=>{})
  return ()=>c.abort()
 },[query,supported])
 if(!supported||!key&&!sub)return null
 async function update(enable:boolean){
  if(busy)return
  setMessage('');setBusy(true)
  let newlyCreated:PushSubscription|null=null
  try{
   const args=siteId?{scope:'owner',siteId}:{}
   if(enable){
    if(!key||await Notification.requestPermission()!=='granted')throw Error('Not allowed')
    const current=await navigator.serviceWorker.getRegistration()
    if(!current?.active)throw Error('Retry when the app is ready')
    const serverKey=applicationKey(key)
    let existing=await current.pushManager.getSubscription()
    const existingKey=existing?.options.applicationServerKey
    if(existing&&(!existingKey||String(new Uint8Array(existingKey))!==String(serverKey))){await existing.unsubscribe();existing=null}
    const subscription=existing||(newlyCreated=await current.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:serverKey}))
    await marketplaceRequest('push',{...args,action:'subscribe',subscription:subscription.toJSON(),lang})
    setSub(subscription);setMessage(es?'Avisos activados en este dispositivo.':'Alerts are on for this device.')
   }else if(sub){
    await marketplaceRequest('push',{...args,action:'unsubscribe',subscription:sub.toJSON()})
    await sub.unsubscribe()
    setSub(null);setMessage(es?'Avisos desactivados en este dispositivo.':'Alerts are off for this device.')
   }
  }catch{
   await newlyCreated?.unsubscribe().catch(()=>{})
   setMessage(es?'No se pudo cambiar el aviso. Verifica el permiso del navegador.':'Could not change alerts. Check your browser permission.')
  }finally{setBusy(false)}
 }
 return <div>
  <button type="button" disabled={busy||!key&&!sub} onClick={()=>void update(!sub)}>{sub?(es?'Desactivar avisos en este dispositivo':'Turn off alerts on this device'):(es?'Activar avisos de mensajes':'Turn on message alerts')}</button>
  {message&&<p role="status">{message}</p>}
 </div>
}
