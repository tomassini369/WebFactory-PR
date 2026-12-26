import {useEffect,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,Info,Megaphone,Play,Plus,SlidersHorizontal,X,RefreshCw} from 'lucide-react'
import {PostGallery,type PostMedia} from './PromotionPost'
import PromotionComposer from './PromotionComposer'
import type {Campaign,LinkedPromotion} from './MarketplaceAdvertising'
import {draftsFor,type AdDraft} from './ad-drafts'
import './ad-center.css'

type Props={
 account:string;es:boolean;rows:Campaign[];offer:{version:string;terms:string;amount:number;days:number}|null
 external:boolean;siteId:string;slug:string;linked:LinkedPromotion|null;linkedUnavailable:boolean
 action:(payload:Record<string,unknown>,onStored?:()=>Promise<void>)=>Promise<boolean>;busy:boolean;loaded:boolean;error:string;message:string;load:()=>Promise<void>
}
function Performance({rows,es,available}:{rows:(Campaign|LinkedPromotion)[];es:boolean;available:boolean}){
 const [previous,setPrevious]=useState(false)
 const labels=es?{views:'Vistas',clicks:'Clics',likes:'Me gusta',saves:'Guardados',shares:'Compartidos'}:{views:'Views',clicks:'Clicks',likes:'Likes',saves:'Saves',shares:'Shares'}
 const metrics=Object.keys(labels) as (keyof typeof labels)[]
 const [metric,setMetric]=useState<keyof typeof labels>('views')
 const today=new Date(Date.now()-4*3600000)
 const start=today.getTime()-(today.getUTCDay()+(previous?7:0))*86400000
 const days=(es?['Dom','Lun','Mar','Mié','Jue','Vie','Sáb']:['Sun','Mon','Tue','Wed','Thu','Fri','Sat']).map((label,i)=>{
  const date=new Date(start+i*86400000).toISOString().slice(0,10)
  const count={label,date,views:0,clicks:0,likes:0,saves:0,shares:0}
  for(const row of rows){
   const day=row.days?.[date]
   if(day)for(const key of metrics)count[key]+=day[key]||0
  }
  return count
 })
 const max=Math.max(1,...days.map(day=>day[metric]))
 const points=days.map((day,i)=>[(i+.5)*300/7,66-day[metric]*56/max])
 const line=points.map(p=>p.join(',')).join(' ')
 return <section className="mc-campaign-performance">
  <div className="mc-campaign-line"><h2>{es?'Rendimiento':'Performance'}</h2>
   <select aria-label={es?'Período':'Period'} value={previous?'prev':'now'} onChange={e=>setPrevious(e.target.value==='prev')}>
    <option value="now">{es?'Esta semana':'This week'}</option><option value="prev">{es?'Semana anterior':'Last week'}</option>
   </select>
  </div>
  <div className="mc-campaign-metrics" role="group" aria-label={es?'Métrica de la gráfica':'Chart metric'}>{metrics.map(key=><button key={key} aria-pressed={key===metric} onClick={()=>setMetric(key)}>
   <strong>{available?days.reduce((sum,d)=>sum+d[key],0).toLocaleString(es?'es-PR':'en-US'):'—'}</strong>
   {labels[key]}
  </button>)}</div>
  <svg viewBox="0 0 300 72" aria-hidden="true">
   <defs><linearGradient id="mc-campaign-fill" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".35"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
   {available&&<><polygon points={'21.43,69 '+line+' 278.57,69'} fill="url(#mc-campaign-fill)"/>
   <polyline points={line} stroke="currentColor" strokeWidth="2" fill="none"/>
   {points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="2.7" fill="var(--mc-paper)" stroke="currentColor" strokeWidth="1.6"><title>{days[i].date} · {days[i][metric]}</title></circle>)}</>}
   {!available&&<path d="M21 66H279" stroke="currentColor" strokeDasharray="3 4"/>}
  </svg>
  <div className="mc-campaign-days">{days.map(day=><span key={day.date}>{day.label}<span className="mk-sr-only"> {day.date} · {available?day[metric]:'—'}</span></span>)}</div>
 </section>
}
function Thumbnail({draft,row}:{draft?:AdDraft;row?:Campaign|LinkedPromotion}){
 const file=draft?.files[0]?.file
 const [url,setUrl]=useState('')
 useEffect(()=>{
  if(!file)return
  const source=URL.createObjectURL(file)
  setUrl(source)
  return ()=>URL.revokeObjectURL(source)
 },[file])
 const src=url||row?.media?.[0]?.url
 const type=file?.type||row?.media?.[0]?.type
 return <span className="mc-campaign-thumb">{!src?<Megaphone/>:type?.startsWith('video')?<><video muted playsInline preload="metadata" src={src+'#t=0.1'}/><Play aria-hidden="true" size={18}/></>:<img alt="" src={src}/>}</span>
}
export default function AdCenter({account,es,rows,offer,external,siteId,slug,linked,linkedUnavailable,action,busy,loaded,error,message,load}:Props){
 const tr=(sp:string,en:string)=>es?sp:en
 const [drafts,setDrafts]=useState<AdDraft[]>([])
 const [filter,setFilter]=useState('all')
 const [filters,setFilters]=useState(false)
 const [publishing,setPublishing]=useState(false)
 const [editor,setEditor]=useState<AdDraft|null>()
 const [issue,setIssue]=useState('')
 const [saving,setSaving]=useState(false)
 const dialog=useRef<HTMLDialogElement>(null)
 const storageError=tr('No se pudo acceder a los borradores en este dispositivo. Comprueba el almacenamiento.','Cannot access drafts on this device. Check storage.')
 useEffect(()=>{
  let active=true
  draftsFor(account).then(list=>{if(active)setDrafts(list)}).catch(()=>{if(active)setIssue(storageError)})
  return ()=>{active=false}
 },[account,storageError])
 async function save(change:AdDraft|string){
  setSaving(true);setIssue('')
  try{setDrafts(await draftsFor(account,change));dialog.current?.close();setFilter('all')}
  catch{setIssue(storageError)}
  finally{setSaving(false)}
 }
 function edit(draft:AdDraft|null,publish=false){
  setPublishing(publish)
  setEditor(draft)
  dialog.current?.showModal()
 }
 type Entry=Campaign|LinkedPromotion|AdDraft
 const [preview,setPreview]=useState<Entry>()
 const [media,setMedia]=useState<PostMedia[]>([])
 const viewer=useRef<HTMLDialogElement>(null)
 const [now,setNow]=useState(Date.now)
 useEffect(()=>{
  const timer=setInterval(()=>setNow(Date.now()),15000)
  return ()=>clearInterval(timer)
 },[])
 useEffect(()=>{
  if(!preview)return
  const local='files' in preview?preview.files.map(f=>({type:f.file.type,url:URL.createObjectURL(f.file),coverTime:f.coverTime})):[]
  setMedia('files' in preview?local:preview.media||[])
  viewer.current?.showModal()
  return ()=>local.forEach(f=>URL.revokeObjectURL(f.url))
 },[preview])
 function state(entry:Entry){
  if('files' in entry)return 'draft'
  if(!('status' in entry))return entry.endsAt<=now?'expired':'published'
  if(entry.status==='archived')return 'archived'
  if(entry.status==='paused')return 'paused'
  if(entry.status==='paid'&&Number(entry.paidAt)>0&&Number(entry.paidAt)<=now&&Number(entry.endsAt)>now)return 'published'
  return entry.paidAt||['paid','paused','payment_reversed'].includes(entry.status)?'expired':'draft'
 }
 const states={paused:tr('Pausada','Paused'),draft:tr('Borrador','Draft'),published:tr('Publicado','Published'),expired:tr('Expirado','Expired'),archived:tr('Archivado','Archived')}
 const entries:Entry[]=[...drafts,...(linked?[linked]:[]),...rows]
 const visible=entries.filter(entry=>filter==='all'||filter===state(entry))
 async function start(entry:Entry,publish=false){
  if('files' in entry){edit(entry,publish);return}
  setSaving(true);setIssue('')
  try{
   const files=await Promise.all((entry.media||[]).map(async (m,slot)=>{
    const url=new URL(m.url,location.origin)
    if(url.origin!==location.origin)throw Error()
    const response=await fetch(url,{redirect:'error'})
    if(!response.ok)throw Error()
    const blob=await response.blob()
    if(!blob.size||!/^image\/|^video\//.test(blob.type))throw Error()
    return {file:new File([blob],slot+'.'+blob.type.split('/')[1],{type:blob.type}),slot,coverTime:m.coverTime}
   }))
   const target=entry.destination||''
   edit({id:crypto.randomUUID(),brand:entry.brand||'',title:entry.title,body:entry.body,files,
    municipality:('municipalities' in entry?entry.municipalities[0]:entry.municipality)||'',category:entry.category||'',
    publicLocation:'publicLocation' in entry?entry.publicLocation:undefined,destination:target.startsWith('https://')?target:'',promotion:'promotion' in entry?entry.promotion:'',
    item:target.startsWith('/sites/')?new URL(target,location.origin).searchParams.get('item')||'':''},publish)
  }catch{setIssue(tr('No se pudo abrir el archivo. Vuelve a intentarlo.','Could not open this media. Please try again.'))}
  finally{setSaving(false)}
 }
 function controls(entry:Entry){
  if('status' in entry&&entry.status==='archived')return null
  const resume='status' in entry&&['checkout_pending','draft'].includes(entry.status)
  const open=(publish=false)=>{viewer.current?.close();void start(entry,publish)}
  return <div className="mc-actions">
   {'status' in entry&&entry.status==='paid'&&state(entry)==='published'&&<button type="button" disabled={busy||saving} onClick={async()=>{
    if(!window.confirm(tr('¿Pausar esta campaña? Dejará de mostrarse. La pausa no emite un reembolso ni extiende la vigencia.','Pause this campaign? It will stop showing. Pausing does not issue a refund or extend the campaign.')))return
    viewer.current?.close()
    await action({action:'pause',id:entry.id,revision:entry.revision})
   }}>{tr('Pausar campaña','Pause campaign')}</button>}
   <button disabled={busy||saving} onClick={()=>open()}>{tr('Editar','Edit')}</button>
   <button disabled={busy||saving} onClick={()=>{
    if(resume){viewer.current?.close();void action({action:'checkout',id:entry.id,revision:entry.revision})}
    else open(true)
   }}>{['expired','paused'].includes(state(entry))?tr('Volver a publicar','Republish'):resume?tr('Continuar al pago','Continue to payment'):tr('Publicar','Publish')}</button>
  </div>
 }
 const disabled=tr('Pagos deshabilitados. Puedes crear y guardar borradores.','Payments disabled. You can still create and save drafts.')
 const create=tr('Crear anuncio','Create ad')
 return <div className="mc-campaign-center">
  <div className="mc-campaign-line mc-campaign-heading">{external&&<a href="#mi-perfil" aria-label={tr('Volver al perfil','Back to profile')}><ChevronLeft/></a>}<h1>{tr('Publicidad','Advertising')}</h1><Megaphone/></div>
  <button className="mc-campaign-create" onClick={()=>edit(null)}><Plus/>{create}</button>
  <p className="mc-campaign-notice"><Info size={18}/>{!loaded?error?tr('Puedes guardar un borrador.','You can save a draft.'):tr('Cargando campañas…','Loading campaigns…'):offer?tr('Se publica al confirmar el pago de prueba.','Published once test payment is confirmed.'):disabled}</p>
  <Performance rows={linked?[linked,...rows]:rows} es={es} available={loaded&&((!linked&&!linkedUnavailable)||!!linked?.days||rows.length>0)}/>
  {loaded&&linkedUnavailable&&<p className="mc-campaign-notice" role="status">{tr('El anuncio piloto no está disponible por el momento.','The pilot ad is temporarily unavailable.')}</p>}
  {loaded&&linked&&!linked.days&&<p className="mc-campaign-notice">{tr('Las estadísticas del anuncio piloto no están disponibles.','Statistics for the pilot ad are unavailable.')}</p>}

  <div className="mc-campaign-line"><h2>{tr('Mis campañas','My campaigns')}</h2>
   <button aria-expanded={filters} aria-label={tr('Filtrar campañas','Filter campaigns')} onClick={()=>setFilters(!filters)}><SlidersHorizontal/></button>
  </div>
  {filters&&<select value={filter} aria-label={tr('Estado','Status')} onChange={e=>setFilter(e.target.value)}>
   <option value="all">{tr('Todas','All')}</option>
   {Object.entries(states).filter(([key])=>key!=='archived'||rows.some(row=>row.status==='archived')).map(([key,label])=><option key={key} value={key}>{label}</option>)}
  </select>}
  {visible.map(entry=><article key={entry.id} className="mc-campaign-row">
   <button type="button" className="mc-campaign-item" onClick={()=>setPreview(entry)}>
    {'files' in entry?<Thumbnail draft={entry}/>:<Thumbnail row={entry}/>}
    <span><strong>{entry.title||entry.brand||tr('Sin título','Untitled')}</strong>
     <small>{states[state(entry)]}{'municipalities' in entry?' · '+entry.municipalities.join(' · '):'days' in entry&&entry.days?' · '+Object.values(entry.days).reduce((n,d)=>n+d.views,0).toLocaleString()+tr(' vistas',' views'):''}</small>
    </span><ChevronRight/>
   </button>
   {controls(entry)}
  </article>)}
  {loaded&&!visible.length&&!linkedUnavailable&&<p className="mc-campaign-empty">{filter==='all'?tr('Aún no tienes campañas.','No campaigns yet.'):tr('No hay coincidencias.','No matching campaigns.')}</p>}
  <dialog className="mc-full" ref={viewer} aria-label={tr('Vista previa','Preview')} onClose={()=>{setPreview(undefined);setMedia([])}}>
   <button className="mc-campaign-close" aria-label={tr('Cerrar','Close')} onClick={()=>viewer.current?.close()}><X size={18}/></button>
   {preview&&<div className="mc-full-content">
    <h2>{preview.brand||preview.title}</h2>
    <PostGallery files={media} es={es}/>
    {preview.brand&&<h3>{preview.title}</h3>}
    <p>{preview.body}</p>
    {preview.destination&&/^https:\/\//i.test(preview.destination)&&<a target="_blank" rel="noopener noreferrer" href={preview.destination}>{tr('Visitar sitio','Visit website')}</a>}
    {controls(preview)}
   </div>}
  </dialog>
  {message&&<p role="status">{message}</p>}
  {(issue||error)&&<p role="alert">{issue||error}</p>}
  <button className="mc-campaign-refresh" disabled={busy} onClick={()=>void load()}><RefreshCw size={16}/>{tr('Actualizar campañas','Refresh campaigns')}</button>
  <dialog ref={dialog} aria-label={create} onCancel={e=>{if(busy||saving)e.preventDefault()}} onClose={()=>setEditor(undefined)}>
   <button className="mc-campaign-close" disabled={busy||saving} aria-label={tr('Cerrar','Close')} onClick={()=>dialog.current?.close()}><X size={18}/></button>
   {publishing&&<p role="status">{offer?tr('Confirma los datos y el precio para pagar y publicar.','Confirm the details and price to pay and publish.'):disabled}</p>}
   {editor!==undefined&&<PromotionComposer external={external} es={es} siteId={siteId} slug={slug} draft={editor||undefined} saveDraft={save} busy={busy||saving}
    terms={offer?.terms||''} price={offer?'$'+(offer.amount/100).toFixed(2)+' · '+offer.days+tr(' días',' days'):''}
    onSubmit={async data=>{
     if(!offer||!await action({...data,slug,offerVersion:offer.version},async()=>{
      if(editor&&drafts.some(d=>d.id===editor.id))await save(editor.id)
     }))return false
     dialog.current?.close()
     return true
    }}/>}
   {!publishing&&!offer&&<p>{disabled}</p>}
   {editor&&drafts.some(d=>d.id===editor.id)&&<button disabled={busy||saving} onClick={()=>{if(confirm(tr('¿Eliminar borrador?','Delete draft?')))void save(editor.id)}}>{tr('Eliminar borrador','Delete draft')}</button>}
   {(issue||error)&&<p role="alert">{issue||error}</p>}
  </dialog>
 </div>
}
