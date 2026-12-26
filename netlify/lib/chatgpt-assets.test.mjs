import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import sharp from 'sharp';
import {z} from 'zod';
import {getStore} from '@netlify/blobs';
import {clientSiteStore,clientOAuthStore,getClientSite} from './client-store.mjs';
import {key} from './chatgpt-oauth.mjs';
import {prepareImageUpload,receiveImageUpload,finalizeImageUpload,imageUploadStatus} from './chatgpt-assets.mjs';
import {serveMcp} from './chatgpt-mcp.mjs';

async function fixture(t){
 globalThis.netlifyBlobsContext=Buffer.from(JSON.stringify({siteID:'test',token:'test',deployID:'test'})).toString('base64');globalThis.Netlify={env:{get:()=>''}};
 t.after(()=>{delete globalThis.netlifyBlobsContext;delete globalThis.Netlify});
 const rows=new Map(),proto=Object.getPrototypeOf(getStore('test'));let revision=0;
 t.mock.method(proto,'get',async function(k,{type}={}){const v=rows.get(this.name+'/'+k)?.data;return v===undefined?null:type==='arrayBuffer'?v:structuredClone(v)});
 t.mock.method(proto,'getWithMetadata',async function(k){return structuredClone(rows.get(this.name+'/'+k)||null)});
 t.mock.method(proto,'getMetadata',async function(k){const v=rows.get(this.name+'/'+k);return v?{metadata:v.metadata}:null});
 t.mock.method(proto,'setJSON',async function(k,data,o={}){const id=this.name+'/'+k,old=rows.get(id);if(o.onlyIfNew&&old||o.onlyIfMatch&&old?.etag!==o.onlyIfMatch)return {modified:false};rows.set(id,{data:structuredClone(data),etag:String(++revision)});return {modified:true}});
 t.mock.method(proto,'set',async function(k,data,{metadata,onlyIfNew,onlyIfMatch}={}){
  const old=rows.get(this.name+'/'+k);
  if((onlyIfNew&&old)||(onlyIfMatch&&old?.etag!==onlyIfMatch))return {modified:false};
  rows.set(this.name+'/'+k,{data,metadata,etag:String(++revision)});return {modified:true};
 });
 t.mock.method(proto,'delete',async function(k){rows.delete(this.name+'/'+k)});
 const user={id:'owner',email:'owner@example.invalid'},site={siteId:'tenant-a',slug:'old-link',revision:1,status:'active',business:{name:'Shop'},design:{},members:[{email:user.email,role:'owner'}],catalog:[{id:'cut',name:'Cut',type:'service',price:25},{id:'beard',name:'Beard',type:'service',price:15}],servicePlan:{subscriptionStatus:'active'}};
 const grant={id:crypto.randomUUID(),userId:user.id,email:user.email,siteId:site.siteId,platform:false,scopes:['webfactory.read','webfactory.execute'],expiresAt:Date.now()+86400000};
 await clientSiteStore().setJSON('sites/tenant-a.json',site);await clientOAuthStore().setJSON(key('grants',grant.id),grant);
 const bytes=await sharp({create:{width:20,height:20,channels:3,background:'#334455'}}).png().toBuffer();
 const args={requestId:crypto.randomUUID(),fileName:'cut.png',contentType:'image/png',size:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
 const prepare=()=>prepareImageUpload(grant,user,args,'https://webfactorypr.com');
 const put=(p,data=bytes)=>receiveImageUpload(new Request(p.uploadUrl,{method:'PUT',headers:{'Content-Type':'image/png'},body:data}),{getUser:async()=>user});
 return {rows,user,site,grant,bytes,args,prepare,put};
}
test('image transfer validates and optimizes bytes; finalize changes only one catalog image and is idempotent',async t=>{
 const f=await fixture(t),p=await f.prepare();assert.equal((await f.prepare()).uploadUrl,p.uploadUrl);
 assert.equal(z.string().uuid().safeParse(p.uploadId).success,true);
 const results=await Promise.all([f.put(p),f.put(p)]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const status=await imageUploadStatus(f.grant,f.user,{uploadId:p.uploadId});assert.equal(status.status,'uploaded');assert(!JSON.stringify(status).includes('capability'));
 const args={uploadId:p.uploadId,requestId:crypto.randomUUID(),target:{kind:'catalog',itemId:'cut'}};
 const r=await finalizeImageUpload(f.grant,f.user,args,'https://webfactorypr.com',new Request('https://webfactorypr.com/mcp'),{});assert.equal(r.verified,true);
 const site=await getClientSite(f.site.siteId);assert.match(site.catalog[0].imageAssetKey,/^sites\/tenant-a\/mcp-/);assert.equal(site.catalog[0].price,25);assert.deepEqual(site.catalog[1],f.site.catalog[1]);assert.equal(site.slug,'old-link');
 await finalizeImageUpload(f.grant,f.user,args,'https://webfactorypr.com',new Request('https://webfactorypr.com/mcp'),{});assert.equal((await getClientSite(f.site.siteId)).revision,site.revision);
 await assert.rejects(finalizeImageUpload(f.grant,f.user,{...args,target:{kind:'catalog',itemId:'beard'}},'https://webfactorypr.com',new Request('https://webfactorypr.com/mcp'),{}),{status:409});
});
test('upload rejects other tenants, identities, expired/revoked grants and changed retry metadata',async t=>{
 const f=await fixture(t);await assert.rejects(prepareImageUpload(f.grant,f.user,{...f.args,siteId:'tenant-b'},'https://webfactorypr.com'),{status:403});
 const p=await f.prepare();await assert.rejects(imageUploadStatus(f.grant,{...f.user,id:'other'},{uploadId:p.uploadId}),{status:404});
 await assert.rejects(prepareImageUpload(f.grant,f.user,{...f.args,size:99},'https://webfactorypr.com'),{status:409});
 await clientOAuthStore().setJSON(key('grants',f.grant.id),{...f.grant,revoked:true});assert.equal((await f.put(p)).status,401);
});
test('bad checksum, MIME spoofing and oversized files never attach images',async t=>{
 const f=await fixture(t);await assert.rejects(prepareImageUpload(f.grant,f.user,{...f.args,size:4194305},'https://webfactorypr.com'),{status:400});
 const p=await f.prepare();const invalid=Buffer.alloc(f.bytes.length,1);assert.equal((await f.put(p,invalid)).status,400);assert.equal((await imageUploadStatus(f.grant,f.user,{uploadId:p.uploadId})).status,'failed');
 const args={...f.args,requestId:crypto.randomUUID(),sha256:crypto.createHash('sha256').update(invalid).digest('hex')};const spoof=await prepareImageUpload(f.grant,f.user,args,'https://webfactorypr.com');assert.equal((await f.put(spoof,invalid)).status,400);assert.equal((await getClientSite(f.site.siteId)).revision,1);
});
test('expired capabilities, tampering and revoked membership fail before storing bytes',async t=>{
 const f=await fixture(t),p=await f.prepare();
 const tampered=new URL(p.uploadUrl);tampered.searchParams.set('capability','x'.repeat(43));assert.equal((await receiveImageUpload(new Request(tampered,{method:'PUT',body:f.bytes,headers:{'Content-Type':'image/png'}}),{getUser:async()=>f.user})).status,401);
 const entry=[...f.rows.entries()].find(([k])=>k.endsWith(`/image-uploads/${p.uploadId}.json`));assert(entry);entry[1].data.expiresAt=Date.now()-1;assert.equal((await f.put(p)).status,401);
 const next=await prepareImageUpload(f.grant,f.user,{...f.args,requestId:crypto.randomUUID()},'https://webfactorypr.com');
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,members:[]});assert.equal((await f.put(next)).status,403);
 assert(![...f.rows.keys()].some(k=>k.includes('/sites/tenant-a/mcp-')));
});
test('MCP lists image writers and slug writer only for Execute connections and rejects injected URL fields',async t=>{
 const f=await fixture(t);
 const rpc=async(grant,method,params)=>{const r=await serveMcp(new Request('https://webfactorypr.com/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),grant,f.user);return r.json();};
 const listed=await rpc(f.grant,'tools/list',{});const names=listed.result.tools.map(x=>x.name);for(const n of ['wf_prepare_image_upload','wf_finalize_image_upload','wf_update_slug'])assert(names.includes(n));
 const read=await rpc({...f.grant,scopes:['webfactory.read']},'tools/list',{});assert(!read.result.tools.some(x=>['wf_prepare_image_upload','wf_finalize_image_upload','wf_update_slug'].includes(x.name)));
 const injected=await rpc(f.grant,'tools/call',{name:'wf_prepare_image_upload',arguments:{...f.args,url:'https://untrusted.invalid/image.png'}});assert(injected.error||injected.result?.isError);
});

import {publicClientSite} from './client-store.mjs';
import asset from '../functions/client-asset.mjs';
import {importChatImage} from './chatgpt-assets.mjs';
import {reportPage} from './chatgpt-merchant.mjs';
import {requestDirectAction} from './chatgpt-direct.mjs';
const origin='https://webfactorypr.com';
const request=()=>new Request(origin+'/mcp');
test('employee image travels from connector stream to public WebP and preserves schedule and identity',async t=>{
 const f=await fixture(t);
 const employees=[{id:'alex',name:'Alex Rivera',schedule:{sun:[]},calendarId:'private',active:true}];
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,employees});
 const args={kind:'employee',requestId:crypto.randomUUID(),file:{download_url:'https://files.oaiusercontent.com/example',file_id:'example'}};
 const deps={download:async(url,options)=>{
  assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
  return new Response(f.bytes,{headers:{'content-type':'image/png'}});
 },getUser:async()=>f.user};
 await assert.rejects(importChatImage(f.grant,f.user,{...args,file:{...args.file,download_url:'https://files.oaiusercontent.com.example.org/f'}},origin,deps));
 const upload=await importChatImage(f.grant,f.user,args,origin,deps);
 assert.equal(upload.status,'uploaded');
 const target={kind:'employee',employeeId:'alex'};
 const apply=opts=>finalizeImageUpload(f.grant,f.user,{uploadId:upload.uploadId,target,requestId:crypto.randomUUID(),...opts},origin,request(),{});
 await assert.rejects(apply({revision:0}),{status:409});
 await assert.rejects(apply({target:{kind:'cover'}}),{status:409});
 await assert.rejects(apply({target:{kind:'employee',employeeId:'other'}}),{status:409});
 assert.equal((await apply({revision:1})).verified,true);
 const site=await getClientSite(f.site.siteId);
 assert.deepEqual(site.employees,[{...employees[0],photoAssetKey:'sites/tenant-a/team/'+upload.uploadId+'.webp'}]);
 const publicMember=publicClientSite(site).employees[0];
 assert(!('calendarId' in publicMember));
 const get=()=>asset(new Request(new URL(publicMember.photoUrl,origin)));
 const response=await get();assert.equal(response.status,200);
 assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).format,'webp');
 await clientSiteStore().setJSON('sites/tenant-a.json',{...site,employees:[{...site.employees[0],active:false}]});
 assert.equal(publicClientSite(await getClientSite(site.siteId)).employees.length,0);
 assert.notEqual((await get()).status,200);
});
for(const [kind,field] of [['cover','heroAssetKey'],['logo','logoAssetKey'],['gallery','galleryAssetKeys']]){
 test('verified image attachment to '+kind,async t=>{
  const f=await fixture(t);
  const p=await prepareImageUpload(f.grant,f.user,{...f.args,kind},origin);
  assert.equal((await f.put(p)).status,200);
  const result=await finalizeImageUpload(f.grant,f.user,{uploadId:p.uploadId,requestId:crypto.randomUUID(),target:{kind}},origin,request(),{});
  assert.equal(result.verified,true);
  const site=await getClientSite(f.site.siteId);
  const key='sites/tenant-a/mcp-'+p.uploadId+'.webp';
  assert.deepEqual(site.business,{...f.site.business,[field]:kind==='gallery'?[key]:key});
 });
}
test('bounded accounting pages traverse 1103 rows and reject a changed report',()=>{
 const report={sales:Array.from({length:1103},(_,id)=>({id})),expenses:[1],summary:{total:1103}};
 let page,ids=[];
 do{
  page=reportPage(report,{offset:page?.nextOffset||0,limit:100,snapshot:page?.snapshot});
  ids.push(...page.report.sales);
 }while(page.nextOffset!==null);
 assert.deepEqual(ids,report.sales);
 assert.throws(()=>reportPage({...report,expenses:[]},{offset:100,snapshot:page.snapshot}),{status:409});
});
test('atomic catalog patch rejects partial failure and stale revisions and deduplicates retries',async t=>{
 const f=await fixture(t);
 const update=(changes,requestId=crypto.randomUUID())=>requestDirectAction(f.grant,f.user,{operation:'patch_catalog',requestId,input:{changes,revision:1}},origin,request());
 const changes=[{itemId:'cut',fields:{price:27.5}},{itemId:'beard',fields:{price:16.5}}];
 await assert.rejects(update([...changes,{itemId:'unknown',fields:{active:false}}]));
 await assert.rejects(update([...changes,changes[0]]));
 assert.equal((await getClientSite(f.site.siteId)).revision,1);
 const id=crypto.randomUUID();
 assert.equal((await update(changes,id)).verified,true);
 assert.equal((await update(changes,id)).verified,true);
 await assert.rejects(update(changes),{status:409});
 const site=await getClientSite(f.site.siteId);
 assert.equal(site.revision,2);
 assert.deepEqual(site.catalog,f.site.catalog.map((x,i)=>({...x,price:changes[i].fields.price})));
});

