import {lazy,Suspense,useEffect,useId,useMemo,useRef,useState,type FormEvent} from 'react'
import {FACTORY_STYLES,getNativeTemplate} from '../shared/template-library.mjs'
import {getNativeCompositionCandidates,validateTemplateComposition,type NativeTemplateComposition,type NativeCompositionSelection,type NativeCompositionResource} from '../shared/template-composition.mjs'
import type {StorefrontSite} from './ClientStorefront'
import TemplateImportRelease from './TemplateImportRelease'

const StorefrontPreview=lazy(()=>import('./StorefrontPreview'))
type Lang='es'|'en'
type Design={templateSlug:string;style:string;templateOverrides:['style'];composition:NativeTemplateComposition|null}
type Adaptation={id:string;createdAt:string;currentReview:boolean;runtimeEligible:false;recipe:{archiveId:string;reviewRevision:number;name:string;category:string;design:Design;mappedSections:string[];unmappedSections:string[];sourceBehavior:'not_imported'}}
type Base={slug:string;name:string;category:string;defaultStyle:string}
type Detail={id:string;ready:boolean;reviewRevision:number;adaptations:Adaptation[];truncated:boolean;options:{bases:Base[];resources:NativeCompositionResource[]};runtimeEligible:false}
const endpoint='/.netlify/functions/admin-template-imports'
const sectionNames:Record<string,string>={navigation:'Navegación',hero:'Portada',catalog:'Catálogo',team:'Equipo',about:'Acerca de',gallery:'Galería',contact:'Contacto',footer:'Pie de página'}
const styleNames:Record<string,string>={Modern:'Moderno',Luxury:'Lujo',Minimal:'Minimalista',Bold:'Audaz',luxury:'Lujo',minimal:'Minimalista'}
function designFrom(value:unknown):Design|null{
 if(!value||typeof value!=='object')return null
 const d=value as Design
 if(!getNativeTemplate(d.templateSlug)||!FACTORY_STYLES.some(style=>style===d.style)||!Array.isArray(d.templateOverrides)||d.templateOverrides.length!==1||d.templateOverrides[0]!=='style')return null
 try{return {templateSlug:d.templateSlug,style:d.style,templateOverrides:['style'],composition:validateTemplateComposition(d.composition,d.templateSlug)}}catch{return null}
}
function isAdaptation(value:unknown,id:string):value is Adaptation{
 if(!value||typeof value!=='object')return false
 const a=value as Adaptation,r=a.recipe
 return a.runtimeEligible===false&&typeof a.currentReview==='boolean'&&/^[a-f0-9]{64}$/.test(a.id)&&Number.isFinite(Date.parse(a.createdAt))&&r?.archiveId===id&&
  Number.isSafeInteger(r.reviewRevision)&&typeof r.name==='string'&&typeof r.category==='string'&&Array.isArray(r.mappedSections)&&Array.isArray(r.unmappedSections)&&r.sourceBehavior==='not_imported'&&Boolean(designFrom(r.design))
}
function previewFixture(adaptation:Adaptation):StorefrontSite|null{
 const design=designFrom(adaptation.recipe.design)
 if(!design||!adaptation.currentReview)return null
 // No imported text, images, scripts, URLs, business data or commercial
 // defaults. ClientStorefront's existing preview mode renders native assets.
 return {
  siteId:'template-adaptation-preview',slug:'template-adaptation-preview',
  business:{name:'Template preview',nameEn:'Template preview',nameEs:'Vista previa de plantilla',category:adaptation.recipe.category,
   descriptionEn:'Sample text for evaluating the native layout. No content from the imported archive.',descriptionEs:'Texto de ejemplo para evaluar el diseño nativo. No contiene material del archivo importado.',galleryUrls:[],locations:[],hiddenSections:[]},
  design,features:{products:false,services:false,cart:false,bookings:false,maps:false,calls:false,whatsapp:false,social:false,form:false,calendar:false},
  catalog:[],employees:[],hours:{},paymentRules:{methods:{}},settings:{locale:'en',timezone:'America/Puerto_Rico'}
 }
}
async function request(id:string,signal:AbortSignal,body?:unknown,version?:string){
 const url=endpoint+'?'+new URLSearchParams({id,adaptation:'1',...(version?{version}:{})})
 const r=await fetch(url,{method:body?'PATCH':'GET',credentials:'same-origin',cache:'no-store',signal,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 const data=await r.json().catch(()=>null)
 if(!r.ok||data?.ok!==true)throw new Error(typeof data?.message==='string'?data.message:'Adaptation request failed.')
 return data
}
export default function TemplateImportAdaptation({archiveId,category,style,lang}:{archiveId:string;category:string;style:string;lang:Lang}){
 const id=useId(),es=lang==='es',t=(a:string,b:string)=>es?a:b,label=(v:string)=>es?(sectionNames[v]||styleNames[v]||v):v
 const pending=useRef<AbortController|null>(null),errorRef=useRef<HTMLParagraphElement>(null)
 const [detail,setDetail]=useState<Detail|null>(null),[base,setBase]=useState(''),[selection,setSelection]=useState<Record<string,string>>({})
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[preview,setPreview]=useState<Adaptation|null>(null),[device,setDevice]=useState<'desktop'|'tablet'|'mobile'>('mobile')
 const [version,setVersion]=useState('')
 const site=useMemo(()=>preview?previewFixture(preview):null,[preview])
 const candidates=getNativeCompositionCandidates()
 const motionLabel=(preset:NativeCompositionResource['motionPreset'])=>preset==='editorial-image-reveal-v1'?t('Revelado editorial nativo','Native editorial reveal'):preset==='gallery-image-reveal-v1'?t('Revelado de galería nativo','Native gallery reveal'):''
 async function run(action:(signal:AbortSignal)=>Promise<void>){
  if(pending.current)return
  const controller=new AbortController();pending.current=controller;setBusy(true);setError('');setNotice('')
  try{await action(controller.signal)}
  catch(e){if(!controller.signal.aborted){setError(es?'No se pudo completar la adaptación. Recarga y verifica la revisión actual.':e instanceof Error?e.message:'Adaptation request failed.');requestAnimationFrame(()=>errorRef.current?.focus())}}
  finally{if(pending.current===controller){pending.current=null;setBusy(false)}}
 }
 async function refresh(){
  await run(async signal=>{
   const next=await request(archiveId,signal)
   if(signal.aborted)return
   if(next.id!==archiveId||next.runtimeEligible!==false||!Number.isSafeInteger(next.reviewRevision)||typeof next.ready!=='boolean'||!Array.isArray(next.adaptations)||!next.adaptations.every((a:unknown)=>isAdaptation(a,archiveId))||!Array.isArray(next.options?.bases)||!Array.isArray(next.options?.resources))throw new Error('Invalid adaptation response.')
   const d=next as Detail
   setDetail(d);setSelection({});setPreview(null)
   const defaults=d.options.bases.filter(b=>getNativeTemplate(b.slug))
   setBase((defaults.find(b=>b.category===category&&b.defaultStyle===style)||defaults.find(b=>b.category===category)||defaults[0])?.slug||'')
  })
 }
 useEffect(()=>{void refresh();return()=>{pending.current?.abort();pending.current=null}},[])
 function readSelections():NativeCompositionSelection[]{
  return candidates.slots.flatMap(slot=>{
   const value=selection[slot];if(!value)return []
   const [resourceId,sourceTemplateSlug]=value.split('|')
   const resource=candidates.resources.find(r=>r.slot===slot&&r.id===resourceId&&r.sourceTemplates.includes(sourceTemplateSlug))
   return resource?[{slot,resourceId:resource.id,sourceTemplateSlug}]:[]
  })
 }
 async function create(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(!detail?.ready)return
  await run(async signal=>{
   const result=await request(archiveId,signal,{reviewRevision:detail.reviewRevision,baseTemplateSlug:base,selections:readSelections()})
   if(signal.aborted)return
   if(!isAdaptation(result.adaptation,archiveId))throw new Error('Invalid adaptation response.')
   const a=result.adaptation as Adaptation
   setDetail(old=>old?{...old,ready:a.currentReview,truncated:old.truncated||(old.adaptations.length>=20&&!old.adaptations.some(row=>row.id===a.id)),adaptations:[a,...old.adaptations.filter(x=>x.id!==a.id)].slice(0,20)}:old)
   setPreview(a.currentReview?a:null)
   setNotice(a.currentReview?(result.duplicate?t('La versión ya existía.','This version already existed.'):t('Versión de adaptación creada.','Adaptation version created.')):t('La revisión cambió. La versión no está disponible para vista previa.','The review changed. This version is not available for preview.'))
  })
 }
 async function showVersion(value:string){
  setPreview(null)
  await run(async signal=>{
   const result=await request(archiveId,signal,undefined,value)
   if(signal.aborted)return
   if(!isAdaptation(result.adaptation,archiveId)||result.adaptation.id!==value)throw new Error('Invalid adaptation response.')
   const a=result.adaptation as Adaptation
   if(!a.currentReview){setNotice(t('Esta versión no corresponde a la revisión actual.','This version does not match the current review.'));setDetail(old=>old?{...old,adaptations:old.adaptations.map(row=>row.id===a.id?a:row)}:old);return}
   setPreview(a)
  })
 }
 return <section className="wfa-template-adaptation" aria-labelledby={id+'-title'}>
  <h4 id={id+'-title'}>{t('Adaptación nativa y vista previa','Native adaptation and preview')}</h4>
  <p>{t('Selecciona una base y variantes nativas para aproximar el diseño revisado. Las variantes con movimiento utilizan efectos nativos de WebFactory. No se importa el código, las animaciones, el contenido ni las imágenes del ZIP. La vista previa utiliza recursos de demostración de WebFactory y no habilita la versión para Factory AI.','Select a native base and variants to approximate the reviewed design. Motion variants use native WebFactory effects. ZIP code, animations, content and images are not imported. The preview uses WebFactory demo resources and does not enable the version for Factory AI.')}</p>
  <button type="button" onClick={()=>void refresh()} disabled={busy}>{t('Actualizar versiones','Refresh versions')}</button>
  {busy&&<p role="status">{t('Procesando adaptación…','Processing adaptation…')}</p>}
  {error&&<p ref={errorRef} tabIndex={-1} role="alert">{error}</p>}
  {notice&&<p role="status">{notice}</p>}
  {detail&&!detail.ready&&<p>{t('La revisión actual no permite crear o previsualizar una versión.','The current review does not allow creating or previewing a version.')}</p>}
  {detail?.ready&&<form className="wfa-template-upload" onSubmit={create} method="post" action={endpoint} aria-labelledby={id+'-form'}>
   <h5 id={id+'-form'}>{t('Crear versión de adaptación','Create adaptation version')}</h5>
   <label htmlFor={id+'-base'}>{t('Plantilla base nativa','Native base template')}</label>
   <select id={id+'-base'} name="base" value={base} onChange={e=>setBase(e.target.value)} disabled={busy} required>
    {detail.options.bases.map(b=><option key={b.slug} value={b.slug}>{b.name} · {b.category===category?t('Categoría revisada','Reviewed category'):b.category} · {label(b.defaultStyle)}</option>)}
   </select>
   <p>{t('Estilo de la revisión: ','Reviewed style: ')}{label(style)}</p>
   {candidates.slots.map(slot=>{
    const resources=detail.options.resources.filter(r=>r.slot===slot)
    if(!resources.length)return null
    return <div className="wfa-template-upload" key={slot}><label htmlFor={id+'-'+slot}>{t('Variante de ','Variant for ')}{label(slot)}</label>
     <select id={id+'-'+slot} name={slot} value={selection[slot]||''} onChange={e=>setSelection(old=>({...old,[slot]:e.target.value}))} disabled={busy}>
      <option value="">{t('Conservar la base','Keep base')}</option>
      {resources.flatMap(r=>r.sourceTemplates.map(source=><option key={r.id+'|'+source} value={r.id+'|'+source}>{label(r.visualStyle)} · {getNativeTemplate(source)?.name||source}{r.motionPreset?' · '+motionLabel(r.motionPreset):''}</option>))}
     </select></div>
   })}
   <button type="submit" disabled={busy}>{t('Crear versión y previsualizar','Create version and preview')}</button>
  </form>}
  {detail?.adaptations.length? <ul className="wfa-template-adaptation-list">{detail.adaptations.map(a=><li key={a.id}>
   <strong>{getNativeTemplate(a.recipe.design.templateSlug)?.name} · {label(a.recipe.design.style)}</strong>
   <p>{t('Revisión','Review')} {a.recipe.reviewRevision} · {a.currentReview?t('Candidata privada','Private candidate'):t('Revisión desactualizada','Stale review')}</p>
   <p><code>{a.id}</code></p>
   {a.currentReview&&<button type="button" onClick={()=>void showVersion(a.id)} disabled={busy}>{t('Ver versión','View version')}</button>}
  </li>)}</ul>:detail&&<p>{t('No hay versiones de adaptación.','No adaptation versions yet.')}</p>}
  {detail?.truncated&&<p>{t('Se muestran hasta 20 versiones. Puedes consultar otra mediante su referencia.','Up to 20 versions are shown. Look up another by its reference.')}</p>}
  {detail&&<form className="wfa-template-upload" method="get" action={endpoint} onSubmit={e=>{e.preventDefault();void showVersion(version)}}><label htmlFor={id+'-version'}>{t('Consultar referencia de versión','Look up version reference')}</label><input id={id+'-version'} name="version" value={version} onChange={e=>setVersion(e.target.value.trim().toLowerCase())} pattern="[a-f0-9]{64}" maxLength={64} spellCheck={false} required disabled={busy}/><button type="submit" disabled={busy}>{t('Consultar versión','Find version')}</button></form>}
  {preview&&site&&<section className="wfa-template-adaptation-preview" aria-label={t('Vista previa nativa','Native preview')}>
   <h5>{t('Vista previa nativa','Native preview')}</h5>
   <p>{t('Secciones mapeadas: ','Mapped sections: ')}{preview.recipe.mappedSections.map(label).join(', ')||t('Ninguna; se conserva la base.','None; the base is retained.')}</p>
   {preview.recipe.design.composition?.selections.some(row=>candidates.resources.some(r=>r.id===row.resourceId&&r.motionPreset))&&<p>{t('Movimiento nativo: ','Native motion: ')}{preview.recipe.design.composition.selections.flatMap(row=>{const name=motionLabel(candidates.resources.find(r=>r.id===row.resourceId)?.motionPreset);return name?[name]:[]}).join(', ')}</p>}
   {preview.recipe.unmappedSections.length>0&&<p>{t('Secciones aún sin adaptación independiente: ','Sections not independently adapted: ')}{preview.recipe.unmappedSections.map(label).join(', ')}</p>}
   <p>{t('Comportamiento original no importado. Sin pagos ni reservas reales.','Original behavior not imported. No real payments or bookings.')}</p>
   <label htmlFor={id+'-device'}>{t('Dispositivo','Device')}</label>
   <select id={id+'-device'} value={device} onChange={e=>setDevice(e.target.value as typeof device)}><option value="mobile">{t('Móvil','Mobile')}</option><option value="tablet">Tablet</option><option value="desktop">{t('Escritorio','Desktop')}</option></select>
   <Suspense fallback={<p role="status">{t('Preparando vista previa…','Preparing preview…')}</p>}><StorefrontPreview key={preview.id} previewSite={site} lang={lang} device={device}/></Suspense>
   <button type="button" onClick={()=>setPreview(null)}>{t('Cerrar vista previa','Close preview')}</button>
  </section>}
  {detail&&<TemplateImportRelease archiveId={archiveId} selectedVersion={preview?.currentReview?preview.id:null} lang={lang}/>}
 </section>
}
