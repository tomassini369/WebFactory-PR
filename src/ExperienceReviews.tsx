import {CollectionEmpty} from './ConsumerControls'
import {ArrowLeft,Clock,CheckCircle,MessageSquareText} from 'lucide-react'
import {useEffect,useState} from 'react'
import {startVisiblePolling} from './visible-polling'
import {marketplaceRequest} from './marketplace-api'
import './experience-reviews.css'

type Review={id:string;alias:string;text:string;rating:number;revision:number;reply:string;resolved:boolean;kind?:string;status?:string}
type Visit={id:string;name:string;item:string;photo?:string;kind:string;date:string;review:Review|null}
type Message={id?:string;sender:string;text:string;sent:number}
type Props={es:boolean;siteId?:string;alias?:string}

export default function ExperienceReviews({es,siteId,alias=''}:Props){
 const t=(a:string,b:string)=>es?a:b
 const [tab,setTab]=useState(0),[visits,setVisits]=useState<Visit[]>([]),[reviews,setReviews]=useState<Review[]>([])
 const [selected,select]=useState(new URLSearchParams(location.search).get('experiencia')||''),[version,refresh]=useState(0)
 const [loading,setLoading]=useState(true),[failed,setFailed]=useState(false)
 const scope=siteId?'owner':'experiences',url='reviews?scope='+scope+(siteId?'&siteId='+encodeURIComponent(siteId):'')
 useEffect(()=>{const controller=new AbortController();setLoading(true);setFailed(false)
 marketplaceRequest(url,undefined,controller.signal).then(data=>{if(controller.signal.aborted)return;setVisits(data.experiences||[]);setReviews(data.reviews||[])}).catch(()=>{if(!controller.signal.aborted)setFailed(true)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
 return ()=>controller.abort()},[url,version])
 const low=reviews.filter(r=>r.rating<=2&&!r.resolved)
 const labels=siteId?[t('Resumen','Overview'),t('Requieren atención','Need attention'),t('Conversaciones','Conversations')]:[t('Pendientes','Pending'),t('Publicadas','Published')]
 const visit=visits.find(v=>v.id===selected),review=siteId?reviews.find(r=>r.id===selected):visit?.review
 const verified=(kind:string)=>kind==='booking'?t('Servicio verificado','Verified service'):t('Compra verificada','Verified purchase')
 return <section className="wf-reviews"><h2>{!siteId&&<a href="#mi-perfil" aria-label={t('Volver al perfil','Back to profile')}><ArrowLeft/></a>}{siteId?t('Reseñas del negocio','Business reviews'):t('Mis reseñas','My reviews')}</h2>
 {siteId&&!loading&&!failed&&<div className="wr-stats"><div><strong>☆ {reviews.length?(reviews.reduce((sum,r)=>sum+r.rating,0)/reviews.length).toFixed(1):'—'} / 5</strong>{reviews.length} {t('reseñas','reviews')}</div><div><strong>{low.length}</strong>{labels[1]}</div></div>}
 <nav className={siteId?undefined:"cc-tabs"}>{labels.map((label,i)=><button key={label} aria-pressed={i===tab} onClick={()=>{setTab(i);select('')}}>{!siteId&&(i?<CheckCircle size={17}/>:<Clock size={17}/>)}{label}</button>)}</nav>
 {failed?<button onClick={()=>refresh(v=>v+1)}>{t('Error al cargar. Reintentar','Could not load. Retry')}</button>:loading?<p role="status">{t('Cargando…','Loading…')}</p>:<>
 {siteId?(tab===1?low:tab===2?reviews.filter(r=>r.kind):reviews).map(r=><article key={r.id}><strong>{r.alias} · {r.rating}/5</strong><p>{r.text}</p>{r.reply&&<blockquote>{r.reply}</blockquote>}{r.kind&&<button onClick={()=>select(r.id)}>{t('Abrir reseña','Open review')}</button>}</article>):
 visits.filter(v=>tab===0?!v.review:v.review?.status==='published').map(v=><article className="wr-visit" key={v.id}>{v.photo&&<img src={v.photo} alt="" loading="lazy"/>}<div><small>{verified(v.kind)}</small><h3>{v.name}</h3><p>{v.item} · {new Date(v.date).toLocaleDateString(es?'es-PR':'en-US')}</p><button onClick={()=>select(v.id)}>{v.review?t('Ver reseña','View review'):t('Reseñar mi visita','Review my visit')}</button></div></article>)}
 {(siteId?(tab===1?low:tab===2?reviews.filter(r=>r.kind):reviews).length===0:!visits.some(v=>tab===0?!v.review:v.review?.status==='published'))&&(siteId?<p>{t('No hay reseñas en esta sección.','No reviews in this section.')}</p>:
 <CollectionEmpty es={es} icon={MessageSquareText} title={tab?t('Sin reseñas publicadas','No published reviews'):t('Sin reseñas pendientes','No pending reviews')}>
 {tab?t('Tus reseñas publicadas aparecerán aquí.','Your published reviews will appear here.'):t('Aquí verás las visitas y compras que puedes reseñar.','Visits and purchases you can review will appear here.')}
 </CollectionEmpty>)}
 {(visit||review?.kind)&&<ReviewDetail key={selected} {...{es,siteId,alias,visit,review,url}} id={selected} onSaved={()=>{if(!siteId)setTab(1);refresh(v=>v+1)}}/>}</>}
 </section>
}

function ReviewDetail({es,siteId,alias,visit,review,url,id,onSaved}:Props&{visit?:Visit;review?:Review|null;url:string;id:string;onSaved:()=>void}){
 const t=(a:string,b:string)=>es?a:b
 const [rating,setRating]=useState(0),[expiresAt,setExpiresAt]=useState<number|null>(null)
 const [messages,setMessages]=useState<Message[]>([]),[channel,setChannel]=useState<'reply'|'message'>('message'),[busy,setBusy]=useState(false),[error,setError]=useState(false),[epoch,setEpoch]=useState(0)
 const published=review?.status==='published'||(siteId&&review)
 useEffect(()=>{if(!published||channel!=='message')return
 const polling=startVisiblePolling(async signal=>{
  try{const data=await marketplaceRequest(url+'&id='+encodeURIComponent(id),undefined,signal)
   if(!signal.aborted){setMessages(data.messages||[]);setExpiresAt(data.expiresAt??null)}
  }catch{if(!signal.aborted)setError(true)}
 },30000,{timeoutMs:10000})
 return polling.stop},[url,id,epoch,channel,!!published])
 useEffect(()=>{document.getElementById('wr-detail')?.focus()},[id])
 return <article id="wr-detail" tabIndex={-1}><h3>{visit?.name||review?.alias}</h3>{review&&<><strong>{review.rating}/5</strong><p>{review.text}</p>{review.reply&&<blockquote>{review.reply}</blockquote>}</>}
 {published&&<><nav>{siteId&&<button aria-pressed={channel==='reply'} onClick={()=>setChannel('reply')}>{t('Respuesta pública','Public reply')}</button>}<button aria-pressed={channel==='message'} onClick={()=>setChannel('message')}>{t('Mensajes privados','Private messages')}</button></nav>{channel==='message'&&<><p>{t('El historial vence tras 7 días de inactividad, salvo conservación requerida.','History expires after 7 days of inactivity unless retention is required.')}</p>{expiresAt!==null&&expiresAt-Date.now()<=86400000&&<p role="status">{t('Esta conversación vence en las próximas 24 horas.','This conversation expires within the next 24 hours.')}</p>}<div role="log">{messages.map(m=><p key={m.sender+':'+(m.id??m.sent)}><b>{m.sender==='business'?t('Negocio','Business'):t('Consumidor','Consumer')}</b> · {m.text}</p>)}</div>{siteId&&<small style={{overflowWrap:'anywhere'}}>{t('Referencia','Reference')}: {siteId} / {id}</small>}</>}</>}
 {(!review||published)&&<form key={channel} onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,data=new FormData(form);setBusy(true);setError(false)
 try{const action=review?channel:'publish';await marketplaceRequest('reviews',{scope:siteId?'owner':'experiences',siteId,id,action,revision:review?.revision||0,text:data.get('text'),alias:data.get('alias'),rating:Number(data.get('rating')),independent:data.has('independent'),messageId:crypto.randomUUID()});if(action==='message'){form.reset();setEpoch(v=>v+1)}else onSaved()}catch{setError(true)}finally{setBusy(false)}}}>
 {!review&&<><p>{t('Tu nombre público y tu reseña serán visibles. No incluyas datos personales.','Your public name and review will be visible. Do not include personal information.')}</p><label>{t('Nombre público','Public name')}<input name="alias" defaultValue={alias} minLength={2} maxLength={40} required/></label><fieldset className="wr-stars"><legend>{t('Puntuación','Rating')}</legend>{[1,2,3,4,5].map(n=><label key={n}><input type="radio" name="rating" value={n} checked={rating===n} required onChange={()=>setRating(n)} aria-label={n+' / 5'}/><span aria-hidden="true">{n<=rating?'★':'☆'}</span></label>)}</fieldset></>}
 <label>{review?(channel==='message'?t('Mensaje privado','Private message'):t('Respuesta pública','Public reply')):t('Tu experiencia','Your experience')}<textarea name="text" minLength={review?1:20} maxLength={2000} required/></label>
 {!review&&<label><input name="independent" type="checkbox" required/> {t('No trabajo para este negocio ni recibí incentivos.','I do not work for this business or receive incentives.')}</label>}
 <button disabled={busy}>{review?(channel==='message'?t('Enviar mensaje privado','Send private message'):t('Publicar respuesta','Publish reply')):t('Publicar reseña','Publish review')}</button></form>}
 {siteId&&review&&review.rating<=2&&!review.resolved&&<button disabled={busy} onClick={async()=>{setBusy(true);try{await marketplaceRequest('reviews',{scope:'owner',siteId,id,revision:review.revision,action:'resolve'});onSaved()}catch{setError(true)}finally{setBusy(false)}}}>{t('Marcar como atendida','Mark as addressed')}</button>}
 {error&&<p role="alert">{t('No se pudo completar la solicitud. Recarga para reintentar.','Request failed. Reload to retry.')}</p>}</article>
}