import {clientCommerceStore} from './client-store.mjs';
import {CONSUMER_POLICY_VERSION} from './consumer-policy.mjs';
import {consumerKey} from './marketplace.mjs';
function client(f){
 const rpc=async(method,params)=>{
  const res=await serveMcp(new Request(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),f.grant,f.user);
  const body=await res.json();
  if(body.error && /unknown tool|tool .*not found/i.test(body.error.message))return {isError:true,content:[{text:body.error.message}]};
  return body.result;
 };
 return {list:async()=>(await rpc('tools/list',{})).tools,call:async(name,args={})=>{
  const response=await rpc('tools/call',{name,arguments:args});
  if(response.isError && /unknown tool|tool .*not found/i.test(response.content[0].text))return {error:response.content[0].text};
  return JSON.parse(response.content[0].text);
 }};
}
async function marketFixture(t){
 const f=await fixture(t);
 const db=clientCommerceStore(),authorKey=consumerKey('customer'),id='a'.repeat(64),siteId=f.site.siteId;
 t.mock.method(Object.getPrototypeOf(db),'list',async function*({prefix}){
  const blobs=[...f.rows.keys()].filter(k=>k.startsWith(this.name+'/'+prefix)).map(k=>({key:k.slice(this.name.length+1)}));
  yield {blobs};
 });
 await clientSiteStore().setJSON(authorKey,{status:'active',consent:{version:CONSUMER_POLICY_VERSION},reviewEpoch:0});
 await db.setJSON('marketplace-chat/'+siteId+'/threads/'+id+'.json',{id,siteId,authorKey,epoch:0,generation:crypto.randomUUID(),updatedAt:Date.now(),messages:[]});
 await db.setJSON('marketplace-reviews/'+f.site.slug+'/'+id+'.json',{id,siteId,authorKey,authorEpoch:0,status:'published',rating:2,revision:1,updatedAt:Date.now()});
 return {...f,id,...client(f)};
}
test('MCP file metadata, private actions and read scope',async t=>{
 const f=await fixture(t);
 const {list}=client(f);
 const tools=await list(),file=tools.find(x=>x.name==='wf_import_chat_image');
 assert.deepEqual(file._meta['openai/fileParams'],['file']);
 assert.deepEqual(file.inputSchema.properties.file.required.sort(),['download_url','file_id']);
 assert(!tools.some(x=>x.name==='wf_assign_uploaded_image'));
 f.grant.scopes=['webfactory.read'];
 assert(!(await list()).some(x=>['wf_send_message','wf_edit_message','wf_delete_message','wf_patch_catalog','wf_import_chat_image','wf_open_customer_chat'].includes(x.name)));
});
test('owner chat delegates to portal, verifies send/edit, blocks repeat and requires deletion confirmation',async t=>{
 const {call,id,rows}=await marketFixture(t);
 const args={id,text:'Available tomorrow',requestId:crypto.randomUUID()};
 assert.equal((await call('wf_send_message',args)).verified,true);
 assert.equal((await call('wf_send_message',args)).verified,true);
 const history=await call('wf_messages',{id});assert.equal(history.messages.length,1);
 const ref={id,generation:history.generation,sent:history.messages[0].sent,messageId:args.requestId};
 assert.equal((await call('wf_edit_message',{...ref,text:'Available Friday',requestId:crypto.randomUUID()})).verified,true);
 const challenge=await call('wf_delete_message',{requestId:crypto.randomUUID(),input:ref});
 assert.equal(challenge.status,'confirmation_required');
 assert.equal((await call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation})).verified,true);
 assert.equal((await call('wf_messages',{id})).messages[0].deleted,true);
 for(const [k,row] of rows)if(k.includes('chatgpt/'))assert(!JSON.stringify(row).includes('Available Friday'));
 assert((await call('wf_messages',{id,siteId:'tenant-b'})).error);
});
test('owner portal reviews, attendance and campaign queries use real handlers with isolated stores',async t=>{
 const {call,id}=await marketFixture(t);
 assert.equal((await call('wf_reviews')).average,2);
 const result=await call('wf_reply_review',{requestId:crypto.randomUUID(),input:{id,reviewRevision:1,text:'Thank you for the feedback.'}});
 assert.equal(result.verified,true);
 const row=(await call('wf_reviews')).rows[0];assert.equal(row.reply,'Thank you for the feedback.');
 assert.equal((await call('wf_resolve_review',{requestId:crypto.randomUUID(),input:{id,reviewRevision:row.revision}})).verified,true);
 assert.equal((await call('wf_booking_attendance',{email:'customer@example.com'})).total,0);
 assert.equal((await call('wf_ad_campaigns')).total,0);
});

import {closedPeriod,runJob} from './chatgpt-schedules.mjs';
import {authorizeGrant} from './chatgpt-operations.mjs';
test('closed local periods, schedule lifecycle, duplicate workers, and grant revocation',async t=>{
 const f=await marketFixture(t),now=Date.parse('2026-12-13T05:00:00Z');
 assert.deepEqual(closedPeriod(now,'America/Puerto_Rico','weekly'),{from:'2026-12-06',to:'2026-12-12'});
 assert.deepEqual(closedPeriod(now,'America/Puerto_Rico','monthly'),{from:'2026-11-01',to:'2026-11-30'});
 assert.deepEqual(closedPeriod(now-7200000,'America/Puerto_Rico','daily'),{from:'2026-12-11',to:'2026-12-11'});
 const save=(revision,paused,kind='inventory')=>f.call('wf_save_schedule',{requestId:crypto.randomUUID(),input:{kind,frequency:'weekly',revision,paused}});
 assert.equal((await save(0,false)).verified,true);
 const path=[...f.rows.keys()].find(k=>k.includes('chatgpt/schedules/')).split('/').slice(1).join('/');
 const run=()=>runJob(path,now,async()=>f.user);
 assert.deepEqual((await Promise.all([run(),run()])).sort(),['changed','completed']);
 assert.equal(await run(),'skipped');
 const read=async()=> (await f.call('wf_schedules')).jobs[0];
 assert.equal((await read()).latest.to,'2026-12-12');
 assert.equal((await save(1,true)).verified,true);
 assert.equal((await read()).paused,true);
 assert.equal((await save(2,false)).verified,true);
 const challenge=await f.call('wf_remove_schedule',{requestId:crypto.randomUUID(),input:{kind:'inventory',frequency:'weekly',revision:3}});
 assert.equal(challenge.status,'confirmation_required');
 assert.equal((await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation})).verified,true);
 assert.equal((await read()).removed,true);
 assert.equal((await save(4,false)).verified,true);
 await clientOAuthStore().setJSON(key('grants',f.grant.id),{...f.grant,revoked:true});
 assert.equal(await run(),'failed');
 assert.equal(await run(),'skipped');
});
test('plan restrictions follow shared portal matrix, including standard point of sale',async t=>{
 const f=await fixture(t);
 for(const [tier,blocked] of [['basic',['analytics','orders','pos']],['standard',['pos']],['premium',[]]]){
  await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,servicePlan:{tier,subscriptionStatus:'complimentary'}});
  for(const name of ['analytics','orders','pos','employees']){
   const check=authorizeGrant(f.grant,f.user,f.site.siteId,name);
   if(blocked.includes(name))await assert.rejects(check,{status:403});else await check;
  }
 }
});
test('employee edit preserves private calendar and scheduling and gallery detach waits for confirmation',async t=>{
 const f=await fixture(t),{call}=client(f);
 const person={id:'p',name:'P',calendarId:'internal',serviceIds:['cut'],schedule:{},dailyLimit:5};
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,employees:[person],business:{...f.site.business,galleryAssetKeys:['a','b']}});
 const edit={revision:1,employeeId:'p',fields:{dailyLimit:7}};
 assert.equal((await call('wf_patch_employee',{input:edit,requestId:crypto.randomUUID()})).verified,true);
 assert.deepEqual((await getClientSite('tenant-a')).employees,[{...person,dailyLimit:7}]);
 const arrange=order=>call('wf_arrange_gallery',{input:{revision:2,order},requestId:crypto.randomUUID()});
 assert.equal((await arrange([1])).status,'confirmation_required');
 assert.equal((await arrange([1,0])).verified,true);
 assert.deepEqual((await getClientSite('tenant-a')).business.galleryAssetKeys,['b','a']);
});
test('bounded tenant customer search and waitlist hide expiry and invitations',async t=>{
 const f=await marketFixture(t),db=clientCommerceStore();
 for(let i=0;i<3;i++)await db.setJSON('tenant-a/v3/customers/'+i+'.json',{siteId:'tenant-a',name:'A '+i,phone:'787-555-010'+i});
 const result=await f.call('wf_records',{collection:'customers',query:'5550101'});
 assert.equal(result.records.length,1);
 assert.equal(result.records[0].name,'A 1');
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,settings:{waitlistEnabled:true}});
 await db.setJSON('tenant-a/waitlist/a.json',{siteId:'tenant-a',invitationHash:'hidden',status:'invited',expiresAt:new Date(Date.now()+50000).toISOString()});
 await db.setJSON('tenant-a/waitlist/b.json',{siteId:'tenant-a',status:'expired',expiresAt:'invalid'});
 assert.deepEqual((await f.call('wf_records',{collection:'waitlist'})).records,[{status:'invited'}]);
});

import {cleanMp3} from './chatgpt-audio.mjs';
test('playlist transfer rejects malformed MP3 and other categories, saves track and art and guards removal',async t=>{
 const f=await fixture(t);
 const frame=Buffer.alloc(417);frame.set([255,251,144,0]);
 const bytes=Buffer.concat([frame,frame]);
 assert.throws(()=>cleanMp3(Buffer.from('ID3 invalid data')));
 assert.throws(()=>cleanMp3(bytes.subarray(0,-1)));
 const args={...f.args,kind:'track',fileName:'track.mp3',contentType:'audio/mpeg',size:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
 await assert.rejects(prepareImageUpload(f.grant,f.user,args,origin),{status:403});
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,business:{...f.site.business,category:'DJ Services'}});
 const p=await prepareImageUpload(f.grant,f.user,args,origin);
 const uploaded=await receiveImageUpload(new Request(p.uploadUrl,{method:'PUT',headers:{'Content-Type':args.contentType},body:bytes}),{getUser:async()=>f.user});
 assert.equal(uploaded.status,200);
 const finish=(uploadId,target)=>finalizeImageUpload(f.grant,f.user,{uploadId,target,requestId:crypto.randomUUID()},origin,request(),{});
 assert.equal((await finish(p.uploadId,{kind:'track',title:'Track'})).verified,true);
 const art=await prepareImageUpload(f.grant,f.user,{...f.args,requestId:crypto.randomUUID(),kind:'trackCover'},origin);
 assert.equal((await f.put(art)).status,200);
 assert.equal((await finish(art.uploadId,{kind:'trackCover',trackId:p.uploadId})).verified,true);
 const site=await getClientSite('tenant-a');
 const song=publicClientSite(site).music.tracks[0];
 assert.ok(song.coverUrl&&song.audioUrl);
 assert.equal((await asset(new Request(new URL(song.audioUrl,origin)))).status,200);
 const {call}=client(f);
 assert.equal((await call('wf_arrange_playlist',{requestId:crypto.randomUUID(),input:{revision:site.revision,order:[]}})).status,'confirmation_required');
});
test('staging does not make an image public before attachment',async t=>{
 const f=await fixture(t),p=await f.prepare();
 await f.put(p);
 const url=new URL('/.netlify/functions/client-asset',origin);
 url.search=new URLSearchParams({siteId:f.site.siteId,key:'sites/tenant-a/mcp-'+p.uploadId+'.webp'});
 assert.notEqual((await asset(new Request(url))).status,200);
 await finalizeImageUpload(f.grant,f.user,{uploadId:p.uploadId,target:{kind:'catalog',itemId:'cut'},requestId:crypto.randomUUID()},origin,request(),{});
 assert.equal((await asset(new Request(url))).status,200);
});
test('attendance acknowledges confirmed bookings only and no-show needs confirmation',async t=>{
 const f=await marketFixture(t),db=clientCommerceStore(),transactionId='test-appointment';
 const row={siteId:f.site.siteId,kind:'booking',transactionId,status:'confirmed',start:'2025-01-01T15:00:00Z',end:'2025-01-01T15:30:00Z',updatedAt:'2025-01-01T10:00:00Z'};
 await db.setJSON('tenant-a/bookings/'+transactionId+'.json',row);
 const args=()=>({requestId:crypto.randomUUID(),input:{kind:'booking',transactionId}});
 assert.equal((await f.call('wf_confirm_attendance',args())).verified,true);
 const challenge=await f.call('wf_mark_no_show',args());
 assert.equal(challenge.status,'confirmation_required');
 await db.setJSON('tenant-a/bookings/'+transactionId+'.json',{...row,status:'cancelled'});
 const result=await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation});
 assert.equal(result.status,'review_required');
});

import {importPromotionMedia} from './chatgpt-assets.mjs';
import {offerKey} from './marketplace-ads.mjs';
test('organic offer uses server price, scheduled window and revisioned withdrawal',async t=>{
 const f=await marketFixture(t),itemId='cut',start=Date.now()+3600000,end=start+3600000;
 const input={itemId,offerRevision:0,start,end,title:'Afternoon',terms:'For appointments only'};
 const read=()=>f.call('wf_item_promotion',{itemId});
 assert.equal((await read()).offer,null);
 assert.equal((await f.call('wf_publish_item_promotion',{requestId:crypto.randomUUID(),input})).verified,true);
 const {offer}=await read();assert.equal(offer.price,25);assert.equal(offer.start,start);
 const challenge=await f.call('wf_withdraw_item_promotion',{requestId:crypto.randomUUID(),input:{itemId,offerRevision:offer.revision}});
 assert.equal(challenge.status,'confirmation_required');
 assert.equal((await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation})).verified,true);
 assert.equal((await read()).offer.withdrawn,true);
});
test('sponsored draft requires owner confirmation, keeps current offer and never checks out',async t=>{
 const f=await marketFixture(t),version=crypto.randomUUID();
 await clientSiteStore().setJSON('slugs/old-link.json',{siteId:f.site.siteId});
 await clientCommerceStore().setJSON(offerKey,{enabled:true,approved:true,taxReviewed:true,version,days:7,amount:1000,terms:'A controlled test with no external payment.'});
 const options={slot:0,requestId:crypto.randomUUID(),file:{download_url:'https://files.oaiusercontent.com/example',file_id:'demo'}};
 const upload=await importPromotionMedia(f.grant,f.user,options,async()=>new Response(f.bytes));
 assert.equal(upload.verified,true);
 await assert.rejects(importPromotionMedia(f.grant,f.user,{...options,requestId:crypto.randomUUID()},async()=>new Response(f.bytes)),{status:409});
 const input={title:'Local offer',body:'Appointment times available',offerVersion:version,accepted:true,files:[{slot:0,id:upload.uploadId}]};
 const challenge=await f.call('wf_create_ad_draft',{requestId:crypto.randomUUID(),input});
 assert.equal(challenge.status,'confirmation_required');
 assert.equal((await f.call('wf_ad_campaigns')).total,0);
 const saved=await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation});
 assert.equal(saved.verified,true);
 const {rows,offer}=await f.call('wf_ad_campaigns');assert.equal(rows[0].status,'draft');assert.equal(offer.version,version);
 const draft=await clientCommerceStore().get('marketplace-ads/'+rows[0].id+'.json',{type:'json'});
 assert.equal(draft.campaignVersion,2);
 assert(!Object.hasOwn(draft,'moderation'));
});
test('configuration audit and directory search only return selected business records for administrators',async t=>{
 const f=await marketFixture(t);
 assert(!(await f.list()).some(x=>x.name==='wf_configuration_audit'));
 f.grant.platform=true;f.grant.siteId='';f.user.roles=['admin'];
 const db=clientOAuthStore();
 for(const siteId of ['tenant-a','tenant-b'])await db.setJSON('chatgpt/audit/'+siteId+'.json',{siteId,role:'owner',action:'update_business',before:{private:'redacted'}});
 assert.equal((await f.call('wf_businesses',{query:'old-link'})).businesses.length,1);
 const audit=await f.call('wf_configuration_audit',{siteId:'tenant-a'});
 assert.deepEqual(audit.receipts,[{role:'owner',action:'update_business'}]);
});
test('catalog boundaries, unique tool names and execution-only schedules',async t=>{
 const f=await marketFixture(t);
 const names=async()=>{
  const tools=await f.list(),set=new Set(tools.map(tool=>tool.name));
  assert.equal(set.size,tools.length);
  for(const tool of tools)assert.equal(tool.inputSchema.type,'object');
  return set;
 };
 const merchant=await names();
 for(const name of ['wf_graph_context','wf_businesses','wf_configuration_audit','wf_invite_trial','wf_invite_complimentary','wf_dev_workflow','wf_design_status'])assert(!merchant.has(name));
 assert(![...merchant].some(name=>/^wf_(21st|shadcn|stitch)_/.test(name)));
 assert(merchant.has('wf_save_schedule'));
 f.grant.scopes=['webfactory.read','webfactory.propose'];
 const propose=await names();
 assert(propose.has('wf_prepare_update_business'));
 assert(!propose.has('wf_prepare_save_schedule')&&!propose.has('wf_prepare_remove_schedule'));
 f.grant.scopes=['webfactory.read','webfactory.execute'];
 f.grant.platform=true;f.grant.siteId='';f.user.roles=['admin'];
 const platform=await names();
 assert(platform.has('wf_configuration_audit')&&platform.has('wf_businesses'));
 for(const name of ['wf_save_schedule','wf_messages','wf_send_message','wf_publish_item_promotion'])assert(!platform.has(name));
});
test('admin resource totals paginate without leaking foreign assets or grant details',async t=>{
 const f=await marketFixture(t);
 assert(!(await f.list()).some(x=>x.name==='wf_business_resources'));
 const assets=(await import('./client-store.mjs')).clientAssetStore();
 for(let i=0;i<51;i++)await assets.set('sites/tenant-a/'+i,new Uint8Array(2),{metadata:i?{size:2}:{}});
 await assets.set('sites/tenant-b/other',new Uint8Array(9),{metadata:{size:9}});
 for(const row of [{id:'expired',expiresAt:1},{id:'revoked',revoked:true},{id:'foreign',siteId:'tenant-b',revoked:true}]){
  await clientOAuthStore().setJSON(key('grants',row.id),{siteId:'tenant-a',...row});
 }
 f.grant.platform=true;f.grant.siteId='';f.user.roles=['admin'];
 const page=(resource,offset=0)=>f.call('wf_business_resources',{siteId:'tenant-a',resource,offset});
 const first=await page('assets');
 assert.deepEqual(first,{counts:{files:50,knownBytes:98,unknownSizes:1},nextOffset:50});
 assert.deepEqual(await page('assets',first.nextOffset),{counts:{files:1,knownBytes:2,unknownSizes:0},nextOffset:null});
 assert.deepEqual(await page('grants'),{counts:{unexpired:1,expired:1,revoked:1},nextOffset:null});
});

