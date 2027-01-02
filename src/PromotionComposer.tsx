import LiquidFileInput from './LiquidFileInput'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {uploadPromotionFile} from './promotion-file-upload'
import {municipalities,marketplaceCategories} from './marketplace-model'
import Cropper,{type Area} from 'react-easy-crop'
import {MapPin} from 'lucide-react'
import {PlacePin} from './LocationConfirmation'
import {PromotionPost,type PostMedia} from './PromotionPost'
import {marketplaceRequest,catalogItemUrl,type DirectoryBusiness} from './marketplace-api'
type Draft={file:File;url:string;slot:number;coverTime?:number;uploaded?:{id:string;at:number}}
type Offer={slug:string;itemId:string;name:string;title:string}
import type {AdDraft} from './ad-drafts'
type Props={draft?:AdDraft;saveDraft?:(draft:AdDraft)=>void;es:boolean;external:boolean;siteId:string;slug:string;busy:boolean;terms:string;price:string;onSubmit:(data:Record<string,unknown>)=>Promise<boolean>}
export default function PromotionComposer({es,external,siteId,slug,busy,terms,price,onSubmit,draft,saveDraft}:Props){
 const [publicAddress,setPublicAddress]=useState(draft?.publicLocation?.address||''),[publicMapUrl,setPublicMapUrl]=useState(draft?.publicLocation?.mapsUrl||''),[publicPoint,setPublicPoint]=useState(draft?.publicLocation?.point||null)
 const [municipality,setMunicipality]=useState(draft?.municipality||''),[category,setCategory]=useState(draft?.category||'')
 const [files,setFiles]=useState<Draft[]>([]),[title,setTitle]=useState(draft?.title||''),[body,setBody]=useState(draft?.body||''),[brand,setBrand]=useState(draft?.brand||''),[destination,setDestination]=useState(draft?.destination||''),[promotion,setPromotion]=useState(draft?.promotion||''),[offers,setOffers]=useState<Offer[]>([]),[accepted,setAccepted]=useState(false)
 const [cropFile,setCropFile]=useState<Draft|null>(null),[crop,setCrop]=useState({x:0,y:0}),[zoom,setZoom]=useState(1),[area,setArea]=useState<Area|null>(null),[working,setWorking]=useState(false),[progress,setProgress]=useState(0),[error,setError]=useState('')
 const [directory,setDirectory]=useState<DirectoryBusiness>(),[item,setItem]=useState(draft?.item||'')
 useEffect(()=>{if(external)return;const controller=new AbortController();marketplaceRequest('directory',undefined,controller.signal).then(r=>setDirectory(r.entries.find((b:DirectoryBusiness)=>b.slug===slug))).catch(()=>{});return()=>controller.abort()},[external,slug])
 const urls=useRef(new Set<string>()),upload=useRef<AbortController|null>(null),gate=useRef(false)
 const objectUrl=(file:File)=>{const url=URL.createObjectURL(file);urls.current.add(url);return url}
 const release=(url:string)=>{URL.revokeObjectURL(url);urls.current.delete(url)}
 useEffect(()=>{
  if(draft)setFiles(draft.files.map(f=>({...f,url:objectUrl(f.file)})))
 },[draft])
 useEffect(()=>()=>{upload.current?.abort();for(const url of urls.current)URL.revokeObjectURL(url)},[])
 useEffect(()=>{if(external)return;const controller=new AbortController();marketplaceRequest('promotions',undefined,controller.signal).then(r=>setOffers(r.offers.filter((o:Offer)=>o.slug===slug))).catch(()=>{});return()=>controller.abort()},[external,slug])
 const [status,setStatus]=useState('')
 const [fileTransfer,setFileTransfer]=useState<{state:'idle'|'uploading'|'success'|'error';progress?:number|null}>({state:'idle'})
 async function add(file?:File){
  if(!file||gate.current)return
  setFileTransfer({state:'idle'})
  // Files providers may send an empty or generic MIME type. The preparation
  // step identifies the actual video container from its bytes.
  if(!file.type||file.type==='application/octet-stream'){
   const photoType=/\.jpe?g$/i.test(file.name)?'image/jpeg':/\.png$/i.test(file.name)?'image/png':/\.webp$/i.test(file.name)?'image/webp':''
   if(photoType)file=new File([file],file.name,{type:photoType,lastModified:file.lastModified})
  }
  const video=file.type.startsWith('video/')||!file.type||file.type==='application/octet-stream'||/\.(mp4|mov|m4v|webm|mkv|3gp|3g2|ts|mts|m2ts|ogv)$/i.test(file.name)
  if(files.length>=4||!video&&(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>4*1024*1024)){
   setFileTransfer({state:'error'});setError(es?'Selecciona JPG, PNG o WebP de hasta 4 MB, o un archivo de video desde Fotos o Archivos.':'Choose JPG, PNG or WebP up to 4 MB, or a video from Photos or Files.');return
  }
  const slot=[0,1,2,3].find(i=>!files.some(f=>f.slot===i))!
  setError('');setStatus('')
  if(!video){setArea(null);setZoom(1);setCrop({x:0,y:0});setCropFile({file,url:objectUrl(file),slot});return}
  gate.current=true;setWorking(true);setProgress(0);setFileTransfer({state:'uploading',progress:0})
  const controller=new AbortController();upload.current=controller
  let processing=false
  try{
   if(file.size>32*1024*1024)throw Error('size')
   setStatus(es?'Subiendo el video original…':'Uploading original video…')
   const tenant=external?'':siteId
   const id=await uploadPromotionFile(file,slot,tenant,p=>{setProgress(p);setFileTransfer({state:'uploading',progress:p/100})},controller.signal,true)
   processing=true;setFileTransfer({state:'uploading',progress:null})
   setStatus(es?'WebFactory está ajustando el video…':'WebFactory is processing the video…')
   const params=new URLSearchParams({slot:String(slot),upload:id,...(tenant?{siteId:tenant}:{})})
   const endpoint='/.netlify/functions/marketplace-ad-upload?'+params
   const options={signal:controller.signal,cache:'no-store' as const}
   const start=await fetch('/.netlify/functions/promotion-video-background?'+params,{...options,method:'POST'})
   if(!start.ok)throw Error('worker')
   const deadline=Date.now()+6*60000
   while(true){
    await new Promise(resolve=>setTimeout(resolve,2000))
    const check=await fetch(endpoint,options)
    if(!check.ok)throw Error('status')
    const {state}=await check.json()
    if(state==='ready')break
    if(state==='failed'||Date.now()>deadline)throw Error('conversion')
   }
   const asset=await fetch(endpoint+'&asset=1',options)
   if(!asset.ok)throw Error('asset')
   const clip=new File([await asset.blob()],'promotion.mp4',{type:'video/mp4'})
   controller.signal.throwIfAborted()
   setFiles(list=>[...list,{file:clip,url:objectUrl(clip),slot,uploaded:{id,at:Date.now()}}])
   setFileTransfer({state:'success'});setStatus(es?'Video ajustado. Listo para revisar.':'Video processed. Ready to review.')
  }catch(e){if(!controller.signal.aborted){setFileTransfer({state:'error'});setStatus('');setError(e instanceof Error&&e.message==='size'?(es?'El original debe pesar hasta 32 MB.':'The original must be 32 MB or smaller.'):processing?(es?'No se pudo preparar el video. Comprueba que dura hasta 60 segundos e intenta de nuevo.':'Could not process the video. Check the 60-second limit and try again.'):(es?'No se pudo subir el original. Comprueba tu conexión y sesión.':'Original upload failed. Check your connection and session.'))}}
  finally{gate.current=false;upload.current=null;if(!controller.signal.aborted)setWorking(false)}
 }
 async function finishCrop(){
  if(!area||!cropFile)return
  setWorking(true)
  try{
   const img=new Image();img.src=cropFile.url;await img.decode()
   const canvas=document.createElement('canvas');canvas.width=Math.min(1200,area.width);canvas.height=Math.round(canvas.width*area.height/area.width)
   const ctx=canvas.getContext('2d');if(!ctx)throw Error()
   ctx.drawImage(img,area.x,area.y,area.width,area.height,0,0,canvas.width,canvas.height)
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),'image/jpeg',.88))
   const file=new File([blob],cropFile.slot+'-promotion.jpg',{type:blob.type});setFiles(list=>[...list,{file,url:objectUrl(file),slot:cropFile.slot}]);release(cropFile.url);setCropFile(null)
  }catch{setError(es?'No se pudo preparar la imagen.':'Could not prepare image.')}finally{setWorking(false)}
 }
 async function submit(e:FormEvent){
  e.preventDefault();if(!price||gate.current||!files.length||!accepted||cropFile)return;gate.current=true;setWorking(true);setError('');setProgress(0)
  const controller=new AbortController();upload.current=controller
  try{
   const uploaded=[]
   const pendingFiles=files.filter(f=>!f.uploaded||Date.now()-f.uploaded.at>=23*3600000),total=pendingFiles.reduce((sum,f)=>sum+f.file.size,0)
   let transferred=0
   if(total)setFileTransfer({state:'uploading',progress:0})
   for(const draft of files){
    const cached=draft.uploaded
    let id=cached?.id
    if(!cached||Date.now()-cached.at>=23*3600000){
     id=await uploadPromotionFile(draft.file,draft.slot,external?'':siteId,p=>{setProgress(p);if(total)setFileTransfer({state:'uploading',progress:(transferred+draft.file.size*p/100)/total})},controller.signal)
     transferred+=draft.file.size
     const record={id,at:Date.now()};setFiles(list=>list.map(d=>d===draft?{...d,uploaded:record}:d))
    }
    uploaded.push({id,slot:draft.slot,coverTime:draft.coverTime})
   }
   if(total)setFileTransfer({state:'success'})
   if(await onSubmit({action:'apply',municipality,category,brand,title,body,...(external?{publicLocation:{address:publicAddress,mapsUrl:publicMapUrl,point:publicPoint}}:{}),destination:promotion||item?'':destination,promotion,itemId:promotion?'':item,files:uploaded,accepted})){
    files.forEach(f=>release(f.url));setFiles([]);setStatus('');setTitle('');setBody('');setAccepted(false);setDestination('');setPromotion('');setItem('');setPublicAddress('');setPublicMapUrl('');setPublicPoint(null)
   }
  }catch(e){setFileTransfer(previous=>previous.state==='uploading'?{state:'error'}:previous);setError(e instanceof Error?e.message:'Error')}finally{upload.current=null;gate.current=false;setWorking(false)}
 }
 const placed=directory?.locations?.some(location=>location.point)
 const media:PostMedia[]=files.map(f=>({type:f.file.type,url:f.url,coverTime:f.coverTime}))
 return <form onSubmit={submit} className="mp-composer"><fieldset disabled={busy||working&&!upload.current}><legend>{draft?(es?'Editar anuncio':'Edit ad'):(es?'Crear anuncio':'Create advertisement')}</legend>
 {external&&<><label>{es?'Municipio':'Municipality'}<select required value={municipality} onChange={e=>setMunicipality(e.target.value)}><option value="">—</option>{municipalities.map(t=><option key={t}>{t}</option>)}</select></label><label>{es?'Categoría':'Category'}<select required value={category} onChange={e=>setCategory(e.target.value)}><option value="">—</option>{marketplaceCategories.map(c=><option key={c.id} value={c.id}>{es?c.es:c.en}</option>)}</select></label></>}
 {external&&<label>{es?'Marca':'Brand'}<input value={brand} onChange={e=>setBrand(e.target.value)} minLength={2} maxLength={80} required/></label>}
 <label>{es?'Foto o video':'Photo or video'}<LiquidFileInput lang={es?"es":"en"} compact aria-label={es?'Foto o video':'Photo or video'} transfer={fileTransfer} accept="image/jpeg,image/png,image/webp,video/*,.mp4,.mov,.m4v,.webm,.mkv,.3gp,.3g2,.ts,.mts,.m2ts,.ogv" disabled={working||!!cropFile||files.length>=4} onChange={e=>{add(e.target.files?.[0]);e.target.value=''}}/></label><small>{es?'Hasta 4 archivos. Fotos de hasta 4 MB. Videos de hasta 32 MB y 60 segundos. WebFactory ajusta el original después de subirlo.':'Up to 4 files. Photos up to 4 MB. Videos up to 32 MB and 60 seconds. WebFactory processes the original after upload.'}</small>
 {cropFile&&<section><div className="mp-crop"><Cropper image={cropFile.url} crop={crop} zoom={zoom} aspect={4/5} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={(_,pixels)=>setArea(pixels)}/></div><label>Zoom<input type="range" min="1" max="3" step=".05" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label><button type="button" disabled={working||!area} onClick={()=>void finishCrop()}>{es?'Aplicar encuadre':'Apply crop'}</button><button type="button" onClick={()=>{setFiles(list=>[...list,cropFile]);setCropFile(null)}}>{es?'Usar original':'Use original'}</button><button type="button" onClick={()=>{release(cropFile.url);setCropFile(null)}}>{es?'Cancelar':'Cancel'}</button></section>}
 {files.map((f,i)=><div key={f.slot}>{f.file.type==='video/mp4'&&<label>{es?'Escoge el fotograma inicial y pulsa Usar fotograma':'Choose the starting frame and press Use frame'}<video src={f.url} controls playsInline preload="metadata" style={{maxWidth:'100%',maxHeight:240}}/><button type="button" onClick={e=>{const video=e.currentTarget.parentElement?.querySelector('video');if(video){video.pause();setFiles(list=>list.map(d=>d.slot===f.slot?{...d,coverTime:video.currentTime}:d))}}}>{es?'Usar fotograma':'Use frame'} · {(f.coverTime||0).toFixed(1)} s</button></label>}<button type="button" disabled={working} onClick={()=>{release(f.url);setFiles(list=>list.filter(v=>v!==f))}}>{es?'Quitar archivo':'Remove file'} {i+1}</button></div>)}
 <label>{es?'Título':'Title'}<input value={title} onChange={e=>setTitle(e.target.value)} required minLength={5} maxLength={80}/></label><label>{es?'Descripción':'Description'}<textarea value={body} onChange={e=>setBody(e.target.value)} required minLength={10} maxLength={350}/></label>
 {offers.length>0&&<label>{es?'Impulsar una promoción activa':'Boost an active promotion'}<select value={promotion} onChange={e=>setPromotion(e.target.value)}><option value="">{es?'Anuncio independiente':'Standalone ad'}</option>{offers.map(o=><option value={o.itemId} key={o.itemId}>{o.title}</option>)}</select></label>}
 {!promotion&&directory&&<label>{es?'Destino en el catálogo':'Catalog destination'}<select value={item} onChange={e=>setItem(e.target.value)}><option value="">{es?'Página del negocio o enlace':'Business page or link'}</option>{directory.services.map(i=><option key={i.id} value={i.id}>{(es?i.nameEs:i.nameEn)||i.name}</option>)}</select></label>}
 {external&&<fieldset><legend>{es?'Ubicación pública del anuncio (opcional)':'Public ad location (optional)'}</legend><p>{es?'Solo una ubicación comercial que autorizas mostrar públicamente. No uses una dirección residencial o privada.':'Only a commercial location you authorize for public display. Do not enter a residential or private address.'}</p><label>{es?'Dirección comercial':'Business address'}<input value={publicAddress} maxLength={350} onChange={e=>setPublicAddress(e.target.value)}/></label><label>{es?'Enlace de Google Maps':'Google Maps link'}<input type="url" maxLength={1500} value={publicMapUrl} onChange={e=>setPublicMapUrl(e.target.value)} placeholder="https://maps.app.goo.gl/..."/></label><PlacePin lang={es?'es':'en'} address={publicAddress} mapsUrl={publicMapUrl} point={publicPoint} onChange={setPublicPoint}/></fieldset>}
 {!external&&directory&&<p className="mp-place"><MapPin size={16} aria-hidden="true"/>{placed?(es?'En el mapa, este anuncio usa la ubicación de tu negocio.':'On the map, this ad uses the location of your business.'):(es?'Tu negocio no tiene un punto en el mapa. Añade un pin o un enlace en Ajustes del negocio o en Sucursales y este anuncio lo usará.':'Your business has no point on the map. Add a pin or a link in Business settings or Locations and this ad will use it.')}</p>}
 {!promotion&&!item&&<label>{es?'Enlace de destino (opcional)':'Destination link (optional)'}<input type="url" placeholder="https://example.com" pattern="https://.+" value={destination} onChange={e=>setDestination(e.target.value)}/></label>}
 <h3>{es?'Vista previa':'Preview'}</h3><PromotionPost es={es} preview post={{id:'preview',municipalities:external?(municipality?[municipality]:[]):directory?.municipalities,brand:brand||directory?.name||slug,title,body,media,sponsored:true,href:promotion||item?catalogItemUrl(slug,promotion||item):destination||(!external?'/negocios/'+slug:undefined),cta:es?'Ver oferta':'View offer'}}/>
 {saveDraft&&<button type="button" disabled={working||!!cropFile||!(title.trim()||brand.trim()||body.trim()||files.length||destination||municipality||category)} onClick={()=>saveDraft({id:draft?.id||crypto.randomUUID(),title,brand,body,municipality,category,destination,promotion,item,publicLocation:{address:publicAddress,mapsUrl:publicMapUrl,point:publicPoint},files:files.map(({file,slot,coverTime})=>({file,slot,coverTime}))})}>{es?'Guardar borrador en este dispositivo':'Save draft on this device'}</button>}
 {price&&<><p>{price}</p><p>{terms}</p><label><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)} required/>{es?'Acepto el precio y las condiciones. Tengo derechos sobre el contenido.':'I accept the price and terms and hold the rights to this content.'}</label>
 <button disabled={working||!accepted||!files.length||!!cropFile}>{es?'Pagar y publicar':'Pay and publish'}</button></>}</fieldset>
 {status&&<p role="status">{status}</p>}{working&&<progress aria-label={es?'Progreso':'Progress'} value={progress} max={100}/>} {error&&<p role="alert">{error}</p>}</form>
}
