import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react'
import type {CashClosing,CashMovement,CashTotals,Group,MovementKind,RegisterView} from '../shared/cash-register.mjs'
import {PortalPanel} from './PortalPanel'
import {useWorkspaceApi} from './training/workspace-services'
import './business-analytics.css'
import './cash-register.css'

type Lang='es'|'en'
type Step=''|'open'|'movement'|'close'|'detail'|'history'
const URL_PATH='/.netlify/functions/client-cash-register'
const toCents=(value:string)=>/^\d{1,6}(\.\d{0,2})?$/.test(value.trim())?Math.round(Number(value)*100):NaN

/** Counted cash at the start and at the end of a shift, and what happened in between. */
export default function CashRegister({siteId,locations,timeZone,refresh,lang}:{siteId:string;locations:{id:string;name:string}[];timeZone:string;refresh:unknown;lang:Lang}){
  const api=useWorkspaceApi(),es=lang==='es',t=(sp:string,en:string)=>es?sp:en
  const [locationId,setLocationId]=useState(locations[0]?.id||'')
  const [register,setRegister]=useState<RegisterView|null>(null),[closings,setClosings]=useState<CashClosing[]|null>(null)
  const [step,setStep]=useState<Step>(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
  const [amount,setAmount]=useState(''),[kind,setKind]=useState<MovementKind>('withdrawal'),[note,setNote]=useState('')
  const reads=useRef(0),request=useRef<{body:string;id:string}|null>(null)
  const detailed=step==='close'||step==='detail'
  const read=useCallback(async()=>{
    const turn=++reads.current
    setError('')
    try{
      const result=await api(URL_PATH+'?'+new URLSearchParams({siteId,locationId,...(detailed?{detail:'1'}:{})}))
      if(turn!==reads.current)return
      if(!result.register)throw new Error(t('No se pudo cargar la caja.','The register could not be loaded.'))
      setRegister(result.register)
    }catch(reason){if(turn===reads.current)setError(reason instanceof Error?reason.message:t('No se pudo cargar la caja.','The register could not be loaded.'))}
  },[api,siteId,locationId,detailed])
  useEffect(()=>{void read();return()=>{reads.current++}},[read,refresh])

  const locale=es?'es-PR':'en-US'
  const money=(cents:number)=>new Intl.NumberFormat(locale,{style:'currency',currency:'USD'}).format(cents/100)
  const when=(value:string)=>new Intl.DateTimeFormat(locale,{timeZone,dateStyle:'medium',timeStyle:'short'}).format(new Date(value))
  const result=(cents:number)=>cents===0?t('Cuadra','Balanced'):cents<0?t(`Faltan ${money(-cents)}`,`Short ${money(-cents)}`):t(`Sobran ${money(cents)}`,`Over ${money(cents)}`)
  const kinds:Record<MovementKind,string>={withdrawal:t('Retiro o depósito','Withdrawal or deposit'),expense:t('Gasto pagado en efectivo','Expense paid in cash'),refund:t('Devolución a un cliente','Refund to a customer'),in:t('Entrada de efectivo','Cash added')}
  const go=(next:Step)=>{setStep(current=>current===next?'':next);setAmount('');setNote('');setNotice('');setError('');request.current=null}
  const send=async(action:'open'|'movement'|'close',extra:object,done:string)=>{
    if(busy)return
    const body=JSON.stringify({siteId,locationId,action,shiftId:register?.open?.id,amountCents:toCents(amount),...extra})
    // The same answer keeps its identifier, so a retry never counts twice.
    if(request.current?.body!==body)request.current={body,id:crypto.randomUUID()}
    setBusy(true);setError('')
    try{
      const saved=await api(URL_PATH,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...JSON.parse(body),requestId:request.current.id})})
      reads.current++;setRegister(saved.register);go('');setClosings(null);setNotice(done)
    }catch(reason){
      const message=reason instanceof Error?reason.message:t('No se pudo guardar. Intenta de nuevo.','It could not be saved. Try again.')
      if((reason as {status?:number})?.status===409)await read()
      setError(message)
    }finally{setBusy(false)}
  }
  const submit=(action:'open'|'movement'|'close')=>(event:FormEvent)=>{
    event.preventDefault()
    if(!Number.isSafeInteger(toCents(amount))||action==='movement'&&toCents(amount)<1)return setError(t('Escribe una cantidad válida, por ejemplo 150.00.','Enter a valid amount, for example 150.00.'))
    if(action==='open')void send(action,{},t('Caja abierta.','Register opened.'))
    else if(action==='movement')void send(action,{kind,note:note.trim()},t('Movimiento guardado.','Movement saved.'))
    else void send(action,{note:note.trim(),...(register?.manager?{expectedCents:register.totals?.expectedCents}:{})},t('Caja cerrada.','Register closed.'))
  }
  const history=async()=>{
    go('history')
    if(step==='history'||closings)return
    try{const result=await api(URL_PATH+'?'+new URLSearchParams({siteId,locationId,history:'1'}));setClosings(result.closings||[])}
    catch(reason){setError(reason instanceof Error?reason.message:t('No se pudieron cargar los cierres.','Closings could not be loaded.'))}
  }
  const field=(label:string)=><label>{label}<input type="text" inputMode="decimal" required autoComplete="off" placeholder="0.00" value={amount} onChange={event=>setAmount(event.target.value)}/></label>
  const open=register?.open,last=register?.last,totals=register?.totals,counted=toCents(amount)
  const waiting=detailed&&register?.manager&&!totals

  return <PortalPanel className="ca-panel wf-cash"><header><h2>{t('Caja','Cash register')}</h2><p>{!register?error?t('No se pudo cargar.','Could not be loaded.'):t('Cargando…','Loading…'):open?t(`Abierta desde ${when(open.openedAt)} por ${open.openedBy}`,`Open since ${when(open.openedAt)} by ${open.openedBy}`):last?t(`Cerrada el ${when(last.closedAt)} por ${last.closedBy}`,`Closed ${when(last.closedAt)} by ${last.closedBy}`):t('Cuenta el efectivo al empezar y al terminar para saber si cuadra.','Count the cash when you start and finish to know if it balances.')}</p></header>
    {locations.length>1&&<label className="wf-cash-branch">{t('Sucursal','Branch')}<select value={locationId} disabled={busy} onChange={event=>{setRegister(null);setClosings(null);go('');setLocationId(event.target.value)}}>{locations.map(location=><option key={location.id} value={location.id}>{location.name}</option>)}</select></label>}
    {notice&&<p role="status" className="wf-cash-notice">{notice}{!open&&last&&'differenceCents' in last&&` ${result(last.differenceCents)}.`}</p>}
    {error&&<div role="alert"><p>{error}</p>{!register&&<button type="button" onClick={()=>void read()}>{t('Reintentar','Retry')}</button>}</div>}
    {register&&<div className="wf-cash-actions" role="group" aria-label={t('Acciones de la caja','Register actions')}>
      {open?<>
        <button type="button" aria-expanded={step==='close'} onClick={()=>go('close')}>{t('Cerrar caja','Close register')}</button>
        <button type="button" aria-expanded={step==='movement'} onClick={()=>go('movement')}>{t('Entrada o salida','Cash in or out')}</button>
        {register.manager&&<button type="button" aria-expanded={step==='detail'} onClick={()=>go('detail')}>{t('Ver detalle','View detail')}</button>}
      </>:<button type="button" aria-expanded={step==='open'} onClick={()=>go('open')}>{t('Abrir caja','Open register')}</button>}
      {register.manager&&last&&<button type="button" aria-expanded={step==='history'} onClick={()=>void history()}>{t('Cierres anteriores','Earlier closings')}</button>}
    </div>}

    {step==='open'&&<form className="wf-cash-form" onSubmit={submit('open')}>
      <p>{t('Cuenta el efectivo con el que empiezas.','Count the cash you start with.')}{last&&' '+t(`En el último cierre se contaron ${money(last.countedCents)}.`,`${money(last.countedCents)} was counted at the last closing.`)}</p>
      {field(t('Efectivo para comenzar $','Starting cash $'))}
      <button type="submit" disabled={busy}>{busy?t('Guardando…','Saving…'):t('Empezar turno','Start shift')}</button>
    </form>}
    {step==='movement'&&open&&<form className="wf-cash-form" onSubmit={submit('movement')}>
      <label>{t('Qué pasó','What happened')}<select value={kind} onChange={event=>setKind(event.target.value as MovementKind)}>{(Object.keys(kinds) as MovementKind[]).map(key=><option key={key} value={key}>{kinds[key]}</option>)}</select></label>
      {field(t('Cantidad $','Amount $'))}
      <label>{t('Motivo','Reason')}<input required maxLength={160} value={note} onChange={event=>setNote(event.target.value)}/></label>
      <button type="submit" disabled={busy}>{busy?t('Guardando…','Saving…'):t('Guardar movimiento','Save movement')}</button>
    </form>}
    {waiting&&!error&&<p role="status">{t('Sumando los cobros…','Adding up payments…')}</p>}
    {detailed&&open&&totals&&<Totals totals={totals} openingCents={open.openingCents} outside={register?.outside} es={es} money={money}/>}
    {step==='close'&&open&&!waiting&&<form className="wf-cash-form" onSubmit={submit('close')}>
      <p>{t('Cuenta todo el efectivo que hay en la caja, con el cambio incluido.','Count all the cash in the drawer, including the starting cash.')}</p>
      {field(t('Efectivo contado $','Counted cash $'))}
      {totals&&Number.isSafeInteger(counted)&&<p role="status" className="wf-cash-result">{result(counted-totals.expectedCents)}</p>}
      <label>{t('Nota (opcional)','Note (optional)')}<input maxLength={300} value={note} onChange={event=>setNote(event.target.value)}/></label>
      <button type="submit" disabled={busy}>{busy?t('Guardando…','Saving…'):t('Guardar cierre','Save closing')}</button>
    </form>}
    {step==='detail'&&open&&totals&&<>
      <section className="wf-an-detail"><h3>{t('Cobros en efectivo','Cash payments')} · {totals.sales.length}</h3>
        {totals.sales.length?<ul>{totals.sales.slice(0,50).map(row=><li key={row.id}><span><strong>{row.name||t('Sin nombre','No name')}</strong><small>{when(row.at)} · {row.kind==='booking'?t('Cita','Appointment'):t('Orden','Order')}</small></span><b>{money(row.cashCents)}</b></li>)}</ul>:<p>{t('Todavía no hay cobros en efectivo.','No cash payments yet.')}</p>}
        {totals.sales.length>50&&<p>{t(`Se muestran los 50 más recientes de ${totals.sales.length}.`,`Showing the latest 50 of ${totals.sales.length}.`)}</p>}</section>
      <Movements rows={open.movements} kinds={kinds} es={es} money={money} when={when}/>
    </>}
    {step==='history'&&(closings?<ul className="wf-cash-history">{closings.map(row=><li key={row.id}><details><summary><div><strong>{when(row.closedAt)}</strong><small>{t('Contado','Counted')} {money(row.countedCents)} · {row.closedBy}</small></div><b>{result(row.differenceCents)}</b></summary>
      <Totals totals={row} openingCents={row.openingCents} outside={row.outside} es={es} money={money}/>
      {row.note&&<p>{t('Nota','Note')}: {row.note}</p>}
      <Movements rows={row.movements} kinds={kinds} es={es} money={money} when={when}/>
    </details></li>)}</ul>:!error&&<p role="status">{t('Cargando cierres…','Loading closings…')}</p>)}
  </PortalPanel>
}