async function posFixture(t){
 const f=await marketFixture(t);
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,servicePlan:{subscriptionStatus:'active',tier:'premium'}});
 return f;
}
test('POS settings require confirmation, honor revision and verify portal state',async t=>{
 const f=await posFixture(t);
 const status=()=>f.call('wf_pos_status');
 const before=await status();
 assert.equal(before.operations.revision,0);
 const request={requestId:crypto.randomUUID(),input:{posRevision:0,cashierEnabled:true,displayEnabled:false,profile:'retail'}};
 const change=await f.call('wf_configure_pos',request);
 assert.equal(change.status,'confirmation_required');
 assert.equal((await status()).operations.displayEnabled,true);
 const confirm=challenge=>f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation});
 assert.equal((await confirm(change)).verified,true);
 assert.deepEqual((await status()).operations,{revision:1,cashierEnabled:true,displayEnabled:false,profile:'retail'});
 await f.call('wf_configure_pos',request);
 const stale=await f.call('wf_configure_pos',{...request,requestId:crypto.randomUUID(),input:{...request.input,displayEnabled:true}});
 assert.equal((await confirm(stale)).status,'review_required');
 assert.equal((await status()).operations.revision,1);
});
test('POS status limits device data to current site and omits cart, payment and pairing secrets',async t=>{
 const f=await posFixture(t),db=clientCommerceStore(),now=Date.now(),displayId='c'.repeat(32);
 const devices=['a','b'].map(x=>({id:x.repeat(32),expiresAt:now+60000}));
 await db.setJSON('tenant-a/pos-kiosk/config.json',{enabled:true,devices});
 for(const row of devices)await db.setJSON('pos-kiosk-devices/'+row.id+'.json',{...row,siteId:row===devices[0]?'tenant-a':'tenant-b',deviceHash:'excluded',label:'Counter'});
 const state={id:displayId,actor:f.user.id,email:f.user.email,siteId:'tenant-a',deviceHash:'excluded',persistent:true,updatedAt:now-60000,draft:{customer:'excluded'}};
 const read=()=>f.call('wf_pos_status',{displayId});
 await db.setJSON('pos-displays/'+displayId+'.json',state);
 const report=await read();
 assert.equal(report.kiosk.sessions.length,1);
 assert.equal(report.display.stale,true);
 assert(!JSON.stringify(report).includes('excluded'));
 for(const changed of [{actor:'other'},{siteId:'tenant-b'},{revoked:true}]){
  await db.setJSON('pos-displays/'+displayId+'.json',{...state,...changed});
  assert(!(await read()).operations);
 }
});
test('POS review queue filters foreign records, hides customer fields and stops unsafe recovery',async t=>{
 const f=await posFixture(t),db=clientCommerceStore();
 for(const siteId of ['tenant-a','tenant-b']){
  const transactionId='txn_pos_'+siteId;
  await db.setJSON('tenant-a/pos-processing/'+transactionId+'.json',{transactionId});
  await db.setJSON('tenant-a/transactions/'+transactionId+'.json',{siteId,transactionId,status:'processing',kind:'order',source:'pos',customer:{email:'private@example.invalid'}});
 }
 const pending=await f.call('wf_pos_pending');
 assert.deepEqual(pending,{atPortalLimit:false,items:[{transactionId:'txn_pos_tenant-a',status:'processing',recoveryNeeded:false}]});
 const change=await f.call('wf_recover_pos',{requestId:crypto.randomUUID(),input:{kind:'order',transactionId:pending.items[0].transactionId}});
 assert.equal(change.status,'confirmation_required');
 const result=await f.call('wf_confirm_action',{confirmationId:change.confirmationId,confirmationText:change.requiredConfirmation});
 assert.equal(result.status,'review_required');
 assert.deepEqual(await f.call('wf_pos_pending'),pending);
});
test('kiosk configuration shares portal rules, preserves untouched fields and detects competing updates',async t=>{
 const f=await posFixture(t),db=clientCommerceStore(),key='tenant-a/pos-kiosk/config.json';
 await db.setJSON(key,{enabled:true,devices:[],checkoutMode:'qr',appearance:{},bookingModes:{newBookings:true,existingBookings:false}});
 const status=async()=>(await f.call('wf_pos_status')).kiosk;
 const before=await status();
 const request=()=>f.call('wf_configure_kiosk',{requestId:crypto.randomUUID(),input:{settingsVersion:before.settingsVersion,enabled:true,touchKeyboard:true}});
 const confirm=change=>f.call('wf_confirm_action',{confirmationId:change.confirmationId,confirmationText:change.requiredConfirmation});
 const first=await request(),second=await request();
 assert.equal(first.status,'confirmation_required');
 assert.equal((await status()).touchKeyboard,false);
 assert.equal((await confirm(first)).verified,true);
 const after=await status();
 assert.equal(after.touchKeyboard,true);
 assert.equal(after.checkoutMode,'qr');
 assert.deepEqual(after.bookingModes,before.bookingModes);
 assert.notEqual(after.settingsVersion,before.settingsVersion);
 assert.equal((await confirm(second)).status,'review_required');
 assert.deepEqual(await status(),after);
});
test('POS and kiosk tools enforce subscription, grant role and read-only boundaries',async t=>{
 const f=await posFixture(t);
 const controls=['wf_configure_pos','wf_configure_kiosk'];
 const reads=['wf_pos_pending','wf_pos_status'];
 for(const tier of ['basic','standard']){
  await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,servicePlan:{subscriptionStatus:'complimentary',tier}});
  const listed=new Set((await f.list()).map(tool=>tool.name));
  for(const name of [...reads,...controls])assert(!listed.has(name));
  await assert.rejects(authorizeGrant(f.grant,f.user,f.site.siteId,'pos'),{status:403});
  for(const name of reads)assert((await f.call(name)).error);
  const action=await f.call('wf_configure_pos',{requestId:crypto.randomUUID(),input:{posRevision:0,cashierEnabled:true,displayEnabled:false,profile:'barber'}});
  assert(action.error);
 }
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,servicePlan:{subscriptionStatus:'complimentary',tier:'premium'}});
 f.grant.scopes=['webfactory.read'];
 const merchant=(await f.list()).map(x=>x.name);
 assert(controls.every(n=>!merchant.includes(n))&&reads.every(n=>merchant.includes(n)));
 assert((await f.call('wf_pos_status')).operations);
 f.grant.scopes.push('webfactory.execute');
 f.grant.platform=true;f.grant.siteId='';f.user.roles=['admin'];
 const platform=(await f.list()).map(x=>x.name);
 assert([...controls,...reads].every(n=>!platform.includes(n)));
});
test('MCP owner prepares, transfers, assigns and reads employee portrait by SDK',async t=>{
 const f=await marketFixture(t);
 const bytes=f.bytes;
 const employee={id:'alex',name:'Alex Rivera',active:true,calendarId:'private-internal',schedule:{sun:[]}};
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,employees:[employee]});
 const prepared=await f.call('wf_prepare_image_upload',{...f.args,kind:'employee',size:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
 assert.equal(prepared.status,'prepared');
 const uploadId=prepared.uploadId;
 const check=()=>f.call('wf_image_upload_status',{uploadId});
 const finalize={requestId:crypto.randomUUID(),uploadId,revision:1,target:{kind:'employee',employeeId:'alex'}};
 assert.equal((await check()).status,'prepared');
 const transfer=(await import('../functions/chatgpt-image-upload.mjs')).default;
 const put=()=>transfer(new Request(prepared.uploadUrl,{method:'PUT',headers:{'Content-Type':'image/png'},body:bytes}),{getUser:async()=>f.user});
 assert.equal((await put()).status,200);
 assert.equal((await put()).status,409);
 assert.equal((await check()).status,'uploaded');
 assert.equal((await f.call('wf_finalize_image_upload',finalize)).verified,true);
 assert.equal((await check()).status,'attached');
 const after=await getClientSite(f.site.siteId);
 assert.equal(after.revision,2);
 assert.equal(after.employees[0].calendarId,employee.calendarId);
 const member=publicClientSite(after).employees[0];
 assert(!JSON.stringify(member).includes('private-internal'));
 const response=await asset(new Request(new URL(member.photoUrl,origin)));
 assert.equal(response.status,200);
 const saved=Buffer.from(await response.arrayBuffer()),meta=await sharp(saved).metadata();
 assert.equal(meta.format,'webp');
});
test('kitchen collection keeps active paid tickets, verifies KDS writes and omits customer fields',async t=>{
 const f=await posFixture(t),db=clientCommerceStore();
 const paidAt=new Date().toISOString(),locationId='north';
 for(const [transactionId,extra] of Object.entries({live:{},past:{paidAt:'2020-01-01T12:00:00Z'},voided:{status:'cancelled'},done:{kitchenStatus:'completed'},unpaid:{paymentStatus:'pending'},other:{queueNumber:null}})){
  const order={paidAt,locationId,transactionId,siteId:f.site.siteId,kind:'order',queueNumber:'Q123',status:'confirmed',paymentStatus:'paid',kitchenStatus:'received',items:[{name:'Coffee',quantity:1,private:'excluded'}],customer:{name:'excluded'},...extra};
  await db.setJSON('tenant-a/orders/'+transactionId+'.json',order);
  await db.setJSON('tenant-a/transactions/'+transactionId+'.json',order);
 }
 const list=async query=>(await f.call('wf_records',{collection:'kitchen',query})).records;
 assert.deepEqual(await list('Q123'),[{paidAt,locationId,transactionId:'live',queueNumber:'Q123',kitchenStatus:'received',items:[{name:'Coffee',quantity:1}]}]);
 assert.deepEqual(await list('excluded'),[]);
 assert.equal((await f.call('wf_records',{collection:'kitchen',includeCompleted:true,locationId})).records.length,2);
 assert.deepEqual((await f.call('wf_records',{collection:'kitchen',locationId:'south'})).records,[]);
 const change=kitchenStatus=>f.call('wf_kitchen_status',{requestId:crypto.randomUUID(),input:{transactionId:'live',kind:'order',kitchenStatus}});
 assert.equal((await change('preparing')).verified,true);
 assert.equal((await list())[0].kitchenStatus,'preparing');
 assert.equal((await change('completed')).verified,true);
 assert.deepEqual(await list(),[]);
 assert.equal((await db.get('tenant-a/transactions/live.json',{type:'json'})).kitchenStatus,'completed');
});
test('authorized isolated POS recovery keeps one stock movement and receipt on repeat',async t=>{
 const f=await posFixture(t),db=clientCommerceStore(),siteId='tenant-a',transactionId='txn_pos_test_recovery';
 const items=[{id:'coffee',name:'Coffee',quantity:2,unitAmount:500}];
 const site=await getClientSite(siteId);
 await clientSiteStore().setJSON('sites/tenant-a.json',{...site,catalog:[{id:'coffee',type:'product',inventory:8,trackInventory:true,price:5}]});
 const {applyStockOperation}=await import('./inventory-operations.mjs');
 await applyStockOperation(siteId,{kind:'sale',referenceId:transactionId,items,reason:'pos_sale'});
 const record={kind:'order',siteId,source:'pos',status:'processing',paymentStatus:'paid_in_person',inventoryProtocol:1,items,transactionId,amountTotal:1000,createdAt:new Date().toISOString()};
 await db.setJSON(siteId+'/transactions/'+transactionId+'.json',record);
 await db.setJSON(siteId+'/pos-processing/'+transactionId+'.json',{transactionId});
 const args={requestId:crypto.randomUUID(),input:{kind:'order',transactionId}};
 const challenge=await f.call('wf_recover_pos',args);
 assert.equal(challenge.status,'confirmation_required');
 const approval={confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation};
 const result=await f.call('wf_confirm_action',approval);
 assert.equal(result.status,'completed');
 assert.equal(result.verified,true);
 await f.call('wf_recover_pos',args);
 const after=await getClientSite(siteId);
 assert.equal(after.catalog[0].inventory,6);
 assert.equal(Object.keys(after.stockOperations).length,1);
 assert.deepEqual((await f.call('wf_pos_pending')).items,[]);
 const saved=await db.get(siteId+'/orders/'+transactionId+'.json',{type:'json'});
 assert.equal(saved.status,'completed');
 assert(saved.receiptId);
 assert.equal([...f.rows.keys()].filter(k=>k.includes('/v3/receipts/')).length,1);
});
test('pending checkouts redact provider fields and reject a paid or replaced session after confirmation',async t=>{
 const f=await posFixture(t),db=clientCommerceStore(),transactionId='storefront_1';
 const row={siteId:'tenant-a',kind:'order',channel:'storefront',transactionId,stripeSessionId:'excluded',stripeAccountId:'excluded',customer:{email:'excluded'},paymentStatus:'pending',amountTotal:950,currency:'usd'};
 const key='tenant-a/transactions/'+transactionId+'.json';
 await db.setJSON(key,row);
 for(const [id,change] of Object.entries({other:{siteId:'tenant-b'},paid:{paymentStatus:'paid'},channel:{channel:'kiosk'}}))
  await db.setJSON('tenant-a/transactions/'+id+'.json',{...row,transactionId:id,...change});
 const page=await f.call('wf_storefront_pending');
 assert.equal(page.items.length,1);
 assert(!JSON.stringify(page).includes('excluded'));
 const input={transactionId,checkoutVersion:page.items[0].checkoutVersion};
 for(const changed of [{paymentStatus:'paid'},{stripeSessionId:'different'}]){
  const challenge=await f.call('wf_cancel_storefront_checkout',{requestId:crypto.randomUUID(),input});
  assert.equal(challenge.status,'confirmation_required');
  await db.setJSON(key,{...row,...changed});
  const response=await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation});
  assert.equal(response.status,'review_required');
  assert.deepEqual(await db.get(key,{type:'json'}),{...row,...changed});
  await db.setJSON(key,row);
 }
});
test('order verification rejects incomplete cancellation or missing receipt evidence',async t=>{
 const {verifyOrder}=await import('./chatgpt-pos.mjs');
 const f=await posFixture(t),db=clientCommerceStore(),siteId=f.site.siteId,transactionId='proof';
 const order={siteId,transactionId,kind:'order',status:'cancelled',paymentStatus:'cancelled',cancelledByCustomerAt:new Date().toISOString(),checkoutUrl:''};
 const write=(kind,value)=>db.setJSON(siteId+'/'+kind+'/'+transactionId+'.json',value);
 await write('orders',order);
 await assert.rejects(verifyOrder(siteId,transactionId,false),{status:409});
 await write('transactions',order);
 await verifyOrder(siteId,transactionId,false);
 const recovered={...order,source:'pos',status:'completed',paymentStatus:'paid_in_person',inventoryOperationId:'inventory',receiptId:'receipt'};
 await write('transactions',recovered);await write('orders',recovered);
 await assert.rejects(verifyOrder(siteId,transactionId,true),{status:409});
});

