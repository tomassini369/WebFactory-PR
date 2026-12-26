import {createHash} from 'node:crypto';
import {assertSameOrigin,errorResponse,requirePlatformAdmin} from '../lib/client-auth.mjs';
import {inspectTemplateArchive,IMPORT_LIMITS} from '../lib/template-import-archive.mjs';
import {readOriginal} from '../lib/template-original.mjs';
import {templateImportStore} from '../lib/template-import-store.mjs';
import {templateReviewDetail,saveTemplateReview} from '../lib/template-import-review.mjs';
import {templateAdaptationDetail,createTemplateAdaptation} from '../lib/template-import-adaptation.mjs';
import {templateReleaseDetail,changeTemplateRelease} from '../lib/template-import-release.mjs';

const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const key=id=>'archives/'+id+'.zip';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reply=(value,status=200)=>Response.json(value,{status,headers});
const listLimit=50;

function summary(id,metadata){
 if(!metadata||metadata.sha256!==id||metadata.status!=='quarantined'||!['static-zip-v1','project-zip-v2'].includes(metadata.inspection))fail('Import metadata unavailable.',503);
 return {
  id,status:'quarantined',name:metadata.name,uploadedAt:metadata.uploadedAt,
  archiveBytes:metadata.archiveBytes,expandedBytes:metadata.expandedBytes,
  fileCount:metadata.fileCount,entrypoint:metadata.entrypoint,counts:metadata.counts,
  inspection:metadata.inspection,...(metadata.analysisSha256?{sourceBytes:metadata.sourceBytes,sourceEntries:metadata.sourceEntries,analysisSha256:metadata.analysisSha256}:{})
 };
}
function importName(value){
 const name=value?.normalize('NFC')||'';
 if(!name||Buffer.byteLength(name)>120||!/[.]zip$/i.test(name)||!/^[\p{L}\p{N}][\p{L}\p{N}_.() -]*$/u.test(name)||name.includes('..'))fail('Use a simple ZIP filename.');
 return name;
}
async function boundedBody(req,{type='application/zip',limit=IMPORT_LIMITS.archiveBytes}={}){
 if(req.headers.get('content-type')?.toLowerCase()!==type)fail(type==='application/zip'?'Upload a ZIP archive.':'Send review JSON.',415);
 const declared=req.headers.get('content-length');
 if(declared!==null&&(!/^[0-9]+$/.test(declared)||Number(declared)>limit))fail(type==='application/zip'?'ZIP file is too large.':'Review payload is too large.',413);
 const reader=req.body?.getReader();
 if(!reader)fail('Select a ZIP archive.');
 const buffer=Buffer.alloc(declared!==null?Number(declared):limit);let size=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   const end=size+value.byteLength;
   if(end>limit){await reader.cancel();fail(type==='application/zip'?'ZIP file is too large.':'Review payload is too large.',413)}
   if(end>buffer.length){await reader.cancel();fail(type==='application/zip'?'Invalid ZIP upload length.':'Invalid review payload length.')}
   buffer.set(value,size);size=end;
  }
 }finally{reader.releaseLock()}
 if(!size||declared!==null&&Number(declared)!==size)fail(type==='application/zip'?'Invalid ZIP upload length.':'Invalid review payload length.');
 return buffer.subarray(0,size);
}

