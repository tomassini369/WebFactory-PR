import {useEffect,useRef,useState,type FormEvent} from 'react'
import {PortalPanel} from './PortalPanel'
import {Avatar,Facts,RecordSheet} from './RecordSheet'
import {requestJson} from '../shared/http-client.mjs'
import {withAuthRetry} from './auth-retry'
import {PLATFORM_AREAS,type PlatformArea} from '../shared/platform-areas.mjs'
import './platform-team.css'

type Language='es'|'en'
type Person={id:string;email:string;areas:PlatformArea[];revision:number;addedAt:string;addedBy:string}
type Entry={at:string;actor:string;action:string;target:string;areas?:PlatformArea[]}
type Team={people:Person[];history:Entry[];invited?:boolean}
export const areaNames:Record<PlatformArea,Record<Language,string>>={support:{es:'Soporte',en:'Support'},moderation:{es:'Moderación',en:'Moderation'},finance:{es:'Finanzas',en:'Finance'}}
const areaNotes:Record<PlatformArea,Record<Language,string>>={
  support:{es:'Ve la lista de negocios, invita a pruebas y ayuda a recuperar el acceso.',en:'Sees the business list, sends trial invitations and helps recover access.'},
  moderation:{es:'Atiende reseñas, anuncios y reclamos del Marketplace.',en:'Handles Marketplace reviews, ads and claims.'},
  finance:{es:'Ve ingresos y suscripciones, sin cambiar nada.',en:'Sees revenue and subscriptions, without changing anything.'}
}
const actionNames:Record<string,[string,string]>={
  'team.add':['Añadió al equipo','Added to the team'],'team.update':['Cambió permisos','Changed permissions'],'team.remove':['Quitó del equipo','Removed from the team'],
  'business.delete':['Eliminó un negocio','Deleted a business'],'business.backup':['Descargó un respaldo','Downloaded a backup'],'business.invite':['Invitó a una prueba','Invited to a trial'],
  'business.invite_free':['Invitó con acceso gratuito','Invited with free access'],'business.revoke_free':['Quitó acceso gratuito','Removed free access'],'account.reset_authenticator':['Restableció un acceso','Reset an access'],
  'review.publish':['Publicó una reseña','Published a review'],'review.reject':['Rechazó una reseña','Rejected a review'],'ad.pause':['Pausó un anuncio','Paused an ad'],'claim.review':['Atendió un reclamo','Handled a claim']
}
const call=(body?:Record<string,unknown>):Promise<Team>=>withAuthRetry(()=>requestJson('/.netlify/functions/platform-team',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{},{requireOk:true}))
/** The server answers in both languages; each person reads their own. */
const reason=(error:unknown,lang:Language)=>{const text=error instanceof Error?error.message:'',[en,es]=text.split(' / ');return (lang==='es'?es||en:en)||(lang==='es'?'No se pudo completar. Intenta de nuevo.':'It could not be completed. Try again.')}
const when=(value:string,lang:Language)=>new Intl.DateTimeFormat(lang==='es'?'es-PR':'en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Puerto_Rico'}).format(new Date(value))
const names=(areas:PlatformArea[],lang:Language)=>areas.map(area=>areaNames[area][lang]).join(' · ')

function AreaChoice({areas,lang,disabled,onChange}:{areas:PlatformArea[];lang:Language;disabled:boolean;onChange:(areas:PlatformArea[])=>void}){
  return <fieldset className="wf-team-areas" disabled={disabled}><legend>{lang==='es'?'Permisos':'Permissions'}</legend>{PLATFORM_AREAS.map(area=><label key={area}>
    <input type="checkbox" checked={areas.includes(area)} onChange={event=>onChange(PLATFORM_AREAS.filter(item=>item===area?event.target.checked:areas.includes(item)))}/>
    <span><strong>{areaNames[area][lang]}</strong><small>{areaNotes[area][lang]}</small></span></label>)}</fieldset>
}