async function bookingFixture(t){
 const f=await posFixture(t),db=clientCommerceStore(),siteId=f.site.siteId;
 const hours=Object.fromEntries(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(d=>[d,{enabled:true,open:'08:00',close:'18:00'}]));
 const site={...await getClientSite(siteId),settings:{timezone:'America/Puerto_Rico'},hours,employees:[{id:'staff',active:true,serviceIds:['cut']}],catalog:[{id:'cut',type:'service',duration:30,bufferMinutes:15,requiresAppointment:true,active:true}]};
 await clientSiteStore().setJSON('sites/tenant-a.json',site);
 const date=days=>new Date(Date.now()+86400000*days).toISOString().slice(0,10);
 const moves=[];
 for(const [i,transactionId] of ['booking_one','booking_two'].entries()){
  const calendarToken=crypto.randomBytes(32).toString('base64url');
  const row={kind:'booking',siteId,transactionId,status:'confirmed',start:date(i+4)+'T13:00:00.000Z',end:date(i+4)+'T13:30:00.000Z',employeeId:'staff',serviceId:'cut',calendarToken};
  await db.setJSON('calendar/'+crypto.createHash('sha256').update(calendarToken).digest('hex')+'.json',{siteId,transactionId});
  for(const kind of ['transactions','bookings'])await db.setJSON(siteId+'/'+kind+'/'+transactionId+'.json',row);
  moves.push({transactionId,start:date(8)+'T'+(14+i)+':00:00.000Z'});
 }
 const preview=()=>f.call('wf_preview_reschedule',{moves});
 const batch=planVersion=>f.call('wf_reschedule_batch',{requestId:crypto.randomUUID(),input:{planVersion,moves}});
 const approve=x=>f.call('wf_confirm_action',{confirmationId:x.confirmationId,confirmationText:x.requiredConfirmation});
 const status=x=>f.call('wf_reschedule_status',{actionId:x.confirmationId});
 return {...f,db,moves,preview,batch,approve,status};
}
test('owner batch checks real booking rules, verifies both records and avoids duplicate changes',async t=>{
 const f=await bookingFixture(t);
 const preview=await f.preview();
 assert.equal(preview.items?.length,2);
 const change=await f.batch(preview.planVersion);
 assert.equal(change.status,'confirmation_required');
 assert.equal((await f.status(change)).status,'pending');
 const result=await f.approve(change);
 const status=await f.status(change);
 assert.deepEqual(status.results.map(r=>r.state),['moved','moved']);
 assert.equal(result.verified,true);
 const revisions=async()=>Promise.all(f.moves.map(async m=>{
  const booking=await f.db.get('tenant-a/bookings/'+m.transactionId+'.json',{type:'json'});
  const mirror=await f.db.get('tenant-a/transactions/'+m.transactionId+'.json',{type:'json'});
  assert.equal(booking.start,m.start);assert.equal(mirror.start,m.start);
  return booking.managementRevision;
 }));
 const saved=await revisions();
 await f.approve(change);
 assert.deepEqual(await revisions(),saved);
});
test('batch rejects overlapping buffers, repeated appointments and a stale confirmation',async t=>{
 const f=await bookingFixture(t);
 const start=f.moves[1].start;
 f.moves[1].start=f.moves[0].start.replace('14:00','14:30');
 assert((await f.preview()).error);
 f.moves[1].start=start;
 const plan=await f.preview();
 const change=await f.batch(plan.planVersion);
 const key='tenant-a/bookings/booking_two.json';
 await f.db.setJSON(key,{...await f.db.get(key,{type:'json'}),status:'cancelled'});
 assert.equal((await f.approve(change)).status,'review_required');
 assert.equal((await f.db.get('tenant-a/bookings/booking_one.json',{type:'json'})).start,plan.items[0].previous);
});
test('batch stops after intervening cancellation, returns item states and protects tenant link',async t=>{
 const f=await bookingFixture(t),plan=await f.preview();
 const change=await f.batch(plan.planVersion);
 const store=Object.getPrototypeOf(f.db);
 const original=store.setJSON;
 let interrupted=false;
 t.mock.method(store,'setJSON',async function(k,row,options){
  const saved=await original.call(this,k,row,options);
  if(k==='tenant-a/bookings/booking_one.json'&&row.managementChange==='rescheduled'&&!interrupted){
   interrupted=true;
   const other='tenant-a/bookings/booking_two.json';
   await original.call(this,other,{...await this.get(other,{type:'json'}),status:'cancelled'});
  }
  return saved;
 });
 const result=await f.approve(change);
 assert.equal(result.status,'review_required');
 assert.deepEqual((await f.status(change)).results.map(x=>x.state),['moved','not_started']);
 const id=f.grant.id;
 f.grant.id=crypto.randomUUID();
 assert((await f.status(change)).error);
 f.grant.id=id;
});
test('agenda preview rejects duplicate and foreign booking pointers',async t=>{
 const f=await bookingFixture(t);
 const {moves}=await import('./chatgpt-agenda.mjs');
 assert.equal(moves.safeParse([f.moves[0],f.moves[0]]).success,false);
 const booking=await f.db.get('tenant-a/bookings/booking_one.json',{type:'json'});
 const pointer='calendar/'+crypto.createHash('sha256').update(booking.calendarToken).digest('hex')+'.json';
 await f.db.setJSON(pointer,{siteId:'another',transactionId:'booking_one'});
 assert((await f.preview()).error);
});

test('operational snapshots and scheduled reports use real ledger reads with bounded data and no personal fields',async t=>{
 const f=await posFixture(t),db=clientCommerceStore(),siteId=f.site.siteId;
 const now=Date.now(),period=closedPeriod(now,'America/Puerto_Rico','weekly');
 async function write(transactionId,fields){
  const row={siteId,transactionId,kind:'booking',status:'confirmed',customer:{name:'excluded'},employeeId:'one',locationId:'north',...fields};
  await db.setJSON(siteId+'/'+row.kind+'s/'+transactionId+'.json',row);
 }
 await write('tomorrow',{start:new Date(now+3600000).toISOString(),paymentStatus:'partial',balancePaymentStatus:'due',calendarSyncPending:true});
 await write('last-sunday',{start:period.from+'T12:00:00Z',status:'completed'});
 await write('last-saturday',{start:period.to+'T12:00:00Z',status:'no_show'});
 await write('void',{kind:'order',status:'cancelled',paymentStatus:'pending'});
 const expected={upcoming:1,unpaid:1,exceptions:1,productivity:1};
 for(const [kind,count] of Object.entries(expected)){
  const live=await f.call('wf_operations_report',{kind});
  assert.equal(live.count??live.groupCount,count);
  assert.equal(live.truncated,false);
  assert(!JSON.stringify(live).includes('excluded'));
  if(kind==='productivity')assert.deepEqual(live.groups,[{employeeId:'one',locationId:'north',total:2,completed:1,noShows:1,cancelled:0}]);
  if(kind==='exceptions')assert.deepEqual(live.items[0].flags,['calendarSyncPending']);
  const saved=await f.call('wf_save_schedule',{requestId:crypto.randomUUID(),input:{kind,frequency:'weekly',revision:0,paused:false}});
  assert.equal(saved.verified,true);
 }
 for(const path of [...f.rows.keys()].filter(k=>k.includes('chatgpt/schedules/'))){
  assert.equal(await runJob(path.split('/').slice(1).join('/'),now,async()=>f.user),'completed');
 }
 const {jobs}=await f.call('wf_schedules');
 assert.equal(jobs.length,4);
 assert(jobs.every(j=>j.latest.summary.truncated===false));
 assert(!JSON.stringify(jobs).includes('excluded'));
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,servicePlan:{subscriptionStatus:'active',tier:'basic'}});
 assert((await f.call('wf_operations_report',{kind:'unpaid'})).error);
 assert.deepEqual((await f.call('wf_schedules')).jobs.map(j=>j.kind),['upcoming']);
});
test('operational reports mark truncation and reject foreign ledger rows',async t=>{
 const f=await posFixture(t),db=clientCommerceStore();
 for(let i=0;i<101;i++)await db.setJSON('tenant-a/orders/'+i+'.json',{siteId:'tenant-a',kind:'order',paymentStatus:'pending',transactionId:String(i)});
 const pending=()=>f.call('wf_operations_report',{kind:'unpaid'});
 const report=await pending();
 assert.equal(report.count,101);
 assert.equal(report.items.length,100);
 assert.equal(report.truncated,true);
 await db.setJSON('tenant-a/orders/invalid.json',{siteId:'other',kind:'order',paymentStatus:'pending'});
 assert((await pending()).error);
});

test('period comparisons use the portal estimates, keep branches separate and invalidate changed pages',async t=>{
 const f=await posFixture(t),db=clientCommerceStore(),siteId=f.site.siteId;
 const sale=(id,locationId,amountTotal,extra={})=>db.setJSON(siteId+'/orders/'+id+'.json',{transactionId:id,siteId,kind:'order',locationId,employeeId:'staff',paymentStatus:'paid',amountTotal,tax:100,tip:50,createdAt:'2026-11-10T16:00:00Z',...extra});
 await sale('a','north',1150);
 await sale('b','south',2300,{paymentStatus:'partially_refunded',refundedAmount:1150,tax:200,tip:100});
 await sale('c','south',650,{createdAt:'2026-10-03T15:00:00Z'});
 const current={from:'2026-11-01',to:'2026-11-30'},previous={from:'2026-10-01',to:'2026-10-31'};
 const result=await f.call('wf_compare_periods',{current,previous});
 assert.equal(result.current.summary.estimatedRevenueCents,2000);
 assert.equal(result.delta.estimatedRevenueCents,1500);
 assert.equal(result.delta.taxCents,200);
 const first=await f.call('wf_branch_sales',{...current,limit:1});
 assert.equal(first.report.rows[0].locationId,'north');
 assert.equal(first.nextOffset,1);
 const next=()=>f.call('wf_branch_sales',{...current,limit:1,snapshot:first.snapshot,offset:first.nextOffset});
 assert.equal((await next()).report.rows[0].refundCents,1150);
 await sale('b','south',3200);
 assert((await next()).error);
});
test('CRM filters and linked history exclude private notes, fuzzy matches and unauthorized order amounts',async t=>{
 const f=await posFixture(t),db=clientCommerceStore(),siteId=f.site.siteId,customerId='cust-one';
 const marker=crypto.createHash('sha256').update('a').digest('hex');
 const customer={siteId,customerId,name:'Example',bookingCount:1,orderCount:3,lastActivityAt:'2020-01-01T12:00:00Z',notes:'excluded',tags:['VIP'],appliedTransactions:{[marker]:'excluded'}};
 await db.setJSON(siteId+'/v3/customers/'+customerId+'.json',customer);
 await db.setJSON(siteId+'/v3/customers/cust-two.json',{...customer,customerId:'cust-two',lastActivityAt:new Date().toISOString()});
 const selected=await f.call('wf_customer_segment',{minVisits:4,tag:'vip',inactiveDays:60});
 assert.equal(selected.customers.length,1);
 assert(!JSON.stringify(selected).includes('excluded'));
 for(const [id,kind,link] of [['a','order',null],['b','booking',customerId],['c','order','another'],['d','booking',null]]){
  await db.setJSON(siteId+'/'+kind+'s/'+id+'.json',{siteId,transactionId:id,kind,customerId:link,customer:{name:'Example'},amountTotal:1000,notes:'excluded'});
 }
 const history=()=>f.call('wf_customer_history',{customerId});
 const report=await history();
 assert.deepEqual(report.report.rows.map(x=>x.transactionId),['a','b']);
 assert(!JSON.stringify(report).includes('excluded'));
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,servicePlan:{subscriptionStatus:'active',tier:'basic'}});
 const limited=await history();
 assert.deepEqual(limited.report.rows,[{kind:'booking',transactionId:'b'}]);
 assert((await f.call('wf_branch_sales',{from:'2026-01-01',to:'2026-01-31'})).error);
});

