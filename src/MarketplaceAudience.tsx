import {useEffect,useState} from 'react'
import RevenueChart from './RevenueChart'
import {PortalPanel} from './PortalPanel'
import {marketplaceRequest} from './marketplace-api'

type Counts={starts:number;visits:number;chats:number;calls:number;directions:number;whatsapp:number;bookings:number;orders:number;gained:number;lost:number;likes:number;saved:number}
type Breakdown=Counts&{id:string;label:string}
type Report={daily:Record<string,Counts>;prior:{gained:number;lost:number};since:number;days:string[];totals:Counts;followers:number;favorites:number;sources:Record<string,number>;promotions:Breakdown[];locations:Breakdown[]}
type Props={siteId:string;lang:'es'|'en';detail:boolean;navigate:(section:'messages'|'reviews'|'audience')=>void}
export default function MarketplaceAudience({siteId,lang,detail,navigate}:Props){
 const es=lang==='es',t=(en:string,sp:string)=>es?sp:en
 const [metric,setMetric]=useState('visits')
 const [week,setWeek]=useState('current'),[retry,setRetry]=useState(0)
 const [data,setData]=useState<Report|null>(null),[failed,setFailed]=useState(false)
 useEffect(()=>{
  const controller=new AbortController()
  setData(null);setFailed(false)
  marketplaceRequest('audience?'+new URLSearchParams({siteId,week,detail:detail?'1':'0'}),undefined,controller.signal)
   .then(r=>{if(!Array.isArray(r.days)||r.days.length!==7||!r.totals||!r.prior)throw Error('Invalid audience response');if(!controller.signal.aborted)setData(r as Report)})
   .catch(()=>{if(!controller.signal.aborted)setFailed(true)})
  return()=>controller.abort()
 },[siteId,week,retry,detail])
 const fmt=(value:number|string)=>new Intl.DateTimeFormat(es?'es-PR':'en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Puerto_Rico'}).format(new Date(value))
 const date=(day:string)=>fmt(day+'T12:00:00Z')
 const stats=(pairs:[string,number][])=> <dl className="wf-audience-stats">{pairs.map(([label,n])=><div key={label}><dt>{label}</dt><dd>{n.toLocaleString(lang)}</dd></div>)}</dl>
 const c=data?.totals
 const content=<>
 {detail&&<label>{t('Week','Semana')} <select value={week} onChange={e=>setWeek(e.target.value)}><option value="current">{t('This week','Esta semana')}</option><option value="previous">{t('Previous week','Semana anterior')}</option></select></label>}
 {failed?<p role="alert">{t('Could not load audience data.','No se pudo cargar la audiencia.')} <button onClick={()=>setRetry(n=>n+1)}>{t('Retry','Reintentar')}</button></p>:!data||!c?<p role="status">{t('Loading audience…','Cargando audiencia…')}</p>:<>
 <p>{date(data.days[0])} – {date(data.days[6])}</p>
 <small>{t('Collecting data since','Recopilando datos desde')} {fmt(data.since)}</small>
 {data.days[6]<new Date(data.since-14400000).toISOString().slice(0,10)?<p>{t('Measurement had not started during this week.','La medición todavía no había comenzado esa semana.')}</p>:<>
 {stats([[t('Business visits','Visitas al negocio'),c.visits],[t('Conversations started','Conversaciones iniciadas'),c.chats],[t('Confirmed bookings and orders','Reservas y órdenes confirmadas'),c.bookings+c.orders]])}
 {detail&&<>
 <label>{t('Daily activity','Actividad diaria')} <select value={metric} onChange={e=>setMetric(e.target.value)}>
   <option value="visits">{t('Visits','Visitas')}</option><option value="chats">{t('Chats','Chats')}</option><option value="confirmed">{t('Confirmed bookings and orders','Reservas y órdenes confirmadas')}</option>
 </select></label>
 {data.daily && <RevenueChart lang={lang} countLabel={metric==='visits'?t('Visits','Visitas'):metric==='chats'?t('Chats','Chats'):t('Confirmed','Confirmadas')} days={data.days.filter(day=>day>=new Date(data.since-14400000).toISOString().slice(0,10)).map(day=>{
   const values=data.daily[day]
   return {key:day,label:day.slice(8),dateLabel:date(day),amount:metric==='visits'?values.visits:metric==='chats'?values.chats:values.bookings+values.orders,upcoming:day>new Date(Date.now()-14400000).toISOString().slice(0,10)}
 })}/>}
 <h3>{t('Audience today','Audiencia actual')}</h3>
 {stats([[t('Followers','Seguidores'),data.followers],[t('Business saves','Negocio guardado'),data.favorites]])}
 <h3>{t('Follower changes this week','Cambios de seguidores en la semana')}</h3>
 {stats([[t('Gained','Ganados'),c.gained],[t('Lost','Perdidos'),c.lost],[t('Net change','Cambio neto'),c.gained-c.lost]])}
 {new Date(data.since-14400000).toISOString().slice(0,10)<data.days[0]&&<p>{t('Previous week · net change','Semana anterior · cambio neto')} {data.prior.gained-data.prior.lost}</p>}
 <h3>{t('Visit sources','Origen de las visitas')}</h3>
 {stats([[t('Search','Búsqueda'),data.sources.search],[t('Business feed','Feed de negocios'),data.sources.feed],[t('Promotions','Promociones'),data.sources.promotion],[t('Account','Cuenta'),data.sources.profile]])}
 <h3>{t('Contact actions','Acciones de contacto')}</h3>
 {stats([[t('Call taps','Toques en Llamar'),c.calls],['WhatsApp',c.whatsapp],[t('Direction requests','Solicitudes de ruta'),c.directions]])}
 <h3>{t('Promotions','Promociones')}</h3>
 {data.promotions.length?data.promotions.map(p=><section key={p.id}><h4>{p.label}</h4>{stats([[t('Visits','Visitas'),p.visits],[t('Chats','Chats'),p.chats],[t('Booking starts','Reservas iniciadas'),p.starts],[t('Bookings','Reservas'),p.bookings],[t('Orders','Órdenes'),p.orders],[t('Current likes','Me gusta actuales'),p.likes],[t('Current saves','Guardados actuales'),p.saved]])}</section>):<p>{t('No promotion activity recorded.','Sin actividad registrada en promociones.')}</p>}
 <h3>{t('Locations','Sucursales')}</h3>
 {data.locations.length?data.locations.map(l=><section key={l.id}><h4>{l.label}</h4>{stats([[t('Directions','Rutas'),l.directions],[t('Bookings','Reservas'),l.bookings],[t('Orders','Órdenes'),l.orders]])}</section>):<p>{t('No activity linked to a location.','Sin actividad vinculada a una sucursal.')}</p>}
 </>}
 </>}
 </>}
 {detail&&<div><button onClick={()=>navigate('messages')}>{t('Messages','Mensajes')}</button> <button onClick={()=>navigate('reviews')}>{t('Reviews','Reseñas')}</button></div>}
 </>
 return detail?<PortalPanel className="ca-panel wf-audience"><header><h2>{t('Marketplace audience','Audiencia del Marketplace')}</h2></header>{content}</PortalPanel>:<div className="wf-audience">{content}</div>
}
