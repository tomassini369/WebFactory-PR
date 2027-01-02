import {missingServiceArea} from '../shared/service-mode.mjs'
import {ServiceCoverage} from './ServiceCoverage'
import {factorySession,restoreFiles} from './factory-session'
import {useEffect,useLayoutEffect,useRef,useState,type Dispatch,type SetStateAction,type ReactNode} from 'react'
import {applyFactoryProposal,type Proposal} from './BuilderAiAssistant'
import type {BuilderAsset,BuilderState} from './WebFactoryBuilder'
import {useWorkspaceFetch} from './training/workspace-services'
import './vs-prompt'
import type {VsPrompt} from './vs-prompt'
import {siteCanPublishMusic,musicTrackLimit} from '../shared/site-music.mjs'
import {BUSINESS_WEEK} from '../shared/business-hours.mjs'
import {readFactoryReply} from '../shared/factory-stream.mjs'
import factoryBrand from './factory-ai-welcome.jpeg'
import './factory-ai.css'
import {FoodExtras} from './FoodExtras'
import FactoryTemplate from './FactoryTemplate'
import PageColors from './PageColors'
import {MotionContext,MotionControls,slots,type Layers} from './RestaurantMotion'
import FactoryPhoto,{canEdit} from './FactoryPhoto'
import FactoryViewControls,{FactoryActionButton} from './FactoryViewControls'

type Lang='es'|'en'
type Message={role:'user'|'assistant';text:string;status?:string}
// Older drafts may contain the former usage prefix. Keep useful change labels.
function cleanStatus(row:Message):Message{
 if(row.role!=='assistant'||!row.status)return row
 return {...row,status:row.status.replace(/^\s*[\d,.]+\s+tokens\s*[·•]\s*[\d,.]+\s+(?:estimated credits|créditos estimados)(?:\s*[·•]\s*)?/i,'')}
}
type LocalAsset={file:File;url:string}
async function imagePreview(file:File){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))return undefined
 let bitmap:ImageBitmap|undefined,url:string|undefined
 try{
  // Native decoder where available; a Blob-backed image is the WebKit fallback.
  try{if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(file)}catch{}
  let source:CanvasImageSource,width:number,height:number
  if(bitmap){source=bitmap;width=bitmap.width;height=bitmap.height}
  else{
   url=URL.createObjectURL(file);const img=new Image()
   await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error('Image preview unavailable'));img.src=url!})
   source=img;width=img.naturalWidth;height=img.naturalHeight
  }
  if(!width||!height)return undefined
  const ratio=Math.min(1,480/Math.max(width,height)),canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio))
  const ctx=canvas.getContext('2d');if(!ctx)return undefined
  ctx.drawImage(source,0,0,canvas.width,canvas.height)
  const data=canvas.toDataURL('image/jpeg',.55).split(',')[1]
  return data&&data.length<=100000?data:undefined
 }catch{return undefined}finally{bitmap?.close();if(url)URL.revokeObjectURL(url)}
}
function assignAsset(now:BuilderState,asset:LocalAsset,target:string):BuilderState{
 if(asset.file.type==='audio/mpeg'){
  if(target!=='music'||!siteCanPublishMusic(now)||(now.music?.tracks.length||0)>=musicTrackLimit||now.music?.tracks.some(track=>track.audioUrl===asset.url))return now
  const id=crypto.randomUUID(),track={id,title:asset.file.name.replace(/\.mp3$/i,'').slice(0,120)||'Track',audioUrl:asset.url,coverUrl:''}
  return {...now,music:{tracks:[...(now.music?.tracks||[]),track],autoplay:now.music?.autoplay||false,welcomeId:now.music?.welcomeId||id}}
 }
 if(!asset.file.type.startsWith('image/'))return now
 if(target.startsWith('employee:'))return now.team.some(member=>member.id===target.slice(9))?{...now,team:now.team.map(member=>member.id===target.slice(9)?{...member,photoUrl:asset.url}:member)}:now
 if(target.startsWith('cover:'))return now.music?.tracks.some(track=>track.id===target.slice(6))?{...now,music:{...now.music,tracks:now.music.tracks.map(track=>track.id===target.slice(6)?{...track,coverUrl:asset.url}:track)}}:now
 if(target==='logo'||target==='hero')return {...now,business:{...now.business,[target]:asset.url}}
 if(target==='gallery')return (now.business.gallery||[]).length<100?{...now,business:{...now.business,gallery:[...(now.business.gallery||[]),asset.url]}}:now
 return now.catalog.some(item=>item.id===target)?{...now,catalog:now.catalog.map(item=>item.id===target?{...item,image:asset.url}:item)}:now
}
function usedMedia(state:BuilderState){
 return new Set([state.business.logo,state.business.hero,...(state.business.gallery||[]),...state.catalog.map(row=>row.image),...state.team.map(row=>row.photoUrl),...(state.music?.tracks.flatMap(row=>[row.audioUrl,row.coverUrl])||[])].filter(Boolean))
}
function clearMedia(now:BuilderState,target:string):BuilderState{
 if(target==='logo')return {...now,business:{...now.business,logo:'',logoAssetKey:'',logoAssetName:'',logoAssetType:''}}
 if(target==='hero')return {...now,business:{...now.business,hero:'',heroAssetKey:'',heroAssetName:'',heroAssetType:''}}
 if(target==='gallery')return {...now,business:{...now.business,gallery:[],galleryAssets:[]}}
 if(target.startsWith('employee:'))return now.team.some(row=>row.id===target.slice(9))?{...now,team:now.team.map(row=>row.id===target.slice(9)?{...row,photoUrl:'',photoAssetKey:''}:row)}:now
 if(now.music&&target.startsWith('cover:')&&now.music.tracks.some(row=>row.id===target.slice(6)))return {...now,music:{...now.music,tracks:now.music.tracks.map(row=>row.id===target.slice(6)?{...row,coverUrl:''}:row)}}
 if(now.music&&target.startsWith('track:')&&now.music.tracks.some(row=>row.id===target.slice(6))){
  const tracks=now.music.tracks.filter(row=>row.id!==target.slice(6))
  return {...now,music:{...now.music,tracks,welcomeId:tracks.some(row=>row.id===now.music?.welcomeId)?now.music.welcomeId:tracks[0]?.id||''}}
 }
 return now.catalog.some(row=>row.id===target)?{...now,catalog:now.catalog.map(row=>row.id===target?{...row,image:'',imageAssetKey:'',imageName:'',imageType:''}:row)}:now
}
type ReviewProps={language:Lang;prepareAssets:()=>Promise<BuilderState>;onBack:()=>void;onCreated:()=>void;onFinalizing:(value:boolean)=>void}
type Snapshot={
 state:BuilderState;draftId:string;messages:Message[];undo:BuilderState[];language:Lang;portalLanguage?:Lang
 pending:File[];view:'split'|'chat'|'preview'
 assets:LocalAsset[];attachments:LocalAsset[];questions:string[];review:boolean;busy:boolean
 suggested?:{url:string;subject:string;outline?:[number,number][]}
}
type Props={draftId:{current:string};state:BuilderState;setState:Dispatch<SetStateAction<BuilderState>>;lang:Lang;lockedEmail:boolean;blocked:boolean;upload:(file:File,id:string)=>Promise<BuilderAsset>;preview:ReactNode;previewControls:ReactNode;renderReview:(props:ReviewProps)=>ReactNode;notice?:ReactNode;markSessionEnded?:()=>void
 /** Set when the owner arrived with a template from the gallery. */
 chosenTemplate?:{change:(state:BuilderState,slug:string,look?:string)=>BuilderState}}
