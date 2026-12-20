import {businessShareUrl,shareMarketplaceLink} from './marketplace-share'
import {useEffect,useRef,useState} from 'react'
import {usePortalSession} from './portal-session'
import {marketplaceRequest} from './marketplace-api'
import './content-claims-console.css'
import {CalendarDays,ChevronDown,Info,LogIn,RefreshCw,Search,Star} from 'lucide-react'
type Review={helpfulCount?:number;kind?:string;reply?:string;id:string;alias:string;rating:number;text:string;updatedAt:number;revision:number;status?:string;reason?:string}
export default function MarketplaceReviews({slug,lang}:{slug:string;lang:'es'|'en'}){
 const es=lang==='es',user=usePortalSession(),[rows,setRows]=useState<Review[]>([]),[mine,setMine]=useState<Review|null>(null),[total,setTotal]=useState(0),[average,setAverage]=useState<number|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[loaded,setLoaded]=useState(false),[reload,setReload]=useState(0),[offset,setOffset]=useState(0),[nextOffset,setNextOffset]=useState<number|null>(null)
 const [sharedId]=useState(()=>new URLSearchParams(location.search).get('review')||'')
 const initialScroll=useRef(location.hash==='#resenas')
 const [pending,setPending]=useState(true)
 const [distribution,setDistribution]=useState<number[]>([]),[query,setQuery]=useState(''),[filter,setFilter]=useState(0)
 useEffect(()=>{
  if(!initialScroll.current||(!loaded&&!error))return
  const frame=requestAnimationFrame(()=>{
   initialScroll.current=false
   document.getElementById('resenas')?.scrollIntoView({behavior:'instant',block:'start'})
  })
  return()=>cancelAnimationFrame(frame)
 },[loaded,error])
 const stars=(value:number)=><span className="wf-review-stars" aria-label={`${value}/5`}>{[1,2,3,4,5].map(n=><Star key={n} size={18} fill={n<=Math.round(value)?'currentColor':'none'}/>)}</span>
 useEffect(()=>{setOffset(0);setQuery('');setFilter(0)},[slug])
 useEffect(()=>{
  const controller=new AbortController()
  const {signal}=controller
  setError('');setPending(true)
  const timer=window.setTimeout(async()=>{
   try{
    const all=await marketplaceRequest('reviews?slug='+encodeURIComponent(slug)+'&offset='+offset+'&q='+encodeURIComponent(query)+'&rating='+filter+(sharedId?'&review='+encodeURIComponent(sharedId):''),undefined,signal)
    if(signal.aborted)return
    setRows(all.reviews);setDistribution(Array.isArray(all.distribution)?all.distribution:[])
    setAverage(all.average);setTotal(all.total);setNextOffset(all.nextOffset);setLoaded(true)
   }catch{
    if(!signal.aborted){setRows([]);setNextOffset(null);setError(es?'No se pudieron cargar las reseñas. Confirma tu cuenta o intenta de nuevo.':'Reviews could not load. Confirm your account or retry.')}
   }finally{if(!signal.aborted)setPending(false)}
  },query?220:0)
  return()=>{window.clearTimeout(timer);controller.abort()}
 },[slug,user?.id,reload,offset,query,filter,es,sharedId])
 useEffect(()=>{
  setMine(null)
  if(!user)return
  const controller=new AbortController()
  void marketplaceRequest('reviews?scope=mine&slug='+encodeURIComponent(slug),undefined,controller.signal)
   .then(result=>{if(!controller.signal.aborted)setMine(result.review)})
   .catch(()=>{})
  return()=>controller.abort()
 },[slug,user?.id,reload])
 async function act(payload:Record<string,unknown>){if(busy)return;setBusy(true);setError('');setMessage('');try{await marketplaceRequest('reviews',{slug,...payload});setMessage(es?'Acción registrada.':'Action recorded.');setReload(n=>n+1)}catch{setError(es?'No se pudo guardar. Comprueba elegibilidad, datos y recarga si cambió la reseña.':'Unable to save. Check eligibility, details and reload if the review changed.')}finally{setBusy(false)}}
 const refresh=es?'Actualizar reseñas':'Refresh reviews'
 return <section id="resenas" className="mk-profile-body content-claims-console wf-reviews">
  <div className="wf-review-heading">
   <h2>{es?'Reseñas':'Reviews'}</h2>
   <button type="button" disabled={busy||pending} aria-label={refresh} title={refresh} onClick={()=>setReload(n=>n+1)}>
    <RefreshCw aria-hidden="true" size={19}/>
   </button>
  </div>
  {pending&&<p className="mk-sr-only" role="status">{es?'Cargando reseñas…':'Loading reviews…'}</p>}
  {loaded&&<>
   <div className="wf-review-summary">
    <div className="wf-review-score">
     <strong>{average===null?'—':average.toFixed(1)}</strong>
     {stars(average||0)}
     <span>{total} {es?(total===1?'reseña':'reseñas'):(total===1?'review':'reviews')}</span>
    </div>
    <div>
     {distribution.length===5&&[5,4,3,2,1].map(n=>{
      const pct=total?Math.round(distribution[n-1]/total*100):0
      return <div className="wf-review-bar" key={n}>
       <span>{n} ★</span>
       <div role="meter" aria-label={n+(es?' estrellas':' stars')} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <i style={{transform:'scaleX('+pct/100+')'}}/>
       </div>
       <span>{pct}%</span>
      </div>
     })}
    </div>
   </div>
   <div className="wf-review-filters">
    <label><Search size={17} aria-hidden="true"/>
     <input type="search" aria-label={es?'Buscar reseñas':'Search reviews'} placeholder={es?'Buscar reseñas':'Search reviews'} value={query} onChange={e=>{setOffset(0);setQuery(e.target.value)}}/>
    </label>
    <label>
     <select aria-label={es?'Filtrar puntuación':'Filter rating'} value={filter} onChange={e=>{setOffset(0);setFilter(Number(e.target.value))}}>
      <option value={0}>{es?'Todas':'All stars'}</option>
      {[5,4,3,2,1].map(n=><option key={n} value={n}>{n} ★</option>)}
     </select><ChevronDown size={17} aria-hidden="true"/>
    </label>
   </div>
  </>}
  {error&&<p role="alert">{error}</p>}
  {message&&<p role="status">{message}</p>}
  {loaded&&!pending&&!error&&!rows.length&&(query||filter>0)&&<p role="status">{es?'No hay reseñas con estos filtros.':'No reviews match these filters.'}</p>}
  {loaded&&sharedId&&!pending&&!error&&!query&&!filter&&!offset&&!rows.some(r=>r.id===sharedId)&&<p role="status">{es?'La reseña compartida no está disponible.':'The shared review is unavailable.'}</p>}
  <div className="wf-review-results" aria-busy={pending}>
 {rows.map(row=><article className="wf-review-card" data-shared={row.id===sharedId||undefined} key={row.id}><h3>{row.alias}</h3>{stars(row.rating)}<p>{row.text}</p>{row.kind&&<small>{row.kind==='booking'?(es?'Servicio verificado':'Verified service'):(es?'Compra verificada':'Verified purchase')}</small>}{row.reply&&<blockquote><strong>{es?'Respuesta del negocio':'Business reply'}</strong><p>{row.reply}</p></blockquote>}<small>{new Date(row.updatedAt).toLocaleDateString(es?'es-PR':'en-US')}</small><div className="wf-review-actions"><button type="button" disabled={busy||!user} onClick={()=>void act({action:'helpful',id:row.id})}>{es?'Útil':'Helpful'} ({row.helpfulCount||0})</button><button type="button" onClick={()=>void shareMarketplaceLink(businessShareUrl(slug,row.id),row.alias,es,setMessage)}>{es?'Compartir':'Share'}</button></div>{user&&<details><summary>{es?'Reportar un problema':'Report a problem'}</summary><form onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget);void act({action:'report',id:row.id,revision:row.revision,reason:data.get('reason')})}}><label>{es?'Motivo':'Reason'}<select name="reason" required>{[['privacy','Datos personales','Personal information'],['spam','Spam','Spam'],['conflict','Conflicto de interés','Conflict of interest'],['threat','Amenazas','Threats'],['irrelevant','Contenido ajeno','Unrelated content'],['experience_unsubstantiated','Posible experiencia falsa','Possible false experience']].map(([id,a,b])=><option key={id} value={id}>{es?a:b}</option>)}</select></label><button disabled={busy}>{es?'Enviar reporte':'Submit report'}</button></form></details>}</article>)}
   {offset>0&&<button disabled={busy||pending} onClick={()=>setOffset(Math.max(0,offset-20))}>{es?'Página anterior':'Previous page'}</button>}{nextOffset!==null&&<button disabled={busy||pending} onClick={()=>setOffset(nextOffset)}>{es?'Página siguiente':'Next page'}</button>}
  </div>
  <div className="wf-review-visits">
   <a href="/cuenta#resenas"><CalendarDays size={19} aria-hidden="true"/>{es?'Mis visitas y reseñas':'My visits and reviews'}</a>
   {user&&loaded&&mine&&mine.status!=='withdrawn'&&<button disabled={busy} onClick={()=>void act({action:'withdraw',revision:mine.revision})}>{es?'Retirar mi reseña anterior':'Withdraw my previous review'}</button>}
   {!user&&<a className="wf-review-login" href={'/cuenta?negocio='+slug}><LogIn size={19} aria-hidden="true"/>{es?'Inicia sesión para participar':'Sign in to participate'}</a>}
  </div>
  <details className="wf-review-info">
   <summary><Info size={18} aria-hidden="true"/>{es?'Cómo funcionan las reseñas':'How reviews work'}<ChevronDown size={18} aria-hidden="true"/></summary>
   <p>{es?'Las reseñas verificadas corresponden a compras o servicios completados. No se admiten reseñas pagadas ni de empleados o dueños del negocio.':'Verified reviews correspond to completed purchases or services. Paid reviews and business employee/owner reviews are not allowed.'}</p>
   <p>{es?'Las opiniones positivas y negativas se publican sin aprobación previa. Reportar no oculta una reseña automáticamente.':'Positive and negative opinions are published without prior approval. Reporting does not automatically hide a review.'}</p>
  </details>
 </section>
}
