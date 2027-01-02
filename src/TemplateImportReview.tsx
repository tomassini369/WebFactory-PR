import {useEffect,useId,useRef,useState,type FormEvent} from 'react'
import TemplateImportAdaptation from './TemplateImportAdaptation'

type Lang='es'|'en'
type Decision='needs_review'|'ready_for_conversion'|'rejected'
type Draft={revision:number;name:string;category:string;style:string;sections:string[]}
type Review={revision:number;current:Draft&{decision:Decision;reviewedAt:string};history:Array<{revision:number;decision:Decision;reviewedAt:string}>;runtimeEligible:false}
type Detail={id:string;inventory:Array<{path:string;kind:string;bytes:number;signals:string[]}>;options:{categories:string[];styles:string[];sections:string[]};review:Review|null;runtimeEligible:false}
const endpoint='/.netlify/functions/admin-template-imports'
const esCategories:Record<string,string>={Restaurant:'Restaurante','Food Truck':'Food truck',Tattoo:'Tatuajes',Gym:'Gimnasio','Pet Care':'Mascotas',Photography:'Fotografía','Weddings & Events':'Bodas y eventos',Bakery:'Panadería',Tutoring:'Tutorías',Barber:'Barbería',Beauty:'Belleza',Wellness:'Bienestar',Retail:'Comercio', 'Professional Services':'Servicios profesionales','Real Estate':'Bienes raíces',Other:'Otro','Car Wash':'Lavado de autos',Landscaping:'Jardinería','Music Artist':'Artista musical','Auto Repair':'Mecánica','Care Services':'Servicios de cuido',Bartending:'Bartending',Catering:'Catering','DJ Services':'DJ',Construction:'Construcción','House Cleaning':'Limpieza','Roof Sealing':'Sellado de techos',Plumbing:'Plomería',Electrician:'Electricista','Auto Body':'Hojalatería',Cosmetology:'Cosmetología'}
const translations:Record<string,string>={Modern:'Moderno',Luxury:'Lujo',Minimal:'Minimalista',Bold:'Audaz',navigation:'Navegación',hero:'Portada',catalog:'Catálogo',team:'Equipo',about:'Acerca de',gallery:'Galería',contact:'Contacto',footer:'Pie de página',needs_review:'Borrador',ready_for_conversion:'Plantilla configurada',rejected:'Retirada',networkReference:'Referencia de red (no ejecutada)',cssAnimation:'Animación CSS',cssTransition:'Transición CSS',scrollMotion:'Movimiento al desplazar',scriptMotion:'Movimiento JavaScript',domEvents:'Eventos de interacción',svgAnimation:'Animación SVG',formMarkup:'Formulario',pages:'Páginas',styles:'Estilos',scripts:'Scripts',images:'Imágenes',data:'Datos',documents:'Documentos',fonts:'Fuentes'}
const english:Record<string,string>={needs_review:'Draft',ready_for_conversion:'Template configured',rejected:'Withdrawn',networkReference:'Network reference (not executed)',cssAnimation:'CSS animation',cssTransition:'CSS transition',scrollMotion:'Scroll motion',scriptMotion:'JavaScript motion',domEvents:'Interaction events',svgAnimation:'SVG animation',formMarkup:'Form markup'}
const errorEs:Record<string,string>={'Configuration changed. Reload before saving.':'La configuración cambió. Recarga antes de guardar.','Select at least one section.':'Selecciona al menos una sección.','Invalid template text.':'Revisa el nombre de la plantilla y su longitud.','Stored archive integrity check failed.':'Falló la verificación de integridad del archivo.','Complete the required template fields.':'Completa los campos requeridos.'}
function emptyDraft(name:string):Draft{return {revision:0,name:name.replace(/\.zip$/i,''),category:'',style:'',sections:[]}}
function draftFrom(review:Review|null,filename:string):Draft{
 if(!review)return emptyDraft(filename)
 const {revision,name,category,style,sections}=review.current
 return {revision,name,category,style,sections}
}
function isReview(value:unknown):value is Review{
 if(!value||typeof value!=='object')return false
 const r=value as Review,c=r.current
 return r.runtimeEligible===false&&Number.isSafeInteger(r.revision)&&r.revision>0&&Boolean(c)&&c.revision===r.revision&&typeof c.name==='string'&&['needs_review','ready_for_conversion','rejected'].includes(c.decision)&&Array.isArray(c.sections)&&Array.isArray(r.history)
}
async function request(id:string,signal:AbortSignal,draft?:Draft){
 const response=await fetch(endpoint+'?'+new URLSearchParams({id,review:'1'}),{method:draft?'PATCH':'GET',credentials:'same-origin',cache:'no-store',signal,...(draft?{headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)}:{})})
 const data=await response.json().catch(()=>null)
 if(!response.ok||data?.ok!==true)throw new Error(typeof data?.message==='string'?data.message:'Could not load or save the configuration.')
 return data
}
export default function TemplateImportReview({archive,lang,onClose}:{archive:{id:string;name:string};lang:Lang;onClose:()=>void}){
 const id=useId(),es=lang==='es',t=(a:string,b:string)=>es?a:b,label=(v:string)=>es?(esCategories[v]||translations[v]||v):(english[v]||v)
 const pending=useRef<AbortController|null>(null),errorRef=useRef<HTMLParagraphElement>(null)
 const [showAdaptation,setShowAdaptation]=useState(false)
 const [detail,setDetail]=useState<Detail|null>(null),[draft,setDraft]=useState<Draft>(()=>emptyDraft(archive.name)),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(false)
 const field=<K extends keyof Draft>(key:K,value:Draft[K])=>{setError('');setNotice(false);setDraft(old=>({...old,[key]:value}))}
 async function run(action:(signal:AbortSignal)=>Promise<void>){
  if(pending.current)return
  const controller=new AbortController();pending.current=controller;setBusy(true);setError('');setNotice(false)
  try{await action(controller.signal)}
  catch(e){if(!controller.signal.aborted){const message=e instanceof Error?e.message:'Could not load or save the configuration.';setError(es?(errorEs[message]||'No se pudo cargar o guardar la configuración. Intenta de nuevo.'):message);requestAnimationFrame(()=>errorRef.current?.focus())}}
  finally{if(pending.current===controller){pending.current=null;setBusy(false)}}
 }
 async function load(){
  await run(async signal=>{
   const next=await request(archive.id,signal)
   if(signal.aborted)return
   if(next.id!==archive.id||next.runtimeEligible!==false||!Array.isArray(next.inventory)||!next.options||![next.options.categories,next.options.styles,next.options.sections].every(Array.isArray)||next.review!==null&&!isReview(next.review))throw new Error('Invalid configuration response.')
   setDetail(next as Detail);setDraft(draftFrom(next.review,archive.name));setShowAdaptation(false)
  })
 }
 useEffect(()=>{void load();return ()=>{pending.current?.abort();pending.current=null}},[])
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(!detail)return
  if(!draft.sections.length){
   setError(t('Selecciona al menos una sección.','Select at least one section.'));requestAnimationFrame(()=>errorRef.current?.focus());return
  }
  await run(async signal=>{
   const result=await request(archive.id,signal,draft)
   if(signal.aborted)return
   if(!isReview(result.review))throw new Error('Invalid configuration response.')
   setDetail(old=>old?{...old,review:result.review}:old);setDraft(draftFrom(result.review,archive.name));setNotice(true);setShowAdaptation(true)
  })
 }
 const current=detail?.review,configured=current?.current.decision==='ready_for_conversion'
 const unchanged=configured&&draft.name.trim()===current.current.name&&draft.category===current.current.category&&draft.style===current.current.style&&
  draft.sections.length===current.current.sections.length&&draft.sections.every(section=>current.current.sections.includes(section))
 const signals=[...new Set(detail?.inventory.flatMap(row=>row.signals)||[])]
 return <section className="wfa-template-review" aria-labelledby={id+'-title'}>
  <h3 id={id+'-title'}>{t('Configurar plantilla','Configure template')} · {archive.name}</h3>
  <button type="button" disabled={busy} onClick={onClose}>{t('Cerrar configuración','Close configuration')}</button>
  {busy&&<p role="status">{t('Procesando configuración…','Processing configuration…')}</p>}
  {error&&<p role="alert" tabIndex={-1} ref={errorRef}>{error}</p>}
  {notice&&<p role="status">{t('Configuración guardada.','Configuration saved.')}</p>}
  {detail&&<>
   {current&&<p>{label(current.current.decision)}</p>}
   <p>{t('Elige las secciones que quieres adaptar con los recursos de WebFactory. El inventario muestra lo que se detectó al analizar el ZIP sin ejecutarlo.','Choose the sections to adapt with WebFactory resources. The inventory shows what the scanner found without running the ZIP.')}</p>
   <p>{signals.length?signals.map(label).join(' · '):t('No se detectaron indicios de movimiento o interacción.','No motion or interaction signals were detected.')}</p>
   <details><summary>{t('Inventario de archivos','File inventory')} ({detail.inventory.length})</summary>
    <ul className="wfa-template-review-files">{detail.inventory.map(file=><li key={file.path}><code>{file.path}</code><p>{label(file.kind)} · {new Intl.NumberFormat(es?'es-PR':'en-US').format(file.bytes)} bytes{file.signals.length?' · '+file.signals.map(label).join(' · '):''}</p></li>)}</ul>
   </details>
   <form onSubmit={save} method="post" action={endpoint} className="wfa-template-upload" aria-labelledby={id+'-classification'}>
    <h4 id={id+'-classification'}>{t('Detalles de la plantilla','Template details')}</h4>
    <label htmlFor={id+'-name'}>{t('Nombre de la plantilla','Template name')}</label>
    <input id={id+'-name'} name="name" value={draft.name} onChange={e=>field('name',e.target.value)} required maxLength={120} disabled={busy}/>
    <label htmlFor={id+'-category'}>{t('Categoría','Category')}</label>
    <select id={id+'-category'} name="category" value={draft.category} onChange={e=>field('category',e.target.value)} required disabled={busy}><option value="">{t('Selecciona una categoría','Choose a category')}</option>{detail.options.categories.map(value=><option key={value} value={value}>{label(value)}</option>)}</select>
    <label htmlFor={id+'-style'}>{t('Estilo visual','Visual style')}</label>
    <select id={id+'-style'} name="style" value={draft.style} onChange={e=>field('style',e.target.value)} required disabled={busy}><option value="">{t('Selecciona un estilo','Choose a style')}</option>{detail.options.styles.map(value=><option key={value} value={value}>{label(value)}</option>)}</select>
    <fieldset disabled={busy}><legend>{t('Secciones para adaptar (elige al menos una)','Sections to adapt (choose at least one)')}</legend>
     {detail.options.sections.map(section=><label className="wfa-template-review-check" key={section}><input type="checkbox" name="sections" value={section} checked={draft.sections.includes(section)} onChange={e=>field('sections',e.target.checked?[...draft.sections,section]:draft.sections.filter(value=>value!==section))}/>{label(section)}</label>)}
    </fieldset>
    {configured&&!unchanged&&<p>{t('Al guardar los cambios, las versiones anteriores dejarán de estar disponibles para nuevas páginas.','Saving changes will make previous versions unavailable for new pages.')}</p>}
    <button type="submit" disabled={busy||unchanged}>{t('Guardar configuración','Save configuration')}</button>
   </form>
   {unchanged&&<><button type="button" disabled={busy} onClick={()=>setShowAdaptation(value=>!value)} aria-expanded={showAdaptation}>{showAdaptation?t('Ocultar adaptación','Hide adaptation'):t('Ver adaptaciones','View adaptations')}</button>
   {showAdaptation&&<TemplateImportAdaptation key={current.revision} archiveId={archive.id} category={current.current.category} style={current.current.style} lang={lang}/>}</>}
   {current&&<details><summary>{t('Historial de cambios','Change history')}</summary><ol>{[current.current,...current.history].map(item=><li key={item.revision}>{t('Revisión','Revision')} {item.revision} · {label(item.decision)} · {new Date(item.reviewedAt).toLocaleString(es?'es-PR':'en-US')}</li>)}</ol></details>}
  </>}
  <button type="button" disabled={busy} onClick={()=>void load()}>{t('Recargar configuración (descarta cambios sin guardar)','Reload configuration (discards unsaved changes)')}</button>
 </section>
}
