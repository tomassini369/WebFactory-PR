import {readOriginal} from './template-original.mjs';
import {listApprovedTemplateRecipes,resolveApprovedTemplateRecipe,describeApprovedTemplateRecipe,selectOfferedTemplateRecipe} from './approved-template-resources.mjs';
import {changeTemplateRelease} from './template-import-release.mjs';
import {createTemplateAdaptation} from './template-import-adaptation.mjs';
import {saveTemplateReview,templateReviewDetail} from './template-import-review.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {zip,storage} from '../../scripts/qa-template-project-fixtures.mjs';
import {createHash,randomBytes} from 'node:crypto';
import {PROJECT_LIMITS,prepareTemplateProject} from '../../shared/template-project-zip.mjs';
import {inspectTemplateArchive} from './template-import-archive.mjs';
import {startProjectUpload,getProjectUpload,appendProjectChunk,cancelProjectUpload,processProjectUpload,cleanupExpiredProjectUploads} from './template-project-upload.mjs';
import {createProjectUploadHandler} from '../functions/admin-template-project-upload.mjs';

const home={path:'index.html',body:'<!doctype html><html><head><link rel="stylesheet" href="style.css"></head><body><h1>Fixture</h1><script src="motion.js"></script></body></html>'};
const stylesheet={path:'style.css',body:'@keyframes pulse{from{opacity:0}to{opacity:1}} h1{animation:pulse .2s ease}'};
const script={path:'motion.js',body:'document.querySelector("h1").classList.add("ready")',descriptor:true};
const fixture=()=>zip([home,stylesheet,script,{path:'gallery/photo.png',body:Buffer.from([0x89,0x50,0x4e,0x47]),method:0}]);

