import {useEffect,useId,useRef,useState,type FormEvent} from 'react'
import {PortalPanel} from './PortalPanel'
import LiquidFileInput from './LiquidFileInput'
import {PROJECT_LIMITS} from '../shared/template-project-zip.mjs'
import {uploadTemplateProject,uploadBytes,requestProject} from './template-project-upload'
import TemplateImportReview from './TemplateImportReview'
import './template-import-admin.css'

type Lang='es'|'en'
type ArchiveCounts=Record<'pages'|'styles'|'scripts'|'images'|'fonts'|'data'|'documents',number>
type ImportRow={id:string;name:string;status:'quarantined';uploadedAt:string;archiveBytes:number;expandedBytes:number;fileCount:number;entrypoint:string;counts:ArchiveCounts;inspection:string;sourceBytes?:number;sourceEntries?:number;analysisSha256?:string}
// Only this specific reviewed source has a compiled, sandboxed reference.
const uploadV2Digest='7a19d64c1d2e8dad20c9d29c12c4d66e4aaa271bae8a4f7eb50c9fe7ce6d6f09'
const endpoint='/.netlify/functions/admin-template-imports'
const countKeys=['pages','styles','scripts','images','fonts','data','documents'] as const
const labels={es:['páginas','estilos','scripts','imágenes','fuentes','datos','documentos'],en:['pages','styles','scripts','images','fonts','data','documents']}
const sizes=(bytes:number,lang:Lang)=>new Intl.NumberFormat(lang==='es'?'es-PR':'en-US',{maximumFractionDigits:2}).format(bytes/1024/1024)+' MiB'
const messages:Record<string,string>={
 'Use a simple ZIP filename.':'Usa un nombre sencillo para el archivo ZIP.',
 'Remove external URLs and network calls before importing.':'Elimina las URL externas y llamadas de red antes de importar.',
 'Remove binary text or possible secrets before importing.':'Elimina texto binario o posibles credenciales antes de importar.',
 'Malformed or unsupported ZIP archive.':'El ZIP está dañado o utiliza un formato no admitido.',
 'Unsafe archive path.':'El ZIP contiene una ruta de archivo no segura.',
 'Unsafe or unsupported archive path.':'El ZIP contiene rutas o archivos no admitidos.',
 'Unsupported template file type.':'El ZIP contiene un tipo de archivo no admitido.',
 'Links and special files are not accepted.':'No se admiten enlaces simbólicos ni archivos especiales.',
 'Duplicate archive paths.':'El ZIP contiene rutas duplicadas.',
 'Conflicting archive paths.':'El ZIP contiene rutas incompatibles.',
 'Include a root index.html (or one enclosing folder).':'Incluye un index.html en la raíz o en una única carpeta principal.',
 'Use only one root index page.':'Incluye una sola página index en la raíz.',
 'Use a single enclosing template folder.':'Usa una sola carpeta principal para la plantilla.',
 'The ZIP exceeds the template import limits.':'El ZIP supera los límites de importación.',
 'ZIP file is too large.':'El ZIP supera el tamaño permitido.',
 'Original ZIP integrity check failed.':'El ZIP recibido no coincide con el original. Vuelve a subirlo.',
 'Invalid ZIP upload length.':'La carga del ZIP está incompleta. Intenta nuevamente.',
 'The project exceeds the template import limits.':'El proyecto supera los límites de importación.',
 'An upload is already in progress. Resume or cancel it.':'Hay una carga pendiente. Cancélala o espera a que termine.',
 'The project is being inspected. Wait for its result.':'El proyecto está en inspección. Espera a que termine.',
 'Invalid import search prefix.':'Introduce una referencia hexadecimal válida.',
 'Authentication required.':'Inicia sesión para continuar.',
 'This account is not authorized for the WebFactory Control Center.':'Esta cuenta no está autorizada para administrar WebFactory.'
}
function isRow(value:unknown):value is ImportRow{
 if(!value||typeof value!=='object')return false
 const row=value as ImportRow
 return /^[a-f0-9]{64}$/.test(row.id)&&row.status==='quarantined'&&typeof row.name==='string'&&typeof row.entrypoint==='string'&&
  (row.analysisSha256===undefined||(/^[a-f0-9]{64}$/.test(row.analysisSha256)&&Number.isSafeInteger(row.sourceBytes)&&Number.isSafeInteger(row.sourceEntries)))&&
  Number.isFinite(Date.parse(row.uploadedAt))&&[row.archiveBytes,row.expandedBytes,row.fileCount].every(n=>Number.isSafeInteger(n)&&n>=0)&&
  Boolean(row.counts)&&countKeys.every(k=>Number.isSafeInteger(row.counts[k])&&row.counts[k]>=0)
}
async function jsonRequest(url:string,signal:AbortSignal,init?:RequestInit){
 const response=await fetch(url,{...init,credentials:'same-origin',cache:'no-store',signal})
 const result=await response.json().catch(()=>null)
 if(!response.ok||result?.ok!==true)throw new Error(typeof result?.message==='string'?result.message:'Request failed.')
 return result
}