test('accounting exports share the snapshot, require owner access and reject changed reports',async t=>{
 const f=await posFixture(t),siteId=f.site.siteId,db=clientCommerceStore();
 const {createAccountingHandler}=await import('../functions/client-business-accounting.mjs');
 const {PDFDocument}=await import('pdf-lib');
 const handler=createAccountingHandler({authorize:async(id,roles)=>{
  assert.equal(id,siteId);assert.deepEqual(roles,['owner']);
  return {site:await getClientSite(id),user:f.user};
 }});
 const write=amountTotal=>db.setJSON(siteId+'/orders/order.json',{siteId,kind:'order',transactionId:'order',createdAt:'2026-12-11T12:00:00Z',paymentStatus:'paid',amountTotal,tax:100});
 await write(1234);
 const response=await f.call('wf_accounting',{from:'2026-12-01',to:'2026-12-31',lang:'es'});
 assert.equal(response.report.summary.estimatedRevenueCents,1134);
 const files=[response.completeExportUrl,response.workbookUrl,response.summaryPdfUrl];
 for(const url of files){
  const res=await handler(new Request(url));
  assert.equal(res.status,200);
  assert.equal(res.headers.get('cache-control'),'private, no-store');
  const data=Buffer.from(await res.arrayBuffer());
  if(url===files[0])assert(data.toString().includes('11.34'));
  if(url===files[1]){
   const {inflateRawSync,crc32}=await import('node:zlib'),parts=new Map();
   let offset=0;
   while(data.readUInt32LE(offset)===0x04034b50){
    const length=data.readUInt32LE(offset+18),start=offset+30+data.readUInt16LE(offset+26);
    const raw=inflateRawSync(data.subarray(start,start+length));
    assert.equal(crc32(raw),data.readUInt32LE(offset+14));
    parts.set(data.subarray(offset+30,start).toString(),raw.toString());
    offset=start+length;
   }
   assert(parts.get('[Content_Types].xml').includes('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'));
   assert(parts.get('xl/worksheets/sheet1.xml').includes('<v>11.34</v>'));
   assert(parts.get('xl/workbook.xml').includes('name="Ventas"'));
  }
  if(url===files[2])assert.equal((await PDFDocument.load(data)).getPageCount(),1);
 }
 const denied=createAccountingHandler({authorize:async()=>{throw Object.assign(new Error('Denied'),{status:403})}});
 assert.equal((await denied(new Request(files[1]))).status,403);
 await write(900);
 for(const url of files)assert.equal((await handler(new Request(url))).status,409);
});

test('identity review checks both languages, SEO, sender and invitation risks without returning secrets',async t=>{
 const f=await bookingFixture(t);
 f.user.user_metadata={full_name:'Private Contact'};
 const site=await getClientSite(f.site.siteId);
 const saved={...site,business:{name:'Shop',email:'contact@example.invalid',description:'Private Contact'},
   googleCalendar:{connected:true},businessEmail:{connected:true,connectedEmail:f.user.email}};
 await clientSiteStore().setJSON('sites/tenant-a.json',saved);
 const transactionId='booking_one',path='tenant-a/bookings/'+transactionId+'.json';
 const row=await f.db.get(path,{type:'json'});
 await f.db.setJSON(path,{...row,customerCalendarInviteRequested:true,bookingCode:'ABCDEF12'});
 const report=await f.call('wf_public_identity_check',{transactionId});
 assert.equal(report.senderDiffersFromPublic,true);
 assert.equal(report.organizerMayBeVisible,true);
 assert.equal(report.metadata.ownerNameMatch,true);
 assert.equal(report.publicData.ownerAddressMatch,false);
 assert.equal(report.booking.inviteRequested,true);
 assert.equal(report.booking.templates.en.ownerAddressMatch,false);
 assert.equal(report.booking.templates.es.ownerAddressMatch,false);
 for(const value of [f.user.email,row.calendarToken,'ABCDEF12','Private Contact'])assert(!JSON.stringify(report).includes(value));
 await assert.rejects(f.db.setJSON(path,{...row,siteId:'foreign'}),{status:409});
 await f.db.setJSON('foreign/bookings/elsewhere.json',{...row,transactionId:'elsewhere',siteId:'foreign'});
 assert((await f.call('wf_public_identity_check',{transactionId:'elsewhere'})).error);
});
test('record projections strip internal provider, pairing and customer tracking data recursively',async t=>{
 const f=await posFixture(t);
 await clientCommerceStore().setJSON('tenant-a/bookings/test.json',{siteId:'tenant-a',transactionId:'test',calendarToken:'internal',customer:{identityKey:'internal',appliedTransactions:{x:'internal'}},stripeSessionId:'internal',checkoutUrl:'internal',kioskPin:'internal',pairHash:'internal'});
 const page=await f.call('wf_records',{collection:'bookings'});
 assert.deepEqual(page.records,[{siteId:'tenant-a',transactionId:'test',customer:{}}]);
});

import {adKey,publicAds,adCheckout,settleAdEvent,campaignState,discardablePlacement} from './marketplace-ads.mjs';
import adMedia from '../functions/marketplace-ad-media.mjs';
import {assetKey as placementAssetKey} from './promotion-media.mjs';
import {clientAssetStore as placementAssets} from './client-store.mjs';

test('new sponsored placement follows payment, expiry and pause, with no manual review field',async t=>{
 const f=await marketFixture(t),db=clientCommerceStore(),id=crypto.randomUUID(),now=Date.now()-1000;
 const row={campaignVersion:2,status:'draft',revision:1,siteId:f.site.siteId,id,kind:'external',brand:'Local',title:'Campaign',media:[{type:'image/png'}],offer:{amount:1000,days:7,terms:'Isolated test of the existing offer.'}};
 await db.setJSON(adKey(id),row);
 await placementAssets().set(placementAssetKey(id,0),f.bytes,{});
 const get=()=>adMedia(new Request(origin+'/.netlify/functions/marketplace-ad-media?id='+id+'&index=0'));
 const visible=()=>publicAds(db,undefined,Date.now(),true);
 assert.equal((await get()).status,404);
 assert.equal((await visible()).length,0);
 let calls=0;
 const session={id:'local-session',url:'https://checkout.stripe.com/',status:'open'};
 const stripe={checkout:{sessions:{create:async(params,opts)=>{
  calls++;assert.equal(params.line_items[0].price_data.unit_amount,1000);
  assert.equal(opts.idempotencyKey,'marketplace-ad-'+id);return session;
 },retrieve:async()=>session}}};
 for(let i=0;i<2;i++)await adCheckout({store:db,row,stripe,origin});
 assert.equal(calls,1);
 assert.equal((await visible()).length,0);
 const event={type:'checkout.session.completed',livemode:false,data:{object:{id:session.id,metadata:{webfactory_ad_id:id,webfactory_site_id:row.siteId},client_reference_id:id,currency:'usd',mode:'payment',amount_total:1000,payment_status:'paid',status:'complete',payment_intent:'pi_fixture'}}};
 await assert.rejects(settleAdEvent({...event,livemode:true},db,now));
 await settleAdEvent(event,db,now);
 await settleAdEvent(event,db,now+500);
 const paid=await db.get(adKey(id),{type:'json'});
 assert.equal(paid.paidAt,now);
 assert.equal(paid.endsAt,now+7*86400000);
 assert(!Object.hasOwn(paid,'moderation'));
 assert.equal((await visible()).length,1);
 assert.equal((await get()).status,200);
 assert.equal((await publicAds(db,undefined,paid.endsAt,true)).length,0);
 for(const status of ['paused','payment_reversed','cancelled']){
  await db.setJSON(adKey(id),{...paid,status});
  assert.equal((await visible()).length,0);
  assert.equal((await get()).status,404);
 }
});
test('compatibility keeps previous paid ads live without reactivating restricted records',async t=>{
 await marketFixture(t);
 const db=clientCommerceStore(),id=crypto.randomUUID(),now=Date.now();
 const row={id,siteId:'tenant-a',kind:'external',brand:'Legacy',status:'paid',paidAt:now-1000,endsAt:now+60000,media:[{type:'image/png'}],revision:1};
 await placementAssets().set(placementAssetKey(id,0),new Uint8Array([1]),{});
 for(const [mode,expected] of [['approved',1],['rejected',0],['pending',0],[undefined,0]]){
  await db.setJSON(adKey(id),{...row,moderation:mode});
  assert.equal((await publicAds(db,undefined,now,true)).length,expected);
  assert.equal((await adMedia(new Request(origin+'/.netlify/functions/marketplace-ad-media?id='+id+'&index=0'))).status,expected?200:404);
 }
 assert.equal(campaignState({status:'approved',moderation:'approved'}),'draft');
 assert.equal(campaignState({status:'approved',moderation:'approved',checkoutId:'existing'}),'checkout_pending');
 assert.equal(campaignState({status:'pending_review'}),'archived');
 assert.equal(discardablePlacement({status:'pending_review'}),true);
 assert.equal(discardablePlacement({...row,status:'pending_review'}),false);
});
test('external advertiser gets a draft without approval or an exposed legacy field',async t=>{
 await marketFixture(t);
 const db=clientCommerceStore(),version=crypto.randomUUID();
 await db.setJSON(offerKey,{enabled:true,approved:true,taxReviewed:true,version,days:7,amount:1000,terms:'Current business terms for an isolated test.'});
 const {createAdsHandler}=await import('../functions/marketplace-ads.mjs');
 const handler=createAdsHandler({consumer:async()=>({id:'customer',confirmedAt:new Date().toISOString()}),admin:async()=>assert.fail('No administrator required')});
 const payload={scope:'advertiser',action:'apply',brand:'Local Brand',category:'barberias',municipality:'Arecibo',title:'Open today',body:'Appointment hours available',offerVersion:version,accepted:true};
 const create=await handler(new Request(origin+'/.netlify/functions/marketplace-ads',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(payload)}));
 assert.equal(create.status,200);
 const {id}=await create.json();
 const row=await db.get(adKey(id),{type:'json'});
 assert.equal(row.campaignVersion,2);
 assert.equal(row.status,'draft');
 assert(!Object.hasOwn(row,'moderation'));
 const {campaigns}=await (await handler(new Request(origin+'/.netlify/functions/marketplace-ads?scope=advertiser'))).json();
 assert.equal(campaigns.length,1);
 assert(!Object.hasOwn(campaigns[0],'moderation'));
 assert.equal(campaigns[0].offer.amount,1000);
});
test('owner read position requires observed generation, preserves later messages and retries',async t=>{
 const {id,call}=await marketFixture(t),db=clientCommerceStore(),key='marketplace-chat/tenant-a/threads/'+id+'.json';
 const saved=await db.get(key,{type:'json'}),now=Date.now();
 await db.setJSON(key,{...saved,updatedAt:now,messages:[now-1000,now].map(sent=>({id:crypto.randomUUID(),sender:'consumer',text:'hello',sent}))});
 const inbox=async()=> (await call('wf_messages',{unreadOnly:true,query:'consum'})).conversations;
 assert.equal((await inbox())[0].unread,2);
 const history=await call('wf_messages',{id});
 const args={id,through:history.messages[0].sent,generation:history.generation,requestId:crypto.randomUUID()};
 assert((await call('wf_mark_messages_read',{...args,generation:crypto.randomUUID(),requestId:crypto.randomUUID()})).error);
 assert.equal((await inbox())[0].unread,2);
 const first=await call('wf_mark_messages_read',args);
 assert.equal(first.verified,true);
 assert.equal((await call('wf_mark_messages_read',args)).auditId,first.auditId);
 assert.equal((await inbox())[0].unread,1);
 assert.equal((await call('wf_messages',{query:'unmatched'})).conversations.length,0);
});
test('dashboard notices use portal rules with no customer details',async t=>{
 const f=await posFixture(t),db=clientCommerceStore();
 for(const [transactionId,status,kind] of [['x','confirmed','order'],['y','completed','order'],['z','pending_approval','booking']]){
  await db.setJSON('tenant-a/'+kind+'s/'+transactionId+'.json',{siteId:'tenant-a',transactionId,kind,status,paymentStatus:'due',createdAt:new Date().toISOString(),customer:{name:'Private'}});
 }
 const result=await f.call('wf_notifications',{lang:'es',limit:1});
 assert.equal(result.total,2);
 assert.equal(result.sourceMayBeTruncated,false);
 assert.equal(result.rows[0].description,'Cobro pendiente');
 assert.equal((await f.call('wf_notifications',{offset:result.nextOffset})).rows[0].description,'Approve booking');
 assert(!JSON.stringify(result).includes('Private'));
 assert((await f.call('wf_notifications',{siteId:'tenant-b'})).error);
});

