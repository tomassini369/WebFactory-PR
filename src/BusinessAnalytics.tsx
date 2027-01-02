import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {localClock,shiftDay,type AnalyticsReport,type AppointmentRow,type SaleRow} from '../shared/business-analytics.mjs'
import AssignSales from './AssignSales'
import {PortalPanel} from './PortalPanel'
import {recordLabel} from './RecordFilters'
import RevenueChart from './RevenueChart'
import {useWorkspaceApi} from './training/workspace-services'
import './business-analytics.css'

type Lang='es'|'en'
type Row=SaleRow|AppointmentRow
type Detail={panel:string;id:string;title:string;rows:Row[]}
const PRESETS=[1,7,30]

export default function BusinessAnalytics({siteId,lang,timeZone='America/Puerto_Rico',onLedger}:{siteId:string;lang:Lang;timeZone?:string;onLedger?:()=>void}){
  const api=useWorkspaceApi(),es=lang==='es',t=(sp:string,en:string)=>es?sp:en,locale=es?'es-PR':'en-US'
  const today=()=>localClock(timeZone)(Date.now())!.day
  const [preset,setPreset]=useState(7)
  const [range,setRange]=useState(()=>({from:shiftDay(today(),-6),to:today()}))
  const [report,setReport]=useState<AnalyticsReport|null>(null)
  const [error,setError]=useState(''),[retry,setRetry]=useState(0)
  const [weekday,setWeekday]=useState<number|null>(null)
  const [detail,setDetail]=useState<Detail|null>(null)
  const [saving,setSaving]=useState(false),[teamError,setTeamError]=useState(''),[teamNotice,setTeamNotice]=useState('')
  const turn=useRef(0),attempt=useRef<{key:string;id:string}|null>(null)
  useEffect(()=>{
    let active=true
    turn.current++;setTeamError('');setTeamNotice('')
    setReport(null);setError('');setDetail(null);setWeekday(null)
    void api('/.netlify/functions/client-analytics?'+new URLSearchParams({siteId,...range}))
      .then(result=>{if(!active)return;if(!Array.isArray(result.report?.sales))throw new Error(t('No se pudieron cargar los resultados.','Results could not be loaded.'));setReport(result.report)})
      .catch(reason=>{if(active)setError(reason instanceof Error?reason.message:t('No se pudieron cargar los resultados.','Results could not be loaded.'))})
    return()=>{active=false}
  },[api,siteId,range,retry])

  const money=(cents:number)=>new Intl.NumberFormat(locale,{style:'currency',currency:'USD'}).format(cents/100)
  const format=(day:string,options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(locale,{timeZone:'UTC',...options}).format(new Date(day+'T12:00:00Z'))
  const date=(day:string)=>format(day,{day:'numeric',month:'short',year:'numeric'})
  const period=(from:string,to:string)=>from===to?date(from):`${date(from)} – ${date(to)}`
  const hourName=(hour:number)=>new Intl.DateTimeFormat(locale,{timeZone:'UTC',hour:'numeric'}).format(new Date(Date.UTC(2026,0,4,hour)))
  const shortHour=(hour:number)=>`${hour%12||12}${hour<12?'a':'p'}`
  const dayName=(index:number,style:'long'|'short'='long')=>new Intl.DateTimeFormat(locale,{timeZone:'UTC',weekday:style}).format(new Date(Date.UTC(2026,0,4+index,12)))
  const choose=(days:number)=>{setPreset(days);setRange({from:shiftDay(today(),1-days),to:today()})}
  const open=(panel:string,id:string,title:string,rows:Row[])=>setDetail(current=>current?.id===id&&current.panel===panel?null:{panel,id,title,rows})
  const paying=useMemo(()=>report?.sales.filter(row=>row.netCents>0)||[],[report])
  const activity=useMemo<Row[]>(()=>report?[...paying.filter(row=>row.kind==='order'),...report.appointments.filter(row=>row.state!=='cancelled')]:[],[report,paying])
  const change=report&&report.previous.netCents>0?Math.round((report.totals.netCents-report.previous.netCents)/report.previous.netCents*100):null
  // Numbers are read again without emptying the screen.
  const refresh=async()=>{
    const current=turn.current,result=await api('/.netlify/functions/client-analytics?'+new URLSearchParams({siteId,...range}))
    if(!Array.isArray(result.report?.sales))throw new Error(t('No se pudieron cargar los resultados.','Results could not be loaded.'))
    if(current===turn.current){setReport(result.report);setDetail(null)}
    return result.report as AnalyticsReport
  }
  const writeTeam=async(value:Record<string,string>,done:string)=>{
    if(saving||!report?.team)return
    const key=JSON.stringify(value)
    // The same answer keeps its identifier, so a retry is never written twice.
    if(attempt.current?.key!==key)attempt.current={key,id:crypto.randomUUID()}
    const id=attempt.current.id,send=(revision:number)=>api('/.netlify/functions/client-business-accounting',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,revision,id,date:today(),...value})})
    setSaving(true);setTeamError('');setTeamNotice('')
    try {
      // Another expense or assignment may have come first; the server checks this one again.
      try{await send(report.team.revision)}catch(reason){if((reason as {status?:number})?.status!==409)throw reason;await send((await refresh()).team?.revision||0)}
      attempt.current=null;setTeamNotice(done);onLedger?.();await refresh()
    }catch(reason){setTeamError(reason instanceof Error?reason.message:t('No se pudo guardar.','It could not be saved.'))}
    finally{setSaving(false)}
  }
  const release=(row:SaleRow)=>void writeTeam({type:'void',targetId:row.allocation!,note:t('Asignación quitada desde Resultados','Assignment removed from Business results')},t('Asignación quitada.','Assignment removed.'))
  const list=(panel:string)=>detail?.panel===panel&&<DetailRows key={detail.id} detail={detail} lang={lang} timeZone={timeZone} onClose={()=>setDetail(null)} busy={saving} onRelease={panel==='team'?release:undefined}/>
  const bars=(panel:string,rows:[id:string,label:string,value:string,size:number,rows:Row[],note?:string][])=>{
    const max=Math.max(1,...rows.map(row=>row[3]))
    return <ul className="wf-an-bars">{rows.map(([id,label,value,size,source,note])=>{
      const content=<><span className="wf-an-bar-text"><span>{label}{note&&<small>{note}</small>}</span><strong>{value}</strong></span><span className="wf-an-track" aria-hidden="true"><i style={{width:`${Math.max(0,size)/max*100}%`}}/></span></>
      return <li key={id}>{source.length?<button type="button" aria-expanded={detail?.panel===panel&&detail.id===id} onClick={()=>open(panel,id,label,source)}>{content}</button>:<div>{content}</div>}</li>
    })}</ul>
  }
  const see=(panel:string,id:string,title:string,rows:Row[],label:string)=>rows.length>0&&<button type="button" className="wf-an-see" aria-expanded={detail?.panel===panel&&detail.id===id} onClick={()=>open(panel,id,title,rows)}>{label}</button>

  const header=<PortalPanel className="ca-panel wf-analytics">
    <header><h2>{t('Analítica','Analytics')}</h2><p>{t('Ventas y citas de todo tu historial, por fecha. Toca un número para ver qué lo forma.','Sales and appointments from your full history, by date. Tap a number to see what it includes.')}</p></header>
    <div className="wf-an-periods" role="group" aria-label={t('Período','Period')}>
      {PRESETS.map(days=><button type="button" key={days} aria-pressed={preset===days} onClick={()=>choose(days)}>{days===1?t('Hoy','Today'):t(`${days} días`,`${days} days`)}</button>)}
      <button type="button" aria-pressed={preset===0} onClick={()=>setPreset(0)}>{t('Fechas','Dates')}</button>
    </div>
    {preset===0&&<form className="wf-an-dates" onSubmit={event=>{
      event.preventDefault()
      const data=new FormData(event.currentTarget),from=String(data.get('from')),to=String(data.get('to'))
      setRange({from,to})
    }}>
      <label>{t('Desde','From')}<input type="date" name="from" required max={today()} defaultValue={range.from}/></label>
      <label>{t('Hasta','To')}<input type="date" name="to" required defaultValue={range.to}/></label>
      <button type="submit">{t('Ver fechas','View dates')}</button>
    </form>}
    <p className="wf-an-range">{period(range.from,range.to)}</p>
    {error?<div role="alert"><p>{error}</p><button type="button" onClick={()=>setRetry(value=>value+1)}>{t('Reintentar','Retry')}</button></div>
      :!report?<p role="status">{t('Calculando resultados…','Calculating results…')}</p>:<>
      <div className="ca-v3-metrics">
        <article><small>{t('VENTAS NETAS','NET SALES')}</small><strong>{money(report.totals.netCents)}</strong>
          <span>{change===null?t('Sin ventas en el período anterior','No sales in the previous period'):`${change>0?'▲':change<0?'▼':'='} ${Math.abs(change)}% ${t('contra','versus')} ${money(report.previous.netCents)}`}</span></article>
        <article><small>{t('COBROS','PAYMENTS')}</small><strong>{report.totals.count}</strong><span>{t('Antes','Before')}: {report.previous.count}</span>{see('sales','payments',t('Cobros','Payments'),paying,t('Ver cobros','View payments'))}</article>
        <article><small>{t('PROMEDIO POR COBRO','AVERAGE PAYMENT')}</small><strong>{money(report.totals.averageCents)}</strong><span>{t('Antes','Before')}: {money(report.previous.averageCents)}</span></article>
        <article><small>{t('REEMBOLSOS','REFUNDS')}</small><strong>{money(report.totals.refundCents)}</strong><span>{t('Ya descontados','Already deducted')}</span>{see('sales','refunds',t('Reembolsos','Refunds'),report.sales.filter(row=>row.refundCents>0),t('Ver reembolsos','View refunds'))}</article>
      </div>
      <RevenueChart lang={lang} label={t('Ventas netas por período','Net sales by period')} hint={t('Toca una barra para ver sus ventas.','Select a bar to see its sales.')} days={report.chart.points.map(point=>{
        const unit=report.chart.unit
        return {key:point.key,amount:point.netCents,upcoming:unit!=='hour'&&point.from>today(),
          label:unit==='hour'?shortHour(Number(point.key)):unit==='month'?format(point.from,{month:'short'}):report.chart.points.length<=7&&unit==='day'?format(point.from,{weekday:'short'}):format(point.from,{day:'numeric',month:'numeric'}),
          dateLabel:unit==='hour'?hourName(Number(point.key)):period(point.from,point.to)}
      })} onSelect={key=>{
        const point=report.chart.points.find(item=>item.key===key)!,hour=report.chart.unit==='hour'
        const rows=report.sales.filter(row=>row.netCents>0&&(hour?row.hour===Number(key):row.day>=point.from&&row.day<=point.to))
        setDetail({panel:'sales',id:'bar-'+key,title:hour?hourName(Number(key)):period(point.from,point.to),rows})
      }}/>
      {list('sales')}
      <p className="wf-an-note">{t('Pagos menos reembolsos. Incluye impuestos y propinas. El reembolso se descuenta del día de la venta.','Payments less refunds. Includes taxes and tips. A refund is deducted from the day of the sale.')} {t('Se compara con','Compared with')} {period(report.previous.from,report.previous.to)}{report.partial&&t(', hasta esta misma hora',', up to this same time')}.{report.otherCurrency>0&&' '+t(`${report.otherCurrency} registros en otra moneda no se suman.`,`${report.otherCurrency} records in another currency are not included.`)}</p>
    </>}
  </PortalPanel>
  if(!report)return header

  const byDay=report.busy.map(hours=>hours.reduce((sum,value)=>sum+value,0))
  const byHour=Array.from({length:24},(_,hour)=>report.busy.reduce((sum,hours,index)=>sum+(weekday===null||weekday===index?hours[hour]:0),0))
  const used=report.busy.flatMap(hours=>hours.flatMap((value,hour)=>value?[hour]:[]))
  const first=Math.min(...used),last=Math.max(...used)
  let peak={weekday:0,hour:0,value:0}
  report.busy.forEach((hours,index)=>hours.forEach((value,hour)=>{if(value>peak.value)peak={weekday:index,hour,value}}))
  const states=(['completed','upcoming','open','no_show','cancelled'] as const).map(state=>({state,rows:report.appointments.filter(row=>row.state===state)}))
  const lost=report.bookings.noShowCents+report.bookings.cancelledCents
  const visitors=[...paying,...report.appointments.filter(row=>row.state==='completed')]
  const methodNames={card:t('Tarjeta','Card'),ath:'ATH Móvil',cash:t('Efectivo','Cash'),other:t('En persona, sin especificar','In person, not specified')}
  return <>{header}
    <PortalPanel className="ca-panel wf-analytics"><header><h2>{t('Días y horas más ocupados','Busiest days and hours')}</h2><p>{peak.value?t(`Tu mejor momento: ${dayName(peak.weekday)}, ${hourName(peak.hour)}`,`Your busiest time: ${dayName(peak.weekday)}, ${hourName(peak.hour)}`):t('Aún no hay actividad en este período.','No activity in this period yet.')}</p></header>
      {peak.value>0&&<>
        <h3>{t('Por día','By day')}</h3>
        <RevenueChart lang={lang} countLabel={t('Ventas y citas','Sales and appointments')} hint={t('Toca un día para ver sus horas.','Select a day to see its hours.')} days={byDay.map((amount,index)=>({key:String(index),label:dayName(index,'short'),dateLabel:dayName(index),amount}))} onSelect={key=>{setWeekday(Number(key));setDetail(null)}}/>
        <div className="wf-an-title"><h3>{t('Por hora','By hour')} · {weekday===null?t('todos los días','every day'):dayName(weekday)}</h3>{weekday!==null&&<button type="button" className="wf-an-see" onClick={()=>{setWeekday(null);setDetail(null)}}>{t('Todos los días','Every day')}</button>}</div>
        <RevenueChart key={String(weekday)} lang={lang} countLabel={t('Ventas y citas','Sales and appointments')} hint={t('Toca una hora para ver qué hubo.','Select an hour to see what happened.')} days={byHour.slice(first,last+1).map((amount,index)=>({key:String(first+index),label:shortHour(first+index),dateLabel:hourName(first+index),amount}))} onSelect={key=>setDetail({panel:'busy',id:key,title:(weekday===null?'':dayName(weekday)+', ')+hourName(Number(key)),rows:activity.filter(row=>row.hour===Number(key)&&(weekday===null||row.weekday===weekday))})}/>
        {list('busy')}
        <p className="wf-an-note">{t('Las citas cuentan a su hora de comienzo, sin las canceladas. Las órdenes, a la hora del pago.','Appointments count at their start time, without cancelled ones. Orders count when paid.')}</p>
      </>}
    </PortalPanel>
    <PortalPanel className="ca-panel wf-analytics"><header><h2>{t('Resultado de las citas','Appointment results')}</h2><p>{report.bookings.total?t(`${report.bookings.total} citas con fecha en este período.`,`${report.bookings.total} appointments dated in this period.`):t('No hay citas en este período.','No appointments in this period.')}</p></header>
      {report.bookings.total>0&&<>{bars('bookings',states.map(({state,rows})=>[state,{completed:t('Completadas','Completed'),upcoming:t('Próximas','Upcoming'),open:t('Pasadas sin cerrar','Past, not closed'),no_show:t('Ausencias','No-shows'),cancelled:t('Canceladas','Cancelled')}[state],String(rows.length),rows.length,rows,state==='no_show'&&report.bookings.noShowCents?money(report.bookings.noShowCents)+' '+t('sin cobrar','not collected'):state==='cancelled'&&report.bookings.cancelledCents?money(report.bookings.cancelledCents)+' '+t('sin cobrar','not collected'):undefined]))}{list('bookings')}
      {lost>0&&<p className="wf-an-note">{t(`Ausencias y cancelaciones: ${money(lost)} que no se cobraron, según el precio de cada cita.`,`No-shows and cancellations: ${money(lost)} not collected, based on each appointment price.`)}</p>}</>}
    </PortalPanel>
    {report.team&&<PortalPanel className="ca-panel wf-analytics wf-team"><header><h2>{t('Ventas por profesional','Sales by professional')}</h2><p>{t('Cuánto vendió y cuántas citas completó cada persona en este período.','How much each person sold and how many appointments they completed in this period.')}</p></header>
      {teamNotice&&<p role="status">{teamNotice}</p>}{teamError&&<p role="alert">{teamError}</p>}
      {report.team.people.length?bars('team',report.team.people.map(person=>{
        const sold=paying.filter(row=>row.employee===person.id),ids=new Set(sold.map(row=>row.id)),diff=person.previousCents>0?Math.round((person.netCents-person.previousCents)/person.previousCents*100):null
        const note=[person.completed===1?t('1 cita completada','1 completed appointment'):t(`${person.completed} citas completadas`,`${person.completed} completed appointments`),person.count===1?t('1 cobro','1 payment'):t(`${person.count} cobros`,`${person.count} payments`),
          person.noShow>0?(person.noShow===1?t('1 ausencia','1 no-show'):t(`${person.noShow} ausencias`,`${person.noShow} no-shows`)):'',person.tipCents>0?`${t('propinas','tips')} ${money(person.tipCents)}`:'',diff===null?'':`${diff>0?'▲':diff<0?'▼':'='} ${Math.abs(diff)}%`].filter(Boolean).join(' · ')
        return [person.id,(person.name||t('Persona que ya no está','Person no longer here'))+(person.active||!person.name?'':t(' (fuera del equipo activo)',' (not active)')),money(person.netCents),person.netCents,[...sold,...report.appointments.filter(row=>row.employee===person.id&&!ids.has(row.id))],note]
      })):<p>{t('Añade a tu equipo en Equipo para ver sus números.','Add your team in Team to see their numbers.')}</p>}{list('team')}
      {report.team.unassigned.count>0&&report.team.people.some(person=>person.active)&&<AssignSales rows={paying.filter(row=>!row.employee)} people={report.team.people.filter(person=>person.active)} es={es} money={money} time={at=>new Intl.DateTimeFormat(locale,{timeZone,dateStyle:'medium',timeStyle:'short'}).format(new Date(at))} busy={saving} onAssign={(row,employeeId)=>void writeTeam({type:'allocation',transactionId:row.id,employeeId},t('Venta asignada.','Sale assigned.'))}/>}
      <p className="wf-an-note">{t('Las citas cuentan para su profesional. En la caja, elige «¿Quién atendió?» al cobrar. Incluye impuestos y propinas, y ya descuenta reembolsos.','Appointments count for their professional. At the register, choose “Who attended?” when charging. Includes taxes and tips, less refunds.')} {t('El porcentaje compara con el período anterior.','The percentage compares with the previous period.')}{report.team.unassigned.count>0&&' '+t(`Sin asignar: ${money(report.team.unassigned.netCents)}.`,`Not assigned: ${money(report.team.unassigned.netCents)}.`)}</p>
    </PortalPanel>}
    <PortalPanel className="ca-panel wf-analytics"><header><h2>{t('Clientes nuevos y que regresan','New and returning customers')}</h2><p>{t('Personas con un cobro o una cita completada en este período.','People with a payment or a completed appointment in this period.')}</p></header>
      {bars('customers',[['new',t('Nuevos','New'),String(report.customers.new),report.customers.new,visitors.filter(row=>row.customer==='new')],['returning',t('Regresaron','Returning'),String(report.customers.returning),report.customers.returning,visitors.filter(row=>row.customer==='returning')]])}{list('customers')}
      <p className="wf-an-note">{t('Se reconocen por email o teléfono en todo tu historial.','Recognized by email or phone across your full history.')}{report.customers.unidentified>0&&' '+t(`${report.customers.unidentified} cobros no tienen esos datos.`,`${report.customers.unidentified} payments have neither.`)}</p>
    </PortalPanel>
    <PortalPanel className="ca-panel wf-analytics"><header><h2>{t('Métodos de pago','Payment methods')}</h2><p>{t('Ventas netas según cómo pagaron.','Net sales by how customers paid.')}</p></header>
      {bars('methods',(['card','ath','cash','other'] as const).filter(key=>key!=='other'||report.methods.other>0).map(key=>[key,methodNames[key],money(report.methods[key]),report.methods[key],paying.filter(row=>row.methods[key]>0)]))}{list('methods')}
      <p className="wf-an-note">{t('Un pago dividido aparece en cada método con su parte.','A split payment appears under each method with its share.')}</p>
    </PortalPanel>
    <PortalPanel className="ca-panel wf-analytics"><header><h2>{t('Ingresos por canal','Revenue by channel')}</h2><p>{t('Ventas directas y reservaciones.','Direct sales and bookings.')}</p></header>
      {bars('channels',[['orders',t('Órdenes','Orders'),money(report.channels.orders),report.channels.orders,paying.filter(row=>row.kind==='order'),report.channels.links?t(`${report.channels.links} con link de pago`,`${report.channels.links} by payment link`):undefined],['bookings',t('Reservaciones','Bookings'),money(report.channels.bookings),report.channels.bookings,paying.filter(row=>row.kind==='booking')]])}{list('channels')}
    </PortalPanel>
    <PortalPanel className="ca-panel wf-analytics"><header><h2>{t('Más vendidos','Top sellers')}</h2><p>{t('Productos y servicios con mayor ingreso, después de reembolsos y antes de impuestos.','Products and services with the highest revenue, after refunds and before taxes.')}</p></header>
      {report.items.length?bars('items',report.items.map(item=>[item.name,item.name,money(item.netCents),item.netCents,[],t(`${item.quantity} unidades`,`${item.quantity} units`)])):<p>{t('Todavía no hay ventas en este período.','No sales in this period yet.')}</p>}
    </PortalPanel>
  </>
}

