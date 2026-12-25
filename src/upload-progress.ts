// Opt-in same-origin browser transport for actual upload bytes. The existing
// requestJson response/authorization handling still owns every upload result.
export type UploadProgress=(fraction:number)=>void
export function uploadProgressFetch(progress:UploadProgress){
 return (input:string|URL|Request,init:RequestInit={})=>new Promise<Response>((resolve,reject)=>{
  if(!(init.body instanceof Blob||init.body instanceof FormData)||init.method?.toUpperCase()!=='POST'){reject(Error('Invalid upload transport'));return}
  const url=new URL(input instanceof Request?input.url:String(input),location.origin)
  if(url.origin!==location.origin){reject(Error('Uploads require an authorized same-origin endpoint'));return}
  if(init.signal?.aborted){reject(init.signal.reason);return}
  const xhr=new XMLHttpRequest()
  const abort=()=>xhr.abort(),cleanup=()=>init.signal?.removeEventListener('abort',abort)
  xhr.open('POST',url.href)
  xhr.withCredentials=init.credentials==='include'
  new Headers(init.headers).forEach((value,key)=>xhr.setRequestHeader(key,value))
  xhr.upload.onprogress=e=>{if(e.lengthComputable&&e.total>0)progress(Math.min(1,e.loaded/e.total))}
  xhr.onload=()=>{cleanup();try{
   const headers=new Headers()
   for(const line of xhr.getAllResponseHeaders().trim().split(/[\r\n]+/)){const colon=line.indexOf(':');if(colon>0)headers.append(line.slice(0,colon).trim(),line.slice(colon+1).trim())}
   const body=[204,205,304].includes(xhr.status)?null:xhr.responseText
   resolve(new Response(body,{status:xhr.status,statusText:xhr.statusText,headers}))
  }catch(e){reject(e)}}
  xhr.onerror=()=>{cleanup();reject(Error('Network error'))}
  xhr.onabort=()=>{cleanup();reject(init.signal?.reason??new DOMException('Aborted','AbortError'))}
  init.signal?.addEventListener('abort',abort,{once:true})
  try{xhr.send(init.body)}catch(e){cleanup();reject(e)}
 })
}
