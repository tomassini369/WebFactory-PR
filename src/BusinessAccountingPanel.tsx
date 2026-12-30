import {useEffect,useState} from 'react'
import {PortalPanel} from './PortalPanel'
import {useWorkspaceApi} from './training/workspace-services'
import './business-accounting.css'
export function BusinessAccountingPanel({siteId,lang,canExport,canSchedule,timeZone='America/Puerto_Rico'}:any){
 const api=useWorkspaceApi(),es=lang==='es',t=(a:string,b:string)=>es?a:b
 const [report,setReport]=useState<any>(null),[revision,setRevision]=useState(0),[description,setDescription]=useState(''),[amount,setAmount]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
 const [range,setRange]=useState(()=>({from:today().slice(0,8)+'01',to:today()}))
 const load=async()=>{const result=await api('/.netlify/functions/client-business-accounting?'+new URLSearchParams({siteId,...range}));setReport(result.report);setRevision(result.revision)}
 useEffect(()=>{setReport(null);setError('');setBusy(true);void load().catch(error=>setError(error.message)).finally(()=>setBusy(false))},[siteId,range])
 const submit=async(event:any)=>{event.preventDefault();setBusy(true);setError('');try{await api('/.netlify/functions/client-business-accounting',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,revision,id:crypto.randomUUID(),type:'expense',category:'operations',description,amountCents:Math.round(Number(amount)*100),quantity:0,date:today()})});setDescription('');setAmount('');await load()}catch(error){setError(error instanceof Error?error.message:'Error')}finally{setBusy(false)}}
 return <PortalPanel className="ca-panel wf-accounting"><header><h2>{canExport?t('Informes y descargas','Reports and downloads'):t('Gastos operacionales','Operating expenses')}</h2><p>{canExport?t('Compara fechas, descarga tus números y recibe resúmenes. Son estimaciones y no representan un libro mayor fiscal.','Compare dates, download your numbers and get summaries. They are estimates and do not represent a tax ledger.'):t('Registra los gastos del negocio. Las métricas comerciales son estimaciones y no representan un libro mayor fiscal.','Record business expenses. Commercial metrics are estimates and do not represent a tax ledger.')}</p></header>{error&&<p className="ca-error" role="alert">{error}</p>}
 {/* The live portal writes expenses in MoneyFlow; practice keeps this short form. */}
 {!canExport&&<form className="ca-grid" onSubmit={submit}><label>{t('Descripción','Description')}<input required maxLength={300} value={description} onChange={e=>setDescription(e.target.value)}/></label><label>{t('Cantidad $','Amount $')}<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label><button className="ca-save" disabled={busy||!report}>{t('Guardar gasto','Save expense')}</button></form>}
 {canExport&&<form onSubmit={e=>{
   e.preventDefault()
   const data=new FormData(e.currentTarget)
   const from=String(data.get('from')),to=String(data.get('to'))
   if(from>to){setError(t('Revisa las fechas.','Check dates.'));return}
   setRange({from,to})
 }}>
  <label>{t('Desde','From')}<input type="date" name="from" required defaultValue={range.from}/></label>
  <label>{t('Hasta','To')}<input type="date" name="to" required defaultValue={range.to}/></label>
  <button type="submit" disabled={busy}>{t('Ver período','View period')}</button>
 </form>}
 {canSchedule&&<ReportSchedules siteId={siteId} es={es}/>}
 {report&&canExport&&<p>{range.from} – {range.to}</p>}
 {!report&&!error&&<p role="status">{t('Cargando gastos…','Loading expenses…')}</p>}{report&&<>{canExport&&<PeriodComparison key={siteId+revision} siteId={siteId} es={es}/>}{canExport&&<div className="ca-actions" style={{flexWrap:"wrap"}}>{["csv","xlsx","pdf"].map(format=><a key={format} className="ca-primary-link secondary" target="_blank" rel="noopener noreferrer" href={`/.netlify/functions/client-business-accounting?siteId=${encodeURIComponent(siteId)}&lang=${es?"es":"en"}&from=${range.from}&to=${range.to}&format=${format}`}>{t("Descargar","Download")} {format.toUpperCase()}</a>)}</div>}{!canExport&&<div className="wf-accounting-scroll" role="region" tabIndex={0} aria-label={t('Resultados por profesional','Results by professional')}><table><caption>{t('Resultados comerciales por profesional · estimados','Commercial results by professional · estimated')}</caption><thead><tr><th scope="col">{t('Profesional','Professional')}</th><th scope="col">{t('Ventas asignadas','Assigned sales')}</th><th scope="col">{t('Ingresos estimados','Estimated revenue')}</th></tr></thead><tbody>{(report.employees||[]).map((employee:any)=><tr key={employee.employeeId}><th scope="row">{employee.name}</th><td>{(report.sales||[]).filter((sale:any)=>sale.employeeId===employee.employeeId).length}</td><td>{new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(employee.estimatedRevenueCents||0)/100)}</td></tr>)}</tbody></table></div>}<p>{t('Gastos operacionales registrados','Recorded operating expenses')}: {new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(report.summary?.operatingCents||0)/100)}</p>{!canExport&&<div className="ca-list">{!(report.expenses||[]).length&&<p>{t('No hay gastos registrados en este período.','No expenses recorded in this period.')}</p>}{report.expenses?.map((entry:any)=><article key={entry.id}><strong>{entry.description}</strong><span>{entry.date} · {new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(entry.amountCents||0)/100)}</span></article>)}</div>}</>}
 </PortalPanel>
}

