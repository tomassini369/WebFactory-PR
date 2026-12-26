import {PROJECT_LIMITS,prepareTemplateProject} from '../shared/template-project-zip.mjs'
// Hash a bounded slice at a time, including dependencies and project metadata.
// Reading a 250 MiB File into one ArrayBuffer would overwhelm some phones.
async function projectDigest(file:Blob,signal:AbortSignal){
 const {Hash}=await import('fast-sha256')
 const hash=new Hash()
 for(let offset=0;offset<file.size;offset+=PROJECT_LIMITS.chunkBytes){
  signal.throwIfAborted()
  const bytes=await file.slice(offset,offset+PROJECT_LIMITS.chunkBytes).arrayBuffer()
  hash.update(new Uint8Array(bytes))
 }
 signal.throwIfAborted()
 return Array.from(hash.digest(),b=>b.toString(16).padStart(2,'0')).join('')
}
const path='/.netlify/functions/admin-template-project-upload'
const worker='/.netlify/functions/admin-template-project-background'
type ProjectUpload={id:string;state:'uploading'|'queued'|'processing'|'ready'|'failed'|'cancelled';length:number;offset:number;result?:unknown;error?:string}
export async function requestProject(params:Record<string,string>,signal:AbortSignal,init?:RequestInit):Promise<ProjectUpload>{
 const response=await fetch(path+'?'+new URLSearchParams(params),{...init,signal,credentials:'same-origin',cache:'no-store'})
 const result=await response.json().catch(()=>null)
 if(!response.ok||result?.ok!==true)throw new Error(result?.message||'Project upload failed.')
 return result.upload
}
export async function uploadBytes(url:string,bytes:ArrayBuffer,signal:AbortSignal,progress:(value:number)=>void){
 const digest=await projectDigest(new Blob([bytes]),signal)
 return new Promise<any>((resolve,reject)=>{
  signal.throwIfAborted()
  const xhr=new XMLHttpRequest()
  const abort=()=>xhr.abort(),cleanup=()=>signal.removeEventListener('abort',abort)
  xhr.open('POST',url);xhr.setRequestHeader('Content-Type','application/zip')
  xhr.upload.onprogress=e=>{if(e.lengthComputable&&e.total>0)progress(e.loaded/e.total)}
  xhr.onload=()=>{
   cleanup()
   let result
   try{result=JSON.parse(xhr.responseText)}catch{}
   if(xhr.status<200||xhr.status>=300||result?.ok!==true)return reject(Error(result?.message||'Request failed.'))
   if(result.import?.id!==digest||(result.import?.sourceBytes??result.import?.archiveBytes)!==bytes.byteLength)return reject(Error('Original ZIP integrity check failed.'))
   resolve(result)
  }
  xhr.onerror=()=>{cleanup();reject(Error('Request failed.'))};xhr.onabort=()=>{cleanup();reject(new DOMException('Aborted','AbortError'))}
  signal.addEventListener('abort',abort,{once:true});xhr.send(bytes)
 })
}
const wait=(signal:AbortSignal,ms:number)=>new Promise<void>((resolve,reject)=>{
 signal.throwIfAborted()
 const abort=()=>{clearTimeout(timer);reject(new DOMException('Aborted','AbortError'))}
 const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve()},ms)
 signal.addEventListener('abort',abort,{once:true})
})
export async function uploadTemplateProject(file:File,signal:AbortSignal,progress:(value:number|null)=>void,phase:(value:'prepare'|'upload'|'inspect')=>void){
 phase('prepare');progress(null)
 // Preflight only. The server independently builds the review copy from
 // the original, so the two archives can never be mixed by a client.
 const {sourceEntries,retained}=await prepareTemplateProject(file,{signal})
 const sourceSha256=await projectDigest(file,signal)
 signal.throwIfAborted();phase('upload');progress(0)
 const begin=await requestProject({},signal,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:file.name,length:file.size,sourceSha256})})
 const id=begin.id
 let queued=false
 try{
  let current=begin
  while(current.offset<file.size){
   signal.throwIfAborted()
   const offset=current.offset,chunk=await file.slice(offset,offset+PROJECT_LIMITS.chunkBytes).arrayBuffer()
   signal.throwIfAborted()
   current=await requestProject({id,offset:String(offset)},signal,{method:'PATCH',headers:{'Content-Type':'application/octet-stream'},body:chunk})
   if(current.offset!==offset+chunk.byteLength)throw Error('Invalid project upload response.')
   progress(current.offset/file.size)
  }
  if(current.state!=='queued')throw Error('Invalid project upload response.')
  const started=await fetch(worker+'?'+new URLSearchParams({id}),{method:'POST',signal,credentials:'same-origin',cache:'no-store'})
  if(!started.ok)throw Error('Project inspection could not start.')
  // All chunks have been acknowledged. Keep the staged percentage visible
  // (capped by the engine at 99%) until storage and inspection both succeed.
  queued=true;phase('inspect')
  const deadline=Date.now()+15*60*1000
  while(Date.now()<deadline){
   const result=await requestProject({id},signal)
   if(result.state==='ready'&&result.result){
    const row=(result.result as {import?:{id:string;sourceBytes?:number;archiveBytes:number}}).import
    if(row?.id!==sourceSha256||(row.sourceBytes??row.archiveBytes)!==file.size)throw Error('Original ZIP integrity check failed.')
    return {result:result.result,sourceEntries,retained}
   }
   if(result.state==='failed'||result.state==='cancelled')throw Error(result.error||'Project inspection failed.')
   await wait(signal,2000)
  }
  throw Error('Project inspection is still pending. Refresh the files list.')
 }catch(e){
  // Clean incomplete transfers, but never claim to cancel an already running worker.
  if(!queued){const c=new AbortController();const timer=setTimeout(()=>c.abort(),5000);try{await requestProject({id},c.signal,{method:'DELETE'})}catch{}finally{clearTimeout(timer)}}
  throw e
 }
}
