import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react'
import {addDays,quoteDay,quoteDeposit,quoteTotals,QUOTE_DAYS,QUOTE_LINES,type QuoteDue,type QuoteLine,type QuotePart,type QuoteState,type QuoteTax} from '../shared/quotes.mjs'
import CopyButton from './CopyButton'
import {NumberField} from './DefaultFields'
import {PortalPanel} from './PortalPanel'
import {posItemName,type PosItem} from './pos-domain'
import {Cell,RecordRow,RecordRows} from './RecordRows'
import {Avatar,Badge,Facts,RecordSheet,type Tone} from './RecordSheet'
import {useWorkspaceApi} from './training/workspace-services'
import './money-flow.css'
import './coupons.css'
import './quotes.css'

type Quote={quoteId:string;number:string;title:string;path:string;createdAt:string;customer:{name:string;email:string;phone:string};lines:QuoteLine[];subtotal:number;tax:number;total:number;deposit?:number;depositPercent?:number;due:QuoteDue|null;payments:Array<{part:QuotePart;amount:number;method:string;paidAt:string;status:string}>;note:string;validUntil:string;state:QuoteState;emailedAt?:string;answeredAt?:string;declineReason?:string}
type Line=QuoteLine&{key:number}
const STATE:Record<QuoteState,[Tone,string,string]>={sent:['wait','Sin respuesta','No answer yet'],accepted:['good','Aceptada, por pagar','Accepted, unpaid'],deposit:['good','Depósito pagado','Deposit paid'],paid:['good','Pagada','Paid'],declined:['bad','Rechazada','Declined'],expired:['bad','Vencida','Expired'],cancelled:['bad','Cancelada','Cancelled'],refunded:['bad','Reembolsada','Refunded']}
const own=(reason:unknown,es:boolean)=>{const [english,spanish]=(reason instanceof Error?reason.message:'').split(' / ');return (es?spanish||english:english)||(es?'Algo falló. Intenta otra vez.':'Something went wrong. Try again.')}
let keys=0
const blank=():Line=>({key:++keys,name:'',quantity:1,unitAmount:0,taxable:true})

