import test from 'node:test';
import assert from 'node:assert/strict';
import {crc32,deflateRawSync} from 'node:zlib';
import {inspectTemplateArchive,IMPORT_LIMITS} from './template-import-archive.mjs';
import {createTemplateImportHandler} from '../functions/admin-template-imports.mjs';
import {templateImportStore} from './template-import-store.mjs';
import {getNativeCompositionCandidates} from '../../shared/template-composition.mjs';
import {getNativeTemplate} from '../../shared/template-library.mjs';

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

test('static source import inspects a ZIP with CSS and behavior without executing it',()=>{
 const bytes=fixture(),report=inspectTemplateArchive(bytes);
 assert.match(report.sha256,/^[a-f0-9]{64}$/);assert.equal(report.fileCount,4);
 assert.equal(report.entrypoint,'index.html');assert.equal(report.archiveBytes,bytes.length);
 assert.deepEqual(report.counts,{pages:1,styles:1,scripts:1,data:0,documents:0,images:1,fonts:0});
 assert.deepEqual(Object.keys(report).sort(),['archiveBytes','counts','entrypoint','expandedBytes','fileCount','inspection','sha256']);
 // This script would throw if evaluated; quarantine parses text only.
 assert.equal(inspectTemplateArchive(zip([home,{path:'motion.js',body:'throw new Error("must never run")'}])).fileCount,2);
});
test('single wrapping directory and stored entries are supported',()=>{
 const report=inspectTemplateArchive(zip([{path:'site/',method:0,attributes:0x41ed0010},{...home,path:'site/index.html',method:0},{...stylesheet,path:'site/style.css'}]));
 assert.equal(report.entrypoint,'site/index.html');assert.equal(report.fileCount,2);
});
test('traversal, links, special files, duplicates and conflicting paths are rejected',()=>{
 for(const path of ['../escape.js','/escape.js','x/../escape.js','x\\escape.js','C:/escape.js','a//escape.js','x/.hidden.js','x ./style.css','NUL.js']){
  assert.throws(()=>inspectTemplateArchive(zip([home,{path,body:'x'}])),{status:400},path);
 }
 for(const attributes of [0xa1ff0000,0x21ff0000,0x61ff0000]){
  assert.throws(()=>inspectTemplateArchive(zip([home,{path:'link.js',body:'../somewhere',attributes}])),{status:400});
 }
 for(const extra of [[{path:'INDEX.HTML',body:'x'}],[{path:'style.css',body:'x'},{path:'style.css/index.html',body:'x'}],[{path:'index.htm',body:'x'}]]){
  assert.throws(()=>inspectTemplateArchive(zip([home,...extra])),{status:400});
 }
});
// Generate synthetic credential-shaped fixtures at runtime; no real secret is stored.
test('secret files, configuration, nested archives and obvious network calls are rejected',()=>{
 for(const path of ['.env','credentials.json','node_modules/foo.js','package.json','vite.config.js','server.php','archive.zip','photo.exe','service-worker.js']){
  assert.throws(()=>inspectTemplateArchive(zip([home,{path,body:'x'}])),{status:400},path);
 }
 for(const body of ['fetch("/api")','new WebSocket("wss://example.invalid")','console.log("https://example.invalid")','const token="-----BEGIN PRIVATE KEY-----"','const key="'+['gh','p','_', 'abcdefghijklmnopqrstuvwxyz'].join('')+'"']){
  assert.throws(()=>inspectTemplateArchive(zip([home,{path:'motion.js',body}])),{status:400},body);
 }
 assert.throws(()=>inspectTemplateArchive(zip([{path:'details.html',body:'page'}])),{status:400});
 assert.throws(()=>inspectTemplateArchive(zip([{...home,path:'site/index.html'},{...stylesheet,path:'other/style.css'}])),{status:400});
});
test('size, expanded ratio and count budgets are enforced',()=>{
 assert.throws(()=>inspectTemplateArchive(Buffer.alloc(IMPORT_LIMITS.archiveBytes+1)),{status:413});
 assert.throws(()=>inspectTemplateArchive(zip([home,{path:'large.txt',body:'x'.repeat(IMPORT_LIMITS.fileBytes+1)}])),{status:413});
 assert.throws(()=>inspectTemplateArchive(zip([home,{path:'ratio.txt',body:'x'.repeat(100000)}])),{status:413});
 assert.throws(()=>inspectTemplateArchive(zip([home,...Array.from({length:IMPORT_LIMITS.entries},(_,i)=>({path:'part'+i+'.css',body:'body{}'}))])),{status:413});
});
test('encryption, malformed offsets, trailing data, tampered CRC and local filename mismatch fail closed',()=>{
 const valid=fixture();
 const centralOffset=valid.readUInt32LE(valid.length-6);
 const variants=[zip([home,{path:'secret.js',body:'x',flags:0x801}]),Buffer.concat([valid,Buffer.from([1])]),valid.subarray(0,valid.length-1)];
 const crc=Buffer.from(valid);crc.writeUInt32LE(1,centralOffset+16);variants.push(crc);
 const local=Buffer.from(valid);local[30]=0x7a;variants.push(local);
 const overlap=Buffer.from(valid);overlap.writeUInt32LE(1,centralOffset+42);variants.push(overlap);
 const payload=Buffer.from(valid);payload[30+Buffer.byteLength(home.path)]^=0xff;variants.push(payload);
 for(const bytes of variants)assert.throws(()=>inspectTemplateArchive(bytes),{status:400});
});