const admin={id:'admin-fixture'},other={id:'other-fixture'}
const project=()=>zip([home,stylesheet,{path:'src/App.tsx',body:'export const App=()=> <button>Upload</button>'},{path:'package.json',body:'{"dependencies":{"react":"19"}}'},{path:'vite.config.js',body:'throw Error("never execute")'},...Array.from({length:600},(_,i)=>({path:'node_modules/lib/src'+i+'.js',body:'not needed'})),{path:'__MACOSX/._index.html',body:'metadata'}]);
const prep=async source=>Buffer.from(await (await prepareTemplateProject(new Blob([source]))).archive.arrayBuffer());
test('framework ZIP retains source and resources without running configuration or dependencies',async()=>{
 const original=project(),result=await prepareTemplateProject(new Blob([original]));
 assert.equal(result.retained,4);assert.equal(result.skipped,602);
 const report=inspectTemplateArchive(Buffer.from(await result.archive.arrayBuffer()),{profile:'project',includeInventory:true});
 assert.equal(report.inspection,'project-zip-v2');assert.equal(report.entrypoint,'index.html');assert.equal(report.fileCount,4);assert.equal(report.counts.scripts,1);
 assert.throws(()=>inspectTemplateArchive(original),{status:413});
});
test('traversal, secrets, malformed bytes and tampered payloads remain blocked',async()=>{
 for(const path of ['../escape.js','.env','src/id_rsa','src/secret.json','node_modules/demo/.env.local','node_modules/.npmrc','__MACOSX/x.key']){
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

async function sendOriginal(store,bytes,digest=createHash('sha256').update(bytes).digest('hex')){
 const session=await startProjectUpload(store,admin,{name:'Upload button v2(1).zip',length:bytes.length,sourceSha256:digest});
 for(let offset=0;offset<bytes.length;offset+=PROJECT_LIMITS.chunkBytes)
  await appendProjectChunk(store,admin,session.id,offset,bytes.subarray(offset,offset+PROJECT_LIMITS.chunkBytes));
 return processProjectUpload(store,admin,session.id);
}
test('preserve complete originals, bind review to derived bytes, and isolate distinct builds',async()=>{
 const {store,rows}=storage();
 const dependency=randomBytes(PROJECT_LIMITS.chunkBytes);
 const sources=[1,2].map(version=>zip([home,stylesheet,{path:'vite.config.js',body:'throw Error("not executed")'},{path:'package-lock.json',body:JSON.stringify({version})},{path:'node_modules/a/blob.js',method:0,body:dependency}]));
 const ids=new Set(),copies=new Set();
 for(const source of sources){
  const outcome=await sendOriginal(store,source);
  assert.equal(outcome.state,'ready',outcome.error);
  const {id,sourceEntries,sourceBytes,analysisSha256}=outcome.result.import;
  ids.add(id);copies.add(analysisSha256);
  assert.equal(sourceEntries,5);assert.equal(sourceBytes,source.length);
  assert.equal(id,createHash('sha256').update(source).digest('hex'));
  const copy=rows.get('archives/'+id+'.zip');
  assert.equal(analysisSha256,createHash('sha256').update(copy.data).digest('hex'));
  assert.deepEqual(copy.data,await prep(source));
  assert.deepEqual(Buffer.from(await (await readOriginal(store,id)).arrayBuffer()),source);
  assert.deepEqual((await templateReviewDetail(store,id)).inventory.map(x=>x.path),['index.html','style.css']);
  assert.equal((await sendOriginal(store,source)).result.duplicate,true);
  copy.data[0]^=1;await assert.rejects(templateReviewDetail(store,id),{status:409});
 }
 assert.equal(ids.size,2);assert.equal(copies.size,1);
});
test('mismatched input digest or rejected project cannot finish as archived',async()=>{
 for(const source of [project(),zip([home,{path:'.env',body:'test'}])]){
  const {store,rows}=storage();
  const result=await sendOriginal(store,source,source.length>1000?'0'.repeat(64):undefined);
  assert.equal(result.state,'failed');assert.equal(rows.size,1);
 }
});
test('staging cleanup leaves originals intact and duplicates verify both stored copies',async()=>{
 const {store,rows}=storage(),source=project();
 const {id}=(await sendOriginal(store,source)).result.import;
 assert.equal(await cleanupExpiredProjectUploads(store,()=>Date.now()+3601000),1);
 assert.deepEqual(Buffer.from(await (await readOriginal(store,id)).arrayBuffer()),source);
 const original=rows.get('originals/'+id+'/0');
 original.data[17]^=1;
 await assert.rejects(readOriginal(store,id),{status:409});
 assert.equal((await sendOriginal(store,source)).state,'failed');
 original.data[17]^=1;
 const analysis=rows.get('archives/'+id+'.zip');
 const entries=analysis.metadata.sourceEntries;analysis.metadata.sourceEntries=-1;
 await assert.rejects(templateReviewDetail(store,id),{status:409});
 analysis.metadata.sourceEntries=entries;
 analysis.data[19]^=1;
 assert.equal((await sendOriginal(store,source)).state,'failed');
});
test('a static ZIP previously archived as one blob can also be submitted in project mode',async()=>{
 const {store,rows}=storage(),source=zip([home,stylesheet,script]);
 const report=inspectTemplateArchive(source);
 await store.set('archives/'+report.sha256+'.zip',Uint8Array.from(source).buffer,{metadata:{...report,status:'quarantined'}});
 const result=await sendOriginal(store,source);
 assert.equal(result.state,'ready',result.error);assert.equal(result.result.duplicate,true);
 assert.equal(rows.size,2);
 assert.deepEqual(Buffer.from(await (await readOriginal(store,report.sha256)).arrayBuffer()),source);
});
test('only the approved and active native adaptation reaches the Factory AI and MCP catalog',async()=>{
 const {store}=storage(),deps={enabled:true,getStore:()=>store};
 const {id}=(await sendOriginal(store,project())).result.import;
 const list=async()=>(await listApprovedTemplateRecipes({},deps)).recipes;
 assert.deepEqual(await list(),[]);
 await saveTemplateReview(store,id,{revision:0,name:'Fixture',category:'Barber',style:'Luxury',sections:['gallery'],decision:'ready_for_conversion',rights:'owned',rightsReference:'Synthetic fixture',note:'Local fixture only',reviewCompleted:true},admin);
 const {adaptation}=await createTemplateAdaptation(store,id,{reviewRevision:1,baseTemplateSlug:'northline-barber',selections:[{slot:'gallery',resourceId:'gallery-luxury-image-motion-v1',sourceTemplateSlug:'isla-living'}]},admin);
 const release=(action,revision)=>changeTemplateRelease(store,id,{action,version:adaptation.id,reviewRevision:1,revision,confirmed:true},admin);
 await release('approve',0);assert.deepEqual(await list(),[]);
 await release('activate',1);
 const offered=(await list()).map(describeApprovedTemplateRecipe);
 assert.equal(offered.length,1);assert.equal(offered[0].sections[0].motionPreset,'gallery-image-reveal-v1');
 assert.doesNotMatch(JSON.stringify(offered),/node_modules|App.tsx|Local fixture|vite.config/);
 const select=()=>selectOfferedTemplateRecipe({recipeRef:offered[0].reference},offered,{resolve:ref=>resolveApprovedTemplateRecipe(ref,deps)});
 assert.equal((await select()).sourceBehavior,'not_imported');
 await release('deactivate',2);assert.deepEqual(await list(),[]);
 await assert.rejects(select(),{status:409});
});
