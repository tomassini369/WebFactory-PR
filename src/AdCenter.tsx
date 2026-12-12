import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ChevronLeft,ChevronRight,Info,Megaphone,Play,Plus,SlidersHorizontal,X,RefreshCw} from 'lucide-react'
import PromotionComposer from './PromotionComposer'
import type {Campaign,LinkedPromotion} from './MarketplaceAdvertising'
import {draftsFor,type AdDraft} from './ad-drafts'
import './ad-center.css'

type Props={
 account:string;es:boolean;rows:Campaign[];offer:{version:string;terms:string;amount:number;days:number}|null
 labels:Record<string,[string,string]>;renderCampaign:(row:Campaign)=>ReactNode;linkedCampaign:ReactNode;linked:LinkedPromotion|null;linkedUnavailable:boolean
 action:(payload:Record<string,unknown>)=>Promise<boolean>;busy:boolean;loaded:boolean;error:string;message:string;load:()=>Promise<void>
}
function Performance({rows,es,available}:{rows:Campaign[];es:boolean;available:boolean}){
 const [previous,setPrevious]=useState(false)
 const [metric,setMetric]=useState<'views'|'clicks'>('views')
 const today=new Date(Date.now()-4*3600000)
 const start=today.getTime()-(today.getUTCDay()+(previous?7:0))*86400000
 const days=(es?['Dom','Lun','Mar','Mié','Jue','Vie','Sáb']:['Sun','Mon','Tue','Wed','Thu','Fri','Sat']).map((label,i)=>{
  const date=new Date(start+i*86400000).toISOString().slice(0,10)
  const count={label,date,views:0,clicks:0}
  for(const row of rows){
   const day=row.days?.[date]
   if(day){count.views+=day.views;count.clicks+=day.clicks}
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
  <div className="mc-campaign-metrics">{(['views','clicks'] as const).map(key=><button key={key} aria-pressed={key===metric} onClick={()=>setMetric(key)}>
   <strong>{available?days.reduce((sum,d)=>sum+d[key],0).toLocaleString(es?'es-PR':'en-US'):'—'}</strong>
   {key==='views'?(es?'Vistas':'Views'):(es?'Clics':'Clicks')}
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
export default function AdCenter({account,es,rows,offer,labels,renderCampaign,linkedCampaign,linked,linkedUnavailable,action,busy,loaded,error,message,load}:Props){
 const tr=(sp:string,en:string)=>es?sp:en
 const [drafts,setDrafts]=useState<AdDraft[]>([])
 const [filter,setFilter]=useState('all')
 const [filters,setFilters]=useState(false)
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
 function edit(draft:AdDraft|null){
  setEditor(draft)
  dialog.current?.showModal()
 }
 const status=(row:Campaign)=>row.status==='paid'&&row.endsAt&&row.endsAt<=Date.now()?'finished':row.status
 const published=tr('Publicada','Published')
 const showLinked=linked&&(filter==='all'||filter==='published')
 const shown=rows.filter(row=>filter==='all'||filter===status(row)||(filter==='published'&&status(row)==='paid'&&row.moderation==='approved'))
 const local=filter==='all'||filter==='draft'?drafts:[]
 const label=(key:string)=>key==='finished'?tr('Finalizada','Finished'):labels[key]?.[es?0:1]||key
 const disabled=tr('Pagos deshabilitados. Puedes crear y guardar borradores.','Payments disabled. You can still create and save drafts.')
 const create=tr('Crear anuncio','Create ad')
 return <div className="mc-campaign-center">
  <div className="mc-campaign-line mc-campaign-heading"><a href="#mi-perfil" aria-label={tr('Volver al perfil','Back to profile')}><ChevronLeft/></a><h1>{tr('Publicidad','Advertising')}</h1><Megaphone/></div>
  <button className="mc-campaign-create" onClick={()=>edit(null)}><Plus/>{create}</button>
  <p className="mc-campaign-notice"><Info size={18}/>{!loaded?error?tr('Puedes guardar un borrador.','You can save a draft.'):tr('Cargando campañas…','Loading campaigns…'):offer?tr('Revisión antes de pagar. Pagos solo en modo de prueba.','Review before payment. Test checkout only.'):disabled}</p>
  <Performance rows={rows} es={es} available={loaded&&((!linked&&!linkedUnavailable)||rows.length>0)}/>
  {loaded&&linkedUnavailable&&<p className="mc-campaign-notice" role="status">{tr('El anuncio piloto no está disponible por el momento.','The pilot ad is temporarily unavailable.')}</p>}
  {loaded&&linked&&<p className="mc-campaign-notice">{tr('Las estadísticas del anuncio piloto no están disponibles.','Statistics for the pilot ad are unavailable.')}</p>}

  <div className="mc-campaign-line"><h2>{tr('Mis campañas','My campaigns')}</h2>
   <button aria-expanded={filters} aria-label={tr('Filtrar campañas','Filter campaigns')} onClick={()=>setFilters(!filters)}><SlidersHorizontal/></button>
  </div>
  {filters&&<select value={filter} aria-label={tr('Estado','Status')} onChange={e=>setFilter(e.target.value)}>
   <option value="all">{tr('Todas','All')}</option><option value="draft">{tr('Borradores','Drafts')}</option>
   <option value="published">{published}</option>
   {[...new Set([...Object.keys(labels),'finished',...rows.map(status)])].map(key=><option key={key} value={key}>{label(key)}</option>)}
  </select>}
  {showLinked&&<details key={linked.id}>
   <summary className="mc-campaign-item"><Thumbnail row={linked}/><span><strong>{linked.title}</strong>
    <small>{published} · {linked.municipalities.join(' · ')}</small></span><ChevronRight/></summary>
   {linkedCampaign}
  </details>}
  {shown.map(row=><details key={row.id}>
   <summary className="mc-campaign-item"><Thumbnail row={row}/><span><strong>{row.title}</strong><small>{label(status(row))} · {Object.values(row.days||{}).reduce((n,d)=>n+d.views,0).toLocaleString()} {tr('vistas','views')}</small></span><ChevronRight/></summary>
   {renderCampaign(row)}
  </details>)}
  {local.map(d=><button className="mc-campaign-item" key={d.id} onClick={()=>edit(d)}><Thumbnail draft={d}/><span><strong>{d.title||d.brand||tr('Sin título','Untitled')}</strong><small>● {tr('Borrador','Draft')}</small></span><ChevronRight/></button>)}
  {loaded&&!local.length&&!shown.length&&!showLinked&&!linkedUnavailable&&<p className="mc-campaign-empty">{filter==='all'?tr('Aún no tienes campañas.','No campaigns yet.'):tr('No hay coincidencias.','No matching campaigns.')}</p>}
  {message&&<p role="status">{message}</p>}
  {(issue||error)&&<p role="alert">{issue||error}</p>}
  <button className="mc-campaign-refresh" disabled={busy} onClick={()=>void load()}><RefreshCw size={16}/>{tr('Actualizar campañas','Refresh campaigns')}</button>
  <dialog ref={dialog} aria-label={create} onCancel={e=>{if(busy||saving)e.preventDefault()}} onClose={()=>setEditor(undefined)}>
   <button className="mc-campaign-close" disabled={busy||saving} aria-label={tr('Cerrar','Close')} onClick={()=>dialog.current?.close()}><X size={18}/></button>
   {editor!==undefined&&<PromotionComposer external es={es} siteId="" slug="" draft={editor||undefined} saveDraft={save} busy={busy||saving}
    terms={offer?.terms||''} price={offer?'$'+(offer.amount/100).toFixed(2)+' · '+offer.days+tr(' días',' days'):''}
    onSubmit={async data=>{
     if(!offer||!await action({...data,offerVersion:offer.version}))return false
     if(editor)await save(editor.id)
     dialog.current?.close()
     return true
    }}/>}
   {!offer&&<p>{disabled}</p>}
   {editor&&<button disabled={busy||saving} onClick={()=>{if(confirm(tr('¿Eliminar borrador?','Delete draft?')))void save(editor.id)}}>{tr('Eliminar borrador','Delete draft')}</button>}
   {(issue||error)&&<p role="alert">{issue||error}</p>}
  </dialog>
 </div>
}
