import {tableName} from '../shared/tables.mjs'
import {useEffect,useState} from 'react'
import {Check,ExternalLink} from 'lucide-react'
import {ClientBusiness,ClientMissing,ClientScreen} from './ClientScreen'
import {neutralLook,useBusinessLook,type PublicBusinessDesign} from './business-look'
import {startVisiblePolling} from './visible-polling'
import {orderProgress,type OrderState,type OrderStep} from '../shared/order-progress.mjs'

type Lang='es'|'en'
type Order={tableNumber?:number;fulfillment?:{method:string;status:string;locationName?:string;address?:string;trackingUrl?:string};kind:string;items:Array<{name:string;quantity:number}>;status:string;paymentStatus:string;kitchenStatus:string;queueNumber:string;turnNumber:number;locationName:string;updatedAt:string;paidAt:string}
const stepNames:Record<OrderStep,[string,string]>={received:['Recibido','Received'],preparing:['Preparando','Preparing'],ready:['Listo','Ready'],shipped:['Enviado','Shipped'],out_for_delivery:['En ruta','On its way'],completed:['Entregado','Delivered']}
const headlines:Record<OrderState,[string,string]>={
 received:['Recibimos tu pedido','We received your order'],preparing:['Estamos preparando tu pedido','We are preparing your order'],ready:['Tu pedido está listo','Your order is ready'],
 shipped:['Tu pedido fue enviado','Your order was shipped'],out_for_delivery:['Tu pedido va en camino','Your order is on its way'],completed:['Pedido entregado','Order delivered'],
 due:['Falta pagar tu pedido','Your order is not paid yet'],confirming:['Estamos confirmando tu pago','We are confirming your payment'],paid:['Pago confirmado','Payment confirmed'],
 cancelled:['Este pedido se canceló','This order was cancelled'],refunded:['El negocio devolvió tu pago','The business refunded your payment'],
}
export default function OrderTrackingPage({token,lang,setLang}:{token:string;lang:Lang;setLang:(lang:Lang)=>void}){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b
 const [business,setBusiness]=useState<{name:string;logo:string;design?:PublicBusinessDesign}|null>(null),[order,setOrder]=useState<Order|null>(null)
 const [trouble,setTrouble]=useState<''|'missing'|'offline'>(''),[copied,setCopied]=useState<''|'done'|'failed'>(''),[again,setAgain]=useState(0)
 useEffect(()=>{
  let active=true,needsBrand=true
  setTrouble('')
  const polling=startVisiblePolling(async signal=>{
   try{
    const response=await fetch(`/.netlify/functions/public-order-tracking?token=${encodeURIComponent(token)}${needsBrand?'&brand=1':''}`,{cache:'no-store',signal})
    if(response.status===404){if(active){setTrouble('missing');polling.stop()}return}
    const body=await response.json()
    if(!response.ok||!body.order)throw new Error()
    if(!active)return
    if(needsBrand){setBusiness(body.business||null);needsBrand=false}
    setOrder(body.order);setTrouble('')
   }catch{if(active&&!signal.aborted)setTrouble('offline')}
  },5000,{timeoutMs:15000})
  return()=>{active=false;polling.stop()}
 },[token,again])
 const look=useBusinessLook(order?business?.design||null:undefined)
 const progress=order&&orderProgress(order),state=progress?.state,title=state?headlines[state][es?0:1]:t('Tu pedido','Your order')
 useEffect(()=>{document.title=title+(business?' · '+business.name:' · WebFactory PR')},[title,business])
 const copy=async()=>{try{await navigator.clipboard.writeText(location.href);setCopied('done')}catch{setCopied('failed')}}
 const share=async()=>{if(!navigator.share)return copy();try{await navigator.share({title:t('Seguimiento de pedido','Order tracking'),url:location.href})}catch{/* Closing the share sheet is not an error. */}}
 if(trouble==='missing'||trouble==='offline'&&!order)return <ClientScreen lang={lang} setLang={setLang} logo>
  {trouble==='missing'?<ClientMissing title={t('No encontramos este pedido','We could not find this order')} text={t('Revisa que el enlace esté completo o pídeselo otra vez al negocio.','Check that the link is complete, or ask the business for it again.')}><a className="mac-orange" href="/cuenta#pedidos">{t('Ver mis pedidos','See my orders')}</a><a className="mac-blue" href="/">{t('Ir al inicio','Go to the start')}</a></ClientMissing>
  :<ClientMissing title={t('No pudimos cargar tu pedido','We could not load your order')} text={t('Revisa tu conexión. Tu pedido sigue igual.','Check your connection. Your order has not changed.')}><button type="button" className="mac-orange" onClick={()=>setAgain(n=>n+1)}>{t('Reintentar','Retry')}</button></ClientMissing>}
 </ClientScreen>
 const table=tableName(order?.tableNumber,lang)
 const f=order?.fulfillment,turn=order&&order.turnNumber>0?t(`Turno #${order.turnNumber}`,`Turn #${order.turnNumber}`):''
 const pickup=[f?.locationName||order?.locationName,f?.address].filter(Boolean).join(' · ')
 const details:Record<OrderState,string>={
  received:t('El negocio ya lo tiene.','The business has it.'),preparing:t('Esta página cambia cuando el negocio avance.','This page changes when the business moves forward.'),
  ready:(table?t('Te lo llevamos a tu mesa.','We are bringing it to your table.'):t('Ya puedes pasar a recogerlo.','You can pick it up now.'))+(turn?` ${turn}.`:''),shipped:f?.trackingUrl?t('Sigue el paquete con su rastreo.','Follow the package with its tracking.'):t('El negocio ya entregó el paquete al correo.','The business handed the package to the carrier.'),
  out_for_delivery:t('El negocio ya salió a entregarlo.','The business is on its way to you.'),completed:t('¡Gracias por tu compra!','Thank you for your purchase!'),
  due:table?t('Paga en el local para que empiecen a prepararlo.','Pay at the location so they can start preparing it.'):t('Pagas en el local.','You pay at the location.'),confirming:t('Esto suele tardar unos segundos.','This usually takes a few seconds.'),paid:t('El negocio recibió tu pago.','The business received your payment.'),
  cancelled:t('Si tienes dudas, habla con el negocio.','If you have questions, contact the business.'),refunded:t('Tu banco puede tardar unos días en mostrarlo.','Your bank may take a few days to show it.'),
 }
 const last=progress?progress.steps.length-1:0
 return <ClientScreen lang={lang} setLang={setLang} look={look||neutralLook}>
  {!look||!order||!progress||!state?<div role="status" className="mac-loading"><h1 className="mk-sr-only">{title}</h1><span className="mk-sr-only">{t('Cargando…','Loading…')}</span><i aria-hidden="true"/><i aria-hidden="true"/></div>:<>
   <section className="mac-card client-card">
    {business&&<ClientBusiness name={business.name} logo={business.logo} detail={turn||undefined}/>}
    <div className="track-state" role="status"><div key={state}><h1>{title}</h1><p>{details[state]}</p></div></div>
    {progress.steps.length>0&&<ol className="track-steps" style={{'--track-count':progress.steps.length,'--track-done':progress.step/last} as React.CSSProperties}>{progress.steps.map((step,i)=><li key={step} data-step={i<progress.step||i===last&&i===progress.step?'done':i===progress.step?'now':undefined} aria-current={i===progress.step?'step':undefined}><span aria-hidden="true"><Check size={20}/></span>{stepNames[step][es?0:1]}</li>)}</ol>}
    {state==='shipped'&&f?.trackingUrl&&<a className="mac-orange" href={f.trackingUrl} target="_blank" rel="noopener noreferrer">{t('Consultar rastreo','Track shipment')}<ExternalLink size={18} aria-hidden="true"/></a>}
    <p className="track-live" data-offline={trouble==='offline'||undefined}>{trouble==='offline'?t('Sin conexión. Reintentando…','No connection. Retrying…'):t('Actualizado','Updated')+' '+new Date(order.updatedAt).toLocaleString(es?'es-PR':'en-US',{dateStyle:'medium',timeStyle:'short'})}</p>
   </section>
   <section className="mac-card client-card">
    <dl className="client-rows">
     {table&&<div><dt>{t('Te lo llevan a','Brought to')}</dt><dd>{table}</dd></div>}
     {(!f||f.method==='pickup')&&pickup&&<div><dt>{table?t('Local','Location'):t('Recoger en','Pick up at')}</dt><dd>{pickup}</dd></div>}
     {f&&f.method!=='pickup'&&<div><dt>{t('Entrega','Delivery')}</dt><dd>{f.method==='shipping'?t('Por correo','By mail'):t('Directa del negocio','Direct from the business')}</dd></div>}
     {order.items.map((item,i)=><div key={`${item.name}-${i}`}><dt>{item.name}</dt><dd>× {item.quantity}</dd></div>)}
    </dl>
    <div className="mac-two"><button type="button" className="mac-blue" onClick={share}>{t('Compartir','Share')}</button><button type="button" className="client-quiet" onClick={copy}>{t('Copiar enlace','Copy link')}</button></div>
    {copied&&<p role="status">{copied==='done'?t('Enlace copiado','Link copied'):t('No se pudo copiar el enlace.','Could not copy the link.')}</p>}
   </section></>}
 </ClientScreen>
}