const origin='https://preview.example.invalid';
function request(method='GET',query='',bytes=fixture(),opts={}){
 return new Request(origin+'/.netlify/functions/admin-template-imports'+query,{
  method,headers:{Origin:origin,...(method==='POST'?{'Content-Type':'application/zip'}:method==='PATCH'?{'Content-Type':'application/json'}:{}),...opts},
  ...(method==='POST'?{body:new Uint8Array(bytes)}:method==='PATCH'?{body:JSON.stringify(bytes)}:{})
 });
}
function mockStore(){
 const rows=new Map();let writes=0,reads=0;
 return {rows,writes:()=>writes,reads:()=>reads,store:{
  async getMetadata(key){reads++;return rows.has(key)?{metadata:structuredClone(rows.get(key).metadata)}:null},
  async set(key,bytes,{metadata,onlyIfNew}){assert.equal(onlyIfNew,true);if(rows.has(key))return {modified:false};writes++;rows.set(key,{bytes:Buffer.from(bytes),metadata:structuredClone(metadata)});return {modified:true}},
  async getWithMetadata(key,{type}){const row=rows.get(key);if(!row)return null;return {etag:row.etag||'archive',metadata:structuredClone(row.metadata||{}),data:type==='arrayBuffer'?Uint8Array.from(row.bytes).buffer:structuredClone(row.data)}},
  async setJSON(key,data,options){const old=rows.get(key);if(options.onlyIfNew&&old||options.onlyIfMatch&&old?.etag!==options.onlyIfMatch)return {modified:false};writes++;rows.set(key,{data:structuredClone(data),etag:String(writes)});return {modified:true}},
  async *list({prefix}){yield {blobs:[...rows.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}
 }};
}
const admin=async()=>({id:'fixture-platform-admin'});
const forbidden=status=>async()=>{throw Object.assign(Error('Not authorized'),{status})};
test('only the authenticated platform administrator can reach storage; foreign writes reject first',async()=>{
 let opens=0;
 for(const status of [401,403]){
  const handler=createTemplateImportHandler({authorize:forbidden(status),getStore:()=>{opens++;throw Error('must not open')}});
  assert.equal((await handler(request('GET'))).status,status);
  assert.equal((await handler(request('POST','?name=page.zip'))).status,status);
 }
 const handler=createTemplateImportHandler({authorize:admin,getStore:()=>{opens++;throw Error('must not open')}});
 assert.equal((await handler(request('POST','?name=page.zip',fixture(),{Origin:'https://foreign.example.invalid'}))).status,403);
 assert.equal((await handler(request('DELETE'))).status,405);
 assert.equal(opens,0);
});
test('valid import is one private immutable artifact; duplicate upload and listing return metadata only',async()=>{
 const db=mockStore(),handler=createTemplateImportHandler({authorize:admin,getStore:()=>db.store,clock:()=>0});
 const bytes=fixture(),response=await handler(request('POST','?name=page.zip',bytes));
 assert.equal(response.status,201,await response.clone().text());assert.match(response.headers.get('cache-control'),/no-store/);
 const result=await response.json(),{id}=result.import;
 assert.equal(result.import.status,'quarantined');assert.equal(result.duplicate,false);
 assert.equal(db.rows.size,1);assert.deepEqual(db.rows.get('archives/'+id+'.zip').bytes,bytes);
 assert.match(db.rows.get('archives/'+id+'.zip').metadata.actorHash,/^[a-f0-9]{64}$/);
 assert.ok(Buffer.byteLength(JSON.stringify(db.rows.get('archives/'+id+'.zip').metadata))<2048);
 const again=await handler(request('POST','?name=renamed.zip',bytes));
 assert.equal(again.status,200);assert.deepEqual(await again.json(),{...result,duplicate:true});
 assert.equal(db.writes(),1);
 const listed=await (await handler(request('GET','?prefix='+id.slice(0,5)))).json();
 assert.deepEqual(listed.imports,[result.import]);assert.equal(listed.truncated,false);
 const found=await (await handler(request('GET','?id='+id))).json();
 assert.deepEqual(found.import,result.import);
 assert.equal(found.import.actorHash,undefined);assert.equal(found.import.bytes,undefined);
 assert.equal((await handler(request('GET','?id=../archive.zip'))).status,400);
 assert.equal((await handler(request('GET','?id='+'a'.repeat(64)))).status,404);
 // Imported objects do not become native resources or AI candidates.
 assert.equal(getNativeTemplate(id),null);
 assert.equal(getNativeCompositionCandidates().enabled,false);
});
test('malformed content, unexpected MIME and oversized declared or actual payload do not write',async()=>{
 let opens=0;
 const handler=createTemplateImportHandler({authorize:admin,getStore:()=>{opens++;throw Error('must not open')}});
 assert.equal((await handler(request('POST','?name=page.zip',Buffer.from('not zip')))).status,400);
 assert.equal((await handler(request('POST','?name=../page.zip'))).status,400);
 assert.equal((await handler(request('POST','?name=page.zip',fixture(),{'Content-Type':'text/html'}))).status,415);
 assert.equal((await handler(request('POST','?name=page.zip',fixture(),{'Content-Length':String(IMPORT_LIMITS.archiveBytes+1)}))).status,413);
 assert.equal((await handler(request('POST','?name=page.zip',Buffer.alloc(IMPORT_LIMITS.archiveBytes+1)))).status,413);
 assert.equal((await handler(request('POST','?name=page.zip',fixture(),{'Content-Length':'1'}))).status,400);
 assert.equal(opens,0);
});
test('concurrent identical imports have one immutable stored winner',async()=>{
 const db=mockStore(),handler=createTemplateImportHandler({authorize:admin,getStore:()=>db.store});
 const results=await Promise.all([handler(request('POST','?name=one.zip')),handler(request('POST','?name=two.zip'))]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,201]);assert.equal(db.writes(),1);
 const values=await Promise.all(results.map(r=>r.json()));
 assert.deepEqual(values[0].import,values[1].import);
});

test('quarantine stores are isolated per preview deploy and distinct from production',t=>{
 const priorContext=globalThis.netlifyBlobsContext,priorNetlify=globalThis.Netlify;
 t.after(()=>{if(priorContext===undefined)delete globalThis.netlifyBlobsContext;else globalThis.netlifyBlobsContext=priorContext;if(priorNetlify===undefined)delete globalThis.Netlify;else globalThis.Netlify=priorNetlify});
 globalThis.netlifyBlobsContext=Buffer.from(JSON.stringify({siteID:'fixture',token:'fixture',deployID:'a'.repeat(24)})).toString('base64');
 globalThis.Netlify={context:{deploy:{context:'deploy-preview'}}};
 const preview=templateImportStore();
 globalThis.Netlify.context.deploy.context='production';
 const production=templateImportStore();
 assert.match(preview.name,/^deploy:.*:webfactory-template-quarantine$/);
 assert.equal(production.name,'site:webfactory-template-quarantine');
 assert.notEqual(preview.name,production.name);
});
test('list is bounded to 50 metadata reads and can find a specific older reference',async()=>{
 const db=mockStore(),report=inspectTemplateArchive(fixture()),handler=createTemplateImportHandler({authorize:admin,getStore:()=>db.store});
 for(let i=0;i<60;i++){
  const id=i.toString(16).padStart(64,'0');
  db.rows.set('archives/'+id+'.zip',{metadata:{...report,sha256:id,name:'fixture-'+i+'.zip',status:'quarantined',uploadedAt:new Date(i).toISOString()}});
 }
 const result=await (await handler(request('GET'))).json();
 assert.equal(result.imports.length,50);assert.equal(result.truncated,true);assert.equal(db.reads(),50);
 const id=(59).toString(16).padStart(64,'0');
 const found=await (await handler(request('GET','?prefix='+id))).json();
 assert.equal(found.imports.length,1);assert.equal(found.imports[0].id,id);
 assert.equal(found.truncated,false);assert.equal(db.reads(),51);
});


const reviewInput=(patch={})=>({revision:0,name:'Fixture template',category:'Barber',style:'Minimal',sections:['hero','gallery'],...patch});
async function reviewFixture(){
 const db=mockStore(),handler=createTemplateImportHandler({authorize:admin,getStore:()=>db.store,clock:()=>0});
 const response=await handler(request('POST','?name=page.zip'));
 assert.equal(response.status,201);
 const id=(await response.json()).import.id;
 return {db,handler,id,query:'?id='+id};
}
test('private inspection returns only archive inventory and heuristic motion signals',async()=>{
 const {handler,id,query}=await reviewFixture(),response=await handler(request('GET',query+'&review=1'));
 assert.equal(response.status,200,await response.clone().text());
 const result=await response.json();
 assert.equal(result.id,id);assert.equal(result.review,null);assert.equal(result.runtimeEligible,false);
 assert.equal(result.inventory.length,4);
 assert.deepEqual(result.inventory.find(row=>row.path==='style.css').signals,['cssAnimation']);
 assert(result.inventory.every(row=>Object.keys(row).sort().join(',')==='bytes,kind,path,signals'));
 assert(!JSON.stringify(result).includes('document.querySelector'));assert(!JSON.stringify(result).includes('@keyframes'));
 assert(result.options.categories.includes('Barber'));assert(result.options.styles.includes('Minimal'));
});
test('a technical classification alone enables adaptation without rights declarations or changes to the source',async()=>{
 const {db,handler,id,query}=await reviewFixture();
 const archiveBefore=Buffer.from(db.rows.get('archives/'+id+'.zip').bytes);
 const response=await handler(request('PATCH',query,reviewInput()));
 assert.equal(response.status,200,await response.clone().text());const {review}=await response.json();
 assert.equal(review.revision,1);assert.equal(review.current.decision,'ready_for_conversion');assert.equal(review.runtimeEligible,false);
 assert.equal(review.current.reviewerHash,undefined);
 assert.doesNotMatch(JSON.stringify(db.rows.get('reviews/'+id+'.json').data),/rights|reviewCompleted|owned|licensed/i);
 const details=await (await handler(request('GET',query+'&review=1'))).json();
 assert.doesNotMatch(JSON.stringify(details),/rights|reviewCompleted|owned|licensed/i);
 assert.equal((await (await handler(request('GET',query+'&adaptation=1'))).json()).ready,true);
 assert.deepEqual(db.rows.get('archives/'+id+'.zip').bytes,archiveBefore);
 assert.match(db.rows.get('reviews/'+id+'.json').data.current.reviewerHash,/^[a-f0-9]{64}$/);
 assert.equal((await (await handler(request('GET',query+'&review=1'))).json()).review.current.decision,'ready_for_conversion');
 assert.equal(getNativeTemplate(id),null);assert.equal(getNativeCompositionCandidates().enabled,false);
});
test('invalid sections, forged fields, obsolete declarations and stale revision fail without modifying quarantine',async()=>{
 const {db,handler,query}=await reviewFixture();const before=db.writes();
 for(const invalid of [
  reviewInput({sections:[]}),reviewInput({category:'Invented'}),reviewInput({style:'Unknown'}),reviewInput({sections:['hero','hero']}),
  reviewInput({decision:'published'}),reviewInput({runtimeEligible:true}),reviewInput({rights:'unverified'}),
  reviewInput({reviewCompleted:false}),reviewInput({rightsReference:''}),reviewInput({note:'<script>x</script>'}),
  reviewInput({decision:'rejected',note:''}),reviewInput({note:['gh','p','_','abcdefghijklmnopqrstuvwxyz123'].join('')})
 ])assert.equal((await handler(request('PATCH',query,invalid))).status,400);
 assert.equal((await handler(request('PATCH',query,reviewInput({revision:1})))).status,409);
 assert.equal(db.writes(),before);
});
test('review updates use optimistic concurrency and preserve recent revision history',async()=>{
 const {db,handler,id,query}=await reviewFixture();
 const replies=await Promise.all([
  handler(request('PATCH',query,reviewInput({decision:'needs_review'}))),
  handler(request('PATCH',query,reviewInput({decision:'rejected',note:'Not suitable.'})))
 ]);
 assert.deepEqual(replies.map(r=>r.status).sort(),[200,409]);
 let current=(await (await handler(request('GET',query+'&review=1'))).json()).review;
 assert.equal(current.revision,1);
 const response=await handler(request('PATCH',query,reviewInput({revision:1})));
 assert.equal(response.status,200,await response.clone().text());
 const next=(await response.json()).review;
 assert.equal(next.revision,2);assert.equal(next.history[0].decision,current.current.decision);
 assert.equal(db.rows.get('reviews/'+id+'.json').data.history.length,1);
 assert.equal(next.runtimeEligible,false);
});
test('review rejects unauthorized callers, cross-origin writes, missing source and tampered source',async()=>{
 for(const status of [401,403]){
  let opens=0;const handler=createTemplateImportHandler({authorize:forbidden(status),getStore:()=>{opens++;throw Error('must not open')}});
  assert.equal((await handler(request('GET','?id='+'a'.repeat(64)+'&review=1'))).status,status);
  assert.equal((await handler(request('PATCH','?id='+'a'.repeat(64),reviewInput()))).status,status);assert.equal(opens,0);
 }
 const {db,handler,id,query}=await reviewFixture();
 assert.equal((await handler(request('PATCH',query,reviewInput(),{Origin:'https://foreign.example.invalid'}))).status,403);
 assert.equal((await handler(request('PATCH','?id='+'b'.repeat(64),reviewInput()))).status,404);
 const source=db.rows.get('archives/'+id+'.zip');source.bytes[0]^=0xff;
 assert.equal((await handler(request('GET',query+'&review=1'))).status,409);
 assert.equal((await handler(request('PATCH',query,reviewInput()))).status,409);
 assert.equal(db.rows.has('reviews/'+id+'.json'),false);
});

const choice=(patch={})=>({reviewRevision:1,baseTemplateSlug:'northline-barber',selections:[{slot:'gallery',resourceId:'gallery-luxury-v1',sourceTemplateSlug:'isla-living'}],...patch});
async function reviewedAdaptationFixture(){
 const f=await reviewFixture();
 const response=await f.handler(request('PATCH',f.query,reviewInput({sections:['hero','about','gallery']})));
 assert.equal(response.status,200,await response.clone().text());
 return {...f,adaptQuery:f.query+'&adaptation=1'};
}
test('only the current ready review can produce a native adaptation',async()=>{
 const f=await reviewFixture();const query=f.query+'&adaptation=1';
 assert.equal((await f.handler(request('PATCH',query,choice()))).status,409);
 const listed=await (await f.handler(request('GET',query))).json();
 assert.equal(listed.ready,false);assert.equal(listed.runtimeEligible,false);
 assert.deepEqual(listed.adaptations,[]);
 await f.handler(request('PATCH',f.query,reviewInput({decision:'needs_review'})));
 assert.equal((await f.handler(request('PATCH',query,choice()))).status,409);
 assert.equal([...f.db.rows.keys()].some(k=>k.startsWith('adaptations/')),false);
});
test('creates an immutable data-only native recipe, with explicit unmapped sections and source behavior not imported',async()=>{
 const {db,handler,id,adaptQuery}=await reviewedAdaptationFixture();
 const response=await handler(request('PATCH',adaptQuery,choice()));assert.equal(response.status,201,await response.clone().text());
 const {adaptation,duplicate}=await response.json();
 assert.equal(duplicate,false);assert.equal(adaptation.runtimeEligible,false);assert.equal(adaptation.currentReview,true);
 assert.match(adaptation.id,/^[a-f0-9]{64}$/);assert.equal(adaptation.recipe.archiveId,id);
 assert.deepEqual(adaptation.recipe.design,{templateSlug:'northline-barber',style:'Minimal',templateOverrides:['style'],composition:{schemaVersion:1,revision:'native-sections-v1',baseTemplateSlug:'northline-barber',selections:choice().selections}});
 assert.deepEqual(adaptation.recipe.mappedSections,['gallery']);
 assert.deepEqual(adaptation.recipe.unmappedSections,['hero','about']);
 assert.equal(adaptation.recipe.sourceBehavior,'not_imported');
 for(const field of ['features','catalog','html','css','code','media','payments'])assert.equal(adaptation.recipe[field],undefined);
 const raw=db.rows.get('adaptations/'+id+'/'+adaptation.id+'.json').data;
 assert.match(raw.actorHash,/^[a-f0-9]{64}$/);assert.equal(adaptation.actorHash,undefined);
 const list=await (await handler(request('GET',adaptQuery))).json();
 assert.deepEqual(list.adaptations,[adaptation]);assert(list.options.bases.some(x=>x.slug==='northline-barber'));
 const exact=await (await handler(request('GET',adaptQuery+'&version='+adaptation.id))).json();
 assert.deepEqual(exact.adaptation,adaptation);
 assert.equal(getNativeTemplate(adaptation.id),null);assert.equal(getNativeCompositionCandidates().enabled,false);
});
test('conversion rejects unknown base, unreviewed section, arbitrary payload and forged approval',async()=>{
 const f=await reviewFixture();
 await f.handler(request('PATCH',f.query,reviewInput()));
 const query=f.query+'&adaptation=1',before=f.db.writes();
 for(const invalid of [
  choice({baseTemplateSlug:'external'}),choice({reviewRevision:0}),choice({runtimeEligible:true}),
  choice({selections:[{slot:'about',resourceId:'about-minimal-v1',sourceTemplateSlug:'balance-wellness'}]}),
  choice({selections:[{slot:'gallery',resourceId:'gallery-luxury-v1',sourceTemplateSlug:'bad-slug'}]}),
  choice({selections:[{...choice().selections[0],script:'alert(1)'}]}),choice({selections:[choice().selections[0],choice().selections[0]]})
 ])assert([400,409].includes((await f.handler(request('PATCH',query,invalid))).status));
 assert.equal(f.db.writes(),before);
});
test('same recipe is idempotent, including reordered selections and concurrent submissions',async()=>{
 const {db,handler,adaptQuery}=await reviewedAdaptationFixture();
 const selections=[...choice().selections,{slot:'about',resourceId:'about-minimal-v1',sourceTemplateSlug:'balance-wellness'}];
 const two=await Promise.all([handler(request('PATCH',adaptQuery,choice({selections}))),handler(request('PATCH',adaptQuery,choice({selections:[...selections].reverse()})))]);
 assert.deepEqual(two.map(r=>r.status).sort(),[200,201]);
 const [a,b]=await Promise.all(two.map(r=>r.json()));assert.equal(a.adaptation.id,b.adaptation.id);
 assert.equal([...db.rows.keys()].filter(k=>k.startsWith('adaptations/')).length,1);
});
test('review changes make every previous adaptation stale and corrupt records fail closed',async()=>{
 const {db,handler,id,query,adaptQuery}=await reviewedAdaptationFixture();
 const candidate=(await (await handler(request('PATCH',adaptQuery,choice()))).json()).adaptation;
 await handler(request('PATCH',query,reviewInput({revision:1,decision:'rejected',note:'Withdrawn.'})));
 const list=await (await handler(request('GET',adaptQuery))).json();
 assert.equal(list.ready,false);assert.equal(list.adaptations[0].currentReview,false);assert.equal(list.adaptations[0].runtimeEligible,false);
 assert.equal((await handler(request('PATCH',adaptQuery,choice()))).status,409);
 const row=db.rows.get('adaptations/'+id+'/'+candidate.id+'.json');row.data.recipe.design.style='Luxury';
 assert.equal((await handler(request('GET',adaptQuery+'&version='+candidate.id))).status,503);
});

async function releaseFixture(){
 const f=await reviewedAdaptationFixture();
 const a=(await (await f.handler(request('PATCH',f.adaptQuery,choice()))).json()).adaptation;
 const b=(await (await f.handler(request('PATCH',f.adaptQuery,choice({selections:[]})))).json()).adaptation;
 return {...f,a:a.id,b:b.id,releaseQuery:f.query+'&release=1'};
}
const releaseInput=(action,version,revision,patch={})=>({action,version,revision,reviewRevision:1,...patch});
async function releaseOp(f,action,version,revision,patch){
 return f.handler(request('PATCH',f.releaseQuery,releaseInput(action,version,revision,patch)));
}
test('one direct activation selects a version and supports rollback and deactivation',async()=>{
 const f=await releaseFixture(),{handler,releaseQuery,a,b,id,db}=f;
 const initial=(await (await handler(request('GET',releaseQuery))).json()).release;
 assert.equal(initial.revision,0);assert.equal(initial.ready,true);assert.equal(initial.activeVersion,null);
 assert.equal((await releaseOp(f,'approve',a,0)).status,400);
 assert.equal((await releaseOp(f,'activate',a,0,{confirmed:false})).status,400);
 const active=(await (await releaseOp(f,'activate',a,0)).json()).release;
 assert.equal(active.activeVersion,a);assert.equal(active.rollbackVersion,null);
 assert.equal(active.revision,1);assert.equal(active.runtimeEligible,false);
 assert.equal(active.approvedVersions,undefined);assert.equal(db.rows.get('releases/'+id+'.json').data.approvedVersions,undefined);
 assert.equal((await releaseOp(f,'activate',a,1)).status,409);
 const switched=(await (await releaseOp(f,'activate',b,1)).json()).release;
 assert.equal(switched.activeVersion,b);assert.equal(switched.rollbackVersion,a);
 assert.equal((await releaseOp(f,'rollback',b,2)).status,409);
 const rolled=(await (await releaseOp(f,'rollback',a,2)).json()).release;
 assert.equal(rolled.activeVersion,a);assert.equal(rolled.rollbackVersion,b);
 const stopped=(await (await releaseOp(f,'deactivate',a,3)).json()).release;
 assert.equal(stopped.activeVersion,null);assert.equal(stopped.rollbackVersion,null);assert.equal(stopped.runtimeEligible,false);
 assert.equal(stopped.history.length,4);assert.equal(stopped.history[0].action,'deactivate');
 assert(stopped.history.every(event=>event.actorHash===undefined));
 assert.equal(getNativeTemplate(a),null);assert.equal(getNativeCompositionCandidates().enabled,false);
 assert(db.rows.has('archives/'+id+'.zip'));assert(db.rows.has('adaptations/'+id+'/'+a+'.json'));assert(db.rows.has('adaptations/'+id+'/'+b+'.json'));
});
test('old private records stay readable without displaying their rights data or activating inactive versions',async()=>{
 const f=await releaseFixture(),{db,id,a,b,handler,query,releaseQuery}=f;
 const old=db.rows.get('reviews/'+id+'.json').data;
 Object.assign(old.current,{rights:'licensed',rightsReference:'Private reference',reviewCompleted:true});
 const history=['activate','approve'].map((action,i)=>({action,version:a,revision:2-i,reviewRevision:1,changedAt:new Date(0).toISOString(),actorHash:'f'.repeat(64)}));
 db.rows.set('releases/'+id+'.json',{etag:'previous',data:{schemaVersion:1,archiveId:id,revision:2,reviewRevision:1,approvedVersions:[a,b],activeVersion:a,rollbackVersion:null,history}});
 const detail=await (await handler(request('GET',query+'&review=1'))).json();
 assert.doesNotMatch(JSON.stringify(detail),/rights|Private reference|reviewCompleted|licensed/i);
 const release=(await (await handler(request('GET',releaseQuery))).json()).release;
 assert.equal(release.activeVersion,a);assert.equal(release.approvedVersions,undefined);
 assert.equal((await releaseOp(f,'activate',b,2)).status,200);
 const next=db.rows.get('releases/'+id+'.json').data;
 assert.equal(next.schemaVersion,2);assert.equal(next.activeVersion,b);assert.equal(next.rollbackVersion,a);
 assert.equal(next.approvedVersions,undefined);assert.equal(next.history.at(-1).action,'approve');
 assert.equal((await handler(request('PATCH',query,reviewInput({revision:1,style:'Bold'})))).status,200);
 assert.doesNotMatch(await (await handler(request('GET',query+'&review=1'))).text(),/rights|Private reference|reviewCompleted|licensed/i);
 assert.equal((await (await handler(request('GET',releaseQuery))).json()).release.activeVersion,null);
});
test('withdrawal or reclassification invalidates the previous active version',async()=>{
 const f=await releaseFixture(),{a,handler,query,adaptQuery,releaseQuery}=f;
 assert.equal((await releaseOp(f,'activate',a,0)).status,200);
 assert.equal((await handler(request('PATCH',query,reviewInput({revision:1,decision:'rejected',note:'Design withdrawn.'})))).status,200);
 const stale=(await (await handler(request('GET',releaseQuery))).json()).release;
 assert.equal(stale.stale,true);assert.equal(stale.ready,false);assert.equal(stale.activeVersion,null);
 assert.equal((await releaseOp(f,'activate',a,1)).status,409);
 assert.equal((await handler(request('PATCH',query,reviewInput({revision:2})))).status,200);
 assert.equal((await releaseOp(f,'activate',a,1,{reviewRevision:3})).status,409);
 const c=(await (await handler(request('PATCH',adaptQuery,choice({reviewRevision:3})))).json()).adaptation.id;
 assert.notEqual(c,a);
 const next=(await (await releaseOp(f,'activate',c,1,{reviewRevision:3})).json()).release;
 assert.equal(next.activeVersion,c);assert.equal(next.stale,false);assert.equal(next.rollbackVersion,null);
 assert.equal(next.history.length,2);
});
test('release CAS rejects concurrent mutations and forged payloads; exact candidate integrity is required',async()=>{
 const f=await releaseFixture(),{a,b,id,db,handler,releaseQuery}=f;
 const before=db.writes();
 for(const [action,version,rev,extra] of [['publish',a,0,{}],['activate',a,0,{runtimeEligible:true}],['activate','../file',0,{}],['activate',a,1,{}],['activate',a,0,{reviewRevision:0}]])assert([400,409].includes((await releaseOp(f,action,version,rev,extra)).status));
 assert.equal(db.writes(),before);
 const concurrent=await Promise.all([releaseOp(f,'activate',a,0),releaseOp(f,'activate',b,0)]);
 assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
 const current=(await (await handler(request('GET',releaseQuery))).json()).release;
 const selected=current.activeVersion;
 db.rows.get('adaptations/'+id+'/'+selected+'.json').data.recipe.design.style='Bold';
 assert.equal((await releaseOp(f,'activate',selected,1)).status,503);
 db.rows.get('releases/'+id+'.json').data.activeVersion='c'.repeat(64);
 assert.equal((await handler(request('GET',releaseQuery))).status,503);
});
test('release GET/PATCH are administrator-only, same-origin and never open the store for foreign callers',async()=>{
 const query='?id='+'a'.repeat(64)+'&release=1';let opens=0;
 for(const status of [401,403]){
  const handler=createTemplateImportHandler({authorize:forbidden(status),getStore:()=>{opens++;throw Error('must not open')}});
  assert.equal((await handler(request('GET',query))).status,status);
  assert.equal((await handler(request('PATCH',query,releaseInput('activate','b'.repeat(64),0)))).status,status);
 }
 const handler=createTemplateImportHandler({authorize:admin,getStore:()=>{opens++;throw Error('must not open')}});
 assert.equal((await handler(request('PATCH',query,releaseInput('activate','b'.repeat(64),0),{Origin:'https://other.example.invalid'}))).status,403);assert.equal(opens,0);
});
test('a review withdrawn during the release CAS cannot produce an effective active version',async()=>{
 const f=await releaseFixture(),{a,id,db,handler,query,releaseQuery}=f;
 const original=db.store.setJSON;
 let race=false;
 db.store.setJSON=async(key,data,options)=>{
  if(key==='releases/'+id+'.json'&&!race){
   race=true;
   assert.equal((await handler(request('PATCH',query,reviewInput({revision:1,decision:'rejected',note:'Withdrawn during activation.'})))).status,200);
  }
  return original(key,data,options);
 };
 const response=await releaseOp(f,'activate',a,0);
 assert.equal(response.status,200,await response.clone().text());
 const {release}=await response.json();
 assert.equal(release.stale,true);assert.equal(release.activeVersion,null);assert.equal(release.runtimeEligible,false);
 assert.equal((await (await handler(request('GET',releaseQuery))).json()).release.activeVersion,null);
});
test('release audit retains only the most recent twenty decisions with monotonic revisions',async()=>{
 const f=await releaseFixture(),{a,id,db,releaseQuery,handler}=f;
 for(let i=0;i<24;i++)assert.equal((await releaseOp(f,i%2?'deactivate':'activate',a,i)).status,200);
 const {release}=await (await handler(request('GET',releaseQuery))).json();
 assert.equal(release.revision,24);assert.equal(release.history.length,20);assert.equal(release.history.at(-1).revision,5);
 assert.equal(db.rows.get('releases/'+id+'.json').data.history.length,20);
});

import {listApprovedTemplateRecipes,resolveApprovedTemplateRecipe,describeApprovedTemplateRecipe,selectOfferedTemplateRecipe,previewApprovedTemplateRecipe,approvedTemplateRecipesEnabled} from './approved-template-resources.mjs';
const approvedDeps=f=>({enabled:true,getStore:()=>f.db.store});
test('approved recipe discovery uses only the active release pointer, never a configuration or an obsolete approval request',async()=>{
 const f=await releaseFixture(),deps=approvedDeps(f),ref='native:'+f.id+':'+f.a;
 assert.deepEqual((await listApprovedTemplateRecipes({},deps)).recipes,[]);
 assert.equal((await releaseOp(f,'approve',f.a,0)).status,400);
 assert.deepEqual((await listApprovedTemplateRecipes({},deps)).recipes,[]);
 assert.equal((await releaseOp(f,'activate',f.a,0)).status,200);
 const page=await listApprovedTemplateRecipes({},deps);assert.equal(page.enabled,true);assert.equal(page.recipes.length,1);
 assert.equal(page.recipes[0].reference,ref);assert.equal(page.recipes[0].sourceBehavior,'not_imported');
 const selected=await resolveApprovedTemplateRecipe(ref,deps);assert.deepEqual(selected,page.recipes[0]);
 const descriptor=describeApprovedTemplateRecipe(selected);
 assert.deepEqual(Object.keys(descriptor),['reference','name','category','templateSlug','style','sections']);
 for(const privateValue of ['Fixture template','Fixture rights','reviewRevision','actorHash','history','archiveBytes','index.html'])assert(!JSON.stringify(page).includes(privateValue));
 assert.deepEqual((await listApprovedTemplateRecipes({category:'Retail'},deps)).recipes,[]);
 assert.equal((await listApprovedTemplateRecipes({category:'Barber'},deps)).recipes.length,1);
 await assert.rejects(resolveApprovedTemplateRecipe('native:'+f.id+':'+f.b,deps),{status:409});
});
test('active selection follows rollback and revocation, and a stale review is never offered to a model',async()=>{
 const f=await releaseFixture(),deps=approvedDeps(f),ref='native:'+f.id+':'+f.a;
 for(const [action,version,revision] of [['activate',f.a,0],['activate',f.b,1]])assert.equal((await releaseOp(f,action,version,revision)).status,200);
 await assert.rejects(resolveApprovedTemplateRecipe(ref,deps),{status:409});
 assert.equal((await releaseOp(f,'rollback',f.a,2)).status,200);
 const offered=(await listApprovedTemplateRecipes({},deps)).recipes.map(describeApprovedTemplateRecipe);
 assert.equal(offered[0].reference,ref);
 assert.equal((await selectOfferedTemplateRecipe({recipeRef:ref},offered,{resolve:value=>resolveApprovedTemplateRecipe(value,deps)})).reference,ref);
 await assert.rejects(selectOfferedTemplateRecipe({recipeRef:'native:'+f.id+':'+f.b},offered,{resolve:()=>assert.fail('Unlisted reference resolved')}),{status:409});
 assert.equal((await f.handler(request('PATCH',f.query,reviewInput({revision:1,decision:'rejected',note:'Design withdrawn.'})))).status,200);
 assert.deepEqual((await listApprovedTemplateRecipes({},deps)).recipes,[]);
 await assert.rejects(selectOfferedTemplateRecipe({recipeRef:ref},offered,{resolve:value=>resolveApprovedTemplateRecipe(value,deps)}),{status:409});
});
test('MCP recipe preview is design-only, checks exact active identity and performs no write',async()=>{
 const f=await releaseFixture(),deps=approvedDeps(f),ref='native:'+f.id+':'+f.a;
 await releaseOp(f,'activate',f.a,0);
 const site={revision:14,design:{templateSlug:'balance-wellness',style:'Bold'},business:{name:'Tenant only',phone:'Private'},catalog:[{id:'item'}],features:{cart:true},paymentRules:{methods:{stripe:true}}};
 const before=structuredClone(site),writes=f.db.writes(),preview=await previewApprovedTemplateRecipe(site,ref,deps);
 assert.equal(preview.revision,14);assert.equal(preview.previewOnly,true);assert.equal(preview.design.templateSlug,'northline-barber');
 assert(preview.changes.every(row=>row.section==='design'));assert(!JSON.stringify(preview).includes('Tenant only'));
 assert.deepEqual(site,before);assert.equal(f.db.writes(),writes);
 await releaseOp(f,'deactivate',f.a,1);
 await assert.rejects(previewApprovedTemplateRecipe(site,ref,deps),{status:409});
});
test('disabled deployments open no storage; corrupt candidates never enter the offered catalog',async()=>{
 const f=await releaseFixture(),ref='native:'+f.id+':'+f.a;
 const forbidden={enabled:false,getStore:()=>assert.fail('Disabled catalog opened private storage')};
 assert.deepEqual(await listApprovedTemplateRecipes({},forbidden),{enabled:false,recipes:[],nextOffset:null,unavailable:false});
 await assert.rejects(resolveApprovedTemplateRecipe(ref,forbidden),{status:409});
 await releaseOp(f,'activate',f.a,0);
 f.db.rows.get('adaptations/'+f.id+'/'+f.a+'.json').data.recipe.design.style='Bold';
 const page=await listApprovedTemplateRecipes({},approvedDeps(f));
 assert.deepEqual(page.recipes,[]);assert.equal(page.unavailable,true);
 await assert.rejects(resolveApprovedTemplateRecipe(ref,approvedDeps(f)),{status:503});
});
test('recipe discovery is bounded and resumes even after pages with no active versions',async()=>{
 const f=await releaseFixture(),deps=approvedDeps(f);
 for(let i=0;i<12;i++)f.db.rows.set('releases/'+i.toString(16).padStart(64,'0')+'.json',{data:null,etag:'fixture'});
 await releaseOp(f,'activate',f.a,0);
 const page=await listApprovedTemplateRecipes({},deps);
 assert.equal(page.recipes.length,0);assert.equal(page.nextOffset,8);assert.equal(page.unavailable,true);
 const next=await listApprovedTemplateRecipes({offset:page.nextOffset},deps);
 assert.equal(next.recipes.length,1);assert.equal(next.nextOffset,null);
});
test('production recipe selection is opt-in while an isolated deploy preview is enabled by default',()=>{
 const old=globalThis.Netlify,flag=process.env.WEBFACTORY_APPROVED_TEMPLATE_RECIPES;
 try{
  delete process.env.WEBFACTORY_APPROVED_TEMPLATE_RECIPES;
  globalThis.Netlify={context:{deploy:{context:'production'}}};assert.equal(approvedTemplateRecipesEnabled(),false);
  globalThis.Netlify.context.deploy.context='deploy-preview';assert.equal(approvedTemplateRecipesEnabled(),true);
  process.env.WEBFACTORY_APPROVED_TEMPLATE_RECIPES='false';assert.equal(approvedTemplateRecipesEnabled(),false);
  globalThis.Netlify.context.deploy.context='production';process.env.WEBFACTORY_APPROVED_TEMPLATE_RECIPES='true';assert.equal(approvedTemplateRecipesEnabled(),true);
  globalThis.Netlify.context.deploy.context='branch-deploy';assert.equal(approvedTemplateRecipesEnabled(),false);
 }finally{if(old===undefined)delete globalThis.Netlify;else globalThis.Netlify=old;if(flag===undefined)delete process.env.WEBFACTORY_APPROVED_TEMPLATE_RECIPES;else process.env.WEBFACTORY_APPROVED_TEMPLATE_RECIPES=flag}
});

import {applyRecipeDesign,resolveRecipeRedesign,recipeDesignChanges,validateRecipeRedesignInput} from './approved-template-resources.mjs';
test('approved recipe application is owner-bound, revision-bound, design-only and rechecks live activation',async()=>{
 const f=await releaseFixture(),deps=approvedDeps(f),recipeRef='native:'+f.id+':'+f.a;
 await releaseOp(f,'activate',f.a,0);
 const site={siteId:'tenant-a',revision:8,servicePlan:{subscriptionStatus:'active'},design:{templateSlug:'balance-wellness',style:'Bold',primary:'#112233',secondary:'#445566',templateOverrides:['primary'],other:'preserve'},business:{name:'Private business'},catalog:[{id:'product'}],employees:[{id:'staff'}],features:{bookings:false},hours:{Monday:{}},paymentRules:{stripe:true},integrations:{calendar:true}};
 const grant={siteId:site.siteId,platform:false,scopes:['webfactory.read','webfactory.execute']},owner={role:'owner'},input={revision:8,recipeRef,design:{}};
 const before=structuredClone(site);
 for(const invalid of [{...input,revision:undefined},{...input,design:{style:'Bold'}},{...input,business:{}},{...input,features:{}},{...input,recipeRef:'native:bad'}])assert.throws(()=>validateRecipeRedesignInput(invalid),{status:400});
 for(const [g,m] of [[{...grant,platform:true},owner],[{...grant,siteId:'other'},owner],[{...grant,scopes:['webfactory.propose']},owner],[grant,{role:'employee'}]])await assert.rejects(resolveRecipeRedesign(site,'redesign',input,g,m,deps),{status:403});
 await assert.rejects(resolveRecipeRedesign(site,'redesign',{...input,revision:7},grant,owner,deps),{status:409});
 await assert.rejects(resolveRecipeRedesign({...site,servicePlan:{subscriptionStatus:'expired'}},'redesign',input,grant,owner,deps),{status:403});
 assert.throws(()=>applyRecipeDesign(site,input,null),{status:409});
 const beforeWrites=f.db.writes(),recipe=await resolveRecipeRedesign(site,'redesign',input,grant,owner,deps);
 const next=applyRecipeDesign(site,input,recipe);assert.deepEqual(site,before);
 const {design,...rest}=next;assert.deepEqual(rest,Object.fromEntries(Object.entries(site).filter(([k])=>k!=='design')));
 assert.equal(design.templateSlug,'northline-barber');assert.equal(design.mode,'template_base');assert.equal(design.templateRoute,'/templates/northline-barber');
 assert.deepEqual(design.templateOverrides,['style']);assert.equal(design.other,'preserve');assert.deepEqual(design.composition,recipe.design.composition);assert.equal(design.publishedComposition,undefined);
 const preview=await previewApprovedTemplateRecipe(site,recipeRef,deps);assert.deepEqual(preview.changes,recipeDesignChanges(site.design,design));assert.equal(f.db.writes(),beforeWrites);
 const same=applyRecipeDesign({...next,design:{...design,templateOverrides:['primary','style']}},input,recipe);assert.deepEqual(same.design.templateOverrides,['style','primary']);
 await releaseOp(f,'deactivate',f.a,1);
 await assert.rejects(resolveRecipeRedesign(site,'redesign',input,grant,owner,deps),{status:409});
 assert.deepEqual(next.design.composition,recipe.design.composition); // Existing native snapshots survive release withdrawal.
});


test('approved native motion recipes expose only fixed motion presets after review and explicit activation',async()=>{
 const f=await releaseFixture(),deps=approvedDeps(f);
 const selections=[
  {slot:'about',resourceId:'about-luxury-editorial-motion-v1',sourceTemplateSlug:'aura-beauty'},
  {slot:'gallery',resourceId:'gallery-luxury-image-motion-v1',sourceTemplateSlug:'isla-living'}
 ];
 const invalid=choice({selections:[{...selections[0],motionPreset:'arbitrary'}]});
 assert.equal((await f.handler(request('PATCH',f.adaptQuery,invalid))).status,400);
 const candidate=await f.handler(request('PATCH',f.adaptQuery,choice({selections})));assert.equal(candidate.status,201,await candidate.clone().text());
 const version=(await candidate.json()).adaptation.id,ref='native:'+f.id+':'+version;
 await assert.rejects(resolveApprovedTemplateRecipe(ref,deps),{status:409});
 await releaseOp(f,'activate',version,0);
 const selected=await resolveApprovedTemplateRecipe(ref,deps);
 assert.equal(selected.sourceBehavior,'not_imported');
 assert.deepEqual(describeApprovedTemplateRecipe(selected).sections,selections.map((row,i)=>({...row,motionPreset:i===0?'editorial-image-reveal-v1':'gallery-image-reveal-v1'})));
 assert.deepEqual(selected.design.composition.selections,selections);
 const preview=await previewApprovedTemplateRecipe({revision:1,design:{templateSlug:'northline-barber'}},ref,deps);
 assert.deepEqual(preview.sections,selected.sections);assert.equal(preview.previewOnly,true);
 await releaseOp(f,'deactivate',version,1);await assert.rejects(resolveApprovedTemplateRecipe(ref,deps),{status:409});
});
