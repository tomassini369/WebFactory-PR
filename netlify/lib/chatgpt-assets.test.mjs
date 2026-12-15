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
 t.mock.method(proto,'set',async function(k,data,{metadata}={}){rows.set(this.name+'/'+k,{data,metadata,etag:String(++revision)});return {modified:true}});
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