export default function PlatformTeam({lang}:{lang:Language}){
  const t=(es:string,en:string)=>lang==='es'?es:en
  const [team,setTeam]=useState<Team|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
  const [email,setEmail]=useState(''),[areas,setAreas]=useState<PlatformArea[]>([]),[openId,setOpenId]=useState(''),[round,setRound]=useState(0)
  const load=()=>{setError('');call().then(setTeam).catch(failure=>setError(reason(failure,lang)))}
  useEffect(load,[])
  const sent=(result:Team,to:string)=>result.invited
    ?t(`Invitación enviada a ${to}.`,`Invitation sent to ${to}.`)
    :t(`${to} ya tiene permiso, pero el correo no salió. Ábrelo en la lista y usa «Reenviar invitación».`,`${to} already has access, but the email was not sent. Open them in the list and use “Resend invitation”.`)
  const add=async(event:FormEvent)=>{
    event.preventDefault()
    if(busy)return
    if(!areas.length)return setError(t('Marca al menos un permiso.','Choose at least one permission.'))
    setBusy(true);setError('');setNotice('')
    try{const to=email.trim(),result=await call({action:'add',email:to,areas,lang});setTeam(result);setNotice(sent(result,to));setEmail('');setAreas([]);setRound(round+1)}
    catch(failure){setError(reason(failure,lang))}finally{setBusy(false)}
  }
  const open=team?.people.find(person=>person.id===openId)
  return <>
    <PortalPanel className="wfa-card"><div className="wf-stores wf-team">
      <h2>{t('Personas','People')}</h2>
      <p>{t('Cada persona ve solo las secciones que marques. Tú eres la única persona que añade o quita gente.','Each person sees only the sections you choose. You are the only one who adds or removes people.')}</p>
      {error&&<p role="alert">{error} {!team&&<button type="button" onClick={load}>{t('Intentar otra vez','Try again')}</button>}</p>}
      {notice&&<p role="status">{notice}</p>}
      {!team&&!error&&<p role="status">{t('Cargando…','Loading…')}</p>}
      {team&&!team.people.length&&<p className="wf-team-empty">{t('Todavía no hay nadie más en el equipo.','There is no one else on the team yet.')}</p>}
      {team&&team.people.length>0&&<ul className="wf-team-list">{team.people.map(person=><li key={person.id}><button type="button" aria-haspopup="dialog" onClick={()=>{setNotice('');setOpenId(person.id)}}>
        <Avatar name={person.email}/><span><strong>{person.email}</strong><small>{names(person.areas,lang)}</small></span><span aria-hidden="true">›</span></button></li>)}</ul>}
    </div></PortalPanel>
    {team&&<PortalPanel className="wfa-card"><details className="wf-stores wf-team wf-team-fold"><summary>{t('Añadir persona','Add person')}</summary>
      <form key={round} onSubmit={add}>
        <label className="wf-team-email">{t('Email de la persona','Person’s email')}<input type="email" autoComplete="off" value={email} maxLength={254} disabled={busy} onChange={event=>setEmail(event.target.value)} required/></label>
        <AreaChoice areas={areas} lang={lang} disabled={busy} onChange={next=>{setError('');setAreas(next)}}/>
        <p>{t('Recibirá un correo para entrar. La verificación en dos pasos es obligatoria.','They will receive an email to sign in. Two-step verification is required.')}</p>
        <button className="wf-team-main" disabled={busy}>{busy?t('Añadiendo…','Adding…'):t('Añadir y enviar invitación','Add and send invitation')}</button>
      </form></details></PortalPanel>}
    {team&&<PortalPanel className="wfa-card"><details className="wf-stores wf-team wf-team-fold"><summary>{t('Historial','History')}</summary>
      {team.history.length?<ol className="wf-team-history">{team.history.map((entry,index)=><li key={entry.at+index}><strong>{actionNames[entry.action]?.[lang==='es'?0:1]||entry.action}</strong>{entry.target&&<span>{entry.target}{entry.areas&&` · ${names(entry.areas,lang)}`}</span>}<small>{entry.actor} · <time dateTime={entry.at}>{when(entry.at,lang)}</time></small></li>)}</ol>
        :<p>{t('Aquí verás quién hizo qué.','Who did what will appear here.')}</p>}
    </details></PortalPanel>}
    {open&&<PersonSheet key={open.id} person={open} lang={lang} onClose={()=>setOpenId('')} onSaved={(next,message)=>{setError('');setTeam(next);setNotice(message)}} sent={sent}/>}
  </>
}

function PersonSheet({person,lang,onClose,onSaved,sent}:{person:Person;lang:Language;onClose:()=>void;onSaved:(team:Team,notice:string)=>void;sent:(team:Team,email:string)=>string}){
  const t=(es:string,en:string)=>lang==='es'?es:en,sheet=useRef<HTMLDialogElement>(null)
  const [areas,setAreas]=useState(person.areas),[busy,setBusy]=useState(''),[error,setError]=useState(''),[ask,setAsk]=useState(false)
  const run=async(action:'update'|'remove'|'resend',message:(team:Team)=>string)=>{
    if(busy)return
    setBusy(action);setError('')
    try{const next=await call({action,id:person.id,lang,...(action==='update'?{areas,revision:person.revision}:{})});setBusy('');sheet.current?.close();onSaved(next,message(next))}
    catch(failure){setBusy('');setError(reason(failure,lang))}
  }
  const changed=areas.join()!==person.areas.join()
  return <RecordSheet sheet={sheet} title={person.email} name={person.email} subtitle={names(person.areas,lang)} lang={lang} busy={Boolean(busy)} onClose={onClose}>
    {error&&<p role="alert">{error}</p>}
    <AreaChoice areas={areas} lang={lang} disabled={Boolean(busy)} onChange={setAreas}/>
    <section className="wf-rs-tools">
      <button type="button" className="wf-rs-main" disabled={Boolean(busy)||!changed||!areas.length} onClick={()=>run('update',()=>t('Permisos guardados.','Permissions saved.'))}>{busy==='update'?t('Guardando…','Saving…'):t('Guardar permisos','Save permissions')}</button>
      <button type="button" disabled={Boolean(busy)} onClick={()=>run('resend',next=>sent(next,person.email))}>{busy==='resend'?t('Enviando…','Sending…'):t('Reenviar invitación','Resend invitation')}</button>
    </section>
    <Facts title={t('Detalles','Details')} rows={[[t('Añadida','Added'),when(person.addedAt,lang)],[t('Por','By'),person.addedBy]]}/>
    <section className="wf-rs-danger">{!ask?<div className="wf-rs-tools"><button type="button" disabled={Boolean(busy)} onClick={()=>setAsk(true)}>{t('Quitar del equipo','Remove from the team')}</button></div>
      :<div className="wf-rs-ask"><p>{t('Pierde el acceso al instante. Su cuenta de WebFactory se conserva.','They lose access right away. Their WebFactory account is kept.')}</p><div className="wf-rs-tools">
        <button type="button" className="wf-rs-red" disabled={Boolean(busy)} onClick={()=>run('remove',()=>t(`${person.email} ya no está en el equipo.`,`${person.email} is no longer on the team.`))}>{busy==='remove'?t('Quitando…','Removing…'):t('Sí, quitar','Yes, remove')}</button>
        <button type="button" disabled={Boolean(busy)} onClick={()=>setAsk(false)}>{t('Cancelar','Cancel')}</button></div></div>}</section>
  </RecordSheet>
}