export default function FactoryConversation({draftId,state,setState,lang,lockedEmail,blocked,upload,preview,previewControls,renderReview,notice,markSessionEnded,chosenTemplate}:Props){
 const fetch=useWorkspaceFetch()
 const coverageEditor=useRef<HTMLDetailsElement>(null)
 function reviewBusiness(){
  const editor=coverageEditor.current
  if(editor&&missingServiceArea(state.business)){
   editor.open=true
   const towns=editor.querySelector('details')
   if(towns)towns.open=true
   const target=towns?.querySelector('summary')||editor.querySelector('summary')
   target?.focus({preventScroll:true})
   target?.scrollIntoView({block:'center'})
   return
  }
  setReview(true)
 }
 const host=useRef<HTMLDivElement>(null), composer=useRef<VsPrompt|null>(null), bottom=useRef<HTMLDivElement>(null)
 const [messages,setMessages]=useState<Message[]>([])
 const [language,setLanguage]=useState<Lang>(lang)
 const languageRevision=useRef(0)
 useEffect(()=>{languageRevision.current++;setLanguage(lang)},[lang])
 const [finalizing,setFinalizing]=useState(false)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[review,setReview]=useState(false),[view,setView]=useState<'split'|'chat'|'preview'>('split')
 const [attachments,setAttachments]=useState<LocalAsset[]>([])
 // The animated cover belongs to the classic design: a page style brings its own cover.
 const layers=state.design.pageStyle?null:state.business.motionUrls??(state.design.templateSlug==='mesa-viva'?{}:null)
 const setLayers=(next:Layers|null)=>apply({...state,business:{...state.business,motionUrls:next},
  design:!next&&state.design.templateSlug==='mesa-viva'?{...state.design,templateSlug:'brisa-cocina',pageStyle:'',composition:null}:{...state.design,pageStyle:next?'':state.design.pageStyle}})
 const [editor,setEditor]=useState(false)
 const [suggested,setSuggested]=useState<{url:string;subject:string;outline?:[number,number][]}>()
 const hasPhotos=attachments.some(a=>canEdit(a.file))
 useEffect(()=>{
  if(!hasPhotos)return
  const controller=new AbortController()
  const refresh=()=>{void fetch('/.netlify/functions/factory-photo',{signal:controller.signal,cache:'no-store'})
   .then(async res=>{const ok=res.ok&&(await res.json()).code==='capability';if(!controller.signal.aborted)setEditor(ok)})
   .catch(()=>{if(!controller.signal.aborted)setEditor(false)})}
  refresh()
  window.addEventListener('focus',refresh)
  return ()=>{controller.abort();window.removeEventListener('focus',refresh)}
 },[fetch,hasPhotos])
 const [questions,setQuestions]=useState<string[]>([])
 const [narrow,setNarrow]=useState(()=>window.matchMedia('(max-width: 767px)').matches)
 useEffect(()=>{const media=window.matchMedia('(max-width: 767px)');const sync=()=>setNarrow(media.matches);sync();media.addEventListener('change',sync);return()=>media.removeEventListener('change',sync)},[])
 const visibleView=narrow&&view==='split'?'chat':view
 const [provisional,setProvisional]=useState<{language:Lang;text:string}|null>(null)
 const [scheduleOpen,setScheduleOpen]=useState(false),[scheduleDays,setScheduleDays]=useState<string[]>([]),[scheduleStart,setScheduleStart]=useState(''),[scheduleEnd,setScheduleEnd]=useState('')
 function changeSchedule(){
  if(!scheduleDays.length||!scheduleStart||!scheduleEnd||scheduleStart>=scheduleEnd)return
  const next={...stateRef.current,hours:Object.fromEntries(BUSINESS_WEEK.map(day=>[day.es,{enabled:scheduleDays.includes(day.es),open:scheduleStart,close:scheduleEnd}]))}
  apply(next);addMessage({role:'user',text:(es?'Horario general: ':'Business hours: ')+scheduleDays.join(', ')+' '+scheduleStart+'–'+scheduleEnd});setScheduleOpen(false)
 }
 const undo=useRef<BuilderState[]>([]), assets=useRef<LocalAsset[]>([]), uploads=useRef(new Map<string,BuilderAsset>()), request=useRef<AbortController|null>(null), finished=useRef(false)
 const es=language==='es', t=(spanish:string,english:string)=>es?spanish:english
 const stateRef=useRef(state);stateRef.current=state
 const handler=useRef<(value:string,files:File[])=>boolean>(()=>false)

 const [pending,setPending]=useState<File[]>([])
 const [session]=useState(()=>factorySession<Snapshot>())
 const [storage,setStorage]=useState<'loading'|'saving'|'saved'|'error'|'empty'>('loading')
 const loaded=storage!=='loading'
 const sequence=useRef(0)
 useEffect(()=>{
  if(blocked||loaded)return
  let active=true
  const revision=languageRevision.current
  session.open().then(data=>{
   if(!active)return
   if(data){
    const saved=restoreFiles(data)
    draftId.current=saved.draftId
    assets.current=saved.assets
    undo.current=saved.undo
    setView(saved.view);setPending(saved.pending||[])
    setState(saved.state)
    if(revision===languageRevision.current&&saved.portalLanguage===lang)setLanguage(saved.language)
    setMessages(saved.messages.map(cleanStatus))
    setReview(saved.review);setSuggested(saved.suggested);setQuestions(saved.questions)
    setAttachments(saved.assets.filter(a=>saved.attachments.some(row=>row.url===a.url)))
    if(saved.busy)setError(t('La respuesta se interrumpió. Vuelve a enviar la solicitud.','The reply was interrupted. Please send the request again.'))
   }
   setStorage(data?'saved':'empty')
  }).catch(()=>{if(active)setStorage('error')})
  return ()=>{active=false}
 },[blocked,loaded,session])
 // Layout effect: a change and its "Saving…" appear together, never under the previous "Saved".
 useLayoutEffect(()=>{
  if(!loaded||blocked||finished.current||(!messages.length&&!assets.current.length&&!review&&!undo.current.length&&!state.business.motionUrls&&!pending.length&&storage==='empty'))return
  const id=++sequence.current
  setStorage('saving')
  session.save({state,view,pending,portalLanguage:lang,draftId:draftId.current,messages,language,assets:assets.current,attachments,
   questions,review,busy,suggested,undo:undo.current}).then(()=>{
    if(sequence.current===id)setStorage('saved')
   }).catch(()=>{if(sequence.current===id)setStorage('error')})
 },[loaded,session,pending,view,lang,blocked,state,messages,language,attachments,questions,review,busy,suggested])
 async function endSession(){
  finished.current=true;request.current?.abort();markSessionEnded?.()
  await session.discard()
 }
 function returnUnused(before:BuilderState,after:BuilderState){
  const old=usedMedia(before),used=usedMedia(after)
  const released=assets.current.filter(a=>old.has(a.url)&&!used.has(a.url))
  if(released.length)setAttachments(rows=>[...rows,...released.filter(a=>!rows.some(row=>row.url===a.url))])
 }
 function apply(next:BuilderState){const before=stateRef.current;undo.current=[...undo.current.slice(-9),before];returnUnused(before,next);stateRef.current=next;setState(next)}
 function undoLast(){
  const previous=undo.current.pop();if(!previous)return
  const before=stateRef.current;returnUnused(before,previous)
  const used=usedMedia(previous);setAttachments(rows=>rows.filter(row=>!used.has(row.url)))
  stateRef.current=previous;setState(previous);addMessage({role:'assistant',text:t('Se deshicieron los últimos cambios del borrador.','The last draft changes were undone.')})
 }
 const addMessage=(message:Message)=>setMessages(rows=>[...rows,message])
 async function submit(value:string,files:File[]){
  const revision=languageRevision.current
  const message=value.trim()
  const newAssets=files.map(file=>({file,url:URL.createObjectURL(file)}))
  assets.current.push(...newAssets);setAttachments(rows=>[...rows,...newAssets])
  // Carry unassigned media into follow-up turns; stable indexes identify files only within this request.
  const turnAssets=[...newAssets,...attachments].slice(0,10)
  const visualAssets=new Set(turnAssets.filter(a=>canEdit(a.file)).slice(0,5))
  if(!message&&!files.length)return
  const outgoing={role:'user' as const,text:[message,...files.map(f=>'📎 '+f.name)].filter(Boolean).join('\n')}
  addMessage(outgoing);setError('');setProvisional(null)
  
  const controller=new AbortController();request.current=controller;setBusy(true)
  try{
   const draft=stateRef.current
   // Configuration, metadata, and small image previews; no account tokens or original uploads.
   const {logo,hero,motionUrls,motionAssetKeys,gallery,galleryAssets,logoAssetKey,heroAssetKey,...business}=draft.business
   const result=await fetch('/api/builder-ai',{method:'POST',headers:{'Content-Type':'application/json','Accept':'text/event-stream'},signal:controller.signal,body:JSON.stringify({mode:'conversation',language,templateChosen:Boolean(chosenTemplate&&state.design.templateSlug),prompt:message||t('Revisa los archivos adjuntos según el tipo disponible y pregúntame cómo utilizarlos.','Review the attached files according to their supported type and ask how to use them.'),history:messages.slice(-24).map(({role,text})=>({role,text})),attachments:await Promise.all(turnAssets.map(async asset=>({name:asset.file.name,type:asset.file.type,preview:visualAssets.has(asset)?await imagePreview(asset.file):undefined,document:asset.file.type.startsWith("text/")?(await asset.file.text()).slice(0,12000):undefined}))),current:{business,design:draft.design,features:draft.features,hours:draft.hours,payments:{methods:draft.payments.methods,productPayment:draft.payments.productPayment,bookingPayment:draft.payments.bookingPayment,bookingDepositPercent:draft.payments.bookingDepositPercent,sendCustomerReceipt:draft.payments.sendCustomerReceipt,allowTips:draft.payments.allowTips},policies:draft.business.policies,catalog:draft.catalog.map(({image,imageAssetKey,...item})=>item),team:draft.team.map(({photoUrl,photoAssetKey,...member})=>member),music:draft.music?.tracks.map(({id,title})=>({id,title}))}})})
   if(result.status===429&&(await result.clone().json().catch(()=>null))?.code==='MONTH_LIMIT')throw Error('MONTH_LIMIT')
   const proposal:Proposal & {photoSubject?:{index:number;subject:string;outline?:[number,number][]}}=await readFactoryReply(result,part=>{if(!controller.signal.aborted)setProvisional(part)})
   if(controller.signal.aborted)throw Error('FACTORY_CANCELLED')
   let next=applyFactoryProposal(stateRef.current,proposal,lockedEmail,true)
   if(next.design.templateSlug!==stateRef.current.design.templateSlug&&next.design.templateSlug!=='mesa-viva'&&next.design.templateSlug!=='brisa-cocina')
    next={...next,business:{...next.business,motionUrls:undefined,motionAssetKeys:undefined}}
   for(const target of proposal.clearMediaTargets||[])next=clearMedia(next,target)
   const assigned=new Set<string>(),unapplied:string[]=[]
   const suggestion=proposal.photoSubject
   const source=suggestion&&turnAssets[suggestion.index]
   if(suggestion&&source&&canEdit(source.file))setSuggested({url:source.url,subject:suggestion.subject,outline:suggestion.outline})
   for(const assignment of proposal.mediaAssignments||[]){const asset=turnAssets[assignment.index];if(asset===source)continue;if(!asset||assigned.has(asset.url))continue;const updated=assignAsset(next,asset,assignment.target);if(updated!==next){next=updated;assigned.add(asset.url)}else unapplied.push(asset.file.name)}
   const processedDocuments=new Set(turnAssets.filter(row=>row.file.type.startsWith('text/')).map(row=>row.url))
   setAttachments(rows=>rows.filter(row=>!assigned.has(row.url)&&!processedDocuments.has(row.url)))
   const before=stateRef.current
   const changed=JSON.stringify(next)!==JSON.stringify(before)
   if(changed)apply(next)
   const replyLang=proposal.language??language
   if(languageRevision.current===revision)setLanguage(replyLang)
   const qs=proposal.questions||[];setQuestions(qs)
   const reply=proposal.reply|| (replyLang==='es'?proposal.summaryEs:proposal.summaryEn)
   const labels=([['business','Negocio','Business'],['design','Diseño','Design'],['features','Funciones','Features'],['catalog','Catálogo','Catalog'],['team','Equipo','Team'],['hours','Horarios','Hours'],['payments','Pagos','Payments'],['music','Música','Music']] as const).filter(([key])=>JSON.stringify(before[key])!==JSON.stringify(next[key])).map(([,spanish,english])=>replyLang==='es'?spanish:english)
   const status=[labels.length?(replyLang==='es'?'Borrador actualizado: ':'Draft updated: ')+labels.join(', '):'',unapplied.length?(replyLang==='es'?'No se pudo asignar: ':'Could not assign: ')+unapplied.join(', '):''].filter(Boolean).join(' · ')
   addMessage({role:'assistant',text:[reply,...qs.filter(q=>!reply?.includes(q))].filter(Boolean).join('\n\n')|| (replyLang==='es'?'¿Qué deseas configurar a continuación?':'What would you like to configure next?'),status})
  }catch(e){
   // No failed or cancelled response is kept as authoritative context. Preserve the
   // original message and pending attachments so a retry does not duplicate them.
   setMessages(rows=>rows.filter(row=>row!==outgoing))
   if(controller.signal.aborted)setError(t('Solicitud detenida. No se aplicaron cambios.','Request stopped. No changes were applied.'))
   else if(e instanceof Error&&e.message==='MONTH_LIMIT')setError(t('Se alcanzó el límite mensual de Factory AI. Conservamos tu borrador.','Factory AI reached its monthly limit. Your draft is unchanged.'))
   else setError(e instanceof Error&&e.message==='FACTORY_UNAVAILABLE'?t('Factory AI no está disponible en este entorno. No se aplicaron cambios.','Factory AI is not available in this environment. No changes were applied.'):e instanceof Error&&e.message==='FACTORY_LIMIT'?t('Límite temporal. Intenta nuevamente más tarde.','Temporary limit. Try again later.'):t('No se aplicaron cambios de esta solicitud. Intenta nuevamente.','No changes from this request were applied. Please try again.'))
   if(composer.current)composer.current.value=message
  }
  finally{if(request.current===controller){request.current=null;setProvisional(null);setBusy(false)}}
 }
 handler.current=(value,files)=>{
  if(!loaded||request.current||blocked||review)return false
  if(files.length&&attachments.length+files.length>10){setError(t('Asigna o retira archivos pendientes antes de añadir más (máximo 10).','Assign or remove pending files before adding more (maximum 10).'));return false}
  if(assets.current.length+files.length>100||assets.current.reduce((sum,a)=>sum+a.file.size,0)+files.reduce((sum,f)=>sum+f.size,0)>80*1024*1024){setError(t('La sesión admite hasta 100 archivos y 80 MB en total.','This session supports up to 100 files and 80 MB total.'));return false}
  try{session.text=''}catch{setStorage('error')}
  void submit(value,files);return true
 }
 useEffect(()=>{
  const target=host.current;if(!target)return
  const input=document.createElement('vs-prompt') as VsPrompt
  composer.current=input;target.append(input)
  const listener=(event:Event)=>{const {value,files}=(event as CustomEvent).detail;if(!handler.current(value,files))event.preventDefault()}
  input.addEventListener('submit',listener)
  const onFiles=()=>setPending(input.files)
  const onText=()=>{try{session.text=input.value}catch{setStorage('error')}}
  input.addEventListener('wf-files',onFiles)
  input.addEventListener('input',onText)
  return()=>{input.removeEventListener('wf-files',onFiles);input.removeEventListener('input',onText);input.removeEventListener('submit',listener);input.remove();composer.current=null}
 },[])
 useEffect(()=>{const input=composer.current;if(!input)return;input.setAttribute('lang',language);input.toggleAttribute('active',busy);input.toggleAttribute('disabled',!loaded||busy||blocked||review)},[loaded,language,busy,blocked,review])
 useEffect(()=>{
  if(!loaded||!composer.current)return
  try{composer.current.value=session.text}catch{setStorage('error')}
  if(pending.length)composer.current.addFiles(pending)
 },[loaded])
 useEffect(()=>{if(messages.length||busy||attachments.length)bottom.current?.scrollIntoView({block:'nearest'})},[messages,busy,attachments,provisional])
 useEffect(()=>()=>{request.current?.abort();assets.current.forEach(a=>URL.revokeObjectURL(a.url));assets.current=[];uploads.current.clear()},[])
 useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(!finished.current&&(storage==='error'||storage==='saving'||finalizing)&&(messages.length||assets.current.length||pending.length||composer.current?.value)){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',warn);const navigate=(e:MouseEvent)=>{const a=e.target instanceof Element?e.target.closest('a[href]') as HTMLAnchorElement|null:null;if(!a||a.target==='_blank'||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||finished.current||(!messages.length&&!assets.current.length))return;const dest=new URL(a.href);if(dest.origin===location.origin&&dest.pathname===location.pathname&&dest.search===location.search)return;if(!window.confirm(t('¿Salir y descartar la sesión?','Leave and discard this session?'))){e.preventDefault();e.stopImmediatePropagation()}else{void endSession()}};document.addEventListener('click',navigate,true);const restored=(e:PageTransitionEvent)=>{if(e.persisted)window.location.reload()};window.addEventListener('pageshow',restored);return()=>{window.removeEventListener('beforeunload',warn);window.removeEventListener('pageshow',restored);document.removeEventListener('click',navigate,true)}},[messages.length,language,storage,finalizing,pending.length])
 const assign=(asset:LocalAsset,target:string)=>{
  if(busy||review||!target)return
  const now=stateRef.current
  if(target==='gallery'&&(now.business.gallery||[]).length>=100){setError(t('La galería admite hasta 100 imágenes.','The gallery supports up to 100 images.'));return}
  const next=assignAsset(now,asset,target)
  if(next===now){setError(t('Este destino no admite el archivo o alcanzó su límite.','This destination does not support that file or has reached its limit.'));return}
  apply(next);setAttachments(rows=>rows.filter(row=>row.url!==asset.url))
  addMessage({role:'assistant',text:t('Archivo añadido a la vista previa.','File added to the preview.')})
 }
 const prepareAssets=async()=>{
  const result=structuredClone(stateRef.current)
  async function get(url:string|undefined,id:string){
   if(!url)return null
   const found=assets.current.find(a=>a.url===url);if(!found)return null
   const cached=uploads.current.get(url);if(cached)return cached
   const saved=await upload(found.file,id);uploads.current.set(url,saved);return saved
  }
  for(const key of ['logo','hero'] as const){const item=await get(result.business[key],key);if(item){result.business[key==='logo'?'logoAssetKey':'heroAssetKey']=item.assetKey;result.business[key==='logo'?'logoAssetName':'heroAssetName']=item.fileName;result.business[key==='logo'?'logoAssetType':'heroAssetType']=item.contentType}}
  if(layers){
   const keys:Layers={}
   for(const slot of slots){
    const url=layers[slot];if(!url)continue
    const item=await get(url,'motion-'+slot)
    if(!item?.assetKey)throw Error(t('Revisa las fotos de la portada.','Check cover photos.'))
    keys[slot]=item.assetKey
   }
   result.business.motionAssetKeys=keys
  }
  delete result.business.motionUrls
  result.business.galleryAssets=[]
  for(const [i,url] of (result.business.gallery||[]).entries()){const item=await get(url,'gallery-'+i);if(item)result.business.galleryAssets.push(item)}
  for(const row of result.catalog){const item=await get(row.image,'catalog-'+row.id);if(item){row.imageAssetKey=item.assetKey;row.imageName=item.fileName;row.imageType=item.contentType}}
  for(const row of result.team){const item=await get(row.photoUrl,'employee-'+row.id);if(item)row.photoAssetKey=item.assetKey}
  if(result.music&&siteCanPublishMusic(result)){
   const tracks=[]
   for(const row of result.music.tracks){const item=await get(row.audioUrl,'track-'+row.id);if(!item)throw Error('Missing audio asset');const cover=await get(row.coverUrl,'cover-'+row.id);tracks.push({id:row.id,title:row.title,audioAssetKey:item.assetKey,coverAssetKey:cover?.assetKey})}
   result.musicDraftAssets={tracks,autoplay:result.music.autoplay,welcomeId:result.music.welcomeId}
  }
  return result
 }
 const reset=async()=>{
  if(!window.confirm(t('¿Descartar esta sesión y comenzar de cero?','Discard this session and start over?')))return
  await endSession();window.location.reload()
 }
 return <div className="factory-workspace" data-view={visibleView}>
  <header className="factory-top"><FactoryViewControls lang={language} narrow={narrow} view={visibleView} onView={setView} onReset={reset} resetDisabled={finalizing||(!loaded&&!blocked)}/></header>
  <div className="factory-columns">
   <section className="factory-chat" aria-label="Factory AI">
    {notice}
    {chosenTemplate&&!review&&<FactoryTemplate es={es} state={state} disabled={!loaded||busy||blocked} change={(slug,look)=>apply(chosenTemplate.change(stateRef.current,slug,look))}/>}
    {!review&&loaded&&(state.design.templateSlug||state.business.name)&&<details className="factory-template factory-colors"><summary>{t('Colores, claro y oscuro','Colors, light and dark')}</summary><PageColors design={state.design} logo={state.business.logo} lang={language} disabled={busy||blocked} onChange={(design,first)=>{const next={...stateRef.current,design};if(first)apply(next);else{stateRef.current=next;setState(next)}}}/></details>}
    <div className="factory-messages" role="log" aria-label={t('Conversación','Conversation')} aria-live="polite">
     {!messages.length&&<div className="factory-welcome"><img className="factory-wordmark" src={factoryBrand} width={1536} height={1024} alt="Factory AI by WebFactory PR"/>{chosenTemplate?<><h2>{t('El diseño ya está. Faltan tus datos.','The design is ready. Now your details.')}</h2><p>{t('¿Cómo se llama tu negocio y qué ofreces? Si tienes los precios a mano, inclúyelos.','What is your business called and what do you offer? Include your prices if you have them handy.')}</p></>:<><h2>{t('¿Qué vamos a crear hoy?','What are we creating today?')}</h2><p>{t('Cuéntame sobre tu negocio y cómo quieres que se vea tu página.','Tell me about your business and how you want your website to look.')}</p></>}<small>{t('La IA procesa el texto y vistas reducidas de imágenes. No compartas contraseñas ni datos privados de clientes.','AI processes text and small image previews. Never share passwords or private customer data.')}</small></div>}
     {messages.map((row,i)=><div className={'factory-message '+row.role} key={i}><span className="factory-author">{row.role==='assistant'?'Factory AI':t('Tú','You')}</span><p>{row.text}</p>{row.status&&<small>{row.status}</small>}</div>)}
     {busy&&provisional&&<div className="factory-message assistant factory-provisional" aria-hidden="true" lang={provisional.language}><span className="factory-author">Factory AI</span><p>{provisional.text}</p></div>}
     {!!attachments.length&&<div className="factory-attachments"><strong>{t('Asignar archivos','Assign files')}</strong>{attachments.map(asset=><div className="factory-attachment" key={asset.url}>{asset.file.type.startsWith("image/")?<img src={asset.url} alt=""/>:<span aria-hidden="true">♫</span>}<span>{asset.file.name}</span>{asset.file.type.startsWith('text/')?<small>{t('Texto para analizar','Text for analysis')}</small>:<select disabled={busy||review} value="" aria-label={t('Destino del archivo','File destination')} onChange={e=>assign(asset,e.target.value)}><option value="">{t('Usar como…','Use as…')}</option>{asset.file.type==='audio/mpeg'?<option value="music" disabled={!siteCanPublishMusic(state)}>{t('Reproductor (Artist/DJ)','Music player (Artist/DJ)')}</option>:<><option value="logo">Logo</option><option value="hero">{t('Portada','Cover')}</option><option value="gallery">{t('Galería','Gallery')}</option>{state.catalog.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}{state.team.map(member=><option key={member.id} value={'employee:'+member.id}>{member.name}</option>)}{state.music?.tracks.map(track=><option key={track.id} value={'cover:'+track.id}>{t('Portada: ','Cover: ')+track.title}</option>)}</>}</select>}<button disabled={busy||review} aria-label={t('Quitar archivo','Remove file')} onClick={()=>setAttachments(rows=>rows.filter(row=>row.url!==asset.url))}>×</button></div>)}</div>}
     {!review&&(layers||state.design.templateSlug==='brisa-cocina'||state.business.category?.toLowerCase()==='restaurant')&&
      <MotionControls es={es} layers={layers} disabled={!loaded||busy||blocked} update={setLayers}
       photos={assets.current.filter(a=>canEdit(a.file)&&(attachments.includes(a)||usedMedia(state).has(a.url)||Object.values(layers||{}).includes(a.url)))}/>}
     {hasPhotos&&!review&&<div className="factory-attachments">{attachments.filter(a=>canEdit(a.file)).map(asset=>
      <FactoryPhoto paid={editor} outline={suggested?.url===asset.url?suggested.outline:undefined} key={asset.url} source={asset} disabled={busy||blocked} es={es} suggestion={suggested?.url===asset.url?suggested.subject:''} accept={file=>{
       if(attachments.length>=10||assets.current.length>=100||assets.current.reduce((n,a)=>n+a.file.size,file.size)>80*1024*1024){
        setError(t('Retira archivos pendientes o revisa el límite de la sesión.','Remove pending files or check the session limit.'));return false
       }
       const cutout={file,url:URL.createObjectURL(file)}
       assets.current.push(cutout);setAttachments(rows=>[cutout,...rows]);setError('')
       addMessage({role:'assistant',text:t('El recorte está listo. Elige dónde usarlo o indícamelo en el chat.','Your cutout is ready. Choose a destination or tell me where to use it.')})
       return true
      }}/>
     )}</div>}
     {!review&&<FoodExtras state={state} lang={language} busy={busy||blocked||!loaded} onChange={catalog=>{stateRef.current={...stateRef.current,catalog};setState(stateRef.current)}} onAsk={request=>void submit(request,[])}/>}
     {state.business.name&&!review&&<details ref={coverageEditor} className="factory-coverage"><summary>{t('Modalidad y cobertura','Service mode and coverage')}</summary>
      <fieldset disabled={busy}><ServiceCoverage lang={lang} value={state.business} onChange={fields=>apply({...state,business:{...state.business,...fields}})}/></fieldset>
     </details>}
     {state.features.bookings&&state.business.name&&!review?<div className="factory-attachments">
       <button disabled={busy} onClick={()=>{setScheduleDays(BUSINESS_WEEK.filter(day=>state.hours[day.es]?.enabled).map(day=>day.es));setScheduleOpen(value=>!value)}} aria-expanded={scheduleOpen}>{t('Configurar horario colectivo','Set business-wide hours')}</button>
       {scheduleOpen&&<div className="factory-schedule"><p>{t('Los empleados sin horario propio heredan este horario.','Employees without their own schedule inherit these hours.')}</p><div className="factory-schedule-presets" role="group" aria-label={t('Selección de días','Day selection')}><button type="button" onClick={()=>setScheduleDays(BUSINESS_WEEK.filter(day=>day.es!=='Sábado'&&day.es!=='Domingo').map(day=>day.es))}>{t('Lun–Vie','Mon–Fri')}</button><button type="button" onClick={()=>setScheduleDays(BUSINESS_WEEK.filter(day=>day.es!=='Domingo').map(day=>day.es))}>{t('Lun–Sáb','Mon–Sat')}</button><button type="button" onClick={()=>setScheduleDays(BUSINESS_WEEK.map(day=>day.es))}>{t('Todos','All days')}</button></div><div className="factory-days">{BUSINESS_WEEK.map(day=><label key={day.es}><input type="checkbox" checked={scheduleDays.includes(day.es)} onChange={e=>setScheduleDays(rows=>e.target.checked?[...rows,day.es]:rows.filter(x=>x!==day.es))}/>{es?day.es:day.en}</label>)}</div><div className="factory-time"><label>{t('Apertura','Opening')}<input type="time" value={scheduleStart} onChange={e=>setScheduleStart(e.target.value)}/></label><label>{t('Cierre','Closing')}<input type="time" value={scheduleEnd} onChange={e=>setScheduleEnd(e.target.value)}/></label></div><button disabled={!scheduleDays.length||!scheduleStart||!scheduleEnd||scheduleStart>=scheduleEnd||busy} onClick={changeSchedule}>{t('Aplicar horario','Apply hours')}</button></div>}
     </div>:null}
     {state.music?.tracks.length&&siteCanPublishMusic(state)?<div className="factory-attachments"><strong>{t('Música de la página','Website music')}</strong>{state.music.tracks.map(track=><div className="factory-attachment" key={track.id}><span>{track.title}</span><button disabled={busy||review} onClick={()=>{const now=stateRef.current;if(!now.music)return;const tracks=now.music.tracks.filter(row=>row.id!==track.id);apply({...now,music:{...now.music,tracks,welcomeId:tracks.some(row=>row.id===now.music?.welcomeId)?now.music.welcomeId:tracks[0]?.id||''}})}}>{t('Quitar','Remove')}</button></div>)}<label><input type="checkbox" checked={state.music.autoplay} disabled={busy||review} onChange={e=>{const now=stateRef.current;if(now.music)apply({...now,music:{...now.music,autoplay:e.target.checked}})}}/> {t('Reproducción automática (si el navegador permite)','Autoplay (if the browser allows it)')}</label></div>:null}
     {busy&&<div className="factory-status" role="status">{t('Analizando y configurando…','Analyzing and configuring…')} <button onClick={()=>request.current?.abort()}>{t('Detener','Stop')}</button></div>}
     {error&&<p role="alert" className="factory-error">{error}</p>}
     {review&&<div className="factory-review">{renderReview({language,prepareAssets,onBack:()=>{if(!finalizing)setReview(false)},onFinalizing:setFinalizing,onCreated:endSession})}</div>}
     <div ref={bottom} className="factory-scroll-end"/>
    </div>
    <div className="factory-composer"><div className="factory-actions"><FactoryActionButton disabled={!undo.current.length||busy||review} onClick={undoLast}>{t('Deshacer','Undo')}</FactoryActionButton>{review?<FactoryActionButton disabled={finalizing} onClick={()=>setReview(false)}>{t('Volver al chat','Back to chat')}</FactoryActionButton>:<FactoryActionButton primary disabled={busy||blocked||!state.business.name} onClick={reviewBusiness}>{t('Revisar y finalizar','Review and finish')}</FactoryActionButton>}</div>
     <div ref={host} hidden={!loaded&&!blocked}/><small role="status">{storage==='error'?t('No se pudo guardar en este dispositivo. Evita refrescar.','Unable to save on this device. Avoid reloading.'):storage==='saving'?t('Guardando…','Saving…'):storage==='saved'?t('Guardado en esta pestaña. Se borra al crear o reiniciar.','Saved in this tab. Cleared on creation or reset.'):t('Puedes refrescar esta pestaña después de guardar.','You can reload this tab after saving.')}</small>
    </div>
   </section>
   <section className="factory-preview" aria-label={t('Vista previa del sitio','Website preview')}><div className="factory-preview-header"><strong>{t('Vista previa del sitio','Website preview')}</strong>{previewControls}</div>{state.business.name||layers||chosenTemplate?<MotionContext.Provider value={layers}>{preview}</MotionContext.Provider>:<div className="factory-preview-empty"><p>{t('La vista previa se mostrará al definir tu negocio.','Your preview will appear once you describe your business.')}</p></div>}</section>
  </div>
 </div>
}

