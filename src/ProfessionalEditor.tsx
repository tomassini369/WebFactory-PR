import {NumberField} from './DefaultFields'
import LiquidFileInput from './LiquidFileInput'
import {usePageTarget} from './usePageTarget'
import {useEffect,useRef,useState} from 'react'
import {useWorkspaceApi} from './training/workspace-services'
import {useUnsavedChanges} from './interaction-state'
import {teamPhotoUrl} from '../shared/team-photo.mjs'
import {usePractice} from './training/practice-context'
import {PortalPanel} from './PortalPanel'
import {upcomingForEmployee} from '../shared/portal-today.mjs'
const days=[['Lunes','Monday'],['Martes','Tuesday'],['Miércoles','Wednesday'],['Jueves','Thursday'],['Viernes','Friday'],['Sábado','Saturday'],['Domingo','Sunday']]
export default function ProfessionalEditor({site,setSite,lang,onSave,busy,bookings,target}:any){
 const {list,addButton}=usePageTarget(target,site.employees.length)
 const api=useWorkspaceApi(),[requests,setRequests]=useState<any[]>([]),[requestError,setRequestError]=useState('')
 const loadRequests=async()=>{const result=await api('/.netlify/functions/client-professional?siteId='+encodeURIComponent(site.siteId));setRequests(result.requests||[])}
 useEffect(()=>{void loadRequests().catch(()=>setRequestError(lang==='es'?'No se pudieron cargar las solicitudes.':'Could not load requests.'))},[site.siteId,site.revision])
 const review=async(id:string)=>{try{await api('/.netlify/functions/client-professional',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,action:'review',id})});await loadRequests()}catch(error){setRequestError(error instanceof Error?error.message:'Error')}}
 const practice=usePractice()
 const currentSite=useRef(site)
 currentSite.current=site
 const [uploading,setUploading]=useState<string|null>(null)
 const [photoError,setPhotoError]=useState('')
 const es=lang==='es',t=(a:string,b:string)=>es?a:b
 useUnsavedChanges(site.employees,site.revision,(original:any)=>setSite({...site,employees:original}),lang)
 const update=(index:number,patch:any)=>setSite({...site,employees:site.employees.map((employee:any,n:number)=>n===index?{...employee,...patch}:employee)})
 const uploadPhoto=async(employeeId:string,file:File,progress:(fraction:number)=>void,signal:AbortSignal)=>{
  if(!file||uploading)return false
  setUploading(employeeId);setPhotoError('')
  try{
   const form=new FormData()
   form.set('siteId',site.siteId);form.set('purpose','team-photo');form.set('file',file)
   const result=await api('/.netlify/functions/client-asset',{method:'POST',body:form,signal},progress)
   const latest=currentSite.current
   if(latest.siteId===site.siteId)setSite({...latest,employees:latest.employees.map((member:any)=>member.id===employeeId?{...member,photoAssetKey:result.assetKey}:member)})
   return latest.siteId===site.siteId
  }catch(error){setPhotoError(error instanceof Error?error.message:t('No se pudo subir la foto.','Could not upload the photo.'));return false}
  finally{setUploading(null)}
 }
 return <PortalPanel className="ca-panel ca-professionals"><header><h2>{t('Profesionales y disponibilidad','Professionals and availability')}</h2><p>{t('Asigna servicios y horarios sin crear una cuenta de portal ni registrar salarios. También puedes añadir al Dueño como profesional y vincular su misma cuenta.','Assign services and hours without creating a portal account or recording wages. You can also add the Owner as a professional and link the same account.')}</p></header>
 {photoError&&<p className="ca-error" role="alert">{photoError}</p>}{requestError&&<p className="ca-error" role="alert">{requestError}</p>}{requests.filter(request=>request.status==='pending').length>0&&<details><summary>{t('Solicitudes de disponibilidad pendientes','Pending availability requests')}</summary><p>{t('Revisa la agenda y guarda los días no disponibles en el perfil antes de marcar la solicitud como revisada.','Review the calendar and save unavailable dates on the profile before marking the request reviewed.')}</p>{requests.filter(request=>request.status==='pending').map(request=><article key={request.id}><strong>{site.employees.find((employee:any)=>employee.id===request.employeeId)?.name}</strong><p>{request.start} – {request.end}</p><button onClick={()=>void review(request.id)}>{t('Marcar revisada','Mark reviewed')}</button></article>)}</details>}
 <div className="ca-actions"><span>{site.employees.length}/100</span><button ref={addButton} disabled={busy||site.employees.length>=100} data-training="team-add" onClick={()=>setSite({...site,employees:[...site.employees,{id:'employee-'+crypto.randomUUID(),name:'',role:'',roleEn:'',roleEs:'',active:true,serviceIds:[],locationIds:[],calendarId:'',dailyLimit:8,schedule:{},timeOff:[]}]})}>{t('+ Añadir','+ Add')}</button><span data-training="team-save"><button className="ca-save" disabled={busy||Boolean(uploading)} onClick={onSave}>{busy?t('Guardando…','Saving…'):t('Guardar cambios','Save changes')}</button></span></div>
 {!site.employees.length&&<p role="status">{t('Añade un profesional y asígnale sus servicios para recibir citas.','Add a professional and assign services to receive appointments.')}</p>}
 <div className="ca-list" ref={list}>{site.employees.map((employee:any,index:number)=>{const linked=site.members?.find((member:any)=>member.employeeId===employee.id);return <article data-page-item={employee.id} tabIndex={-1} data-training="team-member" key={employee.id}><div className="ca-grid"><label>{t('Nombre','Name')}<input value={employee.name} onChange={e=>update(index,{name:e.target.value})}/></label><label className="check"><input type="checkbox" checked={employee.active!==false} onChange={e=>update(index,{active:e.target.checked})}/>{t('Activo','Active')}</label>{employee.active===false&&bookings&&<InactiveBookings rows={upcomingForEmployee<UpcomingRow>(bookings,employee.id)} zone={site.settings?.timezone||'America/Puerto_Rico'} es={es}/>}<label>{t('Especialidad · inglés','Specialty · English')}<input value={employee.roleEn||employee.role||''} onChange={e=>update(index,{role:e.target.value,roleEn:e.target.value})}/></label><label>{t('Especialidad · español','Specialty · Spanish')}<input value={employee.roleEs||''} onChange={e=>update(index,{roleEs:e.target.value})}/></label><p className="wide">{t('La especialidad describe el servicio; no concede permisos.','Specialty describes the service; it grants no permissions.')}</p>
 {!practice&&<fieldset className="wide">
  <legend>{t('Foto pública del integrante','Public team photo')}</legend>
  {employee.photoAssetKey&&<img src={teamPhotoUrl(site.siteId,employee.photoAssetKey)} width={80} height={80} alt="" style={{borderRadius:14,objectFit:'cover'}}/>}
  <label>{employee.photoAssetKey?t('Reemplazar foto','Replace photo'):t('Subir foto','Upload photo')}
   <LiquidFileInput lang={lang} compact aria-label={employee.photoAssetKey?t('Reemplazar foto','Replace photo'):t('Subir foto','Upload photo')} accept="image/jpeg,image/png,image/webp,image/gif" disabled={busy||Boolean(uploading)} onUpload={(file,progress,signal)=>uploadPhoto(employee.id,file,progress,signal)}/>
  </label>
  {uploading===employee.id&&<p role="status">{t('Subiendo foto…','Uploading photo…')}</p>}
  {employee.photoAssetKey&&<button type="button" disabled={busy||Boolean(uploading)} onClick={()=>update(index,{photoAssetKey:''})}>{t('Quitar foto','Remove photo')}</button>}
  <p>{t('Pulsa Guardar cambios para actualizar la página pública.','Select Save changes to update the public website.')}</p>
 </fieldset>}
 <fieldset className="wide"><legend>{t('Servicios asignados','Assigned services')}</legend>{site.catalog.filter((item:any)=>item.type==='service').map((item:any)=><label className="check" key={item.id}><input type="checkbox" checked={employee.serviceIds?.includes(item.id)||false} onChange={e=>update(index,{serviceIds:e.target.checked?[...(employee.serviceIds||[]),item.id]:(employee.serviceIds||[]).filter((id:string)=>id!==item.id)})}/>{es?item.nameEs||item.nameEn||item.name:item.nameEn||item.name}</label>)}</fieldset>
 {site.business.locations?.length>0&&<fieldset className="wide"><legend>{t('Sucursales asignadas','Assigned branches')}</legend>{site.business.locations.map((location:any)=><label className="check" key={location.id}><input type="checkbox" checked={employee.locationIds?.includes(location.id)||false} onChange={e=>update(index,{locationIds:e.target.checked?[...(employee.locationIds||[]),location.id]:(employee.locationIds||[]).filter((id:string)=>id!==location.id)})}/>{location.name}</label>)}</fieldset>}
 <label>{t('Límite diario de citas','Daily appointment limit')}<NumberField keep min="1" max="100" value={employee.dailyLimit||8} onChange={dailyLimit=>update(index,{dailyLimit})}/></label><label>Google Calendar ID<input value={employee.calendarId||''} onChange={e=>update(index,{calendarId:e.target.value})}/></label></div>
 <details><summary>{t('Horario individual y descansos de agenda','Individual hours and appointment breaks')}</summary><p>{t('Sin horario individual se utilizan los horarios del negocio y sucursal. Los horarios individuales deben quedar dentro de ellos.','Without individual hours, business and branch hours apply. Individual hours must fit within them.')}</p>{days.map(([day,en])=>{const configured=employee.schedule?.[day]??employee.schedule?.[en],hours=configured||{enabled:false,open:'09:00',close:'17:00',breaks:[]};const change=(patch:any)=>{const schedule={...employee.schedule};delete schedule[en];schedule[day]={...hours,...patch};update(index,{schedule})};return <fieldset key={day}><legend>{es?day:en}</legend><label className="check"><input type="checkbox" checked={Boolean(configured)} onChange={e=>{const schedule={...employee.schedule};delete schedule[en];if(e.target.checked)schedule[day]={...hours,enabled:true};else delete schedule[day];update(index,{schedule})}}/>{t('Horario propio','Custom hours')}</label>{configured&&<div className="ca-grid"><label className="check"><input type="checkbox" checked={Boolean(hours.enabled)} onChange={e=>change({enabled:e.target.checked})}/>{t('Disponible','Available')}</label><label>{t('Desde','From')}<input type="time" value={hours.open} onChange={e=>change({open:e.target.value})}/></label><label>{t('Hasta','Until')}<input type="time" value={hours.close} onChange={e=>change({close:e.target.value})}/></label>{(hours.breaks||[]).map((block:any,n:number)=><div key={n} className="ca-grid wide"><label>{t('Bloqueo desde','Block from')}<input type="time" value={block.start} onChange={e=>change({breaks:hours.breaks.map((old:any,i:number)=>i===n?{...old,start:e.target.value}:old)})}/></label><label>{t('Bloqueo hasta','Block until')}<input type="time" value={block.end} onChange={e=>change({breaks:hours.breaks.map((old:any,i:number)=>i===n?{...old,end:e.target.value}:old)})}/></label><button onClick={()=>change({breaks:hours.breaks.filter((_:any,i:number)=>i!==n)})}>{t('Quitar bloqueo','Remove block')}</button></div>)}<button onClick={()=>change({breaks:[...(hours.breaks||[]),{start:'12:00',end:'13:00'}]})}>{t('Añadir bloqueo de agenda','Add appointment block')}</button></div>}</fieldset>})}</details>
 <details><summary>{t('Vacaciones y días no disponibles','Vacation and unavailable days')}</summary>{(employee.timeOff||[]).map((block:any,n:number)=><div className="ca-grid" key={n}><label>{t('Desde','From')}<input type="date" value={block.start?.slice(0,10)||''} onChange={e=>update(index,{timeOff:employee.timeOff.map((old:any,i:number)=>i===n?{...old,start:e.target.value}:old)})}/></label><label>{t('Hasta (inclusive)','Until (inclusive)')}<input type="date" value={block.end?.slice(0,10)||''} onChange={e=>update(index,{timeOff:employee.timeOff.map((old:any,i:number)=>i===n?{...old,end:e.target.value}:old)})}/></label><button onClick={()=>update(index,{timeOff:employee.timeOff.filter((_:any,i:number)=>i!==n)})}>{t('Quitar','Remove')}</button>{bookings&&block.start&&block.end&&<AffectedBookings bookings={bookings} start={block.start} end={block.end} employeeId={employee.id} zone={site.settings?.timezone||'America/Puerto_Rico'} es={lang==='es'}/>}</div>)}<button onClick={()=>update(index,{timeOff:[...(employee.timeOff||[]),{start:'',end:'',note:''}]})}>{t('Añadir días no disponibles','Add unavailable days')}</button></details>
 <button type="button" disabled={busy||Boolean(linked)} onClick={()=>{const next=upcomingForEmployee<UpcomingRow>(bookings,employee.id).length;if(confirm((next?t(`Tiene ${next} citas futuras que no se cancelan ni se mueven. `,`There are ${next} future appointments that will not be cancelled or moved. `):'')+t('¿Eliminar este profesional de la lista? Las transacciones históricas se conservan. Guarda los cambios para aplicar.','Remove this professional from the list? Historical transactions are preserved. Save changes to apply.')))setSite({...site,employees:site.employees.filter((_:any,n:number)=>n!==index)})}}>{t('Eliminar profesional','Remove professional')}</button>{linked&&<p>{t('Desvincula primero su cuenta en Accesos del portal, o desactiva el profesional.','Unlink the account in Portal access first, or deactivate the professional.')}</p>}<p>{t('Cuenta del portal','Portal account')}: <strong>{linked?.email||t('Sin acceso · puede recibir citas','No access · can receive appointments')}</strong></p></article>})}</div></PortalPanel>
}


