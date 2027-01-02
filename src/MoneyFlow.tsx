import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react'
import {cashEntryId,shiftMonth,MONTHS,type MoneyExpense,type MoneyFlowReport,type MoneyMonth} from '../shared/money-flow.mjs'
import {localClock} from '../shared/business-analytics.mjs'
import {PortalPanel} from './PortalPanel'
import {useWorkspaceApi} from './training/workspace-services'
import './business-analytics.css'
import './money-flow.css'

type Lang='es'|'en'
type Product={id:string;type:string;name?:string;nameEs?:string;nameEn?:string}
const FIRST=5

/** What came in, what went out and what is left each month. Expenses are written in the accounting ledger. */
export default function MoneyFlow({siteId,lang,catalog,timeZone='America/Puerto_Rico',onChange}:{siteId:string;lang:Lang;catalog:Product[];timeZone?:string;onChange?:()=>void}) {
  const api=useWorkspaceApi(),es=lang==='es',t=(sp:string,en:string)=>es?sp:en,locale=es?'es-PR':'en-US'
  const today=localClock(timeZone)(Date.now())!.day,products=catalog.filter(item=>item.type==='product')
  const [end,setEnd]=useState(''),[month,setMonth]=useState(''),[data,setData]=useState<{report:MoneyFlowReport;revision:number}|null>(null)
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
  const [adding,setAdding]=useState(false),[kind,setKind]=useState<'operations'|'inventory_purchase'>('operations'),[item,setItem]=useState('')
  const [repeats,setRepeats]=useState(false),[changing,setChanging]=useState('')
  const [fixing,setFixing]=useState(''),[all,setAll]=useState(false)
  const reads=useRef(0),attempt=useRef<{key:string;id:string}|null>(null)
  const read=useCallback(async()=>{
    const turn=++reads.current
    try {
      const result=await api('/.netlify/functions/client-money-flow?'+new URLSearchParams({siteId,...(end?{end}:{})}))
      if(turn!==reads.current)return
      if(!Array.isArray(result.report?.months))throw new Error()
      setData({report:result.report,revision:result.revision})
      return result.revision as number
    }catch(reason){if(turn===reads.current){setData(null);setError(reason instanceof Error&&reason.message||t('No se pudieron cargar los números.','The numbers could not be loaded.'))}}
  },[api,siteId,end])
  useEffect(()=>{setData(null);setError('');void read();return()=>{reads.current++}},[read])

  const money=(cents:number)=>new Intl.NumberFormat(locale,{style:'currency',currency:'USD'}).format(cents/100)
  const monthName=(value:string,style:'long'|'short'='long')=>new Intl.DateTimeFormat(locale,{timeZone:'UTC',month:style,...(style==='long'?{year:'numeric'}:{})}).format(new Date(value+'-15T12:00:00Z'))
  const dayName=(value:string)=>new Intl.DateTimeFormat(locale,{timeZone:'UTC',day:'numeric',month:'short'}).format(new Date(value+'T12:00:00Z'))
  const report=data?.report,row:MoneyMonth|undefined=report&&(report.months.find(value=>value.month===month)||report.months[report.months.length-1])
  const label=(entry:{category:MoneyExpense['category'];name:string})=>entry.category==='team'?t('Pagos al equipo','Payments to the team'):entry.name
  // The same answer keeps its identifier, so a retry is never written twice.
  const write=async(value:Record<string,unknown>,done:string,fixedId='')=>{
    if(busy||!data)return false
    const key=JSON.stringify(value)
    if(attempt.current?.key!==key)attempt.current={key,id:fixedId||crypto.randomUUID()}
    setBusy(true);setError('');setNotice('')
    try {
      const id=attempt.current.id,send=(revision:number)=>api('/.netlify/functions/client-business-accounting',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,revision,id,...value})})
      // An assigned sale or another person may have changed the ledger first; the server checks this again.
      try{await send(data.revision)}catch(reason){const latest=(reason as {status?:number})?.status===409?await read():undefined;if(latest===undefined)throw reason;await send(latest)}
      attempt.current=null;setNotice(done);onChange?.();await read();return true
    }catch(reason){
      setError(reason instanceof Error?reason.message:t('No se pudo guardar.','It could not be saved.'))
      await read();return false
    }finally{setBusy(false)}
  }
  const save=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault()
    const form=new FormData(event.currentTarget),date=String(form.get('date')),amountCents=Math.round(Number(form.get('amount'))*100),buying=kind==='inventory_purchase',description=String(form.get('description')).trim()
    if(!(amountCents>0))return setError(t('Escribe cuánto pagaste.','Enter how much you paid.'))
    const saved=repeats&&!buying?await write({type:'recurring',description,amountCents,date},t('Gasto fijo guardado. Se anotará solo cada mes.','Fixed expense saved. It will be written every month.'))
      :await write({type:'expense',category:kind,description,amountCents,date,itemId:buying?item:'',quantity:buying&&item?Number(form.get('quantity')):0},t('Gasto guardado.','Expense saved.'))
    if(!saved)return
    setAdding(false);setItem('');setKind('operations');setRepeats(false)
    if(report&&date.slice(0,7)>=report.first&&date.slice(0,7)<=report.last)setMonth(date.slice(0,7))
  }
  const change=async(event:FormEvent<HTMLFormElement>,id:string)=>{
    event.preventDefault()
    const amountCents=Math.round(Number(new FormData(event.currentTarget).get('amount'))*100)
    if(!(amountCents>0))return setError(t('Escribe cuánto pagas.','Enter how much you pay.'))
    if(await write({type:'recurring',replacesId:id,amountCents,date:today},t('Cantidad cambiada de hoy en adelante.','Amount changed from today on.')))setChanging('')
  }
  const fix=async(event:FormEvent<HTMLFormElement>,entry:MoneyExpense)=>{
    event.preventDefault()
    if(await write({type:'void',targetId:entry.id,note:String(new FormData(event.currentTarget).get('note')).trim(),date:today},t('Gasto quitado. La corrección queda en el historial.','Expense removed. The correction stays in the history.')))setFixing('')
  }
  const top=report?Math.max(1,...report.months.flatMap(value=>[value.inCents,value.outCents])):1
  const shown=row?all?row.expenses:row.expenses.slice(0,FIRST):[],most=Math.max(1,row?.groups[0]?.cents||0)
  const move=(amount:number)=>{setMonth('');setNotice('');setFixing('');setEnd(shiftMonth(report!.last,amount))}
  return <PortalPanel className="ca-panel wf-money"><header><h2>{t('Ingresos contra gastos','Income against expenses')}</h2><p>{t('Lo que entró, lo que salió y lo que te queda cada mes.','What came in, what went out and what is left each month.')}</p></header>
    {notice&&<p role="status">{notice}</p>}
    {error&&<div role="alert"><p>{error}</p>{!data&&<button type="button" onClick={()=>{setError('');void read()}}>{t('Reintentar','Try again')}</button>}</div>}
    {!data&&!error&&<p role="status">{t('Calculando…','Calculating…')}</p>}
    {report&&row&&<>
      <div className="wf-money-chart">
        <p className="wf-money-legend"><span><i className="is-in"/>{t('Entró','In')}</span><span><i className="is-out"/>{t('Salió','Out')}</span></p>
        <div role="group" aria-label={t('Elige un mes','Choose a month')}>{report.months.map(value=>{
          const detail=`${monthName(value.month)}: ${t('entró','in')} ${money(value.inCents)}, ${t('salió','out')} ${money(value.outCents)}, ${t('queda','left')} ${money(value.leftCents)}`
          return <button key={value.month} type="button" className="wf-money-month" title={detail} aria-label={detail} aria-pressed={value.month===row.month} onClick={()=>{setMonth(value.month);setFixing('');setAll(false);setNotice('')}}>
            <span aria-hidden="true"><i className="is-in" style={{height:`${Math.max(0,value.inCents)/top*100}%`}}/><i className="is-out" style={{height:`${value.outCents/top*100}%`}}/></span><b>{monthName(value.month,'short').replace('.','')}</b></button>
        })}</div>
        <div className="wf-money-move"><button type="button" onClick={()=>move(-MONTHS)}>{t('Meses anteriores','Earlier months')}</button>{report.last<report.current&&<button type="button" onClick={()=>move(MONTHS)}>{t('Meses siguientes','Later months')}</button>}</div>
      </div>
      <h3 className="wf-money-name">{monthName(row.month)}{row.partial&&` · ${t('hasta hoy','so far')}`}</h3>
      <div className="ca-v3-metrics">
        <article><small>{t('ENTRÓ','CAME IN')}</small><strong>{money(row.inCents)}</strong><span>{t('Ventas','Sales')} {money(row.orderCents)} · {t('Citas','Appointments')} {money(row.bookingCents)}</span></article>
        <article><small>{t('SALIÓ','WENT OUT')}</small><strong>{money(row.outCents)}</strong><span>{row.expenses.length===1?t('1 gasto anotado','1 expense written'):t(`${row.expenses.length} gastos anotados`,`${row.expenses.length} expenses written`)}</span></article>
        <article><small>{row.leftCents<0?t('FALTÓ','SHORT BY'):t('TE QUEDA','LEFT')}</small><strong>{money(Math.abs(row.leftCents))}</strong><span>{row.leftCents<0?t('Salió más de lo que entró','More went out than came in'):row.inCents>0?t(`${Math.round(row.leftCents/row.inCents*100)}% de lo que entró`,`${Math.round(row.leftCents/row.inCents*100)}% of what came in`):t('Sin ingresos','No income')}</span></article>
      </div>
      {row.expenses.length===0&&<p><strong>{t('No hay gastos anotados en este mes.','No expenses are written for this month.')}</strong> {t('Anota renta, luz, mercancía y otros pagos para saber cuánto te queda de verdad.','Write down rent, power, goods and other payments to know what is really left.')}</p>}
      {adding?<form className="wf-money-form" onSubmit={event=>void save(event)}>
        <label>{t('¿Qué pagaste?','What did you pay for?')}<input name="description" required maxLength={300} autoFocus list="wf-money-ideas"/></label>
        <datalist id="wf-money-ideas">{(es?['Renta','Luz','Agua','Internet y teléfono','Publicidad','Seguro','Limpieza']:['Rent','Power','Water','Internet and phone','Advertising','Insurance','Cleaning']).map(value=><option key={value} value={value}/>)}</datalist>
        <label>{t('Cantidad $','Amount $')}<input name="amount" type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" required/></label>
        <label>{t('Fecha del pago','Payment date')}<input name="date" type="date" required max={today} defaultValue={row.partial?today:row.month+'-01'}/></label>
        <label>{t('Tipo','Type')}<select value={kind} onChange={event=>setKind(event.target.value as typeof kind)}><option value="operations">{t('Gasto del negocio','Business expense')}</option><option value="inventory_purchase">{t('Compra de mercancía','Goods to sell')}</option></select></label>
        {kind==='inventory_purchase'&&products.length>0&&<label>{t('Producto (opcional)','Product (optional)')}<select value={item} onChange={event=>setItem(event.target.value)}><option value="">{t('Varios o ninguno','Several or none')}</option>{products.map(value=><option key={value.id} value={value.id}>{(es?value.nameEs:value.nameEn)||value.name||value.nameEn||value.nameEs}</option>)}</select></label>}
        {kind==='inventory_purchase'&&item&&<label>{t('Unidades compradas','Units bought')}<input name="quantity" type="number" inputMode="numeric" min="1" max="1000000" step="1" required/><small>{t('Guarda el costo por unidad. No cambia el inventario.','Saves the cost per unit. It does not change your stock.')}</small></label>}
        {kind==='operations'&&<label className="wf-money-repeat"><input type="checkbox" checked={repeats} onChange={event=>setRepeats(event.target.checked)}/><span>{t('Se repite todos los meses','Repeats every month')}<small>{t('Renta, luz, internet… Se anota solo el mismo día de cada mes.','Rent, power, internet… It is written by itself on the same day each month.')}</small></span></label>}
        <div><button type="submit" disabled={busy}>{busy?t('Guardando…','Saving…'):t('Guardar gasto','Save expense')}</button><button type="button" disabled={busy} onClick={()=>{setAdding(false);setRepeats(false);setError('')}}>{t('Cancelar','Cancel')}</button></div>
      </form>:<button type="button" disabled={busy} onClick={()=>{setAdding(true);setNotice('');setError('')}}>{t('Anotar un gasto','Add an expense')}</button>}
      {report.recurring.length>0&&<section><h3>{t('Gastos fijos','Fixed expenses')} · {money(report.recurring.reduce((total,entry)=>total+entry.cents,0))} {t('al mes','a month')}</h3><ul>{report.recurring.map(entry=><li key={entry.id}><span><strong>{entry.description}</strong><small>{money(entry.cents)} · {t('Próximo','Next')}: {dayName(entry.next)}</small></span>
        {changing!==entry.id&&<div className="wf-money-actions"><button type="button" disabled={busy} aria-label={`${t('Cambiar','Change')}: ${entry.description}, ${money(entry.cents)}`} onClick={()=>{setChanging(entry.id);setNotice('');setError('')}}>{t('Cambiar','Change')}</button><button type="button" disabled={busy} aria-label={`${t('Detener','Stop')}: ${entry.description}, ${money(entry.cents)}`} onClick={()=>{if(window.confirm(t(`¿Dejar de repetir ${entry.description}? Los meses ya anotados se quedan.`,`Stop repeating ${entry.description}? The months already written stay.`)))void write({type:'recurring_stop',targetId:entry.id,date:today},t('Ya no se repite.','It no longer repeats.'))}}>{t('Detener','Stop')}</button></div>}
        {changing===entry.id&&<form className="wf-money-form" onSubmit={event=>void change(event,entry.id)}><label>{t('Nueva cantidad $','New amount $')}<input name="amount" type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" required autoFocus defaultValue={(entry.cents/100).toFixed(2)}/><small>{t('Los meses anteriores no cambian.','Earlier months do not change.')}</small></label><div><button type="submit" disabled={busy}>{busy?t('Guardando…','Saving…'):t('Guardar cantidad','Save amount')}</button><button type="button" disabled={busy} onClick={()=>setChanging('')}>{t('Cancelar','Cancel')}</button></div></form>}</li>)}</ul></section>}
      {row.cash.length>0&&<section><h3>{t('Gastos de la caja sin anotar','Register expenses not written yet')}</h3><p>{t('Se pagaron con efectivo de la caja y todavía no se restan aquí. Añádelos solo si no los anotaste ya.','They were paid with cash from the register and are not deducted here yet. Add them only if you have not written them already.')}</p>
        <ul>{row.cash.map(entry=><li key={entry.id}><span><strong>{entry.note}</strong><small>{dayName(entry.date)} · {money(entry.cents)}</small></span><button type="button" disabled={busy} aria-label={`${t('Añadir','Add')}: ${entry.note}, ${money(entry.cents)}`} onClick={()=>void write({type:'expense',category:'operations',description:entry.note,amountCents:entry.cents,quantity:0,date:entry.date},t('Gasto añadido.','Expense added.'),cashEntryId(entry.id))}>{t('Añadir','Add')}</button></li>)}</ul></section>}
      {row.groups.length>0&&<section><h3>{t('En qué se fue','Where it went')}</h3><ul className="wf-an-bars">{row.groups.slice(0,FIRST).map(group=><li key={group.key}><div><span className="wf-an-bar-text"><span>{label(group)}{group.count>1&&<small>{t(`${group.count} pagos`,`${group.count} payments`)}</small>}</span><strong>{money(group.cents)}</strong></span><span className="wf-an-track" aria-hidden="true"><i style={{width:`${group.cents/most*100}%`}}/></span></div></li>)}</ul></section>}
      {row.expenses.length>0&&<section><h3>{t('Gastos del mes','Expenses this month')}</h3><ul>{shown.map(entry=><li key={entry.id}><span><strong>{entry.description||label({category:entry.category,name:''})}</strong><small>{dayName(entry.date)} · {money(entry.cents)}{entry.fixed&&` · ${t('Fijo','Fixed')}`}{entry.category==='inventory_purchase'&&` · ${t('Mercancía','Goods')}`}{entry.category==='team'&&` · ${t('Pago al equipo','Team payment')}`}</small></span>
        {entry.fixable&&fixing!==entry.id&&<div className="wf-money-actions">{row.partial&&!entry.fixed&&entry.category==='operations'&&!report.recurring.some(value=>value.description.toLowerCase()===entry.description.toLowerCase())&&<button type="button" disabled={busy} aria-label={`${t('Repetir cada mes','Repeat monthly')}: ${entry.description}, ${money(entry.cents)}`} onClick={()=>void write({type:'recurring',fromId:entry.id,date:entry.date},t('Gasto fijo guardado. Se anotará solo cada mes.','Fixed expense saved. It will be written every month.'))}>{t('Repetir cada mes','Repeat monthly')}</button>}<button type="button" disabled={busy} aria-label={`${t('Quitar','Remove')}: ${entry.description}, ${money(entry.cents)}`} onClick={()=>{setFixing(entry.id);setNotice('');setError('')}}>{t('Quitar','Remove')}</button></div>}
        {fixing===entry.id&&<form className="wf-money-form" onSubmit={event=>void fix(event,entry)}><label>{t('¿Por qué lo quitas?','Why are you removing it?')}<input name="note" required maxLength={300} autoFocus/></label><div><button type="submit" disabled={busy}>{busy?t('Guardando…','Saving…'):t('Quitar gasto','Remove expense')}</button><button type="button" disabled={busy} onClick={()=>setFixing('')}>{t('Cancelar','Cancel')}</button></div></form>}</li>)}</ul>
        {row.expenses.length>FIRST&&<button type="button" aria-expanded={all} onClick={()=>setAll(value=>!value)}>{all?t('Ver menos','Show less'):t(`Ver ${row.expenses.length-FIRST} más`,`Show ${row.expenses.length-FIRST} more`)}</button>}</section>}
      <p className="wf-an-note">{t('Lo que entró son pagos menos reembolsos, sin IVU ni propinas.','What came in is payments less refunds, without sales tax or tips.')}{(row.taxCents>0||row.tipCents>0)&&' '+t(`Aparte cobraste ${money(row.taxCents)} de IVU y ${money(row.tipCents)} de propinas.`,`Apart from that you collected ${money(row.taxCents)} in sales tax and ${money(row.tipCents)} in tips.`)}{row.usedCents>0&&' '+t(`Materiales usados por ${money(row.usedCents)} no se restan otra vez.`,`Materials used, ${money(row.usedCents)}, are not deducted again.`)} {t('Solo cuenta los gastos que anotas; no es una planilla ni sustituye a tu contable.','It only counts the expenses you write down; it is not a tax return and does not replace your accountant.')}{report.otherCurrency>0&&' '+t(`${report.otherCurrency} registros en otra moneda no se suman.`,`${report.otherCurrency} records in another currency are not included.`)}</p>
    </>}
  </PortalPanel>
}