export function createTemplateImportHandler({authorize=requirePlatformAdmin,getStore=templateImportStore,clock=Date.now}={}){
 return async req=>{
  try{
   if(!['GET','POST','PATCH'].includes(req.method))return new Response(null,{status:405,headers:{...headers,Allow:'GET, POST, PATCH'}});
   assertSameOrigin(req);
   const actor=await authorize();
   if(typeof actor?.id!=='string'||!actor.id)fail('Administrator identity required.',403);
   const params=new URL(req.url).searchParams;
   if(req.method==='PATCH'){
    const id=params.get('id');
    if(!validId(id))fail('Invalid template import reference.');
    const bytes=await boundedBody(req,{type:'application/json',limit:8192});
    let input;try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{fail('Invalid review JSON.')}
    if(params.get('release')==='1')return reply({ok:true,release:await changeTemplateRelease(getStore(),id,input,actor,clock)});
    if(params.get('adaptation')==='1'){
     const result=await createTemplateAdaptation(getStore(),id,input,actor,clock);
     return reply({ok:true,...result},result.duplicate?200:201);
    }
    return reply({ok:true,review:await saveTemplateReview(getStore(),id,input,actor,clock)});
   }
   if(req.method==='GET'){
    const id=params.get('id'),prefix=params.get('prefix')??'';
    if(id!==null){
     if(!validId(id))fail('Invalid template import reference.');
     if(params.get('release')==='1')return reply({ok:true,...await templateReleaseDetail(getStore(),id)});
     if(params.get('adaptation')==='1')return reply({ok:true,...await templateAdaptationDetail(getStore(),id,params.get('version'))});
     if(params.get('review')==='1')return reply({ok:true,...await templateReviewDetail(getStore(),id)});
     const found=await getStore().getMetadata(key(id));
     if(!found)fail('Template import not found.',404);
     return reply({ok:true,import:summary(id,found.metadata),limits:IMPORT_LIMITS});
    }
    if(!/^[a-f0-9]{0,64}$/.test(prefix))fail('Invalid import search prefix.');
    const store=getStore(),keys=[];let truncated=false;let scanned=0;
    // Read only bounded metadata, never archive contents. Prefix search lets
    // an administrator find older imports without an unbounded list scan.
    outer:for await(const page of store.list({prefix:'archives/'+prefix,paginate:true})){
     for(const blob of page.blobs||[]){
      if(++scanned>100){truncated=true;break outer}
      const match=/^archives\/([a-f0-9]{64})\.zip$/.exec(blob.key);
      if(!match)continue;
      if(keys.length>=listLimit){truncated=true;break outer}
      keys.push({id:match[1],key:blob.key});
     }
    }
    const rows=[];
    for(let i=0;i<keys.length;i+=8){
     const batch=await Promise.all(keys.slice(i,i+8).map(async entry=>{
      const found=await store.getMetadata(entry.key);
      return found?summary(entry.id,found.metadata):null;
     }));
     rows.push(...batch.filter(Boolean));
    }
    return reply({ok:true,imports:rows.sort((a,b)=>String(b.uploadedAt).localeCompare(String(a.uploadedAt))),truncated,limits:IMPORT_LIMITS});
   }
   const name=importName(params.get('name'));
   // Inspection happens before opening storage; invalid content cannot
   // create any metadata, source blobs, or resource registrations.
   const bytes=await boundedBody(req),report=inspectTemplateArchive(bytes);
   const store=getStore(),id=report.sha256;
   const existing=await store.getMetadata(key(id));
   if(existing){
    await readOriginal(store,id,{verifyOnly:true});
    return reply({ok:true,duplicate:true,import:summary(id,existing.metadata)});
   }
   const metadata={...report,name,status:'quarantined',uploadedAt:new Date(clock()).toISOString(),actorHash:createHash('sha256').update(actor.id).digest('hex')};
   // One immutable blob contains the bytes AND its bounded inspection report.
   // Concurrent duplicate uploads cannot create a partial entry or replace it.
   const saved=await store.set(key(id),Uint8Array.from(bytes).buffer,{metadata,onlyIfNew:true});
   if(!saved.modified){
    const winner=await store.getMetadata(key(id));
    if(!winner)fail('Import could not be confirmed. Retry the upload.',503);
    await readOriginal(store,id,{verifyOnly:true});
    return reply({ok:true,duplicate:true,import:summary(id,winner.metadata)});
   }
   return reply({ok:true,duplicate:false,import:summary(id,metadata)},201);
  }catch(error){return errorResponse(error)}
 };
}
export default createTemplateImportHandler();
export const config={rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip']}};