test('notice source window is disclosed and read-only scopes cannot change chat state',async t=>{
 const f=await posFixture(t),db=clientCommerceStore();
 f.grant.scopes=['webfactory.read'];
 assert(!(await f.list()).some(tool=>tool.name==='wf_mark_messages_read'));
 for(let i=0;i<251;i++)await db.setJSON('tenant-a/orders/item'+i+'.json',{siteId:'tenant-a',transactionId:'item'+i,kind:'order',status:'confirmed',paymentStatus:'due',createdAt:new Date(Date.now()-i*1000).toISOString()});
 const result=await f.call('wf_notifications',{offset:249});
 assert.equal(result.sourceMayBeTruncated,true);
 assert.equal(result.total,250);
 assert.equal(result.rows.length,1);
 assert.equal(result.nextOffset,null);
});
test('catalog import is confirmed, append-only and idempotent with explicit inactive defaults',async t=>{
 const f=await posFixture(t),items=[{id:'gel',type:'product',nameEn:'Gel',price:12.95,sku:'A-01',lowStockThreshold:2},
   {id:'trim',type:'service',nameEn:'Trim',price:20,duration:45,bufferMinutes:10,requiresAppointment:true}];
 const args={requestId:crypto.randomUUID(),input:{revision:1,items}};
 const challenge=await f.call('wf_import_catalog',args);
 assert.equal(challenge.status,'confirmation_required');
 assert.equal((await getClientSite('tenant-a')).catalog.length,2);
 const result=await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation});
 assert.equal(result.verified,true);
 assert.equal((await f.call('wf_import_catalog',args)).verified,true);
 const after=await getClientSite('tenant-a');
 assert.deepEqual(after.catalog.slice(0,2),f.site.catalog);
 assert.equal(after.catalog.length,4);
 assert.equal(after.catalog[2].active,false);
 assert.equal(after.catalog[3].duration,45);
 assert.equal(after.catalog[3].bufferMinutes,10);
 assert.equal(after.catalog[3].requiresAppointment,true);
});
test('catalog rejects stale, duplicate, over-limit and incompatible batches before any save',async t=>{
 const f=await posFixture(t),row={id:'gel',type:'product',nameEn:'Gel',price:12,sku:'gel'};
 for(const items of [[row,{...row,id:'cut'}],[row,{...row,id:'fresh',sku:'GEL'}],[row,row],
   Array.from({length:99},(_,i)=>({...row,id:'a'+i,sku:'s'+i}))]){
  assert((await f.call('wf_import_catalog',{requestId:crypto.randomUUID(),input:{revision:1,items}})).error);
 }
 assert((await f.call('wf_import_catalog',{requestId:crypto.randomUUID(),input:{revision:0,items:[row]}})).error);
 assert((await f.call('wf_patch_catalog',{requestId:crypto.randomUUID(),input:{revision:1,changes:[{itemId:'cut',fields:{lowStockThreshold:5}}]}})).error);
 assert.equal((await getClientSite('tenant-a')).revision,1);
});
test('catalog export is scoped, revision pinned and separated from inventory edits',async t=>{
 const f=await posFixture(t),site=await getClientSite('tenant-a');
 await clientSiteStore().setJSON('sites/tenant-a.json',{...site,catalog:[...site.catalog,
   {id:'gel',name:'Gel',type:'product',trackInventory:true,lowStockThreshold:3,inventory:2,price:6,internalNote:'private'}]});
 const first=await f.call('wf_export_catalog',{limit:1});
 assert.equal(first.nextOffset,1);
 assert.equal((await f.call('wf_export_catalog',{offset:1,revision:first.revision})).items.length,2);
 assert((await f.call('wf_export_catalog',{offset:1})).error);
 assert((await f.call('wf_export_catalog',{siteId:'tenant-b'})).error);
 const report=await f.call('wf_export_catalog',{lowStockOnly:true});
 assert.equal(report.total,1);
 assert.equal(report.inventory[0].quantity,2);
 assert(!('inventory' in report.items[0]));
 assert(!JSON.stringify(report).includes('private'));
 const change=await f.call('wf_patch_catalog',{requestId:crypto.randomUUID(),input:{revision:1,changes:[
   {itemId:'cut',fields:{duration:40,bufferMinutes:5}},{itemId:'gel',fields:{lowStockThreshold:1,sku:'Gel-01'}}]}});
 assert.equal(change.verified,true);
 assert((await f.call('wf_export_catalog',{offset:1,revision:first.revision})).error);
 assert.equal((await f.call('wf_export_catalog',{lowStockOnly:true})).total,0);
 const updated=await getClientSite('tenant-a');
 assert.equal(updated.catalog[0].duration,40);
 assert.equal(updated.catalog[2].inventory,2);
});
test('price preview rounds half cents, skips inactive and applies the returned changes once',async t=>{
 const f=await posFixture(t),site=await getClientSite('tenant-a');
 await clientSiteStore().setJSON('sites/tenant-a.json',{...site,catalog:[{...site.catalog[0],price:10.05},{...site.catalog[1],active:false}]});
 const {revision,prices,changes}=await f.call('wf_preview_prices',{type:'service',percent:10});
 assert.equal(prices.length,1);
 assert.equal(changes[0].fields.price,11.06);
 assert.equal((await getClientSite('tenant-a')).catalog[0].price,10.05);
 assert.equal((await f.call('wf_patch_catalog',{input:{revision,changes},requestId:crypto.randomUUID()})).verified,true);
 assert.equal((await getClientSite('tenant-a')).catalog[0].price,11.06);
 assert.equal((await getClientSite('tenant-a')).catalog[1].price,15);
});
test('review analysis filters by branch, time and reply before pagination and excludes foreign reviews',async t=>{
 const f=await marketFixture(t),db=clientCommerceStore(),prefix='marketplace-reviews/'+f.site.slug+'/',row=await db.get(prefix+f.id+'.json',{type:'json'});
 for(const [index,siteId] of ['tenant-a','tenant-b'].entries()){
  const id=String(index).repeat(64);
  await db.setJSON(prefix+id+'.json',{...row,id,siteId,updatedAt:12345,rating:5,reply:'Thanks',resolved:true,locationId:'north'});
 }
 const all=await f.call('wf_reviews',{limit:1});
 assert.equal(all.total,2);
 assert.equal(all.answered,1);
 assert.equal(all.resolved,1);
 assert.equal(all.average,3.5);
 assert.equal(all.distribution[4].count,1);
 const filtered=await f.call('wf_reviews',{locationId:'north',rating:5,answered:true,from:12345,until:12346});
 assert.equal(filtered.total,1);
 assert.equal((await f.call('wf_reviews',{until:12345})).total,0);
 assert.equal((await f.call('wf_reviews',{answered:false})).average,2);
});
test('website preview, revision check and verified theme rollback preserve non-design records',async t=>{
 const f=await posFixture(t),site=await getClientSite('tenant-a');
 const design={...site.design,primary:'#112233',secondary:'#345678',style:'Modern',templateOverrides:['style','primary']};
 await clientSiteStore().setJSON('sites/tenant-a.json',{...site,design});
 const input={design:{primary:'#abcdef',style:'Bold',templateSlug:'northline-barber'}};
 const preview=await f.call('wf_preview_redesign',{input});
 assert.equal(preview.design.style,'Bold');
 assert(preview.templates.includes('northline-barber'));
 assert.equal((await getClientSite('tenant-a')).design.style,'Modern');
 const apply=()=>f.call('wf_redesign',{input:{...input,revision:preview.revision},requestId:crypto.randomUUID()});
 assert.equal((await apply()).verified,true);
 assert((await apply()).error);
 const beforeRestore=await getClientSite('tenant-a');
 const history=await f.call('wf_design_history');
 assert.equal(history.rows.length,1);
 const [{actionId,before}]=history.rows;
 assert.equal(before.primary,'#112233');
 assert.deepEqual(before.templateOverrides,design.templateOverrides);
 assert.equal(before.composition,null);
 const restore=patch=>f.call('wf_restore_design',{requestId:crypto.randomUUID(),input:{actionId,design:before,revision:history.revision,...patch}});
 assert((await restore({design:{...before,primary:'#111111'}})).error);
 assert((await restore({actionId:crypto.randomUUID()})).error);
 const challenge=await restore({});
 assert.equal(challenge.status,'confirmation_required');
 assert.equal((await getClientSite('tenant-a')).design.style,'Bold');
 const result=await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation});
 assert.equal(result.verified,true);
 const restored=await getClientSite('tenant-a');
 assert.deepEqual(restored.design,design);
 assert.deepEqual(restored.business,beforeRestore.business);
 assert.deepEqual(restored.catalog,beforeRestore.catalog);
 assert.equal((await f.call('wf_design_history')).rows.length,2);
 assert((await f.call('wf_design_history',{siteId:'tenant-b'})).error);
});
test('history belongs to the originating grant and restore cannot overwrite concurrent edits',async t=>{
 const f=await posFixture(t);
 assert.equal((await f.call('wf_update_design',{requestId:crypto.randomUUID(),input:{value:{primary:'#334455'}}})).verified,true);
 const {rows,revision}=await f.call('wf_design_history');
 const second=client({...f,grant:{...f.grant,id:crypto.randomUUID()}});
 assert.equal((await second.call('wf_design_history')).rows.length,0);
 const input={actionId:rows[0].actionId,design:rows[0].before,revision};
 const challenge=await f.call('wf_restore_design',{input,requestId:crypto.randomUUID()});
 assert.equal(challenge.status,'confirmation_required');
 await f.call('wf_update_design',{requestId:crypto.randomUUID(),input:{value:{primary:'#123456'}}});
 assert((await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation})).error);
 assert.equal((await getClientSite('tenant-a')).design.primary,'#123456');
});
test('new merchant tools respect role and scope boundaries',async t=>{
 const f=await marketFixture(t);
 const reads=['wf_design_history','wf_preview_redesign','wf_preview_prices','wf_export_catalog'];
 const writes=['wf_restore_design','wf_import_catalog'];
 f.grant.scopes=['webfactory.read','webfactory.propose'];
 const names=(await f.list()).map(x=>x.name);
 assert(reads.every(n=>names.includes(n)));
 assert(writes.every(n=>!names.includes(n)&&!names.includes(n.replace('wf_','wf_prepare_'))));
 f.grant.platform=true;
 f.grant.siteId='';
 f.user.roles=['admin'];
 f.grant.scopes=['webfactory.read','webfactory.execute'];
 const admin=(await f.list()).map(x=>x.name);
 assert([...reads,...writes].every(n=>!admin.includes(n)));
});
test('a color preview and application leave omitted bilingual fields and feature flags unchanged',async t=>{
 const f=await posFixture(t),site=await getClientSite('tenant-a');
 site.business={name:'Shop',descriptionEs:'Hola',category:'Local'};
 site.features={products:true,calendar:false};
 await clientSiteStore().setJSON('sites/tenant-a.json',site);
 const input={design:{primary:'#223344'}};
 const preview=await f.call('wf_preview_redesign',{input});
 assert.deepEqual(preview.changes.map(x=>x.field),['primary']);
 assert((await f.call('wf_redesign',{input,requestId:crypto.randomUUID()})).verified);
 const after=await getClientSite('tenant-a');
 assert.deepEqual(after.business,site.business);
 assert.deepEqual(after.features,site.features);
 assert.equal(after.design.templateSlug,site.design.templateSlug);
});
async function platformFixture(t){
 const f=await marketFixture(t);
 f.grant.platform=true;
 f.grant.siteId='';
 f.user.roles=['admin'];
 await clientOAuthStore().setJSON(key('grants',f.grant.id),f.grant);
 return f;
}
async function isolateMailer(t,sendMail){
 const nodemailer=(await import('nodemailer')).default;
 t.mock.method(nodemailer,'createTransport',()=>({sendMail}));
 globalThis.Netlify.env.get=name=>({WEBFACTORY_GMAIL_USER:'sender@example.invalid',WEBFACTORY_GMAIL_APP_PASSWORD:'isolated-test-only'}[name]||'');
}
test('admin invitations are confirmed once, dispatched via isolated transport and listed without private fields',async t=>{
 const f=await platformFixture(t);
 let sent=0;
 await isolateMailer(t,async ({to})=>{sent++;return {accepted:to,rejected:[]}});
 for(const kind of ['trial','complimentary']){
  const email='person@example.invalid',args={requestId:crypto.randomUUID(),input:{email,language:'es'}};
  const challenge=await f.call('wf_invite_'+kind,args);
  assert.equal(challenge.status,'confirmation_required');
  const result=await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation});
  assert.equal(result.verified,true);
  await f.call('wf_invite_'+kind,args);
  const list=await f.call('wf_invitations',{kind,email:email.toUpperCase(),status:'pending'});
  assert.equal(list.rows.length,1);
  assert.equal(list.rows[0].smtp,'accepted');
  assert.equal(list.rows[0].delivery,'unknown');
  assert(!JSON.stringify(list).includes('@'));
  assert(!JSON.stringify(list).includes('builder'));
  assert.equal((await f.call('wf_invitations',{kind,email:'other@example.invalid'})).rows.length,0);
 }
 assert.equal(sent,2);
});
test('ambiguous mail failure is never verified or automatically resent',async t=>{
 const f=await platformFixture(t);
 let sends=0;
 await isolateMailer(t,async()=>{sends++;throw Error('connection interrupted')});
 const args={requestId:crypto.randomUUID(),input:{email:'person@example.invalid'}};
 const challenge=await f.call('wf_invite_trial',args);
 const result=await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation});
 assert.equal(result.status,'review_required');
 assert.equal(result.ok,false);
 await f.call('wf_invite_trial',args);
 assert.equal(sends,1);
 assert.equal((await f.call('wf_invitations',{kind:'trial'})).rows[0].smtp,'unknown');
});
test('admin reports page through expired records and recheck current platform role',async t=>{
 const f=await platformFixture(t);
 for(let i=0;i<2;i++)await clientSiteStore().setJSON('trial-invites/'+String(i).repeat(64)+'.json',{status:'pending',expiresAt:'2020-01-01T00:00:00Z',email:'private@example.invalid'});
 const page=await f.call('wf_invitations',{kind:'trial',status:'expired',limit:1});
 assert.equal(page.rows.length,1);
 assert.equal(page.nextOffset,1);
 assert.equal((await f.call('wf_invitations',{kind:'trial',offset:1})).nextOffset,null);
 f.user.roles=[];
 await assert.rejects(f.call('wf_invitations',{kind:'trial'}),{status:403});
 await assert.rejects(f.call('wf_subscription_status',{siteId:'tenant-a'}),{status:403});
});
test('complimentary revocation verifies the stored plan with no provider IDs and requires confirmation',async t=>{
 const f=await platformFixture(t),siteId='tenant-a';
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,servicePlan:{billingModel:'complimentary',subscriptionStatus:'complimentary',stripeCustomerId:'not-for-chat'}});
 const before=await f.call('wf_subscription_status',{siteId});
 assert.equal(before.entitled,true);
 assert(!JSON.stringify(before).includes('not-for-chat'));
 const challenge=await f.call('wf_revoke_complimentary',{siteId,requestId:crypto.randomUUID(),input:{}});
 assert.equal(challenge.status,'confirmation_required');
 const result=await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation});
 assert.equal(result.verified,true);
 const after=await f.call('wf_subscription_status',{siteId});
 assert.equal(after.entitled,false);
 assert.equal(after.subscriptionStatus,'subscription_required');
 assert.equal(after.revision,before.revision+1);
});
test('a platform confirmation cannot outlive execute permission',async t=>{
 const f=await platformFixture(t);
 let sends=0;
 await isolateMailer(t,async()=>{sends++;return {accepted:[]}});
 const challenge=await f.call('wf_invite_trial',{requestId:crypto.randomUUID(),input:{email:'person@example.invalid'}});
 await clientOAuthStore().setJSON(key('grants',f.grant.id),{...f.grant,scopes:['webfactory.read']});
 assert((await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation})).error);
 assert.equal(sends,0);
});
test('mail outcome does not overwrite a simultaneous redemption',async t=>{
 const f=await platformFixture(t),db=clientSiteStore();
 await isolateMailer(t,async ({to})=>{
  for await(const page of db.list({prefix:'trial-invites/',paginate:true})){
   const path=page.blobs[0].key;
   await db.setJSON(path,{...await db.get(path,{type:'json'}),status:'redeemed',redeemedAt:new Date().toISOString()});
  }
  return {accepted:to};
 });
 const challenge=await f.call('wf_invite_trial',{requestId:crypto.randomUUID(),input:{email:'person@example.invalid'}});
 const result=await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation});
 assert.equal(result.status,'review_required');
 assert.equal((await f.call('wf_invitations',{kind:'trial'})).rows[0].status,'redeemed');
});
test('customer balances use frozen totals and verified linked payments without summing currencies or pending amounts',async t=>{
 const f=await posFixture(t),db=clientCommerceStore(),siteId='tenant-a',customerId='cust-1';
 await db.setJSON(siteId+'/v3/customers/'+customerId+'.json',{siteId,customerId});
 const write=async(transactionId,kind,fields)=>db.setJSON(siteId+'/'+kind+'s/'+transactionId+'.json',{siteId,customerId,kind,transactionId,status:'confirmed',amountTotal:2000,paymentStatus:'paid',...fields});
 await write('cut','booking',{bookingTotalCents:6000,balancePayments:{part:true}});
 await db.setJSON(siteId+'/transactions/part.json',{siteId,transactionId:'part',source:'booking_balance',bookingTransactionId:'cut',paymentStatus:'paid',amountTotal:1200});
 await write('old','booking',{});
 await write('sale','order',{currency:'EUR',paymentStatus:'due'});
 await write('cancel','booking',{paymentStatus:'due',status:'cancelled'});
 await write('other','order',{paymentStatus:'due',customerId:'other'});
 await write('pending','order',{paymentStatus:'pending'});
 const args={customerId,includeBalances:true,limit:2};
 const first=await f.call('wf_customer_history',args);
 assert.deepEqual(first.report.balances,{knownDueMinor:{eur:2000,usd:2800},reviewCount:2,complete:false});
 assert.equal(first.counts.rows,5);
 const next={...args,snapshot:first.snapshot,offset:first.nextOffset};
 assert.deepEqual((await f.call('wf_customer_history',next)).report.balances,first.report.balances);
 await write('sale','order',{paymentStatus:'paid'});
 assert((await f.call('wf_customer_history',next)).error);
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,servicePlan:{tier:'basic',subscriptionStatus:'active'}});
 assert((await f.call('wf_customer_history',args)).error);
});
test('pending attempts and invalid balance links remain unresolved',async t=>{
 const f=await posFixture(t),db=clientCommerceStore(),siteId='tenant-a',customerId='cust-2';
 await db.setJSON(siteId+'/v3/customers/'+customerId+'.json',{siteId,customerId});
 for(const [transactionId,extra] of Object.entries({a:{balanceAttempt:{attempt:1}},b:{balancePayments:{foreign:true}},c:{balancePayments:{missing:true}},d:{balancePayments:{refund:true}}})){
  await db.setJSON(siteId+'/bookings/'+transactionId+'.json',{siteId,customerId,transactionId,kind:'booking',status:'confirmed',paymentStatus:'paid',amountTotal:500,bookingTotalCents:5000,...extra});
 }
 for(const [transactionId,other] of Object.entries({foreign:{siteId:'tenant-b',bookingTransactionId:'b'},refund:{bookingTransactionId:'d',refundedAmount:100}})){
  await db.setJSON(siteId+'/transactions/'+transactionId+'.json',{siteId,transactionId,source:'booking_balance',amountTotal:500,paymentStatus:'paid',...other});
 }
 const result=await f.call('wf_customer_history',{customerId,includeBalances:true});
 assert.deepEqual(result.report.balances,{knownDueMinor:{},reviewCount:4,complete:false});
});
test('operational paging returns every entry past 500 and rejects stale or incomplete cursors',async t=>{
 const f=await posFixture(t),db=clientCommerceStore(),siteId='tenant-a';
 for(let i=0;i<507;i++)await db.setJSON(siteId+'/orders/'+i+'.json',{siteId,transactionId:String(i),kind:'order',paymentStatus:'due'});
 const read=cursor=>f.call('wf_operations_report',{kind:'unpaid',...cursor});
 const first=await read({}),ids=new Set(first.items.map(x=>x.transactionId));
 let page=first;
 while(page.nextOffset!==null){
  page=await read({offset:page.nextOffset,asOf:first.asOf,snapshot:first.snapshot});
  for(const row of page.items)ids.add(row.transactionId);
 }
 assert.equal(ids.size,507);
 assert.equal(page.truncated,false);
 assert((await read({offset:100})).error);
 await db.delete(siteId+'/orders/1.json');
 assert((await read({offset:100,asOf:first.asOf,snapshot:first.snapshot})).error);
});
test('unpaid work list discovers deposits and avoids a second collection after settlement',async t=>{
 const f=await posFixture(t),db=clientCommerceStore(),siteId='tenant-a',transactionId='deposit';
 const saved={siteId,transactionId,kind:'booking',status:'confirmed',paymentStatus:'paid',amountTotal:1000,bookingTotalCents:4000};
 const write=fields=>db.setJSON(siteId+'/bookings/deposit.json',{...saved,...fields});
 const read=()=>f.call('wf_operations_report',{kind:'unpaid'});
 await write({});
 assert.equal((await read()).items[0].balance,'due');
 await write({balanceAttempt:{attempt:1}});
 assert.equal((await read()).items[0].balance,'review_required');
 await db.setJSON(siteId+'/transactions/final.json',{siteId,transactionId:'final',bookingTransactionId:transactionId,source:'booking_balance',paymentStatus:'paid',amountTotal:3000});
 await write({balancePayments:{final:true}});
 assert.equal((await read()).count,0);
});
async function adFixture(t,platform=false){
 const f=await (platform?platformFixture:marketFixture)(t),db=clientCommerceStore(),siteId=f.site.siteId;
 const save=async(fields={})=>{
  const row={campaignVersion:2,id:crypto.randomUUID(),siteId,revision:1,title:'Local ad',status:'paid',paidAt:Date.now()-1000,endsAt:Date.now()+86400000,...fields};
  await db.setJSON(adKey(row.id),row);
  return row;
 };
 const confirm=challenge=>f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation});
 const args=row=>({siteId,requestId:crypto.randomUUID(),input:{id:row.id,campaignRevision:row.revision}});
 return {...f,db,siteId,save,confirm,args};
}
test('sponsored performance uses Puerto Rico Sunday to Saturday over all owned campaigns before pagination',async t=>{
 const f=await adFixture(t);
 const week=(await f.call('wf_ad_campaigns',{week:'previous'})).performance;
 assert.equal(week.days.length,7);
 assert.equal(new Date(week.days[0].date).getUTCDay(),0);
 assert.equal(new Date(week.days[6].date).getUTCDay(),6);
 const a=await f.save(),b=await f.save({status:'paused'}),foreign=await f.save({siteId:'other'});
 for(const row of [a,b,foreign])await f.db.setJSON('marketplace-ad-stats/'+row.id+'.json',{
  [week.days[0].date]:{views:9,likes:3,saves:2,internal:'hidden'},private:'hidden',[week.days[6].date]:{clicks:1,shares:2}
 });
 const report=await f.call('wf_ad_campaigns',{limit:1,week:'previous'});
 assert.equal(report.total,2);
 assert.equal(report.rows.length,1);
 assert(!JSON.stringify(report).includes('hidden'));
 assert.deepEqual(report.performance.totals,{views:18,clicks:2,likes:6,saves:4,shares:4});
 assert.equal((await f.call('wf_ad_campaigns',{campaignId:b.id,week:'previous'})).performance.totals.likes,3);
 assert.equal((await f.call('wf_ad_campaigns')).performance.totals.views,0);
 assert((await f.call('wf_ad_campaigns',{campaignId:foreign.id})).error);
});
test('confirmed merchant pause affects only one placement and cannot be replayed',async t=>{
 const f=await adFixture(t),row=await f.save(),args=f.args(row);
 const challenge=await f.call('wf_pause_ad',args);
 assert.equal(challenge.status,'confirmation_required');
 const read=()=>f.db.get(adKey(row.id),{type:'json'});
 assert.equal((await read()).status,'paid');
 assert.equal((await f.confirm(challenge)).verified,true);
 assert.equal((await read()).status,'paused');
 await f.call('wf_pause_ad',args);
 assert.equal((await read()).revision,2);
 assert.equal((await read()).endsAt,row.endsAt);
 assert((await f.call('wf_pause_ad',f.args(await f.save({siteId:'other'})))).error);
 assert((await f.call('wf_pause_ad',f.args(await f.save({endsAt:1})))).error);
});
test('admin can pause a specified tenant ad without exposing owner stats or cancelling drafts',async t=>{
 const f=await adFixture(t,true),row=await f.save(),siteId=f.siteId;
 const other=await f.save({siteId:'other'});
 const report=await f.call('wf_ad_campaigns',{siteId});
 assert.equal(report.total,1);
 assert.equal(report.performance,undefined);
 assert.equal(report.rows[0].days,undefined);
 assert(!(await f.list()).some(x=>x.name==='wf_cancel_ad_draft'));
 assert((await f.call('wf_pause_ad',f.args(other))).error);
 const challenge=await f.call('wf_pause_ad',f.args(row));
 assert.equal((await f.confirm(challenge)).verified,true);
 assert.equal((await f.db.get(adKey(other.id),{type:'json'})).status,'paid');
});
test('cancelling an unpaid draft refuses changed checkout state and requires a separate confirmation',async t=>{
 const f=await adFixture(t),draft={status:'draft',paidAt:null,endsAt:null};
 const row=await f.save(draft);
 const challenge=await f.call('wf_cancel_ad_draft',f.args(row));
 assert.equal(challenge.status,'confirmation_required');
 await f.save({...row,checkoutId:'isolated',revision:2});
 assert.equal((await f.confirm(challenge)).status,'review_required');
 for(const extra of [{paymentIntentId:'isolated'},{checkoutParameters:{}},{status:'paid',paidAt:1}]){
  assert((await f.call('wf_cancel_ad_draft',f.args(await f.save({...draft,...extra})))).error);
 }
 const clean=await f.save(draft);
 const result=await f.confirm(await f.call('wf_cancel_ad_draft',f.args(clean)));
 assert.equal(result.verified,true);
 assert.equal((await f.db.get(adKey(clean.id),{type:'json'})).status,'cancelled');
});
test('absence preserves other periods, changes real availability and rejects a stale reservation',async t=>{
 const f=await bookingFixture(t),site=await getClientSite('tenant-a');
 const {availabilityForDate,createBookingHold}=await import('./booking-engine.mjs');
 const date=f.moves[0].start.slice(0,10),prior={start:'2020-01-01',end:'2020-01-02',note:'private'};
 site.employees[0].timeOff=[prior];
 await clientSiteStore().setJSON('sites/tenant-a.json',site);
 const slots=async()=>availabilityForDate(await getClientSite('tenant-a'),'cut','staff',date);
 const before=await slots();
 assert(before.length);
 const input={employeeId:'staff',revision:1,action:'add',start:date,end:date};
 const preview=await f.call('wf_preview_absence',input);
 assert.equal(preview.allowed,true);
 assert.equal(preview.start,date+'T04:00:00.000Z');
 assert(!JSON.stringify(preview).includes('private'));
 const args={requestId:crypto.randomUUID(),input};
 const challenge=await f.call('wf_change_absence',args);
 assert.equal(challenge.status,'confirmation_required');
 assert.equal((await f.approve(challenge)).verified,true);
 assert.equal((await f.call('wf_change_absence',args)).verified,true);
 assert.equal((await slots()).length,0);
 await assert.rejects(createBookingHold(site,{employeeId:'staff',serviceId:'cut',start:before[0].start}),{status:409});
 assert((await f.call('wf_preview_absence',{...input,revision:2})).error);
 const undo=await f.call('wf_change_absence',{requestId:crypto.randomUUID(),input:{...input,revision:2,action:'remove'}});
 assert.equal((await f.approve(undo)).verified,true);
 assert.deepEqual((await getClientSite('tenant-a')).employees[0].timeOff,[prior]);
 assert.deepEqual(await slots(),before);
});
test('absence respects appointment buffer, shared calendar restrictions and invalid dates',async t=>{
 const f=await bookingFixture(t),site=await getClientSite('tenant-a');
 const day=new Date(Date.now()+4*86400000).toISOString().slice(0,10);
 const input={employeeId:'staff',revision:1,action:'add',start:day+'T13:35:00Z',end:day+'T14:00:00Z'};
 const preview=fields=>f.call('wf_preview_absence',{...input,...fields});
 const conflict=await preview({});
 assert.equal(conflict.conflictCount,1);
 assert.equal(conflict.allowed,false);
 assert.equal((await preview({start:day+'T13:45:00Z'})).allowed,true);
 assert((await f.call('wf_change_absence',{requestId:crypto.randomUUID(),input})).error);
 assert((await preview({employeeId:'unknown'})).error);
 assert((await preview({start:day,end:input.end})).error);
 await clientSiteStore().setJSON('sites/tenant-a.json',{...site,settings:{...site.settings,teamBookingEnabled:true}});
 assert((await preview({})).error);
});
test('a hold created after confirmation was requested stops the absence without changing bookings',async t=>{
 const f=await bookingFixture(t),site=await getClientSite('tenant-a');
 const {createBookingHold}=await import('./booking-engine.mjs');
 const start=f.moves[0].start,date=start.slice(0,10);
 const input={employeeId:'staff',revision:1,action:'add',start:date,end:date};
 const challenge=await f.call('wf_change_absence',{requestId:crypto.randomUUID(),input});
 assert.equal(challenge.status,'confirmation_required');
 await createBookingHold(site,{employeeId:'staff',serviceId:'cut',start});
 const result=await f.approve(challenge);
 assert.equal(result.verified,false);
 assert.equal((await getClientSite('tenant-a')).revision,1);
 assert.equal((await f.call('wf_preview_absence',input)).conflictCount,1);
});
test('CRM create and patch verify stored identity and preserve purchase history',async t=>{
 const f=await posFixture(t),db=clientCommerceStore();
 const save=value=>f.call('wf_upsert_customer',{requestId:crypto.randomUUID(),input:{value}});
 const value={email:'qa@example.invalid',name:'QA'};
 const first=await save(value);
 assert.equal(first.verified,true);
 assert(first.customerId);
 assert(!JSON.stringify(first).includes(value.email));
 const path='tenant-a/v3/customers/'+first.customerId+'.json';
 const original=await db.get(path,{type:'json'});
 await db.setJSON(path,{...original,totalSpent:9500,appliedTransactions:{linked:true}});
 assert.equal((await save(value)).status,'review_required');
 assert.equal((await save({customerId:first.customerId,tags:['VIP']})).verified,true);
 const after=await db.get(path,{type:'json'});
 assert.equal(after.totalSpent,9500);
 assert.equal(after.email,value.email);
 assert.deepEqual(after.tags,['VIP']);
 assert.deepEqual(after.appliedTransactions,{linked:true});
 assert.equal((await save({customerId:'unknown',name:'New'})).status,'review_required');
});
test('payment links verify cent amount and activation after confirmation without disclosing checkout secrets',async t=>{
 const f=await posFixture(t),db=clientCommerceStore();
 const args={requestId:crypto.randomUUID(),input:{value:{title:'Test payment',amount:1250}}};
 const approve=async(name,params)=>{
  const c=await f.call(name,params);
  assert.equal(c.status,'confirmation_required');
  return f.call('wf_confirm_action',{confirmationId:c.confirmationId,confirmationText:c.requiredConfirmation});
 };
 const first=await approve('wf_create_payment_link',args);
 assert(first.verified);
 assert(first.paymentLinkId);
 const get=()=>db.get('tenant-a/v3/payment-links/'+first.paymentLinkId+'.json',{type:'json'});
 const saved=await get();
 assert.equal(saved.amount,1250);
 assert(!JSON.stringify(first).includes(saved.token));
 assert.equal((await f.call('wf_create_payment_link',args)).paymentLinkId,first.paymentLinkId);
 const change=await approve('wf_set_payment_link_active',{requestId:crypto.randomUUID(),input:{paymentLinkId:first.paymentLinkId,active:false}});
 assert(change.verified);
 assert.equal((await get()).active,false);
});
test('stock adjustment reads journal and movement once and respects Basic',async t=>{
 const f=await posFixture(t),path='sites/tenant-a.json',site=await getClientSite('tenant-a');
 await clientSiteStore().setJSON(path,{...site,catalog:[{id:'gel',type:'product',trackInventory:true,inventory:10}]});
 const adjust=(requestId=crypto.randomUUID())=>f.call('wf_adjust_inventory',{requestId,input:{itemId:'gel',quantityDelta:-2,reason:'count'}});
 const id=crypto.randomUUID();
 assert.equal((await adjust(id)).verified,true);
 await adjust(id);
 const after=await getClientSite('tenant-a');
 assert.equal(after.catalog[0].inventory,8);
 await clientSiteStore().setJSON(path,{...after,servicePlan:{tier:'basic',subscriptionStatus:'active'}});
 assert.equal((await adjust()).status,'review_required');
 assert.equal((await getClientSite('tenant-a')).catalog[0].inventory,8);
});
test('typed CRM and payment link inputs reject forged identifiers, amounts and ledger fields',async()=>{
 const {parseOperation}=await import('./chatgpt-operations.mjs');
 for(const fields of [{totalSpent:100},{bookingCount:10},{appliedTransactions:{}},{customerId:'../id'}]){
  assert.throws(()=>parseOperation('upsert_customer',{value:{name:'Test',...fields}}));
 }
 for(const fields of [{amount:1.25},{amount:-10},{paymentLinkId:'override'},{currency:'eur'}]){
  assert.throws(()=>parseOperation('create_payment_link',{value:{title:'Test',amount:500,...fields}}));
 }
});
test('concurrent customer edits cannot overwrite a newer saved record',async t=>{
 const f=await posFixture(t),db=clientCommerceStore();
 const {putV3Record}=await import('./webfactory-v3-store.mjs');
 const siteId='tenant-a',customerId='one',row={customerId,siteId,name:'Example'};
 await putV3Record(siteId,'customers',customerId,row,{onlyIfNew:true});
 const path=siteId+'/v3/customers/'+customerId+'.json';
 const {etag}=await db.getWithMetadata(path,{type:'json'});
 await db.setJSON(path,{...row,tags:['current']});
 await assert.rejects(putV3Record(siteId,'customers',customerId,row,{onlyIfMatch:etag}),{status:409});
 assert.deepEqual((await db.get(path,{type:'json'})).tags,['current']);
});

