import {lazy,Suspense,useEffect,useRef,useState,type FormEvent} from 'react'
import {Check,ChevronRight,Gift,ReceiptText,ShoppingBag,Star,X} from 'lucide-react'
import type {ReceiptRecord} from './ReceiptPaper'
import {keepSale,payRequest} from './pay-link'
import {startVisiblePolling} from './visible-polling'
import './marketplace.css'
import './consumer-account.css'
import './pay-page.css'
const BuyerReceipt=lazy(()=>import('./BuyerReceipt'))
type Sale={
 status:'open'|'paying'|'paid'|'partial'|'closed';mine:boolean;business:{name:string;nameEs:string;nameEn:string;slug:string;logoUrl:string}
 items:Array<{name:string;quantity:number;unitAmount:number}>;subtotal:number;discount:number;tax:number;taxIncluded:boolean;tip:number;total:number;charge:number
 rest:{method:string;cents:number}|null;points:number;account:{name:string;email:string;phone:boolean}|null;receipt?:ReceiptRecord;timeZone?:string
}
const guestKey='wf-pay-guest'
/** A sale made in person, opened by its buyer on their own phone. */
export default function PayPage({lang,setLang}:{lang:'es'|'en';setLang:(lang:'es'|'en')=>void}){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b,language=useRef(es);language.current=es
 const [token]=useState(()=>location.hash.slice(1)),[returned]=useState(()=>new URLSearchParams(location.search).has('listo'))
 const [sale,setSale]=useState<Sale|null>(null),[error,setError]=useState(''),[lost,setLost]=useState(''),[busy,setBusy]=useState(false),[guest,setGuest]=useState(false),[receipt,setReceipt]=useState(false),[again,setAgain]=useState(0)
 const [who,setWho]=useState(()=>{try{const saved=JSON.parse(sessionStorage.getItem(guestKey)||'null');if(saved?.token===token)return {name:String(saved.name),email:String(saved.email),phone:String(saved.phone||'')}}catch{/* An empty form works. */}return {name:'',email:'',phone:''}})
 const known=useRef(Boolean(who.email)).current
 const message=(reason:unknown,fallback:string)=>{const parts=(reason instanceof Error&&!(reason instanceof TypeError)?reason.message:'').split(' / ');return (language.current?parts[1]||parts[0]:parts[0])||fallback}
 // A second code opened in the same tab only changes the part after #.
 useEffect(()=>{const change=()=>location.reload();window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change)},[])
 useEffect(()=>{
  setLost('')
  const polling=startVisiblePolling(async signal=>{
   try{
    const next:Sale=(await payRequest({action:'view',token},signal)).sale
    if(signal.aborted)return
    setSale(next);setLost('')
    if(['paid','closed'].includes(next.status)&&(next.status==='closed'||next.receipt))polling.stop()
   }catch(reason){
    if(signal.aborted||navigator.onLine===false)return
    const status=(reason as {status?:number}).status
    if(status===404||status===400){setLost(message(reason,''));polling.stop()}
    else setSale(current=>{if(!current)setLost(message(reason,language.current?'No pudimos abrir esta venta.':'We could not open this sale.'));return current})
   }
  },returned?3000:5000,{timeoutMs:15000})
  return()=>polling.stop()
 },[token,returned,again])
 const pay=async(useAccount:boolean)=>{
  if(busy)return
  setBusy(true);setError('')
  try{
   if(!useAccount)try{sessionStorage.setItem(guestKey,JSON.stringify({token,...who}))}catch{/* Coming back would ask again. */}
   const {url}=await payRequest({action:'pay',token,useAccount,...(useAccount?{}:{customer:who})})
   if(new URL(url).origin!=='https://checkout.stripe.com')throw new Error()
   location.assign(url)
  }catch(reason){setError(message(reason,t('No pudimos abrir el pago. Intenta de nuevo.','We could not open the payment. Try again.')));setBusy(false);setAgain(n=>n+1)}
 }
 // Coming back from the card page restores this one exactly as it was left.
 useEffect(()=>{const back=(event:PageTransitionEvent)=>{if(event.persisted)setBusy(false)};window.addEventListener('pageshow',back);return()=>window.removeEventListener('pageshow',back)},[])
 const money=(cents:number)=>new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(cents/100)
 const name=sale?(es?sale.business.nameEs:sale.business.nameEn)||sale.business.name:'',done=sale?.status==='paid'||sale?.status==='partial'
 const title=done?t('Pago completado','Payment complete'):t('Pagar','Pay'),account=sale?.account
 useEffect(()=>{document.title=title+' · WebFactory PR'},[title])
 const waiting=sale?.status==='paying'&&returned,resume=sale?.status==='paying'&&!waiting&&(sale.mine||known),taken=sale?.status==='paying'&&!waiting&&!resume
 const asForm=guest||!account||!account.name||resume&&!sale?.mine
 const field=(key:keyof typeof who,label:string,type:string,autoComplete:string,required=true)=><label>{label}<input type={type} name={key} autoComplete={autoComplete} required={required} maxLength={key==='email'?320:key==='name'?180:80} value={who[key]} disabled={busy} onChange={event=>setWho({...who,[key]:event.target.value})}/></label>
 return <div className="mk-root mk-account-page pay-page">
  <header className="pay-header"><a href={account?'/cuenta#mi-perfil':'/'} aria-label={t('Cerrar','Close')}><X size={24} aria-hidden="true"/></a><h1>{title}</h1><button type="button" lang={es?'en':'es'} aria-label={es?'Switch to English':'Cambiar a español'} onClick={()=>setLang(es?'en':'es')}>{es?'EN':'ES'}</button></header>
  <main className="pay-main">
   {lost?<section className="mac-card mac-note" role="alert"><b>{lost}</b><p>{t('Pide al personal que te muestre el código otra vez.','Ask the staff to show you the code again.')}</p><button type="button" className="mac-blue" onClick={()=>setAgain(n=>n+1)}>{t('Reintentar','Retry')}</button></section>
   :!sale?<div role="status" className="mac-loading"><span className="mk-sr-only">{t('Cargando…','Loading…')}</span><i aria-hidden="true"/><i aria-hidden="true"/></div>
   :done?<>
    <section className="mac-card pay-done" role="status"><span aria-hidden="true"><Check size={46}/></span><strong>{money(sale.charge)}</strong><p>{name}</p>
     {sale.status==='partial'&&sale.rest&&<p className="pay-rest">{t(`Falta pagar ${money(sale.rest.cents)} en caja`,`${money(sale.rest.cents)} left to pay at the counter`)} · {sale.rest.method==='cash'?t('efectivo','cash'):'ATH Móvil'}</p>}</section>
    {sale.status==='paid'&&<section className="mac-card mac-rows pay-rows">
     {sale.receipt&&<button type="button" className="cc-row" aria-haspopup="dialog" onClick={()=>setReceipt(true)}><ReceiptText aria-hidden="true"/><span><b>{t('Recibo','Receipt')}</b><small>{sale.mine?t('Guardado en tu cuenta','Saved in your account'):t('Ver o imprimir','View or print')}</small></span><ChevronRight size={20} aria-hidden="true"/></button>}
     {sale.mine&&sale.points>0&&<a className="cc-row" href="/cuenta#puntos"><Gift aria-hidden="true"/><span><b>{t(`+${sale.points} puntos`,`+${sale.points} points`)}</b><small>{t('Ver mis puntos','View my points')}</small></span><ChevronRight size={20} aria-hidden="true"/></a>}
     {sale.mine&&<a className="cc-row" href="/cuenta#resenas"><Star aria-hidden="true"/><span><b>{t('Dejar una reseña','Leave a review')}</b></span><ChevronRight size={20} aria-hidden="true"/></a>}
    </section>}
    <a className="mac-orange" href={sale.mine?'/cuenta#pedidos':'/'}>{sale.mine?t('Ver mis compras','View my purchases'):t('Ir al Marketplace','Go to the Marketplace')}</a>
   </>:<>
    <section className="mac-card pay-sale" aria-label={t('Tu compra','Your purchase')}><div className="pay-business"><span className="mac-picture">{sale.business.logoUrl?<img src={sale.business.logoUrl} alt=""/>:<ShoppingBag size={26} aria-hidden="true"/>}</span><div><h2>{name}</h2><p>{t('En el local','In store')}</p></div></div>
     <dl>{sale.items.map((line,i)=><div key={i}><dt>{line.quantity>1&&`${line.quantity} × `}{line.name}</dt><dd>{money(line.quantity*line.unitAmount)}</dd></div>)}
      {sale.discount>0&&<div><dt>{t('Descuento','Discount')}</dt><dd>−{money(sale.discount)}</dd></div>}
      {sale.tax>0&&<div><dt>{sale.taxIncluded?t('Impuestos incluidos','Taxes included'):t('Impuestos','Taxes')}</dt><dd>{money(sale.tax)}</dd></div>}
      {sale.tip>0&&<div><dt>{t('Propina','Tip')}</dt><dd>{money(sale.tip)}</dd></div>}
      <div className="pay-total"><dt>Total</dt><dd>{money(sale.total)}</dd></div>
      {sale.rest&&<><div><dt>{sale.rest.method==='cash'?t('En efectivo, en caja','Cash, at the counter'):t('ATH Móvil, en caja','ATH Móvil, at the counter')}</dt><dd>{money(sale.rest.cents)}</dd></div><div className="pay-now"><dt>{t('Pagas ahora','You pay now')}</dt><dd>{money(sale.charge)}</dd></div></>}
     </dl></section>
    {sale.status==='closed'?<section className="mac-card mac-note" role="alert"><b>{t('Este código venció o fue cancelado','This code expired or was cancelled')}</b><p>{t('No se te cobró nada. Pide uno nuevo en caja.','You were not charged. Ask for a new one at the counter.')}</p></section>
    :waiting?<section className="mac-card mac-note" role="status"><b>{t('Confirmando tu pago…','Confirming your payment…')}</b><p>{t('Toma unos segundos. No pagues otra vez.','It takes a few seconds. Do not pay again.')}</p></section>
    :taken&&!guest?<section className="mac-card mac-note" role="status"><b>{t('Alguien ya está pagando esta venta','Someone is already paying this sale')}</b><p>{t('Si eres tú, continúa con el mismo email.','If it is you, continue with the same email.')}</p><button type="button" className="mac-blue" onClick={()=>setGuest(true)}>{t('Soy yo','It is me')}</button></section>
    :asForm?<form className="mac-card pay-form" onSubmit={(event:FormEvent)=>{event.preventDefault();void pay(false)}}><h2>{t('Tus datos para el recibo','Your details for the receipt')}</h2>
      {!account&&<p>{t('¿Tienes cuenta? ','Have an account? ')}<a href="/cuenta" onClick={()=>keepSale(token)}>{t('Entra y paga sin escribir','Sign in and pay without typing')}</a></p>}
      {field('name',t('Nombre','Name'),'text','name')}{field('email','Email','email','email')}{field('phone',t('Teléfono (opcional)','Phone (optional)'),'tel','tel',false)}
      <p>{t('La tienda recibirá estos datos para el recibo.','The store will receive these details for the receipt.')}</p>
      <button className="mac-orange" disabled={busy} aria-busy={busy}>{busy?t('Abriendo el pago…','Opening payment…'):t('Continuar al pago','Continue to payment')}</button>
      {account?.name&&!taken&&<button type="button" className="pay-other" disabled={busy} onClick={()=>setGuest(false)}>{t('Usar mi cuenta','Use my account')}</button>}</form>
    :<><section className="mac-card pay-who"><div className="pay-business"><span className="mac-avatar" aria-hidden="true">{account.name.split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase()}</span><div><h2>{t('Pagas como','Paying as')} {account.name}</h2><p>{account.email}</p></div></div>
      <p>{account.phone?t('La tienda recibirá tu nombre, email y teléfono para el recibo.','The store will receive your name, email and phone for the receipt.'):t('La tienda recibirá tu nombre y email para el recibo.','The store will receive your name and email for the receipt.')}</p>
      {sale.points>0&&<b>{t(`Ganarás ${sale.points} puntos`,`You will earn ${sale.points} points`)}</b>}</section>
      <button type="button" className="mac-orange" disabled={busy} aria-busy={busy} onClick={()=>void pay(true)}>{busy?t('Abriendo el pago…','Opening payment…'):t('Continuar al pago','Continue to payment')}</button>
      {sale.status==='open'&&<button type="button" className="pay-other" disabled={busy} onClick={()=>setGuest(true)}>{t('Pagar sin mi cuenta','Pay without my account')}</button>}</>}
   </>}
   {error&&<p className="pay-error" role="alert">{error}</p>}
  </main>
  {receipt&&sale?.receipt&&<Suspense fallback={null}><BuyerReceipt receipt={sale.receipt} lang={lang} timeZone={sale.timeZone} onClose={()=>setReceipt(false)}/></Suspense>}
 </div>
}