export default function TemplateImportAdmin({lang}:{lang:Lang}){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b,id=useId()
 const input=useRef<HTMLInputElement>(null),errorRef=useRef<HTMLParagraphElement>(null),pending=useRef<AbortController|null>(null)
 const [rows,setRows]=useState<ImportRow[]>([]),[busy,setBusy]=useState<'list'|'upload'|null>(null),[loaded,setLoaded]=useState(false)
 const [maxBytes,setMaxBytes]=useState<number|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [project,setProject]=useState(false),[transfer,setTransfer]=useState<{state:'idle'|'uploading'|'success'|'error';progress?:number|null}>({state:'idle'}),[phase,setPhase]=useState<'prepare'|'upload'|'inspect'>('upload')
 const [selected,setSelected]=useState<string|null>(null)
 const [prefix,setPrefix]=useState(''),[appliedPrefix,setAppliedPrefix]=useState(''),[truncated,setTruncated]=useState(false)
 const localized=(e:unknown)=>{const msg=e instanceof Error?e.message:'Request failed.';return es?(messages[msg]||'No se pudo completar la solicitud. Actualiza la lista o intenta nuevamente.'):msg}
 async function run(kind:'list'|'upload',work:(signal:AbortSignal)=>Promise<void>){
  if(pending.current)return
  const controller=new AbortController();pending.current=controller;setBusy(kind);setError('')
  try{await work(controller.signal)}
  catch(e){if(!controller.signal.aborted){setError(localized(e));if(kind==='upload'){setTransfer({state:'error'});requestAnimationFrame(()=>errorRef.current?.focus())}}}
  finally{if(pending.current===controller){pending.current=null;setBusy(null)}}
 }
 async function refresh(filter=appliedPrefix){
  await run('list',async signal=>{
   const result=await jsonRequest(endpoint+'?'+new URLSearchParams({prefix:filter}),signal)
   if(signal.aborted)return
   if(!Array.isArray(result.imports)||!result.imports.every(isRow))throw new Error('Invalid import response.')
   setRows(result.imports);setTruncated(result.truncated===true);setAppliedPrefix(filter);setLoaded(true)
   if(Number.isSafeInteger(result.limits?.archiveBytes)&&result.limits.archiveBytes>0)setMaxBytes(result.limits.archiveBytes)
  })
 }
 useEffect(()=>{
  void refresh('')
  return ()=>{pending.current?.abort();pending.current=null}
 },[])
 async function upload(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  const file=input.current?.files?.[0]
  if(!file||pending.current)return
  // Bound memory even if the initial limits request failed; the server still enforces its own limit.
  const expanded=project||file.size>(maxBytes??3*1024*1024)
  if(file.size>(expanded?PROJECT_LIMITS.sourceBytes:(maxBytes??3*1024*1024))){
   input.current?.setCustomValidity(t('El archivo supera el tamaño permitido.','The file exceeds the size limit.'));input.current?.reportValidity();return
  }
  setNotice('');setTransfer({state:'uploading',progress:null});setPhase(expanded?'prepare':'upload')
  await run('upload',async signal=>{
   const report=(progress:number|null)=>setTransfer({state:'uploading',progress})
   let result:any,preparation=''
   if(expanded){
    const uploaded=await uploadTemplateProject(file,signal,report,setPhase)
    result=uploaded.result
    preparation=' · '+t('Original verificado','Original verified')+' ('+uploaded.sourceEntries+' '+t('entradas','entries')+') · '+uploaded.retained+' '+t('archivos para revisión','files for review')
   }else{
    const bytes=await file.arrayBuffer()
    if(signal.aborted)return
    result=await uploadBytes(endpoint+'?'+new URLSearchParams({name:file.name}),bytes,signal,report)
   }
   if(signal.aborted)return
   if(!isRow(result.import))throw new Error('Invalid import response.')
   const row=result.import as ImportRow
   if(input.current)input.current.value=''
   setTransfer({state:'success'});setNotice((result.duplicate?t('Este archivo ya está en cuarentena: ','This file is already quarantined: ')+row.name:t('Archivo guardado en cuarentena: ','File stored in quarantine: ')+row.name)+preparation)
   if(row.id.startsWith(appliedPrefix)){
    const next=[row,...rows.filter(item=>item.id!==row.id)].sort((a,b)=>b.uploadedAt.localeCompare(a.uploadedAt))
    setRows(next.slice(0,50));if(next.length>50)setTruncated(true);setLoaded(true)
   }
  })
 }
 const search=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();void refresh(prefix.trim().toLowerCase())}
 return <PortalPanel className="wfa-card wfa-template-import">
  <header><h2>{t('Biblioteca de plantillas','Template library')}</h2><button type="button" disabled={busy!==null} onClick={()=>void refresh()}>{t('Actualizar archivos','Refresh files')}</button></header>
  <p>{t('Importa páginas y proyectos propios o con licencia para revisión. Los archivos en cuarentena no se ejecutan, publican ni están disponibles para Factory AI.','Import pages and projects you own or are licensed to use for review. Quarantined files are not executed, published or available to Factory AI.')}</p>
  <form action={endpoint} method="post" encType="multipart/form-data" onSubmit={upload} aria-labelledby={id+'-form'} className="wfa-template-upload">
   <h3 id={id+'-form'}>{t('Importar plantilla','Import template')}</h3>
   <label htmlFor={id+'-file'}>{t('Archivo ZIP (requerido)','ZIP file (required)')}</label>
   <LiquidFileInput lang={lang} id={id+'-file'} inputRef={input} transfer={transfer} name="file" accept=".zip,application/zip" required disabled={busy!==null} aria-describedby={id+'-help'} onChange={e=>{e.currentTarget.setCustomValidity('');setError('');setNotice('');setTransfer({state:'idle'})}}/>
   <label className="wfa-project-check"><input type="checkbox" checked={project} disabled={busy!==null} onChange={e=>setProject(e.target.checked)}/>{t('Proyecto completo (React, Vite o sitio estático)','Full project (React, Vite or static site)')}</label>
   <p id={id+'-help'} className="wfa-note">{t('Incluye index.html y retira las credenciales. Guardamos el ZIP completo en privado (hasta 250 MiB y 25,000 entradas). La copia de revisión omite dependencias y configuraciones y admite hasta 64 MiB comprimidos.','Include index.html and remove credentials. We keep the complete ZIP private (up to 250 MiB and 25,000 entries). The review copy excludes dependencies and configuration and is limited to 64 MiB compressed.')}</p>
   <button type="submit" disabled={busy!==null}>{busy==='upload'?(phase==='prepare'?t('Preparando proyecto…','Preparing project…'):phase==='inspect'?t('Inspeccionando proyecto…','Inspecting project…'):t('Subiendo archivo…','Uploading file…')):t('Enviar a cuarentena','Send to quarantine')}</button>
  </form>
  {busy==='upload'&&<button type="button" onClick={()=>{pending.current?.abort();setTransfer({state:'idle'});setNotice(t('Carga detenida. Si el inspector ya comenzó, terminará en segundo plano.','Upload stopped. If inspection already started, it will finish in the background.'))}}>{t('Detener carga','Stop upload')}</button>}
  {busy===null&&error&&<button type="button" onClick={()=>void run('list',async signal=>{const current=await requestProject({},signal);const result=await requestProject({id:current.id},signal,{method:'DELETE'});setNotice(result.state==='cancelled'?t('Carga pendiente cancelada.','Pending upload cancelled.'):t('La carga ya terminó. Actualiza la lista.','The upload has already ended. Refresh the list.'))})}>{t('Cancelar carga pendiente','Cancel pending upload')}</button>}
  {busy==='list'&&<p role="status">{t('Consultando archivos…','Loading imports…')}</p>}
  {notice&&<p role="status">{notice}</p>}
  {error&&<p role="alert" ref={errorRef} tabIndex={-1}>{error}</p>}
  <h3>{t('Importaciones en cuarentena','Quarantined imports')}</h3>
  {(truncated||appliedPrefix||prefix)&&<form onSubmit={search} method="get" action={endpoint} className="wfa-template-upload" aria-labelledby={id+'-search-label'}>
   <label id={id+'-search-label'} htmlFor={id+'-prefix'}>{t('Buscar por inicio de referencia','Find by reference prefix')}</label>
   <input id={id+'-prefix'} name="prefix" value={prefix} onChange={e=>setPrefix(e.target.value)} type="text" pattern="[a-fA-F0-9]*" maxLength={64} autoCapitalize="none" spellCheck={false} disabled={busy!==null}/>
   <button type="submit" disabled={busy!==null}>{t('Buscar archivos','Find files')}</button>
  </form>}
  {truncated&&<p>{t('Se muestra un máximo de 50 archivos. Busca por referencia para ver otros resultados.','At most 50 files are shown. Search by reference for other results.')}</p>}
  {loaded&&!rows.length&&<p className="wfa-note">{t('No hay archivos en esta lista.','There are no files in this list.')}</p>}
  {rows.length>0&&<ul className="wfa-template-import-list">{rows.map(row=><li key={row.id}>
   <strong>{row.name}</strong>
   <p>{t('Fuente en cuarentena','Source quarantined')}</p>
   {row.sourceBytes!==undefined&&<p className="wfa-note">{t('ZIP original','Original ZIP')} · {sizes(row.sourceBytes,lang)} · {row.sourceEntries} {t('entradas','entries')}</p>}
   <p className="wfa-note">{row.analysisSha256?t('Copia de revisión · ','Review copy · '):''}{sizes(row.archiveBytes,lang)} · {row.fileCount} {t('archivos','files')} · {new Date(row.uploadedAt).toLocaleString(es?'es-PR':'en-US')}</p>
   <p>{countKeys.map((k,i)=>row.counts[k]?row.counts[k]+' '+labels[lang][i]:null).filter(Boolean).join(' · ')}</p>
   <details><summary>{t('Detalles de inspección','Inspection details')}</summary><dl>
    <dt>{t('Entrada','Entry point')}</dt><dd><code>{row.entrypoint}</code></dd>
    <dt>{t('Tamaño expandido','Expanded size')}</dt><dd>{sizes(row.expandedBytes,lang)}</dd>
    <dt>{row.analysisSha256?t('SHA-256 del original','Original SHA-256'):t('Referencia SHA-256','SHA-256 reference')}</dt><dd><code>{row.id}</code></dd>
    {row.analysisSha256&&<><dt>{t('SHA-256 de la copia de revisión','Review copy SHA-256')}</dt><dd><code>{row.analysisSha256}</code></dd></>}
   </dl></details>
   {typeof __WF_PREVIEW_REVIEW__!=='undefined'&&__WF_PREVIEW_REVIEW__&&import.meta.env.PROD&&row.id===uploadV2Digest&&<p><a href="/design-preview/upload/index.html" target="_blank" rel="noopener noreferrer">{t('Probar animación original (simulación sin envío)','Try original animation (simulation only)')}</a></p>}
   {selected===row.id?<TemplateImportReview key={row.id} archive={row} lang={lang} onClose={()=>setSelected(null)}/>:<button type="button" disabled={busy!==null} onClick={()=>setSelected(row.id)}>{t('Revisar archivo','Review archive')}</button>}
  </li>)}</ul>}
 </PortalPanel>
}