test('catalog CSV pages preserve bilingual text and guard spreadsheet cells within the authorized revision',async t=>{
 const f=await posFixture(t),site=await getClientSite('tenant-a');
 const catalog=[
  {id:'cut',type:'service',name:'Corte, "A"',nameEs:'Niño',description:'a\nb',price:0,active:false,duration:30,bufferMinutes:0},
  {id:'gel',type:'product',name:' =1+2',nameEs:'\t@x',description:'\u200b-3',sku:'+4',price:6,trackInventory:true,inventory:0,internalNote:'private'}
 ];
 await clientSiteStore().setJSON('sites/tenant-a.json',{...site,catalog});
 const args={format:'csv',limit:1};
 const first=await f.call('wf_export_catalog',args);
 assert.equal(first.nextOffset,1);
 assert.equal(first.items,undefined);
 assert.equal(first.csv,'id,type,nameEn,nameEs,descriptionEn,descriptionEs,sku,price,active,duration,bufferMinutes,requiresAppointment,lowStockThreshold,allowBackorder\r\n'+
  '"cut","service","Corte, ""A""","Niño","a\nb","","","0","false","30","0","","",""\r\n');
 const next={...args,offset:first.nextOffset,revision:first.revision};
 const last=await f.call('wf_export_catalog',next);
 assert.equal(last.nextOffset,null);
 assert.equal(last.csv,`"gel","product","' =1+2","'\t@x","'\u200b-3","","'+4","6","true","","","","",""\r\n`);
 assert.equal(last.inventory[0].quantity,0);
 assert.equal(first.csv+last.csv,(await f.call('wf_export_catalog',{format:'csv'})).csv);
 assert.equal((await f.call('wf_export_catalog',{...args,lowStockOnly:true})).total,1);
 assert((await f.call('wf_export_catalog',{...args,siteId:'tenant-b'})).error);
 assert((await f.call('wf_export_catalog',{...next,revision:next.revision+1})).error);
 const schema=(await f.list()).find(tool=>tool.name==='wf_export_catalog').inputSchema;
 assert.deepEqual(schema.properties.format.enum,['json','csv']);
 assert.equal((await getClientSite('tenant-a')).catalog[1].name,' =1+2');
});

