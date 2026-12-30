import {useEffect,useState} from 'react'
import {useWorkspaceApi} from './training/workspace-services'
import {usePractice} from './training/practice-context'
import {PortalPanel} from './PortalPanel'
import {recordLabel} from './RecordFilters'
import './booking-waitlist.css'

type Notice='waiting'|'sent'|'unconfirmed'|'other'
export type Opening={bookingId:string;start:string;employee:string;location:string;people:{id:string;name:string;email:string;service:{es:string;en:string};notice:Notice}[]}
export const openingTime=(start:string,lang:string,timeZone:string)=>new Intl.DateTimeFormat(lang==='es'?'es-PR':'en-US',{timeZone,weekday:'long',day:'numeric',month:'long',hour:'numeric',minute:'2-digit'}).format(new Date(start))

/** Cancelled times that are still free and the people who asked for one like it. */
export function WaitlistOpenings({siteId,openings,more,lang,timeZone,onChanged}:{siteId:string;openings:Opening[];more:boolean;lang:'es'|'en';timeZone:string;onChanged:()=>Promise<void>}){
 const api=useWorkspaceApi(),es=lang==='es',t=(sp:string,en:string)=>es?sp:en
 const [busy,setBusy]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState('')
 const invite=async(opening:Opening)=>{
  if(busy)return
  setBusy(opening.bookingId);setMessage('');setError('')
  try{
   const result=await api('/.netlify/functions/client-booking-waitlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,action:'offer',bookingId:opening.bookingId})})
   await onChanged().catch(()=>{})
   setMessage(result.offered?t('Aviso procesado. Revisa el estado de cada persona.','Notice processed. Check the status of each person.'):t('No se envió ningún aviso. El espacio pudo ocuparse o la solicitud cambió.','No notice was sent. The time may be taken or the request changed.'))
  }catch(reason){setError(reason instanceof Error?reason.message:t('No se pudo avisar.','The notice could not be sent.'))}
  finally{setBusy('')}
 }
 const states:Record<Notice,string>={waiting:t('Sin avisar','Not notified'),sent:t('Email enviado','Email sent'),unconfirmed:t('Envío sin confirmar','Delivery not confirmed'),other:t('Avisado por otro horario','Notified about another time')}
 if(!openings.length&&!message&&!error)return null
 return <PortalPanel className="ca-panel wf-openings"><header data-notice-id="waitlist-openings" tabIndex={-1}><h2>{t('Espacios por llenar','Times to fill')}</h2><p>{t('Se cancelaron estas citas, el espacio sigue libre y hay personas esperando.','These appointments were cancelled, the time is still free and people are waiting.')}</p></header>
  {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  {openings.length>0&&<ul>{openings.map(opening=><li key={opening.bookingId}>
   <h3>{openingTime(opening.start,lang,timeZone)}</h3>
   {(opening.employee||opening.location)&&<p>{[opening.employee,opening.location].filter(Boolean).join(' · ')}</p>}
   <ul className="wf-openings-people">{opening.people.map(person=><li key={person.id}><span><strong>{person.name}</strong><small>{person.service[lang]}</small><a href={'mailto:'+encodeURIComponent(person.email)}>{person.email}</a></span><b>{states[person.notice]}</b></li>)}</ul>
   {opening.people.some(person=>person.notice==='waiting')&&<button type="button" disabled={Boolean(busy)} onClick={()=>void invite(opening)}>{busy===opening.bookingId?t('Enviando…','Sending…'):t('Avisar por email','Notify by email')}</button>}
  </li>)}</ul>}
  {more&&<p>{t('Hay más espacios. Aparecerán al llenar estos.','There are more times. They appear as these are filled.')}</p>}
  <p className="wf-openings-note">{t('El aviso va a un máximo de 3 personas a la vez y no reserva el espacio: la cita es de quien la confirme primero.','A notice goes to up to 3 people at a time and does not hold the time: it goes to whoever books first.')}</p>
 </PortalPanel>
}
export function WaitlistRequest({siteId,serviceId,employeeId,locationId,date,lang}:any){
 const es=lang==='es',[open,setOpen]=useState(false),[name,setName]=useState(''),[email,setEmail]=useState(''),[from,setFrom]=useState(date||''),[until,setUntil]=useState(date||''),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[token,setToken]=useState('')
 const submit=async(e:any)=>{e.preventDefault();setBusy(true);setError('');try{const response=await fetch('/.netlify/functions/booking-waitlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'join',siteId,serviceId,employeeId,locationId,from,until,name,email,consent,lang})});const result=await response.json();if(!response.ok)throw Error(result.message||'Error');setToken(result.token)}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setBusy(false)}}
 if(token)return <p role="status">{es?'Solicitud guardada. No es una cita confirmada. Guarda este enlace privado para cancelarla:':'Request saved. This is not a confirmed appointment. Save this private cancellation link:'} <a href={'/.netlify/functions/booking-waitlist?siteId='+encodeURIComponent(siteId)+'&token='+encodeURIComponent(token)} target="_blank" rel="noopener noreferrer">{es?'Administrar solicitud':'Manage request'}</a></p>
 return <section className="bp-waitlist"><button type="button" onClick={()=>setOpen(!open)} aria-expanded={open}>{es?'Unirme a lista de espera':'Join waitlist'}</button>{open&&<form onSubmit={submit}><p>{es?'Recibirás una invitación por email si se identifica un horario compatible. No reserva el horario. Puedes cancelar los avisos desde el enlace privado. La solicitud expira en un máximo de 30 días; al procesar el vencimiento se elimina tu contacto de la solicitud.':'You may receive an email invitation when a matching opening is identified. It does not reserve the time. Cancel notifications using the private link. Requests expire within 30 days; expiry processing removes your contact from the request.'}</p><label>{es?'Nombre':'Name'}<input required maxLength={180} value={name} onChange={e=>setName(e.target.value)}/></label><label>Email<input required type="email" maxLength={320} value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{es?'Desde':'From'}<input required type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>{es?'Hasta':'Until'}<input required type="date" min={from} value={until} onChange={e=>setUntil(e.target.value)}/></label><label><input required type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{es?'Acepto recibir avisos por email para esta solicitud.':'I consent to email notifications for this request.'}</label><button disabled={busy}>{busy?(es?'Guardando…':'Saving…'):(es?'Enviar solicitud':'Submit request')}</button>{error&&<p role="alert">{error}</p>}</form>}</section>
}
export function BookingWaitlistManager({site,lang,onSave,busy}:any){
 const api=useWorkspaceApi(),practice=usePractice(),es=lang==='es',[rows,setRows]=useState<any[]>([]),[error,setError]=useState(''),[working,setWorking]=useState(false),[cursor,setCursor]=useState<string|null>(null)
 const load=async(after='')=>{if(practice)return;const result=await api('/.netlify/functions/client-booking-waitlist?siteId='+encodeURIComponent(site.siteId)+(after?'&after='+encodeURIComponent(after):''));setRows(current=>after?[...current,...result.requests||[]]:result.requests||[]);setCursor(result.nextCursor||null)}
 useEffect(()=>{void load().catch(e=>setError(e.message))},[site.siteId,site.revision,practice])
 const cancel=async(id:string)=>{if(!confirm(es?'¿Cancelar esta solicitud?':'Cancel this request?'))return;setWorking(true);try{await api('/.netlify/functions/client-booking-waitlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,action:'cancel',id})});await load()}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setWorking(false)}}
 return <PortalPanel className="ca-panel"><h2>{es?'Lista de espera':'Waitlist'}</h2><label className="ca-waitlist-toggle"><input type="checkbox" disabled={busy||!!practice} checked={site.settings?.waitlistEnabled===true} onChange={e=>onSave('settings',{...site.settings,waitlistEnabled:e.target.checked})}/>{es?'Permitir solicitudes y avisos de disponibilidad':'Allow requests and opening notifications'}</label><p>{es?'Las invitaciones no retienen horarios. Un envío incierto no se repite automáticamente.':'Invitations do not hold times. Uncertain deliveries are not automatically repeated.'}</p>{error&&<p role="alert">{error}</p>}{!rows.length&&<p>{es?'No hay solicitudes cargadas.':'No loaded requests.'}</p>}<div className="ca-list">{rows.map(row=><article key={row.id}><strong>{row.customer?.name||row.id.slice(0,8)}</strong><p>{row.from} – {row.until} · {({waiting:es?'En espera':'Waiting',invited:es?'Avisado':'Notified'} as Record<string,string>)[row.status]||recordLabel(row.status,es)}{row.deliveryStatus&&' · '+(({sent:es?'Email enviado':'Email sent',sending:es?'Envío sin confirmar':'Delivery not confirmed',uncertain:es?'Envío sin confirmar':'Delivery not confirmed'} as Record<string,string>)[row.deliveryStatus]||row.deliveryStatus)}</p>{row.customer?.email&&<p>{row.customer.email}</p>}{!['cancelled','expired'].includes(row.status)&&<button disabled={working} onClick={()=>void cancel(row.id)}>{es?'Cancelar solicitud':'Cancel request'}</button>}</article>)}</div>{cursor&&<button disabled={working} onClick={async()=>{setWorking(true);try{await load(cursor)}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setWorking(false)}}}>{es?'Cargar más solicitudes':'Load more requests'}</button>}</PortalPanel>
}