function PeriodComparison({siteId,es}:{siteId:string;es:boolean}){
 const api=useWorkspaceApi()
 const t=(a:string,b:string)=>es?a:b
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState(false)
 const [values,setValues]=useState<number[][]>([])
 const money=new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'})
 return <details className="ca-batch"><summary>{t('Comparar períodos','Compare periods')}</summary>
 <form onChange={()=>{setValues([]);setError(false)}} onSubmit={async e=>{
  e.preventDefault()
  if(busy)return
  const data=new FormData(e.currentTarget)
  setBusy(true);setError(false);setValues([])
  try{
   const result=await Promise.all(['A','B'].map(async label=>{
    const from=String(data.get(label+'from')),to=String(data.get(label+'to'))
    if(from>to)throw Error()
    const {report}=await api('/.netlify/functions/client-business-accounting?'+new URLSearchParams({siteId,from,to}))
    if(report.from!==from||report.to!==to||report.sales.some((row:{currency:string})=>row.currency!=='usd'))throw Error()
    const totals=[report.summary.estimatedRevenueCents,report.summary.operatingCents,report.summary.estimatedResultCents]
    if(!totals.every(Number.isSafeInteger))throw Error()
    return totals
   }))
   setValues(result)
  }catch{setError(true)}finally{setBusy(false)}
 }}>
 <fieldset disabled={busy}>{['A','B'].map(label=><div key={label} className="ca-grid">
 <label>{label} · {t('Desde','From')}<input type="date" name={label+'from'} required/></label>
 <label>{label} · {t('Hasta','To')}<input type="date" name={label+'to'} required/></label></div>)}
 <button type="submit">{busy?t('Calculando…','Calculating…'):t('Comparar','Compare')}</button></fieldset>
 </form>
 {error&&<p role="alert">{t('Revisa las fechas, la conexión y que las ventas estén en USD.','Check dates, connectivity and that sales are in USD.')}</p>}
 {values.length===2&&<div role="status">{[t('Ingresos estimados','Estimated revenue'),t('Gastos operacionales','Operating expenses'),t('Resultado estimado','Estimated result')].map((title,i)=><p key={title}><strong>{title}</strong><br/>A {money.format(values[0][i]/100)} · B {money.format(values[1][i]/100)} · B − A {money.format((values[1][i]-values[0][i])/100)}</p>)}</div>}
 </details>
}

type Job={frequency:'daily'|'weekly'|'monthly';revision:number;state:'active'|'paused'|'off';failed:boolean;latest?:{from:string;to:string;summary:{estimatedResultCents:number}}}
function ReportSchedules({siteId,es}:{siteId:string;es:boolean}){
 const api=useWorkspaceApi()
 const [jobs,setJobs]=useState<Job[]>([])
 const [busy,setBusy]=useState(false)
 const [failed,setFailed]=useState(false)
 const t=(a:string,b:string)=>es?a:b
 async function refresh(job?:Job,action?:'enable'|'pause'|'remove'){
  if(busy)return
  if(action==='remove'&&!window.confirm(t('¿Eliminar la programación y su último resumen?','Remove this schedule and its latest summary?')))return
  setBusy(true);setFailed(false)
  try{
   const result=await api('/.netlify/functions/client-report-schedules?siteId='+encodeURIComponent(siteId),job?{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,frequency:job.frequency,revision:job.revision})
   }:{method:'GET'})
   setJobs(result.jobs)
  }catch{setJobs([]);setFailed(true)}finally{setBusy(false)}
 }
 const names={daily:t('Diario','Daily'),weekly:t('Semanal','Weekly'),monthly:t('Mensual','Monthly')}
 return <details className="ca-batch" onToggle={e=>{if(e.currentTarget.open&&!jobs.length)void refresh()}}>
  <summary>{t('Informes programados','Scheduled reports')}</summary>
  <p>{t('Consulta aquí el último período cerrado de cada frecuencia. No se envían correos.','View the last closed period for each schedule here. No emails are sent.')}</p>
  {failed&&<p role="alert">{t('Actualiza para verificar el estado.','Refresh to check the current status.')}</p>}
  <button type="button" disabled={busy} onClick={()=>void refresh()}>{busy?t('Cargando…','Loading…'):t('Actualizar','Refresh')}</button>
  {jobs.map(job=><article key={job.frequency}>
   <h3>{names[job.frequency]} · {job.state==='active'?t('Activo','Active'):job.state==='paused'?t('Pausado','Paused'):t('Sin programar','Off')}</h3>
   {job.failed&&<p role="status">{t('Falló la última ejecución.','Last run failed.')}</p>}
   {job.latest&&<p>{job.latest.from} – {job.latest.to} · {t('Resultado estimado','Estimated result')} {new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(job.latest.summary.estimatedResultCents/100)}</p>}
   <div className="ca-actions">
    <button type="button" disabled={busy} onClick={()=>void refresh(job,job.state==='active'?'pause':'enable')}>{job.state==='active'?t('Pausar','Pause'):job.state==='paused'?t('Reanudar','Resume'):t('Programar','Schedule')}</button>
    {job.state!=='off'&&<button type="button" disabled={busy} onClick={()=>void refresh(job,'remove')}>{t('Eliminar','Remove')}</button>}
   </div>
  </article>)}
 </details>
}
