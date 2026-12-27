import PhotoOutline,{extractOriginal,type Point} from './PhotoOutline'
import {useEffect,useRef,useState} from 'react'
import {useWorkspaceFetch,type WorkspaceFetch} from './training/workspace-services'
import './factory-photo.css'

const endpoint='/.netlify/functions/factory-photo'
export const canEdit=(file:File)=>['image/jpeg','image/png','image/webp'].includes(file.type)

async function isolate(fetch:WorkspaceFetch,file:File,subject:string,signal:AbortSignal){
 const key=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
 const headers={'X-Photo-Key':key}
 const form=new FormData()
 form.set('subject',subject)
 form.set('photo',file)
 const check=async(r:Response)=>{
  if(!r.ok)throw Error(r.status===429?'limit':(await r.json().catch(()=>null))?.code||'failed')
  return r
 }
 try{
  await check(await fetch(endpoint,{method:'POST',headers,body:form,signal}))
  await check(await fetch(endpoint+'-background',{method:'POST',headers,signal}))
  for(let i=0;i<65;i++){
   await new Promise(resolve=>setTimeout(resolve,3000))
   signal.throwIfAborted()
   const response=await check(await fetch(endpoint,{headers,signal,cache:'no-store'}))
   if(response.status===202)continue
   const blob=await response.blob()
   if(blob.type!=='image/webp'||!blob.size)throw Error('failed')
   const credits=response.headers.get('X-Factory-Estimate'),tokens=response.headers.get('X-Factory-Tokens')
   return {file:new File([blob],file.name.replace(/\.[^.]+$/,'')+'-cutout.webp',{type:blob.type}),estimate:credits&&tokens?{tokens,credits}:undefined}
  }
  throw Error('timeout')
 }finally{
  void fetch(endpoint,{method:'DELETE',headers,keepalive:true}).catch(()=>{})
 }
}

type Props={es:boolean;paid:boolean;source:{file:File;url:string};suggestion:string;outline?:Point[];disabled:boolean;accept:(file:File)=>boolean}
export default function FactoryPhoto({es,paid,source,suggestion,outline=[],disabled,accept}:Props){
 const fetch=useWorkspaceFetch()
 const t=(a:string,b:string)=>es?a:b
 // The capability check and the streamed assistant reply may finish in either order.
 const [custom,setCustom]=useState<string>()
 const subject=custom??suggestion
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const [result,setResult]=useState<{file:File;url:string;estimate?:{tokens:string;credits:string}}>()
 const request=useRef<AbortController|null>(null)
 useEffect(()=>()=>request.current?.abort(),[])
 useEffect(()=>()=>{if(result)URL.revokeObjectURL(result.url)},[result])
 async function start(){
  if(request.current||!subject.trim())return
  const controller=new AbortController()
  request.current=controller
  setBusy(true);setResult(undefined);setError('')
  try{
   const {file,estimate}=await isolate(fetch,source.file,subject.trim(),controller.signal)
   if(!controller.signal.aborted)setResult({file,estimate,url:URL.createObjectURL(file)})
  }catch(e){
   if(!controller.signal.aborted){
    const reason=e instanceof Error?e.message:''
    setError(reason==='opaque'?t('El resultado no tiene transparencia. Prueba con otra foto.','No transparency detected. Try another photo.'):
     reason==='monthly'?t('Se alcanzó el límite mensual de imágenes. Conservamos la foto original.','Monthly image limit reached. Your original is unchanged.'):
     reason==='limit'?t('Espera un minuto antes de volver a intentar.','Wait a minute before trying again.'):
     reason==='format'?t('Usa una foto de hasta 25 megapíxeles.','Use a photo up to 25 megapixels.'):
     t('No se pudo obtener el recorte. Conservamos la foto original.','Cutout unavailable. Your original is unchanged.'))
   }
  }finally{request.current=null;setBusy(false)}
 }
 return <details className="factory-photo" open={suggestion?true:undefined}>
  <summary>{t('Recortar con IA','AI cutout')} · {source.file.name}</summary>
  <div className="factory-photo-pair">
   <img src={source.url} alt={t('Original','Original')}/>
   {result&&<img src={result.url} alt={t('Recorte con transparencia','Transparent cutout')}/>}
  </div>
  <PhotoOutline es={es} url={source.url} initial={outline} disabled={busy||disabled} save={async(image,points)=>{
   setBusy(true);setError('');setResult(undefined)
   try{
    const file=await extractOriginal(image,points,source.file.name)
    setResult({file,url:URL.createObjectURL(file)})
   }catch{setError(t('Revisa el contorno y el tamaño de la foto. El recorte debe pesar hasta 8 MiB.','Check the outline and photo size. The crop must fit within 8 MiB.'))}
   finally{setBusy(false)}
  }}/>
  {paid&&!result&&<>
  <label>{t('¿Qué quieres conservar?','What should stay?')}
   <input maxLength={180} value={subject} disabled={busy||disabled} placeholder={t('La empanadilla a la izquierda','The pastry on the left')} onChange={e=>{setCustom(e.target.value);setResult(undefined);setError('')}}/>
  </label>
  <small>{t('Quitar fondo usa OpenAI, consume créditos y puede cambiar detalles. Para conservar el producto, usa el contorno.','Remove background uses OpenAI credits and may change details. Use the outline to preserve original pixels.')}</small>
  </>}
  {result?.estimate&&<small>{result.estimate.tokens} tokens · {result.estimate.credits} {t('créditos estimados','estimated credits')}</small>}
  {result?<div className="wf-outline-tools"><button type="button" disabled={disabled} onClick={()=>{if(accept(result.file))setResult(undefined)}}>{t('Añadir recorte al chat','Add cutout to chat')}</button>
   <button type="button" onClick={()=>setResult(undefined)}>{t('Descartar recorte','Discard cutout')}</button></div>:!paid?<small>{t('El recorte manual está disponible. La edición con OpenAI requiere una sesión de dueño o administrador y conexión al servicio.','Manual cropping is available. OpenAI edits require an owner or administrator session and a connected service.')}</small>:source.file.size>4194304?<p>{t('Usa una imagen de hasta 4 MiB.','Choose an image up to 4 MiB.')}</p>:
   busy?<div role="status">{t('Separando el fondo…','Removing background…')} <button type="button" onClick={()=>request.current?.abort()}>{t('Cancelar','Cancel')}</button></div>:
   <button type="button" disabled={disabled||!subject.trim()} onClick={start}>{t('Quitar fondo','Remove background')}</button>}
  {error&&<p role="alert">{error}</p>}
 </details>
}
