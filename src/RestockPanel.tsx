import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react'
import {COVER_DAYS,type RestockItem,type RestockPlan} from '../shared/restock-plan.mjs'
import {PortalPanel} from './PortalPanel'
import {confirmAction} from './confirmation'
import {confirmLeaveDrafts} from './interaction-state'
import {useWorkspaceApi} from './training/workspace-services'
import './business-analytics.css'
import './restock-panel.css'

type Lang='es'|'en'
const FIRST=6

/** What is running out and how much to order, from the units sold. Receiving goods uses the audited adjustment. */
export default function RestockPanel({siteId,revision,business,lang,onSite}:{siteId:string;revision:number;business:string;lang:Lang;onSite:(site:any)=>void}) {
  const api=useWorkspaceApi(),es=lang==='es',t=(sp:string,en:string)=>es?sp:en
  const [cover,setCover]=useState(30),[plan,setPlan]=useState<RestockPlan|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const [open,setOpen]=useState(''),[amount,setAmount]=useState(''),[busy,setBusy]=useState(false),[all,setAll]=useState(false),[copied,setCopied]=useState('')
  const reads=useRef(0),attempt=useRef<{key:string;id:string}|null>(null)
  const read=useCallback(async()=>{
    const turn=++reads.current
    setError('');setCopied('')
    try {
      const result=await api('/.netlify/functions/client-restock?'+new URLSearchParams({siteId,cover:String(cover)}))
      if(turn!==reads.current)return
      if(!result.plan)throw new Error()
      setPlan(result.plan)
    }catch(reason){if(turn===reads.current){setPlan(null);setError(reason instanceof Error&&reason.message||t('No se pudo calcular el pedido.','The order could not be calculated.'))}}
  },[api,siteId,cover])
  useEffect(()=>{void read();return()=>{reads.current++}},[read,revision])
  const receive=async(event:FormEvent,item:RestockItem)=>{
    event.preventDefault()
    if(busy)return
    const units=Number(amount)
    if(!Number.isInteger(units)||units<1||units>1000000)return setError(t('Escribe cuántas unidades recibiste.','Enter how many units you received.'))
    // Saving reloads the catalog, so unsaved edits are never dropped silently.
    if(!confirmLeaveDrafts())return
    const key=item.id+':'+units
    // The same answer keeps its identifier, so a retry never counts twice.
    if(attempt.current?.key!==key)attempt.current={key,id:crypto.randomUUID()}
    setBusy(true);setError('');setNotice('')
    try {
      const result=await api('/.netlify/functions/client-v3-admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,action:'adjust_inventory',itemId:item.id,quantityDelta:units,reason:'restock',adjustmentId:attempt.current.id})})
      attempt.current=null;setOpen('');setNotice(t(`Se sumaron ${units} a ${item.name.es}.`,`Added ${units} to ${item.name.en}.`));confirmAction('inventory',es,'portal')
      if(result.site)onSite(result.site);else await read()
    }catch(reason){setError(reason instanceof Error?reason.message:t('No se pudo guardar.','It could not be saved.'))}
    finally{setBusy(false)}
  }
  const money=(cents:number)=>new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(cents/100)
  const count=(value:number,one:string,many:string)=>`${value} ${value===1?one:many}`
  const state=(item:RestockItem)=>item.stock<=0?t('Agotado','Sold out')
    :[t(`${item.stock===1?'Queda':'Quedan'} ${item.stock}`,`${item.stock} left`),item.daysLeft===null?'':item.daysLeft===0?t('se acaba hoy','runs out today'):t(`alcanza para unos ${count(item.daysLeft,'día','días')}`,`about ${count(item.daysLeft,'day','days')} of stock`)].filter(Boolean).join(' · ')
  const orders=(plan?.items||[]).filter(item=>item.order>0),list=[t(`Pedido de ${business}:`,`Order for ${business}:`),...orders.map(item=>`- ${item.order} × ${item.name[lang]}`)].join('\n')
  const priced=orders.filter(item=>item.costCents!==null),total=priced.reduce((sum,item)=>sum+item.costCents!,0)
  const copy=async()=>{try{await navigator.clipboard.writeText(list);setCopied(t('Lista copiada.','List copied.'))}catch{setCopied(t('No se pudo copiar. Usa WhatsApp o copia los productos a mano.','Could not copy. Use WhatsApp or copy the products by hand.'))}}
  const shown=plan?all?plan.items:plan.items.slice(0,FIRST):[]
  return <PortalPanel className="ca-panel wf-restock"><header><h2>{t('Reponer inventario','Restock')}</h2><p>{t('Qué se está acabando y cuánto pedir, según lo que vendiste en los últimos 28 días.','What is running out and how much to order, from what you sold in the last 28 days.')}</p></header>
    <div className="wf-an-periods" role="group" aria-label={t('Pedir para cuántos días','Days to order for')}>{COVER_DAYS.map(value=><button key={value} type="button" aria-pressed={cover===value} disabled={busy} onClick={()=>{setNotice('');setCover(value)}}>{t(`Para ${value} días`,`For ${value} days`)}</button>)}</div>
    {notice&&<p role="status">{notice}</p>}
    {error&&<div role="alert"><p>{error}</p>{!plan&&<button type="button" onClick={()=>void read()}>{t('Reintentar','Try again')}</button>}</div>}
    {!plan&&!error&&<p role="status">{t('Calculando…','Calculating…')}</p>}
    {plan&&<>
      {plan.tracked===0?<p>{t('Ningún producto lleva inventario todavía. Abre un producto arriba, marca «Llevar inventario», escribe cuántos hay y guarda.','No product tracks stock yet. Open a product above, check “Track stock”, enter how many you have and save.')}</p>
        :plan.items.length===0?<p><strong>{t('Tienes suficiente de todo para ese tiempo.','You have enough of everything for that time.')}</strong></p>:null}
      {shown.length>0&&<ul>{shown.map(item=><li key={item.id}>
        <div className="wf-restock-row"><span><strong>{item.name[lang]}</strong><small>{state(item)}</small><small>{item.sold?t(`Vendiste ${item.sold} en ${item.soldDays} días`,`Sold ${item.sold} in ${item.soldDays} days`):t('Sin ventas en 28 días','No sales in 28 days')}</small></span>
          <b>{item.order?t(`Pide ${item.order}`,`Order ${item.order}`):t('Sin ventas: decide tú','No sales: your call')}{item.order>0&&item.costCents!==null&&<small>{t('aprox.','approx.')} {money(item.costCents)}</small>}</b></div>
        {open===item.id?<form onSubmit={event=>void receive(event,item)}><label>{t('Unidades recibidas','Units received')}<input type="number" inputMode="numeric" min="1" step="1" required autoFocus value={amount} onChange={event=>setAmount(event.target.value)}/></label><button type="submit" disabled={busy}>{busy?t('Guardando…','Saving…'):t('Sumar al inventario','Add to stock')}</button><button type="button" disabled={busy} onClick={()=>{setOpen('');setError('')}}>{t('Cancelar','Cancel')}</button></form>
          :<button type="button" disabled={busy} aria-label={`${t('Recibí mercancía','Goods received')}: ${item.name[lang]}`} onClick={()=>{setOpen(item.id);setAmount(item.order?String(item.order):'');setNotice('');setError('')}}>{t('Recibí mercancía','Goods received')}</button>}
      </li>)}</ul>}
      {plan.items.length>FIRST&&<button type="button" aria-expanded={all} onClick={()=>setAll(value=>!value)}>{all?t('Ver menos','Show less'):t(`Ver ${plan.items.length-FIRST} más`,`Show ${plan.items.length-FIRST} more`)}</button>}
      {orders.length>0&&<div className="wf-restock-send"><h3>{t('Enviar pedido','Send the order')}</h3><p>{count(orders.length,t('producto','product'),t('productos','products'))}{priced.length>0&&` · ${t('aprox.','approx.')} ${money(total)}${priced.length<orders.length?t(` (${count(priced.length,'tiene','tienen')} costo anotado)`,` (${priced.length} with a recorded cost)`):''}`}</p>
        <div><a href={'https://wa.me/?text='+encodeURIComponent(list)} target="_blank" rel="noopener noreferrer">WhatsApp</a><a href={`mailto:?subject=${encodeURIComponent(t('Pedido de ','Order for ')+business)}&body=${encodeURIComponent(list)}`}>Email</a><button type="button" onClick={()=>void copy()}>{t('Copiar lista','Copy list')}</button></div>{copied&&<p role="status">{copied}</p>}</div>}
      {plan.uncounted>0&&<p className="wf-restock-note">{t(`${count(plan.uncounted,'producto lleva','productos llevan')} inventario sin cantidad escrita.`,`${count(plan.uncounted,'product tracks','products track')} stock without a quantity.`)}</p>}
      {plan.tracked>0&&plan.untracked>0&&<p className="wf-restock-note">{t(`${count(plan.untracked,'producto no lleva','productos no llevan')} inventario y no se ${plan.untracked===1?'incluye':'incluyen'}.`,`${count(plan.untracked,'product does','products do')} not track stock and ${plan.untracked===1?'is':'are'} not included.`)}</p>}
    </>}
  </PortalPanel>
}
