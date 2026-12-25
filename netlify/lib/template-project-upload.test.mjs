import test from 'node:test';
import assert from 'node:assert/strict';
import {crc32,deflateRawSync} from 'node:zlib';
import {randomBytes} from 'node:crypto';
import {PROJECT_LIMITS,prepareTemplateProject} from '../../shared/template-project-zip.mjs';
import {inspectTemplateArchive} from './template-import-archive.mjs';
import {startProjectUpload,getProjectUpload,appendProjectChunk,cancelProjectUpload,processProjectUpload,cleanupExpiredProjectUploads} from './template-project-upload.mjs';
import {createProjectUploadHandler} from '../functions/admin-template-project-upload.mjs';

// Independent minimal ZIP fixture writer. All bytes are synthetic.
function zip(entries){
 const locals=[],centrals=[];let offset=0;
 for(const entry of entries){
  const {path,body='',method=8,flags=0x800,attributes=0x81a40000,descriptor=false}=entry;
  const name=Buffer.from(path),raw=Buffer.from(body),data=method===8?deflateRawSync(raw):raw,crc=crc32(raw);
  const local=Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(flags|(descriptor?8:0),6);local.writeUInt16LE(method,8);
  local.writeUInt32LE(descriptor?0:crc,14);local.writeUInt32LE(descriptor?0:data.length,18);local.writeUInt32LE(descriptor?0:raw.length,22);local.writeUInt16LE(name.length,26);
  const dd=Buffer.alloc(descriptor?16:0);
  if(descriptor){dd.writeUInt32LE(0x08074b50);dd.writeUInt32LE(crc,4);dd.writeUInt32LE(data.length,8);dd.writeUInt32LE(raw.length,12)}
  const central=Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50);central.writeUInt16LE(0x314,4);central.writeUInt16LE(20,6);central.writeUInt16LE(flags|(descriptor?8:0),8);central.writeUInt16LE(method,10);
  central.writeUInt32LE(crc,16);central.writeUInt32LE(data.length,20);central.writeUInt32LE(raw.length,24);central.writeUInt16LE(name.length,28);central.writeUInt32LE(attributes>>>0,38);central.writeUInt32LE(offset,42);
  locals.push(local,name,data,dd);centrals.push(central,name);
  offset+=local.length+name.length+data.length+dd.length;
 }
 const central=Buffer.concat(centrals),end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(central.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...locals,central,end]);
}
const home={path:'index.html',body:'<!doctype html><html><head><link rel="stylesheet" href="style.css"></head><body><h1>Fixture</h1><script src="motion.js"></script></body></html>'};
const stylesheet={path:'style.css',body:'@keyframes pulse{from{opacity:0}to{opacity:1}} h1{animation:pulse .2s ease}'};
const script={path:'motion.js',body:'document.querySelector("h1").classList.add("ready")',descriptor:true};
const fixture=()=>zip([home,stylesheet,script,{path:'gallery/photo.png',body:Buffer.from([0x89,0x50,0x4e,0x47]),method:0}]);