type UpcomingRow={transactionId:string;status:string;start?:string;customer?:{name?:string}}
// Turning a professional off never moves their appointments, so say which ones remain.
function InactiveBookings({rows,zone,es}:{rows:UpcomingRow[];zone:string;es:boolean}){
 if(!rows.length)return null
 const time=new Intl.DateTimeFormat(es?'es-PR':'en-US',{timeZone:zone,dateStyle:'medium',timeStyle:'short'})
 return <div className="wide" role="status">
  <strong>{es?`Citas futuras con este profesional: ${rows.length}`:`Future appointments with this professional: ${rows.length}`}</strong>
  {rows.slice(0,5).map(row=><p key={row.transactionId}>{time.format(new Date(row.start!))} · {row.customer?.name||row.transactionId}</p>)}
  {rows.length>5&&<p>{es?`Y ${rows.length-5} más.`:`And ${rows.length-5} more.`}</p>}
  <p>{es?'No se cancelan ni se mueven al desactivarlo. Reprográmalas desde Ver citas. Se consulta el historial cargado.':'They are not cancelled or moved when you turn this off. Reschedule them from View appointments. Based on the loaded history.'}</p>
 </div>
}

function AffectedBookings({bookings,start,end,employeeId,zone,es}:{bookings:{employeeId?:string;start?:string;end?:string;status:string;transactionId:string}[];start:string;end:string;employeeId:string;zone:string;es:boolean}){
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'})
 const time=new Intl.DateTimeFormat(es?'es-PR':'en-US',{timeZone:zone,dateStyle:'medium',timeStyle:'short'})
 const affected=bookings.filter(row=>{
  if(!employeeId||row.employeeId!==employeeId||!row.start||row.status!=='confirmed')return false
  const first=Date.parse(row.start),last=Date.parse(row.end||'')
  return Number.isFinite(first)&&day.format(first)<=end.slice(0,10)&&day.format(last>first?last-1:first)>=start.slice(0,10)
 })
 return <div style={{gridColumn:'1/-1'}} role="status">
  {es?'Citas confirmadas en el historial cargado':'Confirmed bookings in loaded history'} · {affected.length}
  {affected.map(row=><p key={row.transactionId}>{time.format(new Date(row.start!))}</p>)}
  <p>{es?'Revisa el calendario completo antes de guardar. Las citas no se mueven automáticamente.':'Review the full calendar before saving. Appointments do not move automatically.'}</p>
 </div>
}