function DetailRows({detail,lang,timeZone,onClose,busy,onRelease}:{detail:Detail;lang:Lang;timeZone:string;onClose:()=>void;busy?:boolean;onRelease?:(row:SaleRow)=>void}):ReactNode{
  const es=lang==='es',[shown,setShown]=useState(10)
  const locale=es?'es-PR':'en-US',time=new Intl.DateTimeFormat(locale,{timeZone,dateStyle:'medium',timeStyle:'short'})
  const money=(cents:number)=>new Intl.NumberFormat(locale,{style:'currency',currency:'USD'}).format(cents/100)
  const rows=useMemo(()=>[...detail.rows].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)),[detail])
  return <section className="wf-an-detail" aria-label={detail.title}>
    <div className="wf-an-title"><h3 role="status">{detail.title} · {rows.length}</h3><button type="button" className="wf-an-see" onClick={onClose}>{es?'Cerrar':'Close'}</button></div>
    {rows.length?<ul>{rows.slice(0,shown).map((row,index)=><li key={row.id+index}>
      <span><strong>{row.name||(es?'Sin nombre':'No name')}</strong><small>{time.format(new Date(row.at))} · {'balance' in row&&row.balance?(es?'Saldo de cita':'Appointment balance'):row.kind==='booking'?(es?'Cita':'Appointment'):(es?'Orden':'Order')}</small>{onRelease&&'allocation' in row&&row.allocation&&<button type="button" className="wf-an-see" disabled={busy} aria-label={`${es?'Quitar asignación':'Remove assignment'}: ${row.name||row.id}, ${money(row.netCents)}`} onClick={()=>onRelease(row)}>{es?'Quitar asignación':'Remove assignment'}</button>}</span>
      {'state' in row?<b>{row.state==='open'?(es?'Sin cerrar':'Not closed'):row.state==='upcoming'?(es?'Próxima':'Upcoming'):recordLabel(row.state,es)}</b>
        :<b>{money(row.netCents)}{row.refundCents>0&&<small>{es?'Reembolso':'Refund'} {money(row.refundCents)}</small>}</b>}
    </li>)}</ul>:<p>{es?'Nada registrado aquí.':'Nothing recorded here.'}</p>}
    {rows.length>shown&&<button type="button" className="wf-an-see" onClick={()=>setShown(value=>value+20)}>{es?'Ver más':'Show more'} ({rows.length-shown})</button>}
  </section>
}