const admin={id:'admin-fixture'},other={id:'other-fixture'}
const project=()=>zip([home,stylesheet,{path:'src/App.tsx',body:'export const App=()=> <button>Upload</button>'},{path:'package.json',body:'{"dependencies":{"react":"19"}}'},{path:'vite.config.js',body:'throw Error("never execute")'},...Array.from({length:600},(_,i)=>({path:'node_modules/lib/src'+i+'.js',body:'not needed'})),{path:'__MACOSX/._index.html',body:'metadata'}]);
const prep=async source=>Buffer.from(await (await prepareTemplateProject(new Blob([source]))).archive.arrayBuffer());
function storage(){
 const rows=new Map();let sequence=0;
 return {rows,store:{
  async getWithMetadata(key,{type}){const v=rows.get(key);if(!v)return null;return {etag:v.etag,metadata:structuredClone(v.metadata),data:type==='arrayBuffer'?Uint8Array.from(v.data).buffer:structuredClone(v.data)}},
  async getMetadata(key){const v=rows.get(key);return v?{etag:v.etag,metadata:structuredClone(v.metadata)}:null},
  async setJSON(key,data,opts){return this.set(key,structuredClone(data),opts)},
  async set(key,data,opts={}){const existing=rows.get(key);if(opts.onlyIfNew&&existing||opts.onlyIfMatch&&existing?.etag!==opts.onlyIfMatch)return {modified:false};rows.set(key,{etag:String(++sequence),data:data instanceof ArrayBuffer?Buffer.from(data):data,metadata:opts.metadata});return {modified:true}},
  async delete(key){rows.delete(key)},
  async *list({prefix}){yield {blobs:[...rows.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}
 }};
}
test('framework ZIP retains source and resources without running configuration or dependencies',async()=>{
 const original=project(),result=await prepareTemplateProject(new Blob([original]));
 assert.equal(result.retained,4);assert.equal(result.skipped,602);
 const report=inspectTemplateArchive(Buffer.from(await result.archive.arrayBuffer()),{profile:'project',includeInventory:true});
 assert.equal(report.inspection,'project-zip-v2');assert.equal(report.entrypoint,'index.html');assert.equal(report.fileCount,4);assert.equal(report.counts.scripts,1);
 assert.throws(()=>inspectTemplateArchive(original),{status:413});
});
test('traversal, secrets, malformed bytes and tampered payloads remain blocked',async()=>{
 for(const path of ['../escape.js','.env','src/id_rsa','src/secret.json']){
  await assert.rejects(prep(zip([home,{path,body:'x'}])));
 }
 await assert.rejects(prep(Buffer.from('not zip')));
 const bytes=await prep(zip([home,{path:'motion.js',body:'console.log(42)',method:0}]));
 const index=bytes.indexOf('console.log(42)');bytes[index]^=1;
 assert.throws(()=>inspectTemplateArchive(bytes,{profile:'project'}),{status:400});
});
test('chunks are verified, actor isolated, asynchronously quarantined and deduplicated',async()=>{
 const {store,rows}=storage();
 const source=zip([home,stylesheet,{path:'gallery/photo.png',method:0,body:Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47]),randomBytes(PROJECT_LIMITS.chunkBytes+100)])}])
 const bytes=await prep(source);
 assert.ok(bytes.length>PROJECT_LIMITS.chunkBytes);
 let session=await startProjectUpload(store,admin,{name:'Upload button v2.zip',length:bytes.length});
 await assert.rejects(startProjectUpload(store,admin,{name:'next.zip',length:bytes.length}),{status:409});
 await assert.rejects(getProjectUpload(store,other,session.id),{status:404});
 await assert.rejects(appendProjectChunk(store,admin,session.id,0,bytes.subarray(0,2)),{status:400});
 for(let offset=0;offset<bytes.length;offset+=PROJECT_LIMITS.chunkBytes)session=await appendProjectChunk(store,admin,session.id,offset,bytes.subarray(offset,offset+PROJECT_LIMITS.chunkBytes));
 assert.equal(session.state,'queued');
 const complete=await processProjectUpload(store,admin,session.id);
 assert.equal(complete.state,'ready',complete.error);assert.equal(complete.result.import.status,'quarantined');assert.equal(complete.result.import.inspection,'project-zip-v2');
 const archive=rows.get('archives/'+complete.result.import.id+'.zip');assert.deepEqual(archive.data,bytes);
 assert.equal(complete.result.import.actorHash,undefined);assert.equal(rows.size,2);
 let second=await startProjectUpload(store,admin,{name:'copy.zip',length:bytes.length});
 for(let offset=0;offset<bytes.length;offset+=PROJECT_LIMITS.chunkBytes)second=await appendProjectChunk(store,admin,second.id,offset,bytes.subarray(offset,offset+PROJECT_LIMITS.chunkBytes));
 const duplicate=await processProjectUpload(store,admin,second.id);assert.equal(duplicate.result.duplicate,true);assert.equal(rows.size,2);
});
test('cancellation and expiry collect only staging and preserve other administrators',async()=>{
 const {store,rows}=storage(),bytes=await prep(project()),start=()=>100;
 const a=await startProjectUpload(store,admin,{name:'one.zip',length:bytes.length},start);
 const b=await startProjectUpload(store,other,{name:'two.zip',length:bytes.length},start);
 await appendProjectChunk(store,admin,a.id,0,bytes,start);
 await appendProjectChunk(store,other,b.id,0,bytes,start);
 assert.equal((await cancelProjectUpload(store,admin,a.id,start)).state,'cancelled');
 assert.equal((await getProjectUpload(store,other,b.id,start)).state,'queued');
 assert.equal(await cleanupExpiredProjectUploads(store,()=>3600101),2);
 assert.equal(await cleanupExpiredProjectUploads(store,()=>3600102),0);
 assert.equal(rows.size,2);
});
test('authorization and same-origin validation precede project storage access',async()=>{
 let opened=0;
 const req=origin=>new Request('https://fixture.example/.netlify/functions/admin-template-project-upload',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:'{"name":"one.zip","length":100}'});
 for(const status of [401,403]){
  const handler=createProjectUploadHandler({authorize:async()=>{throw Object.assign(Error('Not authorized'),{status})},getStore:()=>{opened++;throw Error('must not open')}});
  assert.equal((await handler(req('https://fixture.example'))).status,status);
 }
 const handler=createProjectUploadHandler({authorize:async()=>admin,getStore:()=>{opened++;throw Error('must not open')}});
 assert.equal((await handler(req('https://foreign.example'))).status,403);assert.equal(opened,0);
});
