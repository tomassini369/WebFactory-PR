import {RecordFilters,recordLabel,useRecordFilters} from './RecordFilters'
import {effectiveBusinessSchedule} from '../shared/business-hours.mjs'
import {useEffect,useMemo,useRef,useState} from 'react'
import {usePractice} from './training/practice-context'
import {useWorkspaceApi} from './training/workspace-services'
import {PortalPanel} from './PortalPanel'
import './booking-calendar.css'

type Booking={transactionId:string;kind:string;status:string;start?:string;end?:string;customer:{name?:string};employeeId?:string;locationId?:string;locationName?:string;paymentStatus?:string;calendarToken?:string;items?:Array<{name:string}>;lateCancellation?:boolean}
type Professional={id:string;name:string;schedule?:Record<string,any>;timeOff?:Array<{start:string;end:string}>}
type Props={records:Booking[];lang:'es'|'en';timeZone?:string;employees?:Professional[];locations?:Array<{id:string;name:string}>;siteId?:string;hours?:Record<string,any>;onAction?:(record:any,action:string)=>void;busy?:boolean;owner?:boolean;initialDay?:boolean}
const shift=(key:string,days:number)=>{const d=new Date(key+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
export function BookingCalendar({records,lang,timeZone='America/Puerto_Rico',employees=[],locations=[],siteId,hours={},onAction,busy=false,owner=false,initialDay=false}:Props){
 const es=lang==='es',locale=es?'es-PR':'en-US',practice=usePractice(),api=useWorkspaceApi()
 const dayFormat=useMemo(()=>new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}),[timeZone])
 const dayKey=(date:Date)=>dayFormat.format(date)
 const today=dayKey(new Date())
 const [selected,setSelected]=useState(today),[view,setView]=useState<'day'|'three'|'week'|'month'>(()=>initialDay||(!practice&&matchMedia('(max-width:600px)').matches)?'day':'week'),[employee,setEmployee]=useState(practice?.ui.bookingFilter||'all'),[location,setLocation]=useState('all'),[remote,setRemote]=useState<Booking[]|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[revision,setRevision]=useState(0),[detail,setDetail]=useState<string|null>(null)
 const dialog=useRef<HTMLDialogElement>(null)
 const month=selected.slice(0,7),[year,monthNumber]=month.split('-').map(Number)
 const count=new Date(Date.UTC(year,monthNumber,0)).getUTCDate(),first=new Date(month+'-01T12:00:00Z').getUTCDay()
 const begin=view==='month'?month+'-01':view==='week'?shift(selected,-new Date(selected+'T12:00:00Z').getUTCDay()):selected
 const length=view==='month'?count:view==='week'?7:view==='three'?3:1,end=shift(begin,length)
 useEffect(()=>{practice?.setUi('bookingFilter',employee)},[practice,employee])
 useEffect(()=>{
  if(!siteId||practice){setRemote(null);return}
  let active=true;setLoading(true);setError('');setRemote(null)
  const query=new URLSearchParams({siteId,start:shift(begin,-1)+'T00:00:00Z',end:shift(end,1)+'T00:00:00Z'})
  void api('/.netlify/functions/client-booking-agenda?'+query).then(result=>{if(active)setRemote(result.bookings)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)})
  return()=>{active=false}
 },[siteId,begin,end,api,practice,records,revision])
 useEffect(()=>{if(detail&&!dialog.current?.open)dialog.current?.showModal();if(!detail&&dialog.current?.open)dialog.current.close()},[detail])
 const scoped=useMemo(()=>(remote||records).filter(r=>r.kind==='booking'&&r.start&&Number.isFinite(Date.parse(r.start))&&(employee==='all'||r.employeeId===employee)&&(location==='all'||r.locationId===location)).sort((a,b)=>Date.parse(a.start!)-Date.parse(b.start!)),[records,remote,employee,location])
 const inRange=useMemo(()=>scoped.filter(r=>{
   const key=dayFormat.format(new Date(r.start!))
   return key>=begin&&key<end
 }),[scoped,dayFormat,begin,end])
 const filters=useRecordFilters(inRange)
 const rows=filters.matches
 const days=new Map<string,Booking[]>();for(const row of rows){const key=dayKey(new Date(row.start!));days.set(key,[...(days.get(key)||[]),row])}
 const dateLabel=(key:string)=>new Intl.DateTimeFormat(locale,{dateStyle:'full',timeZone:'UTC'}).format(new Date(key+'T12:00:00Z'))
 const time=(value:string)=>new Intl.DateTimeFormat(locale,{timeZone,hour:'numeric',minute:'2-digit'}).format(new Date(value))
 const status=(value?:string)=>recordLabel(value,es)
 const move=(direction:number)=>{if(view==='month'){const d=new Date(Date.UTC(year,monthNumber-1+direction,1));setSelected(d.toISOString().slice(0,10))}else setSelected(shift(selected,direction*length))}
 const chosen=rows.find(row=>row.transactionId===detail),visibleDates=view==='month'?[selected]:Array.from({length},(_,i)=>shift(begin,i))
 const activeEmployees=employees.filter(e=>employee==='all'||e.id===employee)
 const [batchResult,setBatchResult]=useState('')
 const [picked,setPicked]=useState<string[]>([])
 useEffect(()=>{setPicked([]);setBatchResult('')},[siteId,begin,end,employee,location,filters.criteria])
 const periodRows=rows
 const movable=periodRows.filter(row=>row.status==='confirmed'&&row.calendarToken&&Date.parse(row.start!)>Date.now())
 const queue=movable.filter(row=>picked.includes(row.transactionId))
 const approve=async(row:Booking)=>{setLoading(true);try{await api('/.netlify/functions/client-booking-approval',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,transactionId:row.transactionId})});setRevision(x=>x+1);setDetail(null)}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setLoading(false)}}
 const hoursFor=(date:string)=>activeEmployees.map(person=>{const weekday=new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));const spanish=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'][new Date(date+'T12:00:00Z').getUTCDay()];const schedule=effectiveBusinessSchedule({hours,business:{locations}},person,location==='all'?'':location,spanish);return <div key={person.id}><strong>{person.name}</strong><p>{schedule?.enabled?schedule.open+' – '+schedule.close:es?'Sin horario disponible':'No scheduled hours'}</p>{schedule?.breaks?.map((b:any,i:number)=><p key={i}>{es?'Descanso':'Break'}: {b.start} – {b.end}</p>)}{person.timeOff?.filter(b=>b.start.slice(0,10)<=date&&b.end.slice(0,10)>=date).map((b,i)=><p key={i}>{es?'Ausencia':'Time off'}: {b.start} – {b.end}</p>)}</div>})
 return <PortalPanel className="ca-panel ca-booking-calendar" solidWhenExpanded>
 <header><h2>{es?'Calendario de citas':'Appointment calendar'}</h2><p>{es?'Agenda del negocio. Los pagos y Google Calendar se verifican por separado.':'Business schedule. Payments and Google Calendar are verified separately.'}</p><small>{timeZone}</small></header>
 <div className="bp-views" role="group" aria-label={es?'Vista de agenda':'Schedule view'}>{(['day','three','week','month'] as const).map((key,i)=><button key={key} aria-pressed={view===key} onClick={()=>setView(key)}>{(es?['Día','3 días','Semana','Mes']:['Day','3 days','Week','Month'])[i]}</button>)}</div>
 <div className="ca-booking-calendar-controls"><div className="ca-period-nav"><button aria-label={es?'Período anterior':'Previous period'} onClick={()=>move(-1)}>‹</button><strong>{new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(selected+'T12:00:00Z'))}</strong><button aria-label={es?'Período siguiente':'Next period'} onClick={()=>move(1)}>›</button><button onClick={()=>setSelected(today)}>{es?'Hoy':'Today'}</button></div><div className="ca-period-filters"><label>{es?'Fecha':'Date'}<input type="date" value={selected} onChange={e=>{if(e.target.value)setSelected(e.target.value)}}/></label><label>{es?'Profesional':'Professional'}<select value={employee} onChange={e=>setEmployee(e.target.value)}><option value="all">{es?'Todos':'All'}</option>{employees.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>{locations.length>0&&<label>{es?'Localidad':'Location'}<select value={location} onChange={e=>setLocation(e.target.value)}><option value="all">{es?'Todas':'All'}</option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}</div></div>
 {loading&&<p role="status">{es?'Cargando agenda…':'Loading schedule…'}</p>}{error&&<div role="alert"><p>{error}</p><button onClick={()=>setRevision(x=>x+1)}>{es?'Reintentar':'Retry'}</button></div>}
 {!loading&&!error&&<><RecordFilters filters={filters} es={es} scope="agenda"/>
 {filters.active&&!rows.length&&<p>{es?'Ninguna cita coincide en este período.':'No matching appointments in this period.'}</p>}
 {view==='month'&&filters.active&&rows.length>0&&!days.has(selected)&&<button type="button" onClick={()=>setSelected(dayKey(new Date(rows[0].start!)))}>{es?'Ver primera coincidencia':'Show first match'}</button>}
 <p className="bp-metrics">{es?'Citas en el período':'Appointments in period'}: {periodRows.length} · {es?'Canceladas':'Cancelled'}: {periodRows.filter(r=>r.status==='cancelled').length} · {es?'Ausencias':'No-shows'}: {periodRows.filter(r=>r.status==='no_show').length}</p>
 {view==='month'&&<div className="ca-booking-month" role="group" aria-label={es?'Días del mes':'Days of the month'}>{Array.from({length:7},(_,i)=><small key={i}>{new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2026,0,4+i)))}</small>)}{Array.from({length:first},(_,i)=><span key={'empty'+i}/>)}{Array.from({length:count},(_,i)=>{const key=month+'-'+String(i+1).padStart(2,'0'),n=days.get(key)?.length||0;return <button key={key} aria-pressed={key===selected} aria-label={dateLabel(key)+', '+n+' '+(es?'citas':'appointments')} onClick={()=>setSelected(key)}><b>{i+1}</b>{n>0&&<span>{n}</span>}</button>})}</div>}
 {owner&&!practice&&movable.length>0&&<details className="ca-batch">
 <summary>{es?'Preparar reprogramaciones':'Plan rescheduling'} ({queue.length}/5)</summary>
 <p>{es?'Selecciona hasta cinco citas de este período. Revisa los horarios antes de confirmar.':'Select up to five appointments in this period. Review times before confirming.'}</p>
 {movable.map(row=><label key={row.transactionId} className="check">
  <input type="checkbox" checked={picked.includes(row.transactionId)} disabled={queue.length>=5&&!picked.includes(row.transactionId)}
   onChange={e=>setPicked(e.target.checked?[...queue.map(r=>r.transactionId),row.transactionId]:picked.filter(id=>id!==row.transactionId))}/>
  {dateLabel(dayKey(new Date(row.start!)))} · {time(row.start!)} · {row.customer?.name||row.transactionId}
 </label>)}
 {siteId&&queue.length>0&&<BatchReview key={JSON.stringify([siteId,queue.map(r=>[r.transactionId,r.start])])} siteId={siteId} rows={queue} es={es} done={text=>{
   setBatchResult(text);setPicked([]);setRevision(n=>n+1)
 }}/>}
 </details>}
 {batchResult&&<p role="status">{batchResult}</p>}
 <div className="bp-days">{visibleDates.map(date=>visibleDates.length>1&&!days.get(date)?.length?
  <section key={date} className="bp-day-empty"><details><summary><h3>{dateLabel(date)}</h3><span>{filters.active?(es?'Sin coincidencias':'No matches'):(es?'Sin citas':'No appointments')}</span></summary>{hoursFor(date)}</details></section>
  :<section key={date}><h3>{dateLabel(date)}</h3><details><summary>{es?'Horarios y bloqueos':'Hours and blocks'}</summary>{hoursFor(date)}</details><div className="bp-appointments">{!days.get(date)?.length?<p>{filters.active?(es?'Sin coincidencias este día.':'No matches this day.'):(es?'No hay citas para este día.':'No appointments for this day.')}</p>:days.get(date)!.map(row=><button className="bp-appointment" key={row.transactionId} onClick={()=>setDetail(row.transactionId)}><time>{time(row.start!)}{row.end&&' – '+time(row.end)}</time><strong>{row.customer?.name||row.transactionId}</strong><span>{row.items?.[0]?.name}</span><span>{employees.find(e=>e.id===row.employeeId)?.name} {row.locationName&&' · '+row.locationName}</span><small>{status(row.status)} · {status(row.paymentStatus)}</small></button>)}</div></section>)}</div></>}
 <dialog ref={dialog} className="bp-detail" onCancel={()=>setDetail(null)} onClose={()=>setDetail(null)} aria-label={es?'Detalle de cita':'Appointment details'}>{chosen&&<><h2>{chosen.customer?.name||chosen.transactionId}</h2><p>{chosen.items?.[0]?.name}</p><p>{dateLabel(dayKey(new Date(chosen.start!)))} · {time(chosen.start!)}{chosen.end&&' – '+time(chosen.end)}</p>{chosen.end&&<p>{Math.round((Date.parse(chosen.end)-Date.parse(chosen.start!))/60000)} min</p>}<p>{status(chosen.status)} · {status(chosen.paymentStatus)}</p><p>{chosen.locationName}</p><p>{chosen.transactionId}</p><div className="bp-actions">{owner&&chosen.status==='pending_approval'&&<><button disabled={busy||loading} onClick={()=>void approve(chosen)}>{es?'Aprobar cita':'Approve appointment'}</button><button disabled={busy} onClick={()=>onAction?.(chosen,'cancel')}>{es?'Rechazar solicitud':'Decline request'}</button></>}{onAction&&chosen.status==='confirmed'&&<><button disabled={busy} onClick={()=>onAction(chosen,'confirm')}>{es?'Confirmar asistencia':'Confirm attendance'}</button>{['paid','paid_in_person'].includes(chosen.paymentStatus||'')&&<button disabled={busy} onClick={()=>onAction(chosen,'complete')}>{es?'Completar':'Complete'}</button>}{owner&&<><button disabled={busy} onClick={()=>onAction(chosen,'cancel')}>{es?'Cancelar cita':'Cancel appointment'}</button>{Date.parse(chosen.start!)<=Date.now()&&<button disabled={busy} onClick={()=>onAction(chosen,'no_show')}>{es?'Marcar ausente':'Mark no-show'}</button>}{chosen.calendarToken&&<a href={'/.netlify/functions/manage-booking?token='+encodeURIComponent(chosen.calendarToken)} target="_blank" rel="noopener noreferrer">{es?'Reprogramar con validación':'Reschedule with validation'}</a>}</>}</>}<button onClick={()=>setDetail(null)}>{es?'Cerrar':'Close'}</button></div></>}</dialog>
 </PortalPanel>
}

