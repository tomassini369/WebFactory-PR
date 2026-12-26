import {preserveOriginal,readOriginal} from './template-original.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {PROJECT_LIMITS,prepareTemplateProject} from '../../shared/template-project-zip.mjs';
import {inspectTemplateArchive} from './template-import-archive.mjs';
const error=(message,status=400)=>Object.assign(Error(message),{status});
const ttl=60*60*1000;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const validId=id=>typeof id==='string'&&/^[0-9a-f-]{36}$/.test(id);
const prefix=actor=>'project-staging/'+sha(actor.id)+'/';
const sessionKey=actor=>prefix(actor)+'current.json';
const chunkKey=(actor,id,n)=>prefix(actor)+id+'/'+String(n);
function nameOf(value){
 const name=typeof value==='string'?value.normalize('NFC'):'';
 if(!name||Buffer.byteLength(name)>120||!/[.]zip$/i.test(name)||!/^[\p{L}\p{N}][\p{L}\p{N}_.() -]*$/u.test(name)||name.includes('..'))throw error('Use a simple ZIP filename.');
 return name;
}
function projectSession(record){
 if(!record?.etag)return null;
 const row=record.data;
 if(!validId(row?.id)||!['uploading','queued','processing','ready','failed','cancelled'].includes(row.state)||!Number.isSafeInteger(row.length)||row.length<22||row.length>PROJECT_LIMITS.sourceBytes||!Number.isSafeInteger(row.offset)||row.offset<0||row.offset>row.length||!Number.isSafeInteger(row.expires))throw error('Upload state unavailable.',503);
 return row;
}
const exposed=row=>({id:row.id,state:row.state,length:row.length,offset:row.offset,...(row.result?{result:row.result}:{}),...(row.error?{error:row.error}:{})});
const count=row=>Math.ceil(row.length/PROJECT_LIMITS.chunkBytes);
async function cleanChunks(store,actor,row){
 for(let n=0;n<count(row);n++)await store.delete(chunkKey(actor,row.id,n));
}
async function load(store,actor,id,clock){
 const record=await store.getWithMetadata(sessionKey(actor),{type:'json'}),row=projectSession(record);
 if(!row||id!==null&&row.id!==id||row.expires<clock())throw error('Upload expired.',404);
 return {record,row};
}
async function save(store,actor,row,etag){
 const result=await store.setJSON(sessionKey(actor),row,etag?{onlyIfMatch:etag}:{onlyIfNew:true});
 if(!result.modified)throw error('Upload state changed. Refresh and retry.',409);
}
export async function startProjectUpload(store,actor,input,clock=Date.now){
 const name=nameOf(input?.name),length=input?.length,sourceSha256=input?.sourceSha256;
 if(sourceSha256!==undefined&&(typeof sourceSha256!=='string'||!/^[a-f0-9]{64}$/.test(sourceSha256)))throw error('Invalid original digest.');
 if(!Number.isSafeInteger(length)||length<22||length>PROJECT_LIMITS.sourceBytes)throw error('The project exceeds the template import limits.',413);
 const existing=await store.getWithMetadata(sessionKey(actor),{type:'json'}),old=projectSession(existing);
 if(old&&old.expires>=clock()&&['uploading','queued','processing'].includes(old.state))throw error('An upload is already in progress. Resume or cancel it.',409);
 const row={id:randomUUID(),name,length,...(sourceSha256?{sourceSha256}:{}),offset:0,state:'uploading',expires:clock()+ttl};
 // Reserve one staging slot per administrator. Cleanup only the prior exact
 // session, never the currently reserved session or a different admin's data.
 await save(store,actor,row,existing?.etag);
 if(old)await cleanChunks(store,actor,old);
 return exposed(row);
}
export async function getProjectUpload(store,actor,id,clock=Date.now){
 return exposed((await load(store,actor,id,clock)).row);
}
export async function appendProjectChunk(store,actor,id,offset,bytes,clock=Date.now){
 if(!validId(id))throw error('Invalid project upload reference.');
 const {record,row}=await load(store,actor,id,clock);
 if(row.state!=='uploading'||offset!==row.offset)throw error('Upload offset changed.',409);
 const expected=Math.min(PROJECT_LIMITS.chunkBytes,row.length-offset);
 if(!(bytes instanceof Uint8Array)||bytes.length!==expected||offset%PROJECT_LIMITS.chunkBytes!==0)throw error('Invalid project chunk length.');
 const key=chunkKey(actor,id,offset/PROJECT_LIMITS.chunkBytes),digest=sha(bytes);
 const saved=await store.set(key,Uint8Array.from(bytes).buffer,{onlyIfNew:true,metadata:{digest}});
 if(!saved.modified&&(await store.getMetadata(key))?.metadata?.digest!==digest)throw error('Upload chunk changed.',409);
 const end=offset+bytes.length,next={...row,offset:end,state:end===row.length?'queued':'uploading',expires:clock()+ttl};
 try{await save(store,actor,next,record.etag)}catch(e){
  const current=projectSession(await store.getWithMetadata(sessionKey(actor),{type:'json'}));
  if(!current||current.id!==id||['cancelled','failed'].includes(current.state))await store.delete(key);
  throw e;
 }
 return exposed(next);
}
export async function cancelProjectUpload(store,actor,id,clock=Date.now){
 if(!validId(id))throw error('Invalid project upload reference.');
 const {record,row}=await load(store,actor,id,clock);
 if(row.state==='processing')throw error('The project is being inspected. Wait for its result.',409);
 if(['ready','failed','cancelled'].includes(row.state))return exposed(row);
 const next={...row,state:'cancelled'};
 await save(store,actor,next,record.etag);await cleanChunks(store,actor,row);
 return exposed(next);
}
export async function processProjectUpload(store,actor,id,clock=Date.now){
 if(!validId(id))throw error('Invalid project upload reference.');
 const {record,row}=await load(store,actor,id,clock);
 if(row.state!=='queued')return exposed(row);
 const processing={...row,state:'processing',expires:clock()+ttl};
 await save(store,actor,processing,record.etag);
 const lease=await load(store,actor,id,clock);
 if(lease.row.state!=='processing')return exposed(lease.row);
 let next;
 try{
  const chunks=[],hash=createHash('sha256');
  for(let n=0;n<count(row);n++){
   const part=await store.getWithMetadata(chunkKey(actor,id,n),{type:'arrayBuffer'});
   const expected=Math.min(PROJECT_LIMITS.chunkBytes,row.length-n*PROJECT_LIMITS.chunkBytes);
   if(!(part?.data instanceof ArrayBuffer)||part.data.byteLength!==expected||sha(new Uint8Array(part.data))!==part.metadata?.digest)throw error('Stored project chunk integrity check failed.',409);
   hash.update(new Uint8Array(part.data));
   chunks.push(new Blob([part.data]));
  }
  const digest=hash.digest('hex');
  if(row.sourceSha256&&digest!==row.sourceSha256)throw error('Original ZIP integrity check failed.');
  const source=new Blob(chunks);
  // Derive the review archive independently. Never trust a client-supplied
  // inventory or run configuration/scripts bundled in the original.
  const prepared=await prepareTemplateProject(source);
  const buffer=new Uint8Array(await prepared.archive.arrayBuffer());
  const report=inspectTemplateArchive(buffer,{profile:'project'}),archiveKey='archives/'+digest+'.zip';
  const existing=await store.getMetadata(archiveKey);
  if(!existing&&digest!==report.sha256)await preserveOriginal(store,source,digest);
  const metadata={...report,sha256:digest,analysisSha256:report.sha256,sourceBytes:source.size,sourceEntries:prepared.sourceEntries,name:row.name,status:'quarantined',uploadedAt:new Date(clock()).toISOString(),actorHash:sha(actor.id)};
  const saved=existing?{modified:false}:await store.set(archiveKey,buffer.buffer,{metadata,onlyIfNew:true});
  // Read back the committed copy. A legacy static import may already own
  // this digest and contain the exact original without any normalization.
  const {data,metadata:actual}=await store.getWithMetadata(archiveKey,{type:'arrayBuffer'})||{};
  if(!actual||actual.sha256!==digest||actual.status!=='quarantined'||
     !['project-zip-v2','static-zip-v1'].includes(actual.inspection)||
     !(data instanceof ArrayBuffer)||actual.archiveBytes!==data.byteLength||
     sha(new Uint8Array(data))!==(actual.analysisSha256??digest)||
     (actual.sourceBytes??actual.archiveBytes)!==source.size||
     actual.analysisSha256!==undefined&&(actual.analysisSha256!==report.sha256||actual.sourceEntries!==prepared.sourceEntries))
   throw error('Import could not be confirmed. Retry the upload.',503);
  if(!saved.modified&&actual.analysisSha256&&actual.analysisSha256!==digest)await readOriginal(store,digest,{verifyOnly:true});
  const {actorHash,...publicMetadata}=actual;
  next={...processing,state:'ready',result:{duplicate:!saved.modified,import:{id:digest,...publicMetadata}}};
 }catch(e){next={...processing,state:'failed',error:e?.status===400||e?.status===413?e.message:'Project inspection failed. Retry the upload.'}}
 await save(store,actor,next,lease.record.etag);
 await cleanChunks(store,actor,row);
 return exposed(next);
}

// Scheduled collection of abandoned production staging sessions. Never touch archives.
export async function cleanupExpiredProjectUploads(store,clock=Date.now){
 let cleaned=0;
 for await(const page of store.list({prefix:'project-staging/',paginate:true})){
  for(const {key} of page.blobs){
   if(!/^project-staging\/[a-f0-9]{64}\/current\.json$/.test(key))continue;
   const record=await store.getWithMetadata(key,{type:'json'}),row=projectSession(record);
   if(!row||row.expires>=clock()||row.cleaned===true)continue;
   const next={...row,state:'cancelled',expires:0};
   const changed=await store.setJSON(key,next,{onlyIfMatch:record.etag});
   if(!changed.modified)continue;
   const root=key.slice(0,-'current.json'.length);
   for(let n=0;n<count(row);n++)await store.delete(root+row.id+'/'+n);
   const updated=await store.getWithMetadata(key,{type:'json'});
   if(updated?.data?.id===row.id&&updated.data.state==='cancelled')await store.setJSON(key,{...updated.data,cleaned:true},{onlyIfMatch:updated.etag});
   cleaned++;if(cleaned>=50)return cleaned;
  }
 }
 return cleaned;
}
