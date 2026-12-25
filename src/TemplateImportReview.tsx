import {useEffect,useId,useRef,useState,type FormEvent} from 'react'
import TemplateImportAdaptation from './TemplateImportAdaptation'

type Lang='es'|'en'
type Decision='needs_review'|'ready_for_conversion'|'rejected'
type Rights='unverified'|'owned'|'licensed'
type Draft={revision:number;name:string;category:string;style:string;sections:string[];decision:Decision;rights:Rights;rightsReference:string;note:string;reviewCompleted:boolean}
type Review={revision:number;current:Draft&{reviewedAt:string};history:Array<{revision:number;decision:Decision;reviewedAt:string}>;runtimeEligible:false}
type Detail={id:string;inventory:Array<{path:string;kind:string;bytes:number;signals:string[]}>;options:{categories:string[];styles:string[];sections:string[];decisions:Decision[];rights:Rights[]};review:Review|null;runtimeEligible:false}
const endpoint='/.netlify/functions/admin-template-imports'
const esCategories:Record<string,string>={Restaurant:'Restaurante',Barber:'Barbería',Beauty:'Belleza',Wellness:'Bienestar',Retail:'Comercio', 'Professional Services':'Servicios profesionales','Real Estate':'Bienes raíces',Other:'Otro','Car Wash':'Lavado de autos',Landscaping:'Jardinería','Music Artist':'Artista musical','Auto Repair':'Mecánica','Care Services':'Servicios de cuido',Bartending:'Bartending',Catering:'Catering','DJ Services':'DJ',Construction:'Construcción','House Cleaning':'Limpieza','Roof Sealing':'Sellado de techos',Plumbing:'Plomería',Electrician:'Electricista','Auto Body':'Hojalatería',Cosmetology:'Cosmetología'}
const translations:Record<string,string>={Modern:'Moderno',Luxury:'Lujo',Minimal:'Minimalista',Bold:'Audaz',navigation:'Navegación',hero:'Portada',catalog:'Catálogo',team:'Equipo',about:'Acerca de',gallery:'Galería',contact:'Contacto',footer:'Pie de página',needs_review:'Pendiente de revisión',ready_for_conversion:'Listo para conversión',rejected:'Rechazado',unverified:'Sin verificar',owned:'Propiedad de WebFactory o del titular autorizado',licensed:'Licencia que permite reutilización',networkReference:'Referencia de red (no ejecutada)',cssAnimation:'Animación CSS',cssTransition:'Transición CSS',scrollMotion:'Movimiento al desplazar',scriptMotion:'Movimiento JavaScript',domEvents:'Eventos de interacción',svgAnimation:'Animación SVG',formMarkup:'Formulario',pages:'Páginas',styles:'Estilos',scripts:'Scripts',images:'Imágenes',data:'Datos',documents:'Documentos',fonts:'Fuentes'}
const english:Record<string,string>={needs_review:'Needs review',ready_for_conversion:'Ready for conversion',rejected:'Rejected',unverified:'Unverified',owned:'Owned or authorized by rights holder',licensed:'Licensed for reuse',networkReference:'Network reference (not executed)',cssAnimation:'CSS animation',cssTransition:'CSS transition',scrollMotion:'Scroll motion',scriptMotion:'JavaScript motion',domEvents:'Interaction events',svgAnimation:'SVG animation',formMarkup:'Form markup'}
const errorEs:Record<string,string>={'Review changed. Reload before deciding.':'La revisión cambió. Recarga antes de decidir.','Conversion requires documented rights, classified sections and a completed review.':'La conversión requiere derechos documentados, secciones clasificadas y una revisión completada.','Record a rejection reason.':'Registra el motivo del rechazo.','Invalid review text.':'El texto contiene valores o una longitud no permitidos.','Stored archive integrity check failed.':'Falló la verificación de integridad del archivo.','Complete the required review fields.':'Completa los campos requeridos.'}
function emptyDraft(name:string):Draft{return {revision:0,name:name.replace(/\.zip$/i,''),category:'',style:'',sections:[],decision:'needs_review',rights:'unverified',rightsReference:'',note:'',reviewCompleted:false}}
function draftFrom(review:Review|null,name:string):Draft{
 if(!review)return emptyDraft(name)
 const {reviewedAt,...draft}=review.current
 return {...draft,reviewCompleted:false}
}
function isReview(value:unknown):value is Review{
 if(!value||typeof value!=='object')return false
 const r=value as Review,c=r.current
 return r.runtimeEligible===false&&Number.isSafeInteger(r.revision)&&r.revision>0&&Boolean(c)&&c.revision===r.revision&&typeof c.name==='string'&&Array.isArray(c.sections)&&Array.isArray(r.history)
}
async function request(id:string,signal:AbortSignal,draft?:Draft){
 const response=await fetch(endpoint+'?'+new URLSearchParams({id,review:'1'}),{method:draft?'PATCH':'GET',credentials:'same-origin',cache:'no-store',signal,...(draft?{headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)}:{})})
 const data=await response.json().catch(()=>null)
 if(!response.ok||data?.ok!==true)throw new Error(typeof data?.message==='string'?data.message:'Review request failed.')
 return data
}
export default function TemplateImportReview({archive,lang,onClose}:{archive:{id:string;name:string};lang:Lang;onClose:()=>void}){
 const id=useId(),es=lang==='es',t=(a:string,b:string)=>es?a:b,label=(v:string)=>es?(esCategories[v]||translations[v]||v):(english[v]||v)
 const pending=useRef<AbortController|null>(null),errorRef=useRef<HTMLParagraphElement>(null)
 const [showAdaptation,setShowAdaptation]=useState(false)
 const [detail,setDetail]=useState<Detail|null>(null),[draft,setDraft]=useState<Draft>(()=>emptyDraft(archive.name)),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(false)
 const field=<K extends keyof Draft>(key:K,value:Draft[K])=>{setError('');setNotice(false);setDraft(old=>({...old,[key]:value,...(key==='decision'?{reviewCompleted:false}:{})}))}
 async function run(action:(signal:AbortSignal)=>Promise<void>){
  if(pending.current)return
  const controller=new AbortController();pending.current=controller;setBusy(true);setError('');setNotice(false)
  try{await action(controller.signal)}
  catch(e){if(!controller.signal.aborted){const message=e instanceof Error?e.message:'Review request failed.';setError(es?(errorEs[message]||'No se pudo completar la revisión. Intenta nuevamente.'):message);requestAnimationFrame(()=>errorRef.current?.focus())}}
  finally{if(pending.current===controller){pending.current=null;setBusy(false)}}
 }
 async function load(){
  await run(async signal=>{
   const next=await request(archive.id,signal)
   if(signal.aborted)return
   if(next.id!==archive.id||next.runtimeEligible!==false||!Array.isArray(next.inventory)||!next.options||![next.options.categories,next.options.styles,next.options.sections,next.options.decisions,next.options.rights].every(Array.isArray)||next.review!==null&&!isReview(next.review))throw new Error('Invalid review response.')
   setDetail(next as Detail);setDraft(draftFrom(next.review,archive.name))
  })
 }
 useEffect(()=>{void load();return ()=>{pending.current?.abort();pending.current=null}},[])
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(!detail)return
  if(draft.decision==='ready_for_conversion'&&(!draft.reviewCompleted||draft.rights==='unverified'||!draft.rightsReference.trim()||!draft.sections.length||!draft.note.trim())){
   setError(t('Documenta los derechos, selecciona las secciones y confirma la revisión.','Document rights, select sections and confirm the review.'));requestAnimationFrame(()=>errorRef.current?.focus());return
  }
  await run(async signal=>{
   const result=await request(archive.id,signal,draft)
   if(signal.aborted)return
   if(!isReview(result.review))throw new Error('Invalid review response.')
   setDetail(old=>old?{...old,review:result.review}:old);setDraft(draftFrom(result.review,archive.name));setNotice(true)
  })
 }
 const current=detail?.review
 const signals=[...new Set(detail?.inventory.flatMap(row=>row.signals)||[])]
 return <section className="wfa-template-review" aria-labelledby={id+'-title'}>
  <h3 id={id+'-title'}>{t('Revisar plantilla','Review template')}: {archive.name}</h3>
  <button type="button" disabled={busy} onClick={onClose}>{t('Cerrar revisión','Close review')}</button>
  {busy&&<p role="status">{t('Procesando revisión…','Processing review…')}</p>}
  {error&&<p role="alert" tabIndex={-1} ref={errorRef}>{error}</p>}
  {notice&&<p role="status">{t('Revisión guardada. El archivo sigue en cuarentena.','Review saved. The file remains quarantined.')}</p>}
  {detail&&<>
   <p>{current?t('Estado de revisión: ','Review status: ')+label(current.current.decision):t('El archivo aún no tiene revisión.','This file has not been reviewed yet.')}</p>
   <p>{t('La revisión no habilita el archivo para Factory AI. Los indicios se detectan en texto; no prueban que una función opere ni que el código sea seguro.','Review does not enable this file for Factory AI. Signals are text-based; they do not prove functionality or code safety.')}</p>
   <p>{signals.length?signals.map(label).join(' · '):t('No se detectaron indicios de movimiento o interacción.','No motion or interaction signals were detected.')}</p>
   <details><summary>{t('Inventario de archivos','File inventory')} ({detail.inventory.length})</summary>
    <ul className="wfa-template-review-files">{detail.inventory.map(file=><li key={file.path}><code>{file.path}</code><p>{label(file.kind)} · {new Intl.NumberFormat(es?'es-PR':'en-US').format(file.bytes)} bytes{file.signals.length?' · '+file.signals.map(label).join(' · '):''}</p></li>)}</ul>
   </details>
   <form onSubmit={save} method="post" action={endpoint} className="wfa-template-upload" aria-labelledby={id+'-classification'}>
    <h4 id={id+'-classification'}>{t('Clasificación y derechos','Classification and rights')}</h4>
    <label htmlFor={id+'-name'}>{t('Nombre de la plantilla','Template name')}</label>
    <input id={id+'-name'} name="name" value={draft.name} onChange={e=>field('name',e.target.value)} required maxLength={120} disabled={busy}/>
    <label htmlFor={id+'-category'}>{t('Categoría','Category')}</label>
    <select id={id+'-category'} name="category" value={draft.category} onChange={e=>field('category',e.target.value)} required disabled={busy}><option value="">{t('Selecciona una categoría','Choose a category')}</option>{detail.options.categories.map(value=><option key={value} value={value}>{label(value)}</option>)}</select>
    <label htmlFor={id+'-style'}>{t('Estilo visual','Visual style')}</label>
    <select id={id+'-style'} name="style" value={draft.style} onChange={e=>field('style',e.target.value)} required disabled={busy}><option value="">{t('Selecciona un estilo','Choose a style')}</option>{detail.options.styles.map(value=><option key={value} value={value}>{label(value)}</option>)}</select>
    <fieldset disabled={busy}><legend>{t('Secciones candidatas para conversión','Candidate sections for conversion')}</legend>
     {detail.options.sections.map(section=><label className="wfa-template-review-check" key={section}><input type="checkbox" name="sections" value={section} checked={draft.sections.includes(section)} onChange={e=>field('sections',e.target.checked?[...draft.sections,section]:draft.sections.filter(value=>value!==section))}/>{label(section)}</label>)}
    </fieldset>
    <label htmlFor={id+'-rights'}>{t('Derechos de uso','Usage rights')}</label>
    <select id={id+'-rights'} name="rights" value={draft.rights} onChange={e=>field('rights',e.target.value as Rights)} disabled={busy}>{detail.options.rights.map(value=><option key={value} value={value}>{label(value)}</option>)}</select>
    <label htmlFor={id+'-reference'}>{t('Referencia de licencia o autorización (sin credenciales)','License or authorization reference (no credentials)')}</label>
    <input id={id+'-reference'} name="rightsReference" value={draft.rightsReference} onChange={e=>field('rightsReference',e.target.value)} required={draft.decision==='ready_for_conversion'} maxLength={240} disabled={busy}/>
    <label htmlFor={id+'-decision'}>{t('Decisión','Decision')}</label>
    <select id={id+'-decision'} name="decision" value={draft.decision} onChange={e=>field('decision',e.target.value as Decision)} disabled={busy}>{detail.options.decisions.map(value=><option key={value} value={value}>{label(value)}</option>)}</select>
    <label htmlFor={id+'-note'}>{t('Nota de revisión','Review note')}</label>
    <input id={id+'-note'} name="note" value={draft.note} onChange={e=>field('note',e.target.value)} required={draft.decision!=='needs_review'} maxLength={1000} disabled={busy}/>
    {draft.decision==='ready_for_conversion'&&<label className="wfa-template-review-check"><input type="checkbox" name="reviewCompleted" required checked={draft.reviewCompleted} onChange={e=>field('reviewCompleted',e.target.checked)} disabled={busy}/>{t('Confirmo la revisión y los derechos de reutilización. La conversión y activación siguen pendientes.','I confirm the review and reuse rights. Conversion and activation remain pending.')}</label>}
    <button type="submit" disabled={busy}>{t('Guardar revisión','Save review')}</button>
   </form>
   {current&&<><button type="button" disabled={busy} onClick={()=>setShowAdaptation(value=>!value)} aria-expanded={showAdaptation}>{showAdaptation?t('Ocultar adaptación','Hide adaptation'):t('Ver adaptaciones','View adaptations')}</button>
   {showAdaptation&&<TemplateImportAdaptation key={current.revision} archiveId={archive.id} category={current.current.category} style={current.current.style} lang={lang}/>}</>}
   {current&&<details><summary>{t('Historial de decisiones','Decision history')}</summary><ol>{[current.current,...current.history].map(item=><li key={item.revision}>{t('Revisión','Revision')} {item.revision} · {label(item.decision)} · {new Date(item.reviewedAt).toLocaleString(es?'es-PR':'en-US')}</li>)}</ol></details>}
  </>}
  <button type="button" disabled={busy} onClick={()=>void load()}>{t('Recargar revisión (descarta cambios sin guardar)','Reload review (discards unsaved changes)')}</button>
 </section>
}
