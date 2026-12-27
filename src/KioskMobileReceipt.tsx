import {startVisiblePolling} from './visible-polling'
import './kiosk.css'
import {useEffect,useState} from 'react'
import BuyerReceipt from './BuyerReceipt'
import type {ReceiptRecord} from './ReceiptPaper'
import {ThemeToggle} from './theme'
export default function KioskMobileReceipt({lang,setLang}:{lang:'es'|'en';setLang:(lang:'es'|'en')=>void}){
 const es=lang==='es',[access]=useState(()=>new URLSearchParams(location.hash.slice(1))),[receipt,setReceipt]=useState<ReceiptRecord|null>(null),[timeZone,setTimeZone]=useState<string|undefined>(),[status,setStatus]=useState('pending'),[error,setError]=useState(''),[open,setOpen]=useState(true),[retry,setRetry]=useState(0)
 useEffect(()=>{document.title=es?'Tu pago y recibo · WebFactory PR':'Your payment and receipt · WebFactory PR'},[es])
 useEffect(()=>{
  let active=true
  const token=access.get('receipt'),slug=access.get('slug')
  setError('');setStatus('pending');setReceipt(null)
  if(!/^[A-Za-z0-9_-]{32}$/.test(token||'')||!/^[-a-z0-9]{1,64}$/.test(slug||'')){
   setError(es?'Enlace de recibo inválido o incompleto.':'Invalid or incomplete receipt link.')
   return
  }
  const checkAgain=es?'No pudimos verificar el pago. Intenta consultar de nuevo.':'Could not verify payment. Check again.'
  const polling=startVisiblePolling(async signal=>{
   let message=checkAgain
   try{
    const response=await fetch('/.netlify/functions/public-buyer-receipt',{
     method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,slug}),
     cache:'no-store',credentials:'omit',signal
    })
    if(response.status===404)message=es?'El enlace venció o no está disponible.':'The link expired or is unavailable.'
    if(!response.ok)throw Error(message)
    const data=await response.json()
    if(!active||signal.aborted||data.status==='pending')return
    if(data.status==='ready'&&data.receipt){
     setReceipt(data.receipt);setTimeZone(data.timeZone);setOpen(true)
    }else if(data.status!=='failed')throw Error(checkAgain)
    setStatus(data.status)
    polling.stop()
   }catch{
    if(!active)return
    if(navigator.onLine===false)return
    setError(message)
    polling.stop()
   }
  },5000,{timeoutMs:15000})
  return()=>{active=false;polling.stop()}
 },[access,es,retry])
 return <main className="wf-kiosk kiosk-mobile-receipt"><header className="kiosk-header"><h1>{es?'Tu pago y recibo':'Your payment and receipt'}</h1><nav aria-label={es?'Idioma y apariencia':'Language and appearance'}><button onClick={()=>setLang('es')} aria-pressed={es}>ES</button><button onClick={()=>setLang('en')} aria-pressed={!es}>EN</button><ThemeToggle/></nav></header><section className="kiosk-result" aria-live="polite">{error?<><p role="alert">{error}</p><button onClick={()=>setRetry(x=>x+1)}>{es?'Volver a consultar':'Check again'}</button></>:status==='ready'?<><h2>{es?'Recibo disponible':'Receipt available'}</h2><p>{es?'El servidor verificó el estado de esta compra. Puedes consultar e imprimir tu recibo.':'The server verified this purchase’s status. View and print your receipt.'}</p><button onClick={()=>setOpen(true)}>{es?'Ver recibo':'View receipt'}</button></>:status==='failed'?<><h2>{es?'Pago no completado':'Payment not completed'}</h2><p>{es?'Consulta al personal antes de iniciar otra compra.':'Ask staff before starting another purchase.'}</p></>:<><h2>{es?'Esperando confirmación del pago':'Waiting for payment confirmation'}</h2><p>{access.has('cancelled')?(es?'Saliste del checkout. La orden no se marcó como pagada. Escanea el QR del kiosco para volver al mismo pago o pide ayuda al personal.':'You left checkout. The order was not marked paid. Scan the kiosk QR to return to the same payment or ask staff for help.'):(es?'Cerrar esta página no confirma ni cancela el pago. El servidor comprueba el resultado; no pagues dos veces.':'Closing this page does not confirm or cancel payment. The server checks the result; do not pay twice.')}</p></>}</section>{receipt&&open&&<BuyerReceipt receipt={receipt} lang={lang} timeZone={timeZone} onClose={()=>setOpen(false)}/>}</main>
}
