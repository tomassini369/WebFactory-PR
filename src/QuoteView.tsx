import {useEffect,useState,type FormEvent} from 'react'
import {Check} from 'lucide-react'
import type {QuoteDue,QuoteState} from '../shared/quotes.mjs'
import {HttpError,requestJson} from '../shared/http-client.mjs'

export type PublicQuote={number:string;customerName:string;hasEmail:boolean;lines:Array<{name:string;quantity:number;unitAmount:number}>;subtotal:number;tax:number;total:number;deposit:number;depositPercent:number;due:QuoteDue|null;note:string;validUntil:string;createdAt:string;state:QuoteState}
type Method='stripe'|'ath_movil'
const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
const post=(name:string,body:object,headers:Record<string,string>={})=>requestJson('/.netlify/functions/'+name,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)},{requireOk:true})
const attemptKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
/** The customer reads the quote, answers it and then pays it, all on the same page. */
export default function QuoteView({quote,title,business,methods,slug,token,lang,onChange,onBusy}:{quote:PublicQuote;title:string;business:string;methods:Array<[Method,string]>;slug:string;token:string;lang:'es'|'en';onChange:(quote:PublicQuote)=>void;onBusy:(busy:boolean)=>void}){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b
 const [busy,setBusy]=useState<''|'accepted'|'declined'|'pay'>(''),[declining,setDeclining]=useState(false),[reason,setReason]=useState(''),[email,setEmail]=useState(''),[method,setMethod]=useState<Method>(methods[0]?.[0]||'stripe'),[attempt,setAttempt]=useState(''),[error,setError]=useState('')
 // Coming back from the card page with the browser arrow shows this page as it was left.
 useEffect(()=>{const back=(event:PageTransitionEvent)=>{if(event.persisted){setBusy('');onBusy(false)}};addEventListener('pageshow',back);return()=>removeEventListener('pageshow',back)},[onBusy])
 const work=async(name:'accepted'|'declined'|'pay',action:()=>Promise<void>)=>{
  if(busy)return
  setBusy(name);onBusy(true);setError('')
  try{await action()}catch(reason){
   const [english,spanish]=(reason instanceof Error?reason.message:'').split(' / ')
   setError((es?spanish||english:english)||t('Algo falló. Intenta otra vez.','Something went wrong. Try again.'));setBusy('');onBusy(false)
   throw reason
  }
 }
 const answer=(value:'accepted'|'declined')=>work(value,async()=>{const body=await post('public-quote',{slug,token,answer:value,...(value==='declined'?{reason}:{})});setBusy('');onBusy(false);setDeclining(false);onChange(body.quote)}).catch(()=>{})
 const pay=(event:FormEvent)=>{
  event.preventDefault()
  const id=attempt||attemptKey();setAttempt(id)
  void work('pay',async()=>{
   const body=await post('create-payment-link-checkout',{slug,token,paymentProvider:method,lang,checkoutAttemptId:id,...(quote.hasEmail?{}:{customer:{email}})},{'Idempotency-Key':id})
   if(typeof body.checkoutUrl!=='string'||!body.checkoutUrl)throw Error(t('No se pudo abrir el pago. Intenta otra vez.','The payment could not be opened. Try again.'))
   location.assign(body.checkoutUrl)
   // A clear "no" starts clean; without an answer the same attempt is asked again. The server never opens two charges.
  }).catch(reason=>{if(reason instanceof HttpError&&reason.status>0&&reason.status<500)setAttempt('')})
 }
 const day=new Intl.DateTimeFormat(es?'es-PR':'en-US',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(quote.validUntil+'T12:00:00Z'))
 const closed:Partial<Record<QuoteState,[string,string]>>={declined:[t('Rechazaste esta cotización','You declined this quote'),t(`Si cambiaste de idea, habla con ${business}.`,`If you changed your mind, contact ${business}.`)],expired:[t('Esta cotización venció','This quote expired'),t(`Pídele a ${business} una nueva.`,`Ask ${business} for a new one.`)],paid:[t('Cotización pagada','Quote paid'),t(`${business} recibió tu pago.`,`${business} received your payment.`)],refunded:[t('Pago reembolsado','Payment refunded'),t(`${business} devolvió este pago.`,`${business} refunded this payment.`)]}
 const notice=closed[quote.state]
 return <>
  <div><h1>{title}</h1><p>{t(`Cotización #${quote.number} para ${quote.customerName}`,`Quote #${quote.number} for ${quote.customerName}`)}</p></div>
  {notice&&<div className="quote-state" role="status" data-state={quote.state}><b>{quote.state==='paid'&&<Check size={20} aria-hidden="true"/>}{notice[0]}</b><span>{notice[1]}</span></div>}
  <dl className="client-rows">{quote.lines.map((line,i)=><div key={i}><dt>{line.name}{line.quantity>1&&<small>{line.quantity} × {money(line.unitAmount)}</small>}</dt><dd>{money(line.quantity*line.unitAmount)}</dd></div>)}
   {quote.tax>0&&<><div><dt>Subtotal</dt><dd>{money(quote.subtotal)}</dd></div><div><dt>{t('IVU','Sales tax (IVU)')}</dt><dd>{money(quote.tax)}</dd></div></>}</dl>
  <div className="link-total"><span>Total</span><b>{money(quote.total)}</b></div>
  {quote.deposit>0&&['sent','accepted','deposit'].includes(quote.state)&&<dl className="client-rows"><div><dt>{t('Depósito','Deposit')}<small>{quote.depositPercent}%</small></dt><dd>{money(quote.deposit)}{quote.state==='deposit'&&<small>{t('Pagado','Paid')}</small>}</dd></div><div><dt>{t('Balance','Balance')}<small>{quote.state==='deposit'?t('Por pagar','Unpaid'):t('Se paga después','Paid later')}</small></dt><dd>{money(quote.total-quote.deposit)}</dd></div></dl>}
  {quote.note&&<p className="quote-note">{quote.note}</p>}
  {quote.state==='sent'&&<>
   {declining?<form className="link-form" onSubmit={event=>{event.preventDefault();void answer('declined')}}>
     <label>{t('¿Por qué no? (opcional)','Why not? (optional)')}<textarea rows={3} maxLength={500} value={reason} disabled={Boolean(busy)} onChange={event=>setReason(event.target.value)}/></label>
     <div className="client-actions"><button className="mac-orange" disabled={Boolean(busy)}>{busy?t('Enviando…','Sending…'):t('Rechazar cotización','Decline quote')}</button><button type="button" className="mac-blue" disabled={Boolean(busy)} onClick={()=>setDeclining(false)}>{t('Volver','Go back')}</button></div></form>
   :<div className="client-actions"><button type="button" className="mac-orange" disabled={Boolean(busy)} onClick={()=>void answer('accepted')}>{busy?t('Aceptando…','Accepting…'):t('Aceptar cotización','Accept quote')}</button><button type="button" className="mac-blue" disabled={Boolean(busy)} onClick={()=>{setDeclining(true);setError('')}}>{t('No la acepto','Decline')}</button></div>}
   <p className="link-note">{t(`Precio válido hasta el ${day}. Aceptar no cobra nada; el ${quote.deposit?'depósito':'pago'} es el próximo paso.`,`Price valid until ${day}. Accepting charges nothing; the ${quote.deposit?'deposit':'payment'} is the next step.`)}</p>
  </>}
  {['accepted','deposit'].includes(quote.state)&&quote.due&&<>
   <div className="quote-state" role="status" data-state="accepted"><b><Check size={20} aria-hidden="true"/>{quote.state==='deposit'?t('Depósito pagado','Deposit paid'):t('Cotización aceptada','Quote accepted')}</b><span>{quote.state==='deposit'?t(`Paga el balance cuando ${business} te lo pida.`,`Pay the balance when ${business} asks for it.`):methods.length?quote.deposit?t('El próximo paso es pagar el depósito.','The next step is to pay the deposit.'):t('Solo falta el pago.','Only the payment is left.'):t(`${business} te dirá cómo pagar.`,`${business} will tell you how to pay.`)}</span></div>
   {methods.length>0&&<form className="link-form" onSubmit={pay}>
    {methods.length>1&&<fieldset className="link-methods" disabled={Boolean(busy)}><legend>{t('Cómo quieres pagar','How you want to pay')}</legend>{methods.map(([id,label])=><label key={id}><input type="radio" name="method" value={id} checked={method===id} onChange={()=>{setMethod(id);setAttempt('')}}/>{label}</label>)}</fieldset>}
    {!quote.hasEmail&&<label>{t('Correo para tu recibo','Email for your receipt')}<input name="email" type="email" autoComplete="email" maxLength={320} required disabled={Boolean(busy)} value={email} onChange={event=>{setEmail(event.target.value);setAttempt('')}}/></label>}
    <button className="mac-orange" disabled={Boolean(busy)}>{busy?t('Abriendo el pago…','Opening the payment…'):`${quote.due.part==='deposit'?t('Pagar depósito de','Pay deposit of'):quote.due.part==='balance'?t('Pagar balance de','Pay balance of'):t('Pagar','Pay')} ${money(quote.due.amount)}`}</button></form>}
  </>}
  {error&&<p className="link-error" role="alert">{error}</p>}
 </>
}
