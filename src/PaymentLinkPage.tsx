import {startVisiblePolling} from './visible-polling'
import {lazy,Suspense,useEffect,useRef,useState,type FormEvent} from 'react'
import {Check,CircleHelp} from 'lucide-react'
import {ClientBusiness,ClientMissing,ClientScreen} from './ClientScreen'
import {neutralLook,useBusinessLook,type PublicBusinessDesign} from './business-look'
import type {ReceiptRecord} from './ReceiptPaper'
import {quoteTotals} from '../shared/quotes.mjs'
import QuoteView,{type PublicQuote} from './QuoteView'
import {requestJson,HttpError} from '../shared/http-client.mjs'

const BuyerReceipt=lazy(()=>import('./BuyerReceipt'))
type PaymentLinkData={paymentMethods:{stripe:boolean;ath_movil:boolean};locale:'es'|'en';business:{name:string;logo:string;design?:PublicBusinessDesign};link:{title:string;description:string;amount:number;currency:string;allowQuantity:boolean;tax?:{rate:number;included:boolean}};quote?:PublicQuote}
type Verification='none'|'checking'|'pending'|'slow'|'paid'|'failed'|'refunded'|'partial'|'unverified'
const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
const attemptKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
export default function PaymentLinkPage({slug,token}:{slug:string;token:string}){
 const [data,setData]=useState<PaymentLinkData|null>(null),[lang,setLang]=useState<'es'|'en'>(()=>document.documentElement.lang==='es'?'es':'en'),[name,setName]=useState(''),[email,setEmail]=useState(''),[phone,setPhone]=useState(''),[quantity,setQuantity]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState(''),[checkoutAttemptId,setCheckoutAttemptId]=useState(''),[paymentProvider,setPaymentProvider]=useState<'stripe'|'ath_movil'>('stripe'),[reload,setReload]=useState(0),[retryReceipt,setRetryReceipt]=useState(0),[uncertain,setUncertain]=useState(false)
 const [receiptToken]=useState(()=>new URLSearchParams(location.search).get('receipt')||'')
 const [returned]=useState(()=>Boolean(receiptToken||new URLSearchParams(location.search).has('checkout')))
 const [verification,setVerification]=useState<Verification>(returned?'checking':'none')
 const es=lang==='es',chosen=useRef(false)
 const [missing,setMissing]=useState(false),[receipt,setReceipt]=useState<ReceiptRecord|null>(null),[timeZone,setTimeZone]=useState<string|undefined>(),[showReceipt,setShowReceipt]=useState(false)
 const amount=typeof receipt?.total==='number'?' '+money(receipt.total):''
 useEffect(()=>{if(!uncertain)setCheckoutAttemptId('')},[name,email,phone,quantity,paymentProvider])
 useEffect(()=>{
  const controller=new AbortController();setData(null);setError('');setMissing(false)
  void requestJson(`/.netlify/functions/public-payment-link?slug=${encodeURIComponent(slug)}&token=${encodeURIComponent(token)}`,{signal:controller.signal},{requireOk:true}).then(body=>{
   if(!body.business||typeof body.business.name!=='string'||!body.link||typeof body.link.title!=='string'||!Number.isSafeInteger(body.link.amount)||body.link.amount<=0||!body.paymentMethods||typeof body.paymentMethods.stripe!=='boolean'||typeof body.paymentMethods.ath_movil!=='boolean')throw Error('No se pudo validar el enlace de pago. / The payment link could not be validated.')
   if(body.quote&&(!Array.isArray(body.quote.lines)||typeof body.quote.state!=='string'))throw Error('No se pudo validar la cotización. / The quote could not be validated.')
   if(controller.signal.aborted)return
   setData(body);setPaymentProvider(body.paymentMethods.stripe?'stripe':'ath_movil');if(!chosen.current)setLang(body.locale==='es'?'es':'en')
  }).catch(e=>{if(controller.signal.aborted)return;if(e instanceof HttpError&&e.status===404)setMissing(true);else setError(e instanceof Error?e.message:'Payment link unavailable.')})
  return()=>controller.abort()
 },[slug,token,reload])
 useEffect(()=>{
  if(!returned)return
  const url=new URL(location.href);url.searchParams.delete('receipt');url.searchParams.delete('session_id');history.replaceState(history.state,'',url.pathname+url.search+url.hash)
  if(!/^[A-Za-z0-9_-]{32}$/.test(receiptToken)){setVerification('unverified');return}
  let attempts=0,active=true
  setVerification('checking')
  const polling=startVisiblePolling(async signal=>{
   try{
    const result=await requestJson('/.netlify/functions/public-buyer-receipt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:receiptToken,slug}),signal},{requireOk:true})
    if(!active||signal.aborted)return
    if(result.status==='pending'){
     setVerification('pending')
     if(++attempts>=15){setVerification('slow');polling.stop()}
     return
    }
    if(result.status==='ready'&&result.receipt){
     const state=result.receipt.paymentStatus
     setReceipt(result.receipt);setTimeZone(result.timeZone)
     setVerification(state==='refunded'?'refunded':state==='partially_refunded'?'partial':['paid','paid_in_person'].includes(state)?'paid':'unverified')
    }else setVerification(result.status==='failed'?'failed':'unverified')
    polling.stop()
   }catch{
    if(!active||navigator.onLine===false)return
    setVerification('unverified')
    polling.stop()
   }
  },2000,{timeoutMs:15000})
  return()=>{active=false;polling.stop()}
 },[slug,receiptToken,returned,retryReceipt])
 const submit=async(event:FormEvent)=>{
  event.preventDefault();if(busy)return;setBusy(true);setError('')
  const id=checkoutAttemptId||attemptKey();setCheckoutAttemptId(id)
  try{
   const body=await requestJson('/.netlify/functions/create-payment-link-checkout',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':id},body:JSON.stringify({slug,token,quantity,paymentProvider,lang,checkoutAttemptId:id,customer:{name,email,phone}})},{requireOk:true})
   if(typeof body.checkoutUrl!=='string'||!body.checkoutUrl)throw Error(es?'No se pudo confirmar el checkout. Consulta al negocio antes de repetir el pago.':'Checkout could not be confirmed. Contact the business before repeating payment.')
   location.assign(body.checkoutUrl)
  }catch(e){if(e instanceof HttpError&&(e.status===0||e.status>=500))setUncertain(true);setError(e instanceof Error?e.message:'Checkout unavailable.');setBusy(false)}
 }
 const t=(a:string,b:string)=>es?a:b,shopName=data?.business.name||''
 const [heading,explain]:[string,string]=verification==='paid'?[t('Pago recibido','Payment received'),shopName?t(`Pagaste${amount} a ${shopName}.`,`You paid${amount} to ${shopName}.`):t('El negocio recibió tu pago.','The business received your payment.')]
  :verification==='refunded'?[t('Pago reembolsado','Payment refunded'),t('El negocio devolvió este pago.','The business refunded this payment.')]
  :verification==='partial'?[t('Pago con reembolso parcial','Payment partially refunded'),t('El negocio devolvió una parte de este pago.','The business refunded part of this payment.')]
  :verification==='failed'?[t('Pago no confirmado','Payment not confirmed'),t('No vemos un cobro. Habla con el negocio antes de volver a pagar.','We do not see a charge. Contact the business before paying again.')]
  :verification==='slow'?[t('Tu pago sigue en proceso','Your payment is still processing'),t('No pagues otra vez. Verifica de nuevo en un momento o habla con el negocio.','Do not pay again. Check again in a moment or contact the business.')]
  :verification==='unverified'?[t('No pudimos confirmar tu pago','We could not confirm your payment'),t('No pagues otra vez. Revisa si te llegó el recibo o habla con el negocio.','Do not pay again. Check whether you got the receipt or contact the business.')]
  :[t('Estamos confirmando tu pago','We are confirming your payment'),t('No pagues otra vez. Esto suele tardar unos segundos.','Do not pay again. This usually takes a few seconds.')]
 const title=returned?heading:data?.link.title||t('Pagar','Pay')
 useEffect(()=>{document.title=title+(shopName?' · '+shopName:' · WebFactory PR')},[title,shopName])
 const look=useBusinessLook(data?data.business.design||null:undefined)
 const waiting=['checking','pending'].includes(verification),settled=['paid','refunded','partial'].includes(verification)
 // What the checkout charges, sales tax included, for the chosen quantity.
 const due=quoteTotals(data?[{name:'',quantity,unitAmount:data.link.amount,taxable:Boolean(data.link.tax?.rate),taxRateOverride:data.link.tax?.rate}]:[],{pricesIncludeTax:data?.link.tax?.included})
 const shop='/sites/'+encodeURIComponent(slug),methods=data?[...(data.paymentMethods.stripe?[['stripe',t('Tarjeta','Card')]]:[]),...(data.paymentMethods.ath_movil?[['ath_movil','ATH Móvil']]:[])] as Array<['stripe'|'ath_movil',string]>:[]
 const field=(label:string,value:string,change:(value:string)=>void,rest:React.InputHTMLAttributes<HTMLInputElement>)=><label>{label}<input disabled={busy||uncertain} value={value} onChange={event=>change(event.target.value)} {...rest}/></label>
 const choose=(next:'es'|'en')=>{chosen.current=true;setLang(next)}
 if(missing&&!returned)return <ClientScreen lang={lang} setLang={choose} logo><ClientMissing title={t('Este enlace de pago no está disponible','This payment link is not available')} text={t('No se hizo ningún cobro. Pídele al negocio un enlace nuevo.','Nothing was charged. Ask the business for a new link.')}><a className="mac-orange" href={shop}>{t('Ver el negocio','See the business')}</a><a className="mac-blue" href="/">{t('Ir al inicio','Go to the start')}</a></ClientMissing></ClientScreen>
 return <ClientScreen lang={lang} setLang={choose} locked={busy||uncertain} look={look||neutralLook}>
  <section className="mac-card client-card">
  {data&&<ClientBusiness name={data.business.name} logo={data.business.logo} detail={returned?data.link.title:undefined}/>}
  {returned?<>
   <div className="link-result" role="status"><span aria-hidden="true" data-state={waiting?'wait':settled?undefined:'ask'}>{waiting?null:settled?<Check size={38}/>:<CircleHelp size={38}/>}</span><h1>{heading}</h1><p>{explain}</p></div>
   <div className="client-actions">{verification==='paid'&&receipt?.receiptId&&<button type="button" className="mac-orange" onClick={()=>setShowReceipt(true)}>{t('Ver recibo','See receipt')}</button>}
    {receiptToken&&!settled&&<button type="button" className="mac-orange" disabled={verification==='checking'} onClick={()=>setRetryReceipt(value=>value+1)}>{t('Verificar de nuevo','Check again')}</button>}
    <a className="mac-blue" href={shop}>{t('Volver al negocio','Back to the business')}</a></div></>
  :!data||!look?error?null:<div role="status" className="mac-loading"><span className="mk-sr-only">{t('Cargando pago…','Loading payment…')}</span><i aria-hidden="true"/><i aria-hidden="true"/></div>
  :data.quote?<QuoteView quote={data.quote} title={data.link.title} business={data.business.name} methods={methods} slug={slug} token={token} lang={lang} onBusy={setBusy} onChange={quote=>setData({...data,quote})}/>
  :<>
   <div><h1>{data.link.title}</h1>{data.link.description&&<p>{data.link.description}</p>}</div>
   {due.tax>0&&<dl className="client-rows"><div><dt>Subtotal</dt><dd>{money(due.subtotal)}</dd></div><div><dt>{t('IVU','Sales tax (IVU)')}</dt><dd>{money(due.tax)}</dd></div></dl>}
   <div className="link-total"><span>{t('Total a pagar','Total to pay')}</span><b>{money(due.total)}</b></div>
   <form className="link-form" onSubmit={event=>void submit(event)}>
    {methods.length>1&&<fieldset className="link-methods" disabled={busy||uncertain}><legend>{t('Cómo quieres pagar','How you want to pay')}</legend>{methods.map(([id,label])=><label key={id}><input type="radio" name="method" value={id} checked={paymentProvider===id} onChange={()=>setPaymentProvider(id)}/>{label}</label>)}</fieldset>}
    {field(t('Nombre','Name'),name,setName,{name:'name',autoComplete:'name',maxLength:180,required:true})}
    {field(t('Correo electrónico','Email'),email,setEmail,{name:'email',type:'email',autoComplete:'email',maxLength:320,required:true})}
    {field(t('Teléfono (opcional)','Phone (optional)'),phone,setPhone,{name:'phone',type:'tel',autoComplete:'tel',maxLength:80})}
    {data.link.allowQuantity&&field(t('Cantidad','Quantity'),String(quantity),value=>setQuantity(Math.max(1,Math.min(20,Math.floor(Number(value)||1)))),{name:'quantity',type:'number',min:1,max:20})}
    <button className="mac-orange" disabled={busy||!methods.length}>{busy?t('Abriendo el pago…','Opening the payment…'):uncertain?t('Consultar el mismo intento','Check the same attempt'):`${t('Pagar','Pay')} ${money(due.total)}`}</button>
   </form>
   {uncertain&&<p className="link-error" role="alert">{t('No sabemos si este intento terminó. No cambies de método ni pagues otra vez; si no se recupera aquí, habla con el negocio.','We do not know whether this attempt finished. Do not switch methods or pay again; if it does not recover here, contact the business.')}{' '}<a href={shop}>{t('Volver al negocio','Back to the business')}</a></p>}
   <p className="link-note">{methods.length?t(`El pago se procesa en la cuenta de ${paymentProvider==='ath_movil'?'ATH Business':'Stripe'} de ${data.business.name}.`,`The payment is processed in ${data.business.name}’s ${paymentProvider==='ath_movil'?'ATH Business':'Stripe'} account.`):t('Este negocio todavía no tiene un método de pago conectado.','This business has not connected a payment method yet.')}</p>
  </>}
  {error&&!returned&&<><p className="link-error" role="alert">{error}</p>{!data&&<button type="button" className="mac-orange" onClick={()=>setReload(value=>value+1)}>{t('Reintentar','Retry')}</button>}</>}
  </section>
  {showReceipt&&receipt&&<Suspense fallback={null}><BuyerReceipt receipt={receipt} lang={lang} timeZone={timeZone} colors={look&&{primary:look.primary,secondary:look.accent}} onClose={()=>setShowReceipt(false)}/></Suspense>}
 </ClientScreen>
}
