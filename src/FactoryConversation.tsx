import {useEffect,useRef,useState,type Dispatch,type SetStateAction,type ReactNode} from 'react'
import {applyFactoryProposal,type Proposal} from './BuilderAiAssistant'
import type {BuilderAsset,BuilderState} from './WebFactoryBuilder'
import {useWorkspaceFetch} from './training/workspace-services'
import {VsPrompt} from './vs-prompt'
import './factory-ai.css'

type Lang='es'|'en'
type Message={role:'user'|'assistant';text:string}
type LocalAsset={file:File;url:string}
async function imagePreview(file:File){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))return undefined
 try{const img=await createImageBitmap(file);try{const ratio=Math.min(1,480/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));const ctx=c.getContext('2d');if(!ctx)return undefined;ctx.drawImage(img,0,0,c.width,c.height);const data=c.toDataURL('image/jpeg',.55).split(',')[1];return data.length<=100000?data:undefined}finally{img.close()}}catch{return undefined}
}
function assignAsset(now:BuilderState,asset:LocalAsset,target:string):BuilderState{
 if(target==='logo'||target==='hero')return {...now,business:{...now.business,[target]:asset.url}}
 if(target==='gallery')return (now.business.gallery||[]).length<100?{...now,business:{...now.business,gallery:[...(now.business.gallery||[]),asset.url]}}:now
 return now.catalog.some(item=>item.id===target)?{...now,catalog:now.catalog.map(item=>item.id===target?{...item,image:asset.url}:item)}:now
}
type ReviewProps={prepareAssets:()=>Promise<BuilderState>;onBack:()=>void;onCreated:()=>void;onFinalizing:(value:boolean)=>void}
type Props={state:BuilderState;setState:Dispatch<SetStateAction<BuilderState>>;lang:Lang;lockedEmail:boolean;blocked:boolean;upload:(file:File,id:string)=>Promise<BuilderAsset>;preview:ReactNode;previewControls:ReactNode;renderReview:(props:ReviewProps)=>ReactNode;notice?:ReactNode;markSessionEnded?:()=>void}
export default function FactoryConversation({state,setState,lang,lockedEmail,blocked,upload,preview,previewControls,renderReview,notice,markSessionEnded}:Props){
 const fetch=useWorkspaceFetch()
 const host=useRef<HTMLDivElement>(null), composer=useRef<VsPrompt|null>(null), bottom=useRef<HTMLDivElement>(null)
 const [messages,setMessages]=useState<Message[]>([])
 const [language,setLanguage]=useState<Lang>(lang)
 const [finalizing,setFinalizing]=useState(false)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[review,setReview]=useState(false),[view,setView]=useState<'split'|'chat'|'preview'>('split')
 const [attachments,setAttachments]=useState<LocalAsset[]>([])
 const [questions,setQuestions]=useState<string[]>([])
 const undo=useRef<BuilderState[]>([]), assets=useRef<LocalAsset[]>([]), uploads=useRef(new Map<string,BuilderAsset>()), request=useRef<AbortController|null>(null), finished=useRef(false)
 const es=language==='es', t=(spanish:string,english:string)=>es?spanish:english
 const stateRef=useRef(state);stateRef.current=state
 const handler=useRef<(value:string,files:File[])=>void>(()=>{})

 function apply(next:BuilderState){undo.current=[...undo.current.slice(-9),stateRef.current];stateRef.current=next;setState(next)}
 const addMessage=(message:Message)=>setMessages(rows=>[...rows,message])
 async function submit(value:string,files:File[]){
  if(request.current||blocked||review)return
  const message=value.trim()
  if(assets.current.length+files.length>100||assets.current.reduce((sum,a)=>sum+a.file.size,0)+files.reduce((sum,f)=>sum+f.size,0)>80*1024*1024){setError(t('La sesión admite hasta 100 imágenes y 80 MB en total.','This session supports up to 100 images and 80 MB in total.'));return}
  const newAssets=files.map(file=>({file,url:URL.createObjectURL(file)}))
  assets.current.push(...newAssets);setAttachments(rows=>[...rows,...newAssets])
  if(!message&&!files.length)return
  const outgoing={role:'user' as const,text:[message,...files.map(f=>'📎 '+f.name)].filter(Boolean).join('\n')}
  addMessage(outgoing);setError('')
  
  const controller=new AbortController();request.current=controller;setBusy(true)
  try{
   const draft=stateRef.current
   // Configuration, metadata, and small image previews; no account tokens or original uploads.
   const {logo,hero,gallery,galleryAssets,logoAssetKey,heroAssetKey,...business}=draft.business
   const result=await fetch('/api/builder-ai',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({mode:'conversation',prompt:message||t('Analiza las imágenes adjuntas y pregúntame dónde utilizarlas.','Analyze the attached images and ask where to use them.'),history:messages.slice(-24),attachments:await Promise.all(newAssets.slice(0,2).map(async({file})=>({name:file.name,type:file.type,preview:await imagePreview(file)}))).then(first=>[...first,...newAssets.slice(2).map(({file})=>({name:file.name,type:file.type}))]),current:{business,design:draft.design,features:draft.features,hours:draft.hours,payments:{methods:draft.payments.methods,productPayment:draft.payments.productPayment,bookingPayment:draft.payments.bookingPayment,bookingDepositPercent:draft.payments.bookingDepositPercent,sendCustomerReceipt:draft.payments.sendCustomerReceipt,allowTips:draft.payments.allowTips},policies:draft.business.policies,catalog:draft.catalog.map(({image,imageAssetKey,...item})=>item),team:draft.team}})})
   const json=await result.json()
   if(!result.ok||!json.ok||!json.proposal)throw Error(json.message||t('No se pudo completar la solicitud.','Could not complete the request.'))
   if(controller.signal.aborted)return
   const proposal:Proposal=json.proposal
   let next=applyFactoryProposal(stateRef.current,proposal,lockedEmail,true)
   const assigned=new Set<string>()
   for(const assignment of proposal.mediaAssignments||[]){const asset=newAssets[assignment.index];if(!asset||assigned.has(asset.url))continue;const updated=assignAsset(next,asset,assignment.target);if(updated!==next){next=updated;assigned.add(asset.url)}}
   if(assigned.size)setAttachments(rows=>rows.filter(row=>!assigned.has(row.url)))
   if(JSON.stringify(next)!==JSON.stringify(stateRef.current))apply(next)
   const replyLang=proposal.language==='es'?'es':'en';setLanguage(replyLang)
   const qs=proposal.questions||[];setQuestions(qs)
   const reply=proposal.reply|| (replyLang==='es'?proposal.summaryEs:proposal.summaryEn)
   addMessage({role:'assistant',text:[reply,...qs.filter(q=>!reply?.includes(q))].filter(Boolean).join('\n\n')|| (replyLang==='es'?'He actualizado la configuración disponible. ¿Qué deseas cambiar?':'I updated the available configuration. What would you like to change?')})
  }catch(e){if(!controller.signal.aborted){setError(t('No se aplicaron cambios de esta solicitud. Intenta nuevamente.','No changes from this request were applied. Please try again.'));if(composer.current)composer.current.value=message}}
  finally{if(request.current===controller){request.current=null;setBusy(false)}}
 }
 handler.current=(value,files)=>{void submit(value,files)}
 useEffect(()=>{
  const target=host.current;if(!target)return
  const input=document.createElement('vs-prompt') as VsPrompt
  composer.current=input;target.append(input)
  const listener=(event:Event)=>{const {value,files}=(event as CustomEvent).detail;handler.current(value,files)}
  input.addEventListener('submit',listener)
  return()=>{input.removeEventListener('submit',listener);input.remove();composer.current=null}
 },[])
 useEffect(()=>{const input=composer.current;if(!input)return;input.setAttribute('lang',language);input.toggleAttribute('active',busy);input.toggleAttribute('disabled',busy||blocked||review)},[language,busy,blocked,review])
 useEffect(()=>{bottom.current?.scrollIntoView({block:'nearest'})},[messages,busy,attachments])
 useEffect(()=>()=>{request.current?.abort();assets.current.forEach(a=>URL.revokeObjectURL(a.url));assets.current=[];uploads.current.clear()},[])
 useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(!finished.current&&(messages.length||assets.current.length)){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',warn);const navigate=(e:MouseEvent)=>{const a=e.target instanceof Element?e.target.closest('a[href]') as HTMLAnchorElement|null:null;if(!a||a.target==='_blank'||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||finished.current||(!messages.length&&!assets.current.length))return;const dest=new URL(a.href);if(dest.origin===location.origin&&dest.pathname===location.pathname&&dest.search===location.search)return;if(!window.confirm(t('¿Salir y descartar la sesión?','Leave and discard this session?'))){e.preventDefault();e.stopImmediatePropagation()}else{finished.current=true}};document.addEventListener('click',navigate,true);const restored=(e:PageTransitionEvent)=>{if(e.persisted)window.location.reload()};window.addEventListener('pageshow',restored);return()=>{window.removeEventListener('beforeunload',warn);window.removeEventListener('pageshow',restored);document.removeEventListener('click',navigate,true)}},[messages.length,language])
 const assign=(asset:LocalAsset,target:string)=>{
  if(busy||review||!target)return
  const now=stateRef.current
  if(target==='gallery'&&(now.business.gallery||[]).length>=100){setError(t('La galería admite hasta 100 imágenes.','The gallery supports up to 100 images.'));return}
  const next=assignAsset(now,asset,target)
  apply(next);setAttachments(rows=>rows.filter(row=>row.url!==asset.url))
  addMessage({role:'assistant',text:t('Imagen añadida a la vista previa.','Image added to the preview.')})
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
  result.business.galleryAssets=[]
  for(const [i,url] of (result.business.gallery||[]).entries()){const item=await get(url,'gallery-'+i);if(item)result.business.galleryAssets.push(item)}
  for(const row of result.catalog){const item=await get(row.image,'catalog-'+row.id);if(item){row.imageAssetKey=item.assetKey;row.imageName=item.fileName;row.imageType=item.contentType}}
  return result
 }
 const reset=()=>{
  if(!window.confirm(t('¿Descartar esta sesión y comenzar de cero?','Discard this session and start over?')))return
  finished.current=true;request.current?.abort();markSessionEnded?.();window.location.reload()
 }
 return <div className="factory-workspace" data-view={view}>
  <header className="factory-top"><div className="factory-identity"><span className="factory-logo" aria-hidden="true"/><strong>Factory AI</strong></div><nav aria-label={t('Vista de trabajo','Workspace view')}><button aria-pressed={view==='chat'} onClick={()=>setView(view==='chat'?'split':'chat')}>{t('Chat','Chat')}</button><button aria-pressed={view==='preview'} onClick={()=>setView(view==='preview'?'split':'preview')}>{t('Vista previa','Preview')}</button><button disabled={finalizing} onClick={reset}>{t('Reiniciar','Reset')}</button></nav></header>
  <div className="factory-columns">
   <section className="factory-chat" aria-label="Factory AI">
    {notice}
    <div className="factory-messages" role="log" aria-label={t('Conversación','Conversation')} aria-live="polite">
     {!messages.length&&<div className="factory-welcome"><span className="factory-logo" aria-hidden="true"/><h2>{t('¿Qué vamos a crear hoy?','What are we creating today?')}</h2><p>{t('Cuéntame sobre tu negocio y cómo quieres que se vea tu página.','Tell me about your business and how you want your website to look.')}</p><small>{t('La IA procesa el texto y vistas reducidas de imágenes. No compartas contraseñas ni datos privados de clientes.','AI processes text and small image previews. Never share passwords or private customer data.')}</small></div>}
     {messages.map((row,i)=><div className={'factory-message '+row.role} key={i}><span className="factory-author">{row.role==='assistant'?'Factory AI':t('Tú','You')}</span><p>{row.text}</p></div>)}
     {!!attachments.length&&<div className="factory-attachments"><strong>{t('Asignar imágenes','Assign images')}</strong>{attachments.map(asset=><div className="factory-attachment" key={asset.url}><img src={asset.url} alt=""/><span>{asset.file.name}</span><select disabled={busy||review} value="" aria-label={t('Destino de imagen','Image destination')} onChange={e=>assign(asset,e.target.value)}><option value="">{t('Usar como…','Use as…')}</option><option value="logo">Logo</option><option value="hero">{t('Portada','Cover')}</option><option value="gallery">{t('Galería','Gallery')}</option>{state.catalog.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select><button aria-label={t('Quitar imagen','Remove image')} onClick={()=>setAttachments(rows=>rows.filter(row=>row.url!==asset.url))}>×</button></div>)}</div>}
     {busy&&<div className="factory-status" role="status">{t('Analizando y configurando…','Analyzing and configuring…')} <button onClick={()=>request.current?.abort()}>{t('Detener','Stop')}</button></div>}
     {error&&<p role="alert" className="factory-error">{error}</p>}
     {review&&<div className="factory-review">{renderReview({prepareAssets,onBack:()=>{if(!finalizing)setReview(false)},onFinalizing:setFinalizing,onCreated:()=>{finished.current=true;markSessionEnded?.()}})}</div>}
     <div ref={bottom}/>
    </div>
    <div className="factory-composer"><div className="factory-actions"><button disabled={!undo.current.length||busy||review} onClick={()=>{const previous=undo.current.pop();if(previous)setState(previous)}}>{t('Deshacer','Undo')}</button>{review?<button disabled={finalizing} onClick={()=>setReview(false)}>{t('Volver al chat','Back to chat')}</button>:<button className="factory-primary" disabled={busy||blocked||!state.business.name} onClick={()=>setReview(true)}>{t('Revisar y finalizar','Review and finish')}</button>}</div>
     <div ref={host}/><small>{questions.length?t('Quedan datos por confirmar.','Some details remain to be confirmed.'):t('Sesión temporal: si sales o refrescas, se descarta. Las conexiones se completan en el portal.','Temporary session: leaving or refreshing discards it. Connect accounts in the portal.')}</small>
    </div>
   </section>
   <section className="factory-preview" aria-label={t('Vista previa del sitio','Website preview')}><div className="factory-preview-header"><strong>{t('Vista previa del sitio','Website preview')}</strong>{previewControls}</div>{preview}</section>
  </div>
 </div>
}
