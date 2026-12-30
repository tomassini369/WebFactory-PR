import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react'
import type {PointsRules,PointsSummary} from '../shared/points.mjs'
import {PortalPanel} from './PortalPanel'
import {useWorkspaceApi} from './training/workspace-services'
import './business-analytics.css'
import './money-flow.css'
import './coupons.css'

const START={perDollar:1,rewardPoints:100,rewardCents:500,expiryMonths:12} as const
const ENDPOINT='/.netlify/functions/client-points'

/** Each business decides whether it gives points and what they are worth. */
export default function PointsPanel({siteId,lang}:{siteId:string;lang:'es'|'en'}) {
  const api=useWorkspaceApi(),t=(es:string,en:string)=>lang==='es'?es:en
  const [data,setData]=useState<{rules:PointsRules|null;summary:PointsSummary}|null>(null),[editing,setEditing]=useState(false),[draft,setDraft]=useState({perDollar:'',rewardPoints:'',reward:''})
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const reads=useRef(0)
  const read=useCallback(async()=>{
    const turn=++reads.current
    try{const result=await api(`${ENDPOINT}?${new URLSearchParams({siteId})}`);if(turn!==reads.current)return;if(!result.summary)throw new Error();setData({rules:result.rules||null,summary:result.summary});setError('')}
    catch(reason){if(turn===reads.current)setError(reason instanceof Error&&reason.message||t('No se pudieron cargar los puntos.','Points could not be loaded.'))}
  },[api,siteId])
  useEffect(()=>{setData(null);void read();return()=>{reads.current++}},[read])
  const money=(cents:number)=>new Intl.NumberFormat(lang==='es'?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(cents/100),count=(value:number)=>new Intl.NumberFormat(lang==='es'?'es-PR':'en-US').format(value)
  const rules=data?.rules||null
  const open=()=>{const from=rules||START;setDraft({perDollar:String(from.perDollar),rewardPoints:String(from.rewardPoints),reward:String(from.rewardCents/100)});setEditing(true);setError('');setNotice('')}
  const send=async(next:PointsRules,done:string)=>{
    if(busy)return
    setBusy(true);setError('');setNotice('')
    try{const result=await api(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,action:'save',rules:next})});reads.current++;setData({rules:result.rules,summary:result.summary});setEditing(false);setNotice(done)}
    catch(reason){setError(reason instanceof Error?reason.message:t('No se pudo guardar.','It could not be saved.'))}
    finally{setBusy(false)}
  }
  const save=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault()
    const months=Number(new FormData(event.currentTarget).get('expiry')) as PointsRules['expiryMonths']
    void send({enabled:true,perDollar:Number(draft.perDollar),rewardPoints:Number(draft.rewardPoints),rewardCents:Math.round(Number(draft.reward)*100),expiryMonths:months},t('Puntos guardados y activos.','Points saved and turned on.'))
  }
  // The same promise in the customer's words, so a typing mistake is easy to see.
  const spend=Number(draft.rewardPoints)/Number(draft.perDollar),back=Number(draft.reward)/spend*100
  const months=(value:number)=>value?t(`Vencen a los ${value} meses`,`They expire after ${value} months`):t('No vencen','They never expire')
  return <PortalPanel className="ca-panel wf-money wf-coupons wf-points"><header><h2>{t('Puntos','Points')}</h2><p>{t('Tus clientes ganan puntos cuando compran y los usan como descuento en el POS, la tienda en línea y el kiosco. Tú decides si los activas y cuánto valen.','Your customers earn points when they buy and use them as a discount at the POS, online store and kiosk. You decide whether to turn them on and what they are worth.')}</p></header>
    {notice&&<p role="status">{notice}</p>}
    {error&&<div role="alert"><p>{error}</p>{!data&&<button type="button" onClick={()=>{setError('');void read()}}>{t('Reintentar','Try again')}</button>}</div>}
    {!data&&!error&&<p role="status">{t('Cargando puntos…','Loading points…')}</p>}
    {data&&<>
      {editing?<form className="wf-money-form" onSubmit={save}>
        <label>{t('Puntos por cada $1','Points for each $1')}<input type="number" inputMode="numeric" required min="1" max="100" step="1" value={draft.perDollar} onChange={event=>setDraft({...draft,perDollar:event.target.value})}/></label>
        <label>{t('Puntos para una recompensa','Points for a reward')}<input type="number" inputMode="numeric" required min="1" max="100000" step="1" value={draft.rewardPoints} onChange={event=>setDraft({...draft,rewardPoints:event.target.value})}/></label>
        <label>{t('Valor de la recompensa $','Reward value $')}<input type="number" inputMode="decimal" required min="0.01" max="1000" step="0.01" value={draft.reward} onChange={event=>setDraft({...draft,reward:event.target.value})}/></label>
        <label>{t('Vencimiento','Expiry')}<select name="expiry" defaultValue={rules?.expiryMonths??START.expiryMonths}>{[0,3,6,12,24].map(value=><option key={value} value={value}>{value?t(`${value} meses`,`${value} months`):t('No vencen','Never')}</option>)}</select></label>
        {Number.isFinite(back)&&back>0&&<p className="wf-points-promise" role="status">{t(`Al gastar ${money(Math.round(spend*100))}, el cliente gana ${money(Math.round(Number(draft.reward)*100))}. Devuelves ${count(Math.round(back*10)/10)}% de lo que compra.`,`After spending ${money(Math.round(spend*100))}, the customer earns ${money(Math.round(Number(draft.reward)*100))}. You give back ${count(Math.round(back*10)/10)}% of what they buy.`)}</p>}
        <div><button type="submit" disabled={busy}>{busy?t('Guardando…','Saving…'):rules?.enabled?t('Guardar cambios','Save changes'):t('Guardar y activar','Save and turn on')}</button><button type="button" disabled={busy} onClick={()=>{setEditing(false);setError('')}}>{t('Cancelar','Cancel')}</button></div>
      </form>:<>
        <p><strong>{rules?.enabled?t('Activos','On'):rules?t('Apagados','Off'):t('Todavía no los has activado','Not turned on yet')}</strong>{rules&&<> · {t(`${count(rules.perDollar)} por cada $1 · ${count(rules.rewardPoints)} puntos = ${money(rules.rewardCents)}`,`${count(rules.perDollar)} for each $1 · ${count(rules.rewardPoints)} points = ${money(rules.rewardCents)}`)} · {months(rules.expiryMonths)}</>}</p>
        <div className="wf-coupon-actions"><button type="button" disabled={busy} onClick={open}>{rules?.enabled?t('Cambiar puntos','Change points'):t('Configurar puntos','Set up points')}</button>{rules?.enabled&&<button type="button" disabled={busy} onClick={()=>void send({...rules,enabled:false},t('Puntos apagados. Los saldos se conservan.','Points turned off. Balances are kept.'))}>{t('Apagar','Turn off')}</button>}</div>
      </>}
      {rules&&!editing&&<section><h3>{t('En este momento','Right now')}</h3><div className="ca-v3-metrics">
        <article><span>{t('Clientes con puntos','Customers with points')}</span><strong>{count(data.summary.customers)}</strong></article>
        <article><span>{t('Puntos sin usar','Unused points')}</span><strong>{count(data.summary.points)}</strong></article>
        <article><span>{t('Recompensas que podrían usar hoy','Rewards they could use today')}</span><strong>{money(data.summary.worthCents)}</strong></article>
        <article><span>{t('Descuentos ya usados','Discounts already used')}</span><strong>{money(data.summary.usedCents)}</strong></article>
      </div></section>}
      <p className="wf-an-note">{t('Se ganan en el POS, la tienda en línea, el kiosco y las citas pagadas, si el cliente da su email o teléfono. Para usarlos en la tienda o el kiosco, el cliente confirma su email con un código. No cuentan el IVU, la propina ni los descuentos. Un reembolso los quita. Un vencimiento nuevo aplica solo a los puntos que se ganen después; el valor nuevo aplica a todos.','Earned at the POS, online store, kiosk and paid appointments when the customer gives an email or phone. To use them in the store or kiosk, the customer confirms the email with a code. Sales tax, tips and discounts do not count. A refund takes them back. A new expiry applies only to points earned later; a new value applies to all.')}</p>
    </>}
  </PortalPanel>
}
