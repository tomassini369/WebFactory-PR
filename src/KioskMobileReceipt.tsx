import {startVisiblePolling} from './visible-polling'
import {useEffect,useState} from 'react'
import BuyerReceipt from './BuyerReceipt'
import type {ReceiptRecord} from './ReceiptPaper'
import {Check,CircleHelp} from 'lucide-react'
import {ClientBusiness,ClientScreen} from './ClientScreen'
import {neutralLook,useBusinessLook,type PublicBusinessDesign} from './business-look'
const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
type Business={name:string;logo?:string;design?:PublicBusinessDesign}
/** The phone that paid a kiosk or POS QR comes back here. It wears the colours of the business, like the payment link. */
export default function KioskMobileReceipt({lang,setLang}:{lang:'es'|'en';setLang:(lang:'es'|'en')=>void}){
 const es=lang==='es',[access]=useState(()=>new URLSearchParams(location.hash.slice(1))),[receipt,setReceipt]=useState<ReceiptRecord|null>(null),[timeZone,setTimeZone]=useState<string|undefined>(),[status,setStatus]=useState('pending'),[error,setError]=useState(''),[open,setOpen]=useState(true),[retry,setRetry]=useState(0),[business,setBusiness]=useState<Business|null>(null)
 const look=useBusinessLook(business?business.design||null:undefined)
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
    if(!active||signal.aborted)return
    if(data.business?.name)setBusiness(known=>known||data.business)
    if(data.status==='pending')return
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
 const t=(a:string,b:string)=>es?a:b,shop=business?.name||receipt?.businessName||'',state=receipt?.paymentStatus,waiting=!error&&status==='pending'
 const total=typeof receipt?.total==='number'?' '+money(receipt.total):''
 const [heading,explain]:[string,string]=error?[t('No pudimos mostrar tu pago','We could not show your payment'),error]
  :status==='failed'?[t('Pago no completado','Payment not completed'),t('Consulta al personal antes de iniciar otra compra.','Ask staff before starting another purchase.')]
  :waiting?[t('Esperando confirmación del pago','Waiting for payment confirmation'),access.has('cancelled')?t('Saliste del checkout. La orden no se marcó como pagada. Escanea el QR del kiosco para volver al mismo pago o pide ayuda al personal.','You left checkout. The order was not marked paid. Scan the kiosk QR to return to the same payment or ask staff for help.'):t('Cerrar esta página no confirma ni cancela el pago. El servidor comprueba el resultado; no pagues dos veces.','Closing this page does not confirm or cancel payment. The server checks the result; do not pay twice.')]
  :state==='refunded'?[t('Pago reembolsado','Payment refunded'),t('El negocio devolvió este pago.','The business refunded this payment.')]
  :state==='partially_refunded'?[t('Pago con reembolso parcial','Payment partially refunded'),t('El negocio devolvió una parte de este pago.','The business refunded part of this payment.')]
  :[t('Pago recibido','Payment received'),shop?t(`Pagaste${total} a ${shop}.`,`You paid${total} to ${shop}.`):t('El negocio recibió tu pago.','The business received your payment.')]
 return <ClientScreen lang={lang} setLang={setLang} look={look||neutralLook}><section className="mac-card client-card">
  {business&&<ClientBusiness name={business.name} logo={business.logo}/>}
  <div className="link-result" role={error?'alert':'status'}><span aria-hidden="true" data-state={waiting?'wait':error||status==='failed'?'ask':undefined}>{waiting?null:error||status==='failed'?<CircleHelp size={38}/>:<Check size={38}/>}</span><h1>{heading}</h1><p>{explain}</p></div>
  {!error&&status==='ready'&&receipt&&<><dl className="client-rows">{(receipt.items||[]).map((item,i)=><div key={i}><dt>{item.quantity} × {item.name}</dt><dd>{money(item.amount)}</dd></div>)}<div><dt>{t('Total','Total')}</dt><dd>{money(receipt.total)}</dd></div></dl>
   <div className="client-actions"><button type="button" className="mac-orange" onClick={()=>setOpen(true)}>{t('Ver recibo','View receipt')}</button></div></>}
  {error&&<div className="client-actions"><button type="button" className="mac-orange" onClick={()=>setRetry(x=>x+1)}>{t('Volver a consultar','Check again')}</button></div>}
 </section>
 {receipt&&open&&<BuyerReceipt receipt={receipt} lang={lang} timeZone={timeZone} colors={look&&{primary:look.primary,secondary:look.accent}} onClose={()=>setOpen(false)}/>}
 </ClientScreen>
}
