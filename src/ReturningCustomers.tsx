import {useCallback,useEffect,useRef,useState} from 'react'
import {AWAY_DAYS,type AwayCustomer,type AwayReport} from '../shared/returning-customers.mjs'
import {PortalPanel} from './PortalPanel'
import {useWorkspaceApi} from './training/workspace-services'
import './business-analytics.css'
import './returning-customers.css'

type Lang='es'|'en'
const URL_PATH='/.netlify/functions/client-returning-customers',FIRST=5

function whatsappNumber(phone:string) {
  const digits=phone.replace(/\D/g,'')
  if(phone.trim().startsWith('+')&&digits.length>=8&&digits.length<=15)return digits
  return digits.length===10?'1'+digits:digits.length===11&&digits.startsWith('1')?digits:''
}

/** Customers without a recent visit or an appointment ahead. The owner writes to each one from their own apps. */
export default function ReturningCustomers({siteId,business,url,lang,timeZone}:{siteId:string;business:string;url:string;lang:Lang;timeZone:string}) {
  const api=useWorkspaceApi(),es=lang==='es',t=(sp:string,en:string)=>es?sp:en,locale=es?'es-PR':'en-US'
  const [days,setDays]=useState(60),[report,setReport]=useState<AwayReport|null>(null),[error,setError]=useState('')
  const [saving,setSaving]=useState(''),[all,setAll]=useState(false),reads=useRef(0)
  const read=useCallback(async()=>{
    const turn=++reads.current
    setError('');setReport(null);setAll(false)
    try {
      const result=await api(URL_PATH+'?'+new URLSearchParams({siteId,days:String(days)}))
      if(turn!==reads.current)return
      if(!result.report)throw new Error()
      setReport(result.report)
    }catch(reason){if(turn===reads.current)setError(reason instanceof Error&&reason.message||t('No se pudo cargar la lista.','The list could not be loaded.'))}
  },[api,siteId,days])
  useEffect(()=>{void read();return()=>{reads.current++}},[read])
  const mark=async(person:AwayCustomer)=>{
    if(saving)return
    const turn=reads.current,contacted=!person.contactedAt
    setSaving(person.id);setError('')
    try {
      const saved=await api(URL_PATH,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,id:person.id,contacted})})
      if(turn===reads.current)setReport(current=>current&&{...current,pending:current.pending+(contacted?-1:1),customers:current.customers.map(row=>row.id===person.id?{...row,contactedAt:saved.contactedAt||null}:row)})
    }catch(reason){setError(reason instanceof Error?reason.message:t('No se pudo guardar.','It could not be saved.'))}
    finally{setSaving('')}
  }
  const date=(value:string)=>new Intl.DateTimeFormat(locale,{timeZone,day:'numeric',month:'short',year:'numeric'}).format(new Date(value.length===10?value+'T16:00:00Z':value))
  const money=(cents:number)=>new Intl.NumberFormat(locale,{style:'currency',currency:'USD'}).format(cents/100)
  const message=(person:AwayCustomer)=>{
    const first=person.name.trim().split(/\s+/)[0]
    return t(`Hola${first?' '+first:''}, te escribimos de ${business}. Hace tiempo que no te vemos y nos gustaría volver a atenderte. Aquí puedes ver todo: ${url}`,
      `Hi${first?' '+first:''}, this is ${business}. It has been a while and we would love to see you again. You can see everything here: ${url}`)
  }
  const shown=report?all?report.customers:report.customers.slice(0,FIRST):[]
  return <PortalPanel className="ca-panel wf-away"><header><h2>{t('Clientes que no regresan','Customers who have not returned')}</h2><p>{t('Personas sin visitas recientes ni citas futuras. Los más frecuentes van primero.','People with no recent visit and no appointment ahead. The most frequent come first.')}</p></header>
    <div className="wf-an-periods" role="group" aria-label={t('Tiempo sin venir','Time since the last visit')}>{AWAY_DAYS.map(value=><button key={value} type="button" aria-pressed={days===value} onClick={()=>setDays(value)}>{value} {t('días','days')}</button>)}</div>
    {error&&<div role="alert"><p>{error}</p>{!report&&<button type="button" onClick={()=>void read()}>{t('Reintentar','Try again')}</button>}</div>}
    {!report&&!error&&<p role="status">{t('Revisando visitas…','Checking visits…')}</p>}
    {report&&<>
      <p className="wf-away-total" role="status"><strong>{report.total===0?t(`Nadie lleva ${days} días o más sin venir.`,`Nobody has been away for ${days} days or more.`)
        :t(`${report.total} ${report.total===1?'cliente':'clientes'} · ${report.pending} sin contactar`,`${report.total} ${report.total===1?'customer':'customers'} · ${report.pending} not contacted`)}</strong>
        {report.back>0&&<span>{t(`${report.back} ${report.back===1?'regresó o tiene cita':'regresaron o tienen cita'} después de tu contacto.`,`${report.back} came back or booked after you contacted them.`)}</span>}</p>
      <ul>{shown.map(person=>{const phone=whatsappNumber(person.phone),text=encodeURIComponent(message(person)),name=person.name||person.email||person.phone
        return <li key={person.id}>
          <h3>{name}</h3>
          <p>{t(`Última visita: ${date(person.last)}, hace ${person.away} días`,`Last visit: ${date(person.last)}, ${person.away} days ago`)}</p>
          <p>{[`${person.visits} ${person.visits===1?t('visita','visit'):t('visitas','visits')}`,person.everyDays&&(person.everyDays===1?t('solía venir a diario','used to come daily'):t(`solía venir cada ${person.everyDays} días`,`used to come every ${person.everyDays} days`)),money(person.spentCents)].filter(Boolean).join(' · ')}</p>
          {person.noEmail&&<p>{t('Pidió no recibir emails de reseñas. No le escribas por email.','Asked not to receive review emails. Do not email them.')}</p>}
          <div className="wf-away-actions">
            {phone&&<a href={`https://wa.me/${phone}?text=${text}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp: ${name}`}>WhatsApp</a>}
            {person.email&&!person.noEmail&&<a href={`mailto:${encodeURIComponent(person.email)}?subject=${encodeURIComponent(business)}&body=${text}`} aria-label={`Email: ${name}`}>Email</a>}
            {phone&&<a href={'tel:+'+phone} aria-label={`${t('Llamar','Call')}: ${name}`}>{t('Llamar','Call')}</a>}
            <button type="button" disabled={Boolean(saving)} onClick={()=>void mark(person)} aria-label={`${person.contactedAt?t('Deshacer contacto','Undo contact'):t('Ya le escribí','Mark contacted')}: ${name}`}>{saving===person.id?t('Guardando…','Saving…'):person.contactedAt?t('Deshacer','Undo'):t('Ya le escribí','Mark contacted')}</button>
          </div>
          {person.contactedAt&&<p><strong>{t('Último contacto:','Last contact:')} {date(person.contactedAt)}</strong></p>}
        </li>})}</ul>
      {report.customers.length>FIRST&&<button type="button" aria-expanded={all} onClick={()=>setAll(value=>!value)}>{all?t('Ver menos','Show less'):t(`Ver ${report.customers.length-FIRST} más`,`Show ${report.customers.length-FIRST} more`)}</button>}
      {report.total>report.customers.length&&<p>{t(`Se muestran los primeros ${report.customers.length}.`,`Showing the first ${report.customers.length}.`)}</p>}
      {report.total>0&&<p className="wf-away-note">{t('El mensaje se abre en tu app para que lo revises antes de enviarlo. WebFactory no envía nada por ti.','The message opens in your own app so you can review it before sending. WebFactory sends nothing for you.')}</p>}
    </>}
  </PortalPanel>
}
