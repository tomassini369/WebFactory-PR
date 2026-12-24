import {useEffect,useId,useRef,useState,type FormEvent} from 'react'

type Lang='es'|'en'
type Action='approve'|'activate'|'deactivate'|'rollback'|'revoke'
type Event={action:Action;version:string;revision:number;reviewRevision:number;changedAt:string}
type Release={revision:number;reviewRevision:number;ready:boolean;stale:boolean;approvedVersions:string[];activeVersion:string|null;rollbackVersion:string|null;history:Event[];runtimeEligible:false}
const endpoint='/.netlify/functions/admin-template-imports'
const idOk=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const isRelease=(value:unknown):value is Release=>{
 if(!value||typeof value!=='object')return false
 const r=value as Release
 return r.runtimeEligible===false&&Number.isSafeInteger(r.revision)&&Number.isSafeInteger(r.reviewRevision)&&typeof r.ready==='boolean'&&typeof r.stale==='boolean'&&
  Array.isArray(r.approvedVersions)&&r.approvedVersions.every(idOk)&&[r.activeVersion,r.rollbackVersion].every(v=>v===null||r.approvedVersions.includes(v))&&
  Array.isArray(r.history)&&r.history.every(row=>['approve','activate','deactivate','rollback','revoke'].includes(row.action)&&idOk(row.version)&&Number.isSafeInteger(row.revision)&&Number.isFinite(Date.parse(row.changedAt)))
}
export default function TemplateImportRelease({archiveId,selectedVersion,lang}:{archiveId:string;selectedVersion:string|null;lang:Lang}){
 const id=useId(),es=lang==='es',t=(a:string,b:string)=>es?a:b
 const labels:Record<Action,string>={approve:t('Aprobar versión revisada','Approve reviewed version'),activate:t('Activar versión aprobada','Activate approved version'),deactivate:t('Desactivar versión','Deactivate version'),rollback:t('Revertir a versión anterior','Roll back to previous version'),revoke:t('Revocar aprobación','Revoke approval')}
 const [release,setRelease]=useState<Release|null>(null),[action,setAction]=useState<Action|''>(''),[confirmed,setConfirmed]=useState(false)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const requestRef=useRef<AbortController|null>(null),errorRef=useRef<HTMLParagraphElement>(null)
 const approved=Boolean(selectedVersion&&release?.approvedVersions.includes(selectedVersion))
 const options:Array<{action:Action;version:string}>=[]
 if(release?.ready){
  if(selectedVersion&&!approved)options.push({action:'approve',version:selectedVersion})
  if(selectedVersion&&approved&&release.activeVersion!==selectedVersion)options.push({action:'activate',version:selectedVersion})
  if(release.activeVersion)options.push({action:'deactivate',version:release.activeVersion})
  if(release.rollbackVersion)options.push({action:'rollback',version:release.rollbackVersion})
  if(selectedVersion&&approved)options.push({action:'revoke',version:selectedVersion})
 }
 const target=options.find(row=>row.action===action)
 async function transact(body?:{action:Action;version:string;revision:number;reviewRevision:number;confirmed:boolean}){
  if(requestRef.current)return
  const controller=new AbortController();requestRef.current=controller
  setBusy(true);setError('');setNotice('');setConfirmed(false);setAction('')
  try{
   const response=await fetch(endpoint+'?'+new URLSearchParams({id:archiveId,release:'1'}),{method:body?'PATCH':'GET',credentials:'same-origin',cache:'no-store',signal:controller.signal,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
   const data=await response.json().catch(()=>null)
   if(!response.ok||data?.ok!==true||!isRelease(data.release))throw Error('Release unavailable.')
   if(controller.signal.aborted)return
   setRelease(data.release)
   if(body)setNotice(data.release.ready&&!data.release.stale?t('Decisión registrada. La versión sigue en el catálogo privado.','Decision saved. The version remains in the private catalog.'):t('La revisión cambió. No hay versión activa.','The review changed. No version is active.'))
  }catch{
   if(!controller.signal.aborted){setRelease(null);setError(t('No se pudo verificar la decisión. Actualiza el estado antes de volver a intentar.','The decision could not be verified. Refresh the status before retrying.'));requestAnimationFrame(()=>errorRef.current?.focus())}
  }finally{if(requestRef.current===controller){requestRef.current=null;setBusy(false)}}
 }
 useEffect(()=>{void transact();return()=>{requestRef.current?.abort();requestRef.current=null}},[])
 // A confirmation never carries over to a different version.
 useEffect(()=>{setAction('');setConfirmed(false)},[selectedVersion])
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(!release||!target||!confirmed||busy)return
  void transact({action:target.action,version:target.version,revision:release.revision,reviewRevision:release.reviewRevision,confirmed:true})
 }
 return <section className="wfa-template-release" aria-labelledby={id+'-title'}>
  <h5 id={id+'-title'}>{t('Aprobación y activación privada','Private approval and activation')}</h5>
  <p>{t('Estas decisiones controlan el catálogo administrativo. Las versiones activas se ofrecen para selección donde esté habilitada la integración; no publican páginas.','These decisions control the administrative catalog. Active versions are offered for selection where the integration is enabled; they do not publish pages.')}</p>
  <button type="button" disabled={busy} onClick={()=>void transact()}>{t('Actualizar estado de activación','Refresh activation status')}</button>
  {busy&&<p role="status">{t('Verificando estado…','Checking status…')}</p>}
  {error&&<p role="alert" tabIndex={-1} ref={errorRef}>{error}</p>}
  {notice&&<p role="status">{notice}</p>}
  {release&&<>
   <p><strong>{release.activeVersion?t('Versión activa privada','Private active version'):t('Sin versión activa','No active version')}</strong>{release.activeVersion&&<>: <code>{release.activeVersion}</code></>}</p>
   {release.stale&&<p>{t('Las aprobaciones anteriores quedaron invalidadas por la revisión actual.','Previous approvals were invalidated by the current review.')}</p>}
   {release.rollbackVersion&&<p>{t('Versión disponible para reversión: ','Rollback version: ')}<code>{release.rollbackVersion}</code></p>}
   {release.approvedVersions.length>0&&<details><summary>{t('Versiones aprobadas','Approved versions')} ({release.approvedVersions.length})</summary><ul>{release.approvedVersions.map(v=><li key={v}><code>{v}</code></li>)}</ul></details>}
   {selectedVersion&&<p>{t('Versión previsualizada: ','Previewed version: ')}<code>{selectedVersion}</code> · {approved?t('Aprobada','Approved'):t('Sin aprobar','Not approved')}</p>}
   {release.ready&&!selectedVersion&&<p>{t('Abre la vista previa de una versión para aprobarla, activarla o revocarla.','Open a version preview to approve, activate or revoke it.')}</p>}
   {options.length>0&&<form className="wfa-template-upload" method="post" action={endpoint} onSubmit={submit} aria-labelledby={id+'-form'}>
    <fieldset><legend id={id+'-form'}>{t('Decisión de activación','Activation decision')}</legend>
    {options.map(option=><label className="wfa-template-review-check" key={option.action}><input type="radio" name="releaseAction" value={option.action} checked={action===option.action} onChange={()=>{setAction(option.action);setConfirmed(false)}} required disabled={busy}/>{labels[option.action]}</label>)}</fieldset>
    {target&&<><p>{t('Referencia exacta: ','Exact reference: ')}<code>{target.version}</code></p>
     <label className="wfa-template-review-check"><input type="checkbox" name="confirmed" checked={confirmed} required onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/>{t('Confirmo esta decisión para la versión indicada.','I confirm this decision for the indicated version.')}</label></>}
    <button type="submit" disabled={busy}>{t('Registrar decisión','Save decision')}</button>
   </form>}
   {release.history.length>0&&<details><summary>{t('Historial de activación','Activation history')}</summary><ol>{release.history.map(event=><li key={event.revision}>{labels[event.action]} · {new Date(event.changedAt).toLocaleString(es?'es-PR':'en-US')} · {event.version.slice(0,12)} · {t('Revisión','Review')} {event.reviewRevision}</li>)}</ol></details>}
  </>}
 </section>
}