type Move={transactionId:string;start:string}
type Plan={planVersion:string;timezone:string;items:(Move&{previous:string})[];moves:Move[]}
function BatchReview({siteId,rows,es,done}:{siteId:string;rows:Booking[];es:boolean;done:(text:string)=>void}){
 const api=useWorkspaceApi()
 const [plan,setPlan]=useState<Plan|null>(null)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const lock=useRef(false)
 const t=(a:string,b:string)=>es?a:b
 const local=Intl.DateTimeFormat().resolvedOptions().timeZone
 const show=(date:string,zone:string)=>new Intl.DateTimeFormat(es?'es-PR':'en-US',{timeZone:zone,dateStyle:'medium',timeStyle:'short'}).format(new Date(date))
 const name=(id:string)=>rows.find(row=>row.transactionId===id)?.customer?.name||id
 async function submit(form:HTMLFormElement){
  if(lock.current)return
  const data=new FormData(form)
  lock.current=true;setBusy(true);setError('')
  try{
   const moves=plan?.moves??rows.map((row,i)=>({transactionId:row.transactionId,start:new Date(String(data.get('slot'+i))).toISOString()}))
   const result=await api('/.netlify/functions/client-booking-batch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,moves,planVersion:plan?.planVersion})})
   if(!plan){
    if(!result.planVersion||!result.items?.length)throw Error()
    setPlan({...result,moves})
   }else{
    done(result.results.map((r:{transactionId:string;state:string;calendarPending?:boolean;emailPending?:boolean})=>
     name(r.transactionId)+' · '+(r.state==='moved'?t('Reprogramada','Moved'):r.state==='not_started'?t('Sin cambios','Not started'):t('Revisar','Review'))+
     (r.calendarPending||r.emailPending?t(' (sincronización o correo pendiente)',' (sync or email pending)'):'')).join(' / '))
   }
  }catch{
   if(plan)done(t('Resultado incierto. Verifica las citas antes de repetir.','Outcome uncertain. Verify bookings before retrying.'))
   else setError(t('No se pudo validar. Revisa la disponibilidad y las fechas.','Could not validate. Check availability and dates.'))
  }finally{lock.current=false;setBusy(false)}
 }
 return <form onSubmit={e=>{e.preventDefault();if(!plan)void submit(e.currentTarget)}}>
  <fieldset disabled={busy}>
   {!plan?<><p>{t('Introduce horas en la zona de tu dispositivo','Enter times in your device time zone')} · {local}</p>
   {rows.map((row,i)=><label key={row.transactionId}>{name(row.transactionId)} · {show(row.start!,local)}
    <input required type="datetime-local" name={'slot'+i}/></label>)}
    <button type="submit">{t('Validar disponibilidad','Check availability')}</button></>:
    <><p>{plan.timezone} · {t('Se enviarán avisos. Si una cita falla, las anteriores pueden quedar cambiadas.','Notifications will be sent. If a move fails, earlier changes may remain.')}</p>
     {plan.items.map(row=><p key={row.transactionId}>{name(row.transactionId)} · {show(row.previous,plan.timezone)} → {show(row.start,plan.timezone)}</p>)}
     <button type="button" onClick={()=>setPlan(null)}>{t('Volver','Back')}</button>
     <button type="button" onClick={e=>{if(e.currentTarget.form)void submit(e.currentTarget.form)}}>{t('Confirmar cambios','Confirm changes')}</button></>}
   {error&&<p role="alert">{error}</p>}
  </fieldset>
 </form>
}