test('CSV import uses the same confirmation, revision and retry rules as structured rows',async t=>{
 const f=await posFixture(t);
 const header=(await f.call('wf_export_catalog',{format:'csv'})).csv.split('\r\n')[0];
 const csv='\uFEFF'+header+'\r\n'+
  'gel,product,"Gel, ""A""",Gel,"Line 1\nLine 2",,001,12.95,,,,,2,false\r\n'+
  'trim,service,Trim,Corte,,,,20,true,45,0,true,,';
 const args={requestId:crypto.randomUUID(),input:{revision:1,csv}};
 const challenge=await f.call('wf_import_catalog',args);
 assert.equal(challenge.status,'confirmation_required');
 assert.equal((await getClientSite('tenant-a')).catalog.length,2);
 assert.equal((await f.call('wf_confirm_action',{confirmationId:challenge.confirmationId,confirmationText:challenge.requiredConfirmation})).verified,true);
 assert.equal((await f.call('wf_import_catalog',args)).verified,true);
 const rows=(await getClientSite('tenant-a')).catalog;
 assert.equal(rows.length,4);
 assert.equal(rows[2].nameEn,'Gel, "A"');
 assert.equal(rows[2].sku,'001');
 assert.equal(rows[2].active,false);
 assert.equal(rows[2].price,12.95);
 assert.equal(rows[3].duration,45);
 assert.equal(rows[3].requiresAppointment,true);
 assert((await f.call('wf_import_catalog',{...args,requestId:crypto.randomUUID(),input:{revision:1,csv:csv.replace('gel,','newgel,').replace('trim,','newtrim,').replace('001','002')}})).error);
 assert.match(JSON.stringify((await f.list()).find(x=>x.name==='wf_import_catalog').inputSchema),/"csv"/);
});
test('CSV import rejects malformed, ambiguous or invalid batches without partial writes',async t=>{
 const f=await posFixture(t);
 const header=(await f.call('wf_export_catalog',{format:'csv'})).csv.split('\r\n')[0];
 const row='gel,product,Gel,,,,001,12,false,,,,2,false';
 const {parseOperation}=await import('./chatgpt-operations.mjs');
 const good=header+'\n'+row;
 const next=good+'\n'+row.replace('gel','soap').replace('001','002');
 for(const csv of [header,good.replace('nameEn','id'),good+',',good.slice(0,-6),good.replace('Gel','"Gel'),
  good.replace('Gel','"Gel"x'),good.replace('Gel','Ge"l'),good.replace('12','1e3'),good.replace('12',''),
  good.replace('false','0'),good.replace(',,,,2',',45,,,2'),next.replace('002,12','002,12.345'),
  header+'\n'+Array(101).fill(row).join('\n')]){
  assert.throws(()=>parseOperation('import_catalog',{revision:1,csv}),/Invalid operation fields/);
 }
 assert.throws(()=>parseOperation('import_catalog',{revision:1,csv:good,items:[{id:'new',type:'product',price:1,nameEn:'New'}]}),/Invalid operation fields/);
 assert((await f.call('wf_import_catalog',{requestId:crypto.randomUUID(),input:{revision:1,csv:good+'\n'+row}})).error);
 assert.deepEqual((await getClientSite('tenant-a')).catalog,f.site.catalog);
});

test('catalog file matches every CSV page and preserves the requested filters',async t=>{
 const f=await posFixture(t);
 const {default:download}=await import('../functions/client-catalog-export.mjs');
 const {withAuthorizedAction}=await import('./internal-action-auth.mjs');
 const get=url=>withAuthorizedAction({user:f.user,siteId:f.site.siteId},()=>download(new Request(url)));
 const catalog=[...f.site.catalog,
  {id:'gel',type:'product',name:'=Gel',nameEs:'Niño',price:4,trackInventory:true,inventory:0,internalNote:'private'},
  {id:'oil',type:'product',name:'Oil',price:5,trackInventory:true,inventory:10}];
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,catalog});
 for(const filters of [{},{type:'product'},{type:'product',lowStockOnly:true},{type:'service',lowStockOnly:true}]){
  const args={...filters,format:'csv',limit:1};
  let page=await f.call('wf_export_catalog',args),csv=page.csv;
  const url=new URL(page.completeExportUrl);
  assert.equal(url.origin,origin);
  assert.equal(page.exportRequiresPortalSignIn,true);
  assert.deepEqual([...url.searchParams.keys()],['siteId','revision',...Object.keys(filters)]);
  while(page.nextOffset!==null){
   page=await f.call('wf_export_catalog',{...args,offset:page.nextOffset,revision:page.revision});
   assert.equal(page.completeExportUrl,url.href);
   csv+=page.csv;
  }
  const response=await get(url);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.equal(response.headers.get('content-disposition'),'attachment; filename="catalog.csv"');
  assert.equal(response.headers.get('content-type'),'text/csv; charset=utf-8');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),Buffer.from('\uFEFF'+csv));
  assert(!csv.includes('private'));
  if(filters.type==='product')assert(csv.includes("'=Gel") && csv.includes('Niño'));
 }
});
test('catalog file checks current ownership and revision on each request',async t=>{
 const f=await posFixture(t);
 const {default:download}=await import('../functions/client-catalog-export.mjs');
 const {withAuthorizedAction}=await import('./internal-action-auth.mjs');
 const {completeExportUrl:url}=await f.call('wf_export_catalog',{format:'csv'});
 const get=(link,user=f.user,method='GET')=>withAuthorizedAction({user,siteId:f.site.siteId},
   ()=>download(new Request(link,{method})));
 assert.equal((await get(url,f.user,'POST')).status,405);
 for(const suffix of ['&siteId=tenant-b','&revision=2','&type=all','&lowStockOnly=yes','&other=1'])
  assert.equal((await get(url+suffix)).status,400);
 assert.equal((await get(url.replace('tenant-a','tenant-b'))).status,403);
 assert.equal((await get(url,{id:'other',email:'other@example.invalid'})).status,403);
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,revision:2});
 assert.equal((await get(url)).status,409);
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,members:[{email:f.user.email,role:'employee'}]});
 assert.equal((await get(url)).status,403);
});

test('merchant media and messaging stay scoped to the connected owner',async t=>{
 const f=await marketFixture(t);
 const names=new Set((await f.list()).map(tool=>tool.name));
 for(const name of ['wf_import_chat_image','wf_import_promotion_media','wf_messages','wf_send_message'])assert(names.has(name),name);
 assert(!names.has('wf_graph_context'));
 const foreign={siteId:'tenant-b',id:f.id};
 assert((await f.call('wf_messages',foreign)).error);
 assert((await f.call('wf_send_message',{...foreign,text:'Private reply',requestId:crypto.randomUUID()})).error);
 assert.equal((await f.call('wf_messages',{id:f.id})).messages.length,0);
 f.grant.scopes=['webfactory.read'];
 const read=new Set((await f.list()).map(tool=>tool.name));
 assert(read.has('wf_messages'));
 for(const name of ['wf_graph_context','wf_import_chat_image','wf_import_promotion_media','wf_send_message','wf_edit_message','wf_delete_message'])assert(!read.has(name),name);
});

test('portal schedules use owner permissions independently of MCP and reject stale edits',async t=>{
 const f=await marketFixture(t)
 const {createReportSchedules}=await import('../functions/client-report-schedules.mjs')
 const handler=createReportSchedules(async()=>({site:await getClientSite(f.site.siteId),user:f.user}))
 const url='https://webfactorypr.com/.netlify/functions/client-report-schedules?siteId=tenant-a'
 const change=(action,revision)=>handler(new Request(url,{method:'POST',headers:{origin:'https://webfactorypr.com','Content-Type':'application/json'},body:JSON.stringify({action,frequency:'weekly',revision})}))
 assert.equal((await change('enable',0)).status,200)
 assert.equal((await change('pause',0)).status,409)
 assert.equal((await change('pause',1)).status,200)
 assert.equal((await change('enable',2)).status,200)
 const path=[...f.rows.keys()].find(k=>k.includes('chatgpt/schedules/')).split('/').slice(1).join('/')
 assert.equal(await runJob(path,Date.parse('2026-12-13T05:00:00Z'),async()=>f.user),'completed')
 const {jobs}=await (await handler(new Request(url))).json()
 assert.equal(jobs.find(j=>j.frequency==='weekly').latest.to,'2026-12-12')
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,members:[]})
 assert.equal((await change('enable',3)).status,403)
 assert.equal(await runJob(path,Date.now(),async()=>f.user),'failed')
})

test('portal batch is identity bound and stops on lost authorization',async t=>{
 const f=await bookingFixture(t)
 const {previewMoves,executeCheckedMoves}=await import('./chatgpt-agenda.mjs')
 const site=await getClientSite('tenant-a')
 const scope={id:'portal:'+f.user.id}
 const {planVersion}=await previewMoves(site,scope,f.moves)
 const input={moves:f.moves,planVersion}
 await assert.rejects(executeCheckedMoves(site,{id:'portal:other'},input,async()=>site),{status:409})
 let checks=0
 const result=await executeCheckedMoves(site,scope,input,async()=>++checks===1?site:null)
 assert.deepEqual(result.results.map(r=>r.state),['moved','not_started'])
 assert.equal(result.verified,false)
})
