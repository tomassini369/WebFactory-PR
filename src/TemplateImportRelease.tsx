import {useEffect,useId,useRef,useState} from 'react'

type Lang='es'|'en'
type Action='activate'|'deactivate'|'rollback'
type Event={action:Action;version:string;revision:number;reviewRevision:number;changedAt:string}
type Release={revision:number;reviewRevision:number;ready:boolean;stale:boolean;activeVersion:string|null;rollbackVersion:string|null;history:Event[];runtimeEligible:false}
const endpoint='/.netlify/functions/admin-template-imports'
const idOk=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const isRelease=(value:unknown):value is Release=>{
 if(!value||typeof value!=='object')return false
 const r=value as Release
 return r.runtimeEligible===false&&Number.isSafeInteger(r.revision)&&Number.isSafeInteger(r.reviewRevision)&&typeof r.ready==='boolean'&&typeof r.stale==='boolean'&&
  [r.activeVersion,r.rollbackVersion].every(v=>v===null||idOk(v))&&(!r.rollbackVersion||Boolean(r.activeVersion&&r.activeVersion!==r.rollbackVersion))&&
  Array.isArray(r.history)&&r.history.every(row=>['activate','deactivate','rollback'].includes(row.action)&&idOk(row.version)&&Number.isSafeInteger(row.revision)&&Number.isFinite(Date.parse(row.changedAt)))
}
export default function TemplateImportRelease({archiveId,selectedVersion,lang}:{archiveId:string;selectedVersion:string|null;lang:Lang}){
 const id=useId(),es=lang==='es',t=(a:string,b:string)=>es?a:b
 const labels:Record<Action,string>={activate:t('Activar para Factory AI','Activate for Factory AI'),deactivate:t('Desactivar versión','Deactivate version'),rollback:t('Volver a la versión anterior','Restore previous version')}
 const results:Record<Action,string>={activate:t('Versión activada.','Version activated.'),deactivate:t('Versión desactivada.','Version deactivated.'),rollback:t('Versión anterior restaurada.','Previous version restored.')}
 const [release,setRelease]=useState<Release|null>(null)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const requestRef=useRef<AbortController|null>(null),errorRef=useRef<HTMLParagraphElement>(null)
 async function transact(body?:{action:Action;version:string;revision:number;reviewRevision:number}){
  if(requestRef.current)return
  const controller=new AbortController();requestRef.current=controller
  setBusy(true);setError('');setNotice('')
  try{
   const response=await fetch(endpoint+'?'+new URLSearchParams({id:archiveId,release:'1'}),{method:body?'PATCH':'GET',credentials:'same-origin',cache:'no-store',signal:controller.signal,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
   const data=await response.json().catch(()=>null)
   if(!response.ok||data?.ok!==true||!isRelease(data.release))throw Error('Release unavailable.')
   if(controller.signal.aborted)return
   setRelease(data.release)
   if(body){
    const expected=body.action==='deactivate'?null:body.version
    const applied=data.release.ready&&!data.release.stale&&data.release.revision===body.revision+1&&data.release.activeVersion===expected
    setNotice(applied?results[body.action]:t('El catálogo cambió. Verifica la versión activa.','The catalog changed. Check the active version.'))
   }
  }catch{
   if(!controller.signal.aborted){setRelease(null);setError(t('No se pudo verificar la versión. Actualiza el estado antes de volver a intentar.','Could not verify the version. Refresh the status before retrying.'));requestAnimationFrame(()=>errorRef.current?.focus())}
  }finally{if(requestRef.current===controller){requestRef.current=null;setBusy(false)}}
 }
 useEffect(()=>{void transact();return()=>{requestRef.current?.abort();requestRef.current=null}},[])
 useEffect(()=>setNotice(''),[selectedVersion])
 function control(action:Action,version:string){
  if(!release?.ready)return null
  const {revision,reviewRevision}=release
  return <button type="button" disabled={busy} onClick={()=>void transact({action,version,revision,reviewRevision})}>{labels[action]}</button>
 }
 return <section className="wfa-template-release" aria-labelledby={id+'-title'}>
  <h5 id={id+'-title'}>{t('Catálogo de Factory AI','Factory AI catalog')}</h5>
  <p>{t('La versión activa estará disponible para nuevos borradores donde el catálogo esté habilitado. Las páginas publicadas se mantienen sin cambios.','The active version will be available for new drafts wherever the catalog is enabled. Published pages stay unchanged.')}</p>
  <button type="button" disabled={busy} onClick={()=>void transact()}>{t('Actualizar estado de activación','Refresh activation status')}</button>
  {busy&&<p role="status">{t('Verificando estado…','Checking status…')}</p>}
  {error&&<p role="alert" tabIndex={-1} ref={errorRef}>{error}</p>}
  {notice&&<p role="status">{notice}</p>}
  {release&&<>
   <p><strong>{release.activeVersion?t('Versión activa','Active version'):t('Sin versión activa','No active version')}</strong>{release.activeVersion&&<> · <code>{release.activeVersion}</code></>}</p>
   {release.stale&&<p>{t('La versión anterior corresponde a otra configuración.','The previous version uses a different configuration.')}</p>}
   {selectedVersion&&<p>{t('Vista previa','Preview')} · <code>{selectedVersion}</code></p>}
   {release.ready&&!selectedVersion&&<p>{t('Abre la vista previa de una versión para activarla.','Open a version preview to activate it.')}</p>}
   <div className="wfa-template-upload">
    {selectedVersion&&selectedVersion!==release.activeVersion&&selectedVersion!==release.rollbackVersion&&control('activate',selectedVersion)}
    {release.rollbackVersion&&<><p>{t('Versión anterior','Previous version')} · <code>{release.rollbackVersion}</code></p>{control('rollback',release.rollbackVersion)}</>}
    {release.activeVersion&&control('deactivate',release.activeVersion)}
   </div>
   {release.history.length>0&&<details><summary>{t('Historial de activación','Activation history')}</summary><ol>{release.history.map(event=><li key={event.revision}>{labels[event.action]} · {new Date(event.changedAt).toLocaleString(es?'es-PR':'en-US')} · {event.version.slice(0,12)} · {t('Configuración','Configuration')} {event.reviewRevision}</li>)}</ol></details>}
  </>}
 </section>
}