/** The business writes a price, shares a private link and sees whether the customer accepted and paid. */
export default function QuotesPanel({site,lang}:{site:{siteId:string;catalog?:PosItem[];taxConfig?:QuoteTax;settings?:{timezone?:string};businessEmail?:{status?:string;connected?:boolean}};lang:'es'|'en'}){
 const api=useWorkspaceApi(),es=lang==='es',t=(a:string,b:string)=>es?a:b,siteId=site.siteId
 const [rows,setRows]=useState<Quote[]|null>(null),[cursor,setCursor]=useState<string|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState('')
 const [draft,setDraft]=useState<{id:string;from?:Quote}|null>(null),[lines,setLines]=useState<Line[]>([]),[openId,setOpenId]=useState(''),[said,setSaid]=useState(''),[asking,setAsking]=useState<''|'cancel'|'record'>(''),[percent,setPercent]=useState(0),[method,setMethod]=useState('cash')
 const reads=useRef(0),sheet=useRef<HTMLDialogElement>(null)
 const read=useCallback(async(after='')=>{
  const turn=++reads.current;setBusy('read')
  try{const result=await api('/.netlify/functions/client-quotes?'+new URLSearchParams({siteId,...(after?{cursor:after}:{})}));if(turn!==reads.current)return;if(!Array.isArray(result.quotes))throw new Error();setRows(previous=>after?[...(previous||[]),...result.quotes]:result.quotes);setCursor(result.nextCursor||null);setError('')}
  catch(reason){if(turn===reads.current)setError(own(reason,es))}
  finally{if(turn===reads.current)setBusy('')}
 },[api,siteId])
 useEffect(()=>{setRows(null);setDraft(null);setOpenId('');void read();return()=>{reads.current++}},[read])
 const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format((Number.isFinite(cents)?cents:0)/100)
 const date=(value:string)=>new Intl.DateTimeFormat(es?'es-PR':'en-US',{timeZone:value.length===10?'UTC':site.settings?.timezone||'America/Puerto_Rico',day:'numeric',month:'short',year:'numeric'}).format(new Date(value.length===10?value+'T12:00:00Z':value))
 const post=async(action:string,body:object)=>{const {quote}=await api('/.netlify/functions/client-quotes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,action,...body})});setRows(previous=>[quote,...(previous||[]).filter(row=>row.quoteId!==quote.quoteId)]);return quote as Quote}
 const start=(from?:Quote)=>{setDraft({id:crypto.randomUUID(),from});setPercent(from?.depositPercent||0);setLines(from?from.lines.map(line=>({...line,key:++keys})):[blank()]);setError('');setOpenId('')}
 const edit=(key:number,change:Partial<Line>)=>setLines(all=>all.map(line=>line.key===key?{...line,...change}:line))
 const catalog=(site.catalog||[]).filter(item=>item.active!==false&&!lines.some(line=>line.catalogItemId===item.id)),today=quoteDay(Date.now(),site.settings?.timezone),totals=quoteTotals(lines,site.taxConfig)
 const pick=(id:string)=>{
  const item=catalog.find(item=>item.id===id);if(!item)return
  const line:Line={key:++keys,name:posItemName(item,lang),quantity:1,unitAmount:Math.round((Number(item.price)||0)*100),catalogItemId:item.id,taxable:item.taxable!==false,taxRateOverride:item.taxRateOverride}
  // The empty line that was waiting gives its place to the item.
  setLines(all=>[...all.filter(row=>row.name.trim()||row.unitAmount),line])
 }
 const create=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();if(busy||!draft)return
  const form=new FormData(event.currentTarget),value=(name:string)=>String(form.get(name)||'')
  setBusy('create');setError('')
  try{const made=await post('create',{requestId:draft.id,quote:{title:value('title'),customer:{name:value('name'),email:value('email'),phone:value('phone')},validUntil:value('validUntil'),note:value('note'),depositPercent:percent||0,lines:lines.map(({name,quantity,unitAmount,catalogItemId,taxable})=>({name,quantity,unitAmount,catalogItemId,taxable}))}});setDraft(null);setSaid(t('Cotización lista. Compártela con tu cliente.','Quote ready. Share it with your customer.'));setAsking('');setOpenId(made.quoteId)}
  catch(reason){setError(own(reason,es))}finally{setBusy('')}
 }
 const act=async(action:'email'|'cancel'|'record_payment',quote:Quote)=>{
  if(busy)return
  setBusy(action);setSaid('')
  try{await post(action,{quoteId:quote.quoteId,...(action==='record_payment'?{part:quote.due?.part,method}:{language:lang})});setSaid(action==='email'?t(`Enviada a ${quote.customer.email}.`,`Sent to ${quote.customer.email}.`):action==='record_payment'?t('Pago registrado.','Payment recorded.'):t('Cotización cancelada. El enlace ya no abre.','Quote cancelled. The link no longer opens.'));setAsking('')}
  catch(reason){setSaid(own(reason,es))}finally{setBusy('');sheet.current?.scrollTo(0,0)}
 }
 const from=draft?.from,current=rows?.find(row=>row.quoteId===openId),live=current&&['sent','accepted','deposit'].includes(current.state),owes=current?.state==='deposit',link=current?location.origin+current.path:''
 const partName=(part:QuotePart)=>part==='deposit'?t('Depósito','Deposit'):part==='balance'?t('Balance','Balance'):t('Pago completo','Full payment'),methodName=(name:string)=>name==='cash'?t('efectivo','cash'):['manual_ath','ath_movil'].includes(name)?'ATH Móvil':name==='other'?t('cheque u otro','check or other'):t('tarjeta','card')
 const share=current&&owes?t(`Hola, ${current.customer.name}. Aquí puedes pagar el balance de ${money(current.due?.amount||0)} de ${current.title}: ${link}`,`Hello, ${current.customer.name}. Here you can pay the balance of ${money(current.due?.amount||0)} for ${current.title}: ${link}`):current?t(`Hola, ${current.customer.name}. Aquí está tu cotización de ${current.title}: ${link}`,`Hello, ${current.customer.name}. Here is your quote for ${current.title}: ${link}`):''
 const phone=(current?.customer.phone||'').replace(/\D/g,''),whatsapp=`https://wa.me/${phone.length===10?'1'+phone:phone.length>10?phone:''}?text=${encodeURIComponent(share)}`
 return <PortalPanel className="ca-panel wf-money wf-coupons wf-quotes"><header><h2>{t('Cotizaciones','Quotes')}</h2><p>{t('Envía un precio por enlace. Tu cliente lo acepta y lo paga en la misma página.','Send a price by link. Your customer accepts it and pays it on the same page.')}</p></header>
  {error&&!draft&&<div role="alert"><p>{error}</p><button type="button" onClick={()=>{setError('');void read()}}>{t('Reintentar','Try again')}</button></div>}
  {!rows&&!error&&<p role="status">{t('Cargando cotizaciones…','Loading quotes…')}</p>}
  {rows&&!draft&&<button type="button" disabled={Boolean(busy)} className="wf-quote-new" onClick={()=>start()}>{t('Nueva cotización','New quote')}</button>}
  {draft&&<form key={draft.id} className="wf-money-form" onSubmit={create}>
   <label className="wf-quote-wide">{t('¿Qué vas a cotizar?','What is the quote for?')}<input name="title" required autoFocus maxLength={220} defaultValue={from?.title} placeholder={t('Ej. Pintar la sala','e.g. Paint the living room')}/></label>
   <label>{t('Cliente','Customer')}<input name="name" required maxLength={180} autoComplete="off" defaultValue={from?.customer.name}/></label>
   <label>{t('Correo (opcional)','Email (optional)')}<input name="email" type="email" maxLength={320} autoComplete="off" defaultValue={from?.customer.email}/></label>
   <label>{t('Teléfono (opcional)','Phone (optional)')}<input name="phone" type="tel" maxLength={80} autoComplete="off" defaultValue={from?.customer.phone}/></label>
   <section className="wf-quote-lines" aria-label={t('Líneas','Lines')}>
    {lines.map((line,i)=><fieldset key={line.key}><legend className="wf-quote-hidden">{t('Línea','Line')} {i+1}</legend>
     <label className="wf-quote-name">{t('Descripción','Description')}<input required maxLength={250} value={line.name} onChange={event=>edit(line.key,{name:event.target.value})}/></label>
     <label>{t('Cantidad','Quantity')}<NumberField required min="1" max="9999" step="1" keep value={line.quantity} onChange={quantity=>edit(line.key,{quantity})}/></label>
     <label>{t('Precio $','Price $')}<NumberField required min="0" max="999999" step="0.01" value={line.unitAmount/100} onChange={price=>edit(line.key,{unitAmount:Math.round(price*100)})}/></label>
     <div>{line.catalogItemId||site.taxConfig?.enabled===false?<span/>:<label className="wf-coupon-once"><input type="checkbox" checked={line.taxable!==false} onChange={event=>edit(line.key,{taxable:event.target.checked})}/><span>{t('Lleva IVU','Charge IVU')}</span></label>}
      {lines.length>1&&<button type="button" aria-label={`${t('Quitar línea','Remove line')} ${i+1}`} onClick={()=>setLines(all=>all.filter(row=>row.key!==line.key))}>{t('Quitar','Remove')}</button>}</div>
    </fieldset>)}
    {lines.length<QUOTE_LINES&&<div className="wf-quote-add"><button type="button" onClick={()=>setLines(all=>[...all,blank()])}>{t('Añadir línea','Add line')}</button>
     {catalog.length>0&&<select aria-label={t('Añadir del catálogo','Add from the catalog')} value="" onChange={event=>pick(event.target.value)}><option value="">{t('Añadir del catálogo…','Add from the catalog…')}</option>{catalog.map(item=><option key={item.id} value={item.id}>{posItemName(item,lang)}</option>)}</select>}</div>}
   </section>
   <label>{t('Precio válido hasta','Price valid until')}<input name="validUntil" type="date" required min={today} max={addDays(today,365)} defaultValue={addDays(today,QUOTE_DAYS)}/></label>
   <label>{t('Depósito % (opcional)','Deposit % (optional)')}<NumberField min="1" max="95" step="1" placeholder={t('Sin depósito','No deposit')} value={percent} onChange={setPercent}/></label>
   <label className="wf-quote-wide">{t('Nota (opcional)','Note (optional)')}<textarea name="note" rows={3} maxLength={2000} defaultValue={from?.note} placeholder={t('Ej. Incluye materiales y limpieza.','e.g. Includes materials and cleanup.')}/></label>
   <dl className="wf-quote-totals" aria-live="polite"><div><dt>Subtotal</dt><dd>{money(totals.subtotal)}</dd></div><div><dt>{t('IVU','Sales tax (IVU)')}</dt><dd>{money(totals.tax)}</dd></div><div data-total=""><dt>Total</dt><dd>{money(totals.total)}</dd></div>{percent>0&&<><div><dt>{t('Depósito','Deposit')}</dt><dd>{money(quoteDeposit(totals.total,percent))}</dd></div><div><dt>{t('Balance','Balance')}</dt><dd>{money(totals.total-quoteDeposit(totals.total,percent))}</dd></div></>}</dl>
   {error&&<p className="wf-quote-wide" role="alert">{error}</p>}
   <div><button type="submit" disabled={Boolean(busy)}>{busy==='create'?t('Creando…','Creating…'):t('Crear cotización','Create quote')}</button><button type="button" disabled={Boolean(busy)} onClick={()=>{setDraft(null);setError('')}}>{t('Cancelar','Cancel')}</button></div>
  </form>}
  {rows&&!draft&&<><RecordRows layout="record" lang={lang} empty={t('Todavía no tienes cotizaciones.','You have no quotes yet.')} columns={[t('Cotización','Quote'),t('Fecha','Date'),'Total',t('Estado','Status'),'']}>{rows.map(quote=><RecordRow key={quote.quoteId}>
    <Cell area="name"><Avatar name={quote.customer.name}/><div><strong>{quote.customer.name}</strong><small>{quote.title}</small></div></Cell>
    <Cell area="when" label={t('Fecha','Date')}>{date(quote.createdAt)}</Cell><Cell area="value" label="Total"><strong>{money(quote.total)}</strong></Cell>
    <Cell area="state"><Badge tone={STATE[quote.state][0]}>{STATE[quote.state][es?1:2]}</Badge></Cell>
    <Cell area="actions"><nav><button type="button" className="wf-row-main" aria-label={`${t('Ver cotización de','See quote for')} ${quote.customer.name}`} onClick={()=>{setSaid('');setAsking('');setMethod('cash');setOpenId(quote.quoteId)}}>{t('Ver','View')}</button></nav></Cell></RecordRow>)}</RecordRows>
   {cursor&&<button type="button" className="ca-primary-link" disabled={Boolean(busy)} onClick={()=>void read(cursor)}>{t('Cargar más','Load more')}</button>}</>}
  {current&&<RecordSheet sheet={sheet} title={current.title} name={current.customer.name} subtitle={`${current.customer.name} · #${current.number}`} badge={<Badge tone={STATE[current.state][0]}>{STATE[current.state][es?1:2]}</Badge>} lang={lang} busy={Boolean(busy)} onClose={()=>setOpenId('')}>
   {said&&<p role="status">{said}</p>}
   {live&&<div className="wf-rs-tools wf-quote-share"><a className="wf-rs-main" href={whatsapp} target="_blank" rel="noreferrer">WhatsApp</a><CopyButton value={link} lang={lang}/>{current.customer.email&&<button type="button" disabled={Boolean(busy)} onClick={()=>void act('email',current)}>{busy==='email'?t('Enviando…','Sending…'):owes?t('Pedir balance por correo','Ask for the balance by email'):current.emailedAt?t('Enviar otra vez por correo','Email it again'):t('Enviar por correo','Send by email')}</button>}</div>}
   <Facts title={t('Detalle','Details')} rows={[...current.lines.map(line=>[`${line.quantity} × ${line.name}`,money(line.quantity*line.unitAmount)] as [string,string]),...(current.tax?[[t('IVU','Sales tax (IVU)'),money(current.tax)] as [string,string]]:[]),['Total',money(current.total)],...(current.deposit?[[`${t('Depósito','Deposit')} ${current.depositPercent}%`,money(current.deposit)],[t('Balance','Balance'),money(current.total-current.deposit)]] as Array<[string,string]>:[])]}/>
   <Facts title={t('Pagos recibidos','Payments received')} rows={current.payments.map(row=>[`${partName(row.part)} · ${methodName(row.method)} · ${date(row.paidAt)}`,row.status==='refunded'?t('Reembolsado','Refunded'):money(row.amount)])}/>
   <Facts title={t('Seguimiento','Progress')} rows={([[t('Creada','Created'),date(current.createdAt)],[t('Válida hasta','Valid until'),date(current.validUntil)],current.emailedAt&&[t('Enviada por correo','Emailed'),date(current.emailedAt)],current.answeredAt&&[t('Respuesta','Answer'),date(current.answeredAt)],current.declineReason&&[t('Motivo','Reason'),current.declineReason]] as Array<[string,string]|false>).filter((row):row is [string,string]=>Boolean(row))}/>
   {current.note&&<section><h3>{t('Nota','Note')}</h3><p className="wf-quote-note">{current.note}</p></section>}
   <div className="wf-rs-tools"><button type="button" disabled={Boolean(busy)} onClick={()=>{sheet.current?.close();start(current)}}>{t('Duplicar','Duplicate')}</button>{live&&current.due&&!asking&&<button type="button" disabled={Boolean(busy)} onClick={()=>setAsking('record')}>{t('Registrar pago','Record payment')}</button>}{live&&!owes&&!asking&&<button type="button" disabled={Boolean(busy)} onClick={()=>setAsking('cancel')}>{t('Cancelar cotización','Cancel quote')}</button>}</div>
   {live&&current.due&&asking==='record'&&<div className="wf-rs-ask"><p>{t(`Registra ${money(current.due.amount)} (${partName(current.due.part).toLowerCase()}) solo si ya lo recibiste.`,`Record ${money(current.due.amount)} (${partName(current.due.part).toLowerCase()}) only if you already received it.`)}</p><label>{t('Cómo te pagaron','How you were paid')}<select value={method} disabled={Boolean(busy)} onChange={event=>setMethod(event.target.value)}><option value="cash">{t('Efectivo','Cash')}</option><option value="manual_ath">ATH Móvil</option><option value="other">{t('Cheque u otro','Check or other')}</option></select></label><div className="wf-rs-tools"><button type="button" disabled={Boolean(busy)} onClick={()=>void act('record_payment',current)}>{busy==='record_payment'?t('Registrando…','Recording…'):t('Sí, lo recibí','Yes, I received it')}</button><button type="button" disabled={Boolean(busy)} onClick={()=>setAsking('')}>{t('Volver','Go back')}</button></div></div>}
   {live&&asking==='cancel'&&<div className="wf-rs-ask"><p>{t('El enlace dejará de abrir y el cliente no podrá pagarla.','The link will stop opening and the customer will not be able to pay it.')}</p><div className="wf-rs-tools"><button type="button" className="wf-rs-red" disabled={Boolean(busy)} onClick={()=>void act('cancel',current)}>{busy==='cancel'?t('Cancelando…','Cancelling…'):t('Sí, cancelar','Yes, cancel')}</button><button type="button" disabled={Boolean(busy)} onClick={()=>setAsking('')}>{t('Volver','Go back')}</button></div></div>}
  </RecordSheet>}
 </PortalPanel>
}