function Totals({totals,openingCents,outside,es,money}:{totals:CashTotals;openingCents:number;outside?:Group|null;es:boolean;money:(cents:number)=>string}){
  const t=(sp:string,en:string)=>es?sp:en,{methods}=totals
  const alerts:[Group|null|undefined,string][]=[
    [totals.unspecified,t('en cobros en persona sin decir cómo pagaron. Si fue efectivo, no está sumado.','in in-person payments with no payment method. If it was cash, it is not included.')],
    [totals.unassigned,t('en efectivo sin sucursal. No está sumado.','in cash with no branch. It is not included.')],
    [outside,t('en efectivo cobrado con la caja cerrada. No está sumado.','in cash taken while the register was closed. It is not included.')]]
  return <>
    <div className="ca-v3-metrics">
      <article><small>{t('COMENZÓ CON','STARTED WITH')}</small><strong>{money(openingCents)}</strong></article>
      <article><small>{t('COBROS EN EFECTIVO','CASH PAYMENTS')}</small><strong>{money(totals.cashCents)}</strong></article>
      <article><small>{t('ENTRADAS Y SALIDAS','CASH IN AND OUT')}</small><strong>{money(totals.inCents-totals.outCents)}</strong></article>
      <article><small>{t('DEBE HABER','SHOULD HAVE')}</small><strong>{money(totals.expectedCents)}</strong></article>
    </div>
    <p className="wf-an-note">{t('Cobros del turno','Shift payments')}: {totals.count}. {t('Tarjeta','Card')} {money(methods.card)} · ATH Móvil {money(methods.ath)} · {t('Efectivo','Cash')} {money(methods.cash)}{methods.other>0&&` · ${t('Sin especificar','Not specified')} ${money(methods.other)}`}</p>
    {alerts.map(([group,label],index)=>group&&group.count>0&&<p key={index} className="wf-cash-alert"><strong>{money(group.cents)}</strong> {label}</p>)}
  </>
}
function Movements({rows,kinds,es,money,when}:{rows:CashMovement[];kinds:Record<MovementKind,string>;es:boolean;money:(cents:number)=>string;when:(value:string)=>string}){
  if(!rows.length)return null
  return <section className="wf-an-detail"><h3>{es?'Entradas y salidas':'Cash in and out'} · {rows.length}</h3><ul>{rows.map(row=><li key={row.id}><span><strong>{kinds[row.kind]}</strong><small>{when(row.at)} · {row.by} · {row.note}</small></span><b>{row.kind==='in'?'+':'−'}{money(row.cents)}</b></li>)}</ul></section>
}
