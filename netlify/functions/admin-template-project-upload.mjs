import {assertSameOrigin,errorResponse,requirePlatformAdmin} from '../lib/client-auth.mjs';
import {templateImportStore} from '../lib/template-import-store.mjs';
import {PROJECT_LIMITS} from '../../shared/template-project-zip.mjs';
import {startProjectUpload,getProjectUpload,appendProjectChunk,cancelProjectUpload} from '../lib/template-project-upload.mjs';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})};
async function bounded(req,limit){
 const reader=req.body?.getReader();if(!reader)fail('Missing upload body.');
 const buffer=new Uint8Array(limit);let size=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;if(size+value.length>limit){await reader.cancel();fail('The project exceeds the template import limits.',413)}buffer.set(value,size);size+=value.length}}
 finally{reader.releaseLock()}
 return buffer.subarray(0,size);
}
export function createProjectUploadHandler({authorize=requirePlatformAdmin,getStore=templateImportStore,clock=Date.now}={}){
 return async req=>{try{
  assertSameOrigin(req);const actor=await authorize();
  if(typeof actor?.id!=='string'||!actor.id)fail('Administrator identity required.',403);
  const params=new URL(req.url).searchParams,id=params.get('id'),store=getStore();
  let result;
  if(req.method==='POST'){
   if(req.headers.get('content-type')!=='application/json')fail('Send upload JSON.',415);
   let payload;try{payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await bounded(req,1024)))}catch(e){if(e.status)throw e;fail('Invalid upload JSON.')}
   result=await startProjectUpload(store,actor,payload,clock);
  }else if(req.method==='PATCH'){
   if(req.headers.get('content-type')!=='application/octet-stream')fail('Upload a project chunk.',415);
   const offset=params.get('offset');if(!offset||!/^[0-9]+$/.test(offset))fail('Invalid upload offset.');
   result=await appendProjectChunk(store,actor,id,Number(offset),await bounded(req,PROJECT_LIMITS.chunkBytes),clock);
  }else if(req.method==='GET')result=await getProjectUpload(store,actor,id,clock);
  else if(req.method==='DELETE')result=await cancelProjectUpload(store,actor,id,clock);
  else return new Response(null,{status:405,headers:{...headers,Allow:'GET, POST, PATCH, DELETE'}});
  return Response.json({ok:true,upload:result},{status:req.method==='POST'?201:200,headers});
 }catch(e){return errorResponse(e)}};
}
export default createProjectUploadHandler();
export const config={rateLimit:{windowLimit:160,windowSize:60,aggregateBy:['ip']}};
