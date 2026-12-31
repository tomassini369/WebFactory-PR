import {useEffect,useState} from 'react'
import {marketplaceRequest} from './marketplace-api'

function applicationKey(value:string){
 const binary=atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'='))
 return Uint8Array.from(binary,c=>c.charCodeAt(0))
}

/** `explain` says why the button is missing, for screens that are only about alerts. */
export default function MarketplacePushPreference({lang,siteId,explain=false}:{lang:'es'|'en';siteId?:string;explain?:boolean}){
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
 if(!supported||!key&&!sub)return explain?<p>{supported?(es?'Los avisos no están disponibles ahora.':'Alerts are not available right now.'):(es?'Este navegador no puede mostrar avisos. En iPhone, añade WebFactory a tu pantalla de inicio y ábrelo desde ahí.':'This browser cannot show alerts. On iPhone, add WebFactory to your home screen and open it from there.')}</p>:null
 async function update(enable:boolean){
  if(busy)return
  setMessage('');setBusy(true)
  let failure=es?'No se pudo guardar la preferencia. Inténtalo de nuevo.':'Could not save your preference. Please try again.'
  let newlyCreated:PushSubscription|null=null
  try{
   const args=siteId?{scope:'owner',siteId}:{}
   if(enable){
    if(!key)return
    const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission()
    if(permission!=='granted'){
     setMessage(permission==='denied'
      ?(es?'Las notificaciones están bloqueadas. Permítelas en los ajustes de este sitio.':'Notifications are blocked. Allow them in the site settings.')
      :(es?'Para activar los avisos, selecciona Permitir cuando el navegador lo solicite.':'Choose Allow when the browser asks to enable alerts.'))
     return
    }
    failure=es?'El servicio de notificaciones aún no está listo. Recarga la página e inténtalo de nuevo.':'The notification service is not ready. Reload the page and try again.'
    const current=await navigator.serviceWorker.getRegistration()
    if(!current?.active)throw Error('Retry when the app is ready')
    failure=es?'El navegador no pudo registrar este dispositivo para notificaciones.':'The browser could not register this device for notifications.'
    const serverKey=applicationKey(key)
    let existing=await current.pushManager.getSubscription()
    const existingKey=existing?.options.applicationServerKey
    if(existing&&(!existingKey||String(new Uint8Array(existingKey))!==String(serverKey))){await existing.unsubscribe();existing=null}
    const subscription=existing||(newlyCreated=await current.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:serverKey}))
    failure=es?'No se pudo guardar la suscripción. Inténtalo de nuevo.':'Could not save the subscription. Please try again.'
    await marketplaceRequest('push',{...args,action:'subscribe',subscription:subscription.toJSON(),lang})
    setSub(subscription);setMessage(es?'Avisos activados en este dispositivo.':'Alerts are on for this device.')
   }else if(sub){
    await marketplaceRequest('push',{...args,action:'unsubscribe',subscription:sub.toJSON()})
    await sub.unsubscribe()
    setSub(null);setMessage(es?'Avisos desactivados en este dispositivo.':'Alerts are off for this device.')
   }
  }catch{
   await newlyCreated?.unsubscribe().catch(()=>{})
   setMessage(failure)
  }finally{setBusy(false)}
 }
 return <div>
  <button type="button" disabled={busy||!key&&!sub} onClick={()=>void update(!sub)}>{sub?(es?'Desactivar avisos en este dispositivo':'Turn off alerts on this device'):(es?'Activar avisos de mensajes':'Turn on message alerts')}</button>
  {message&&<p role="status">{message}</p>}
 </div>
}
