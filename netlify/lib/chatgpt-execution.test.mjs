import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {getStore} from '@netlify/blobs';
import {clientOAuthStore,clientSiteStore,clientCommerceStore,getClientSite,getClientSiteBySlug} from './client-store.mjs';
import {requestDirectAction,confirmDirectAction} from './chatgpt-direct.mjs';
import {withAuthorizedAction,authorizedAction} from './internal-action-auth.mjs';
import {requireClientUser,requireSiteAccess,requirePlatformAdmin} from './client-auth.mjs';
import {authorizeGrant,parseOperation,safeOutput,redesignSite} from './chatgpt-operations.mjs';
import {revokeExecute,key} from './chatgpt-oauth.mjs';
import {prepareProposal,executeProposal,proposalKey} from './chatgpt-proposals.mjs';
import {serveMcp} from './chatgpt-mcp.mjs';
import {confirmExecutableProposal,executeConfirmedProposal,cancelExecutableProposal,getExecutableProposal} from './chatgpt-execution.mjs';
function fixture(t){
 globalThis.netlifyBlobsContext=Buffer.from(JSON.stringify({siteID:'test',token:'test',deployID:'test'})).toString('base64');
 globalThis.Netlify={env:{get:()=>''}};
 t.after(()=>{delete globalThis.Netlify;delete globalThis.netlifyBlobsContext});
 const rows=new Map(),proto=Object.getPrototypeOf(getStore('test'));let revision=0;
 t.mock.method(proto,'get',async function(k){return structuredClone(rows.get(this.name+'/'+k)?.data||null)});
 t.mock.method(proto,'getWithMetadata',async function(k){return structuredClone(rows.get(this.name+'/'+k)||null)});
 t.mock.method(proto,'setJSON',async function(k,data,o={}){const id=this.name+'/'+k,old=rows.get(id);if(o.onlyIfNew&&old||o.onlyIfMatch&&old?.etag!==o.onlyIfMatch)return {modified:false};rows.set(id,{data:structuredClone(data),etag:String(++revision)});return {modified:true}});
 t.mock.method(proto,'list',function({prefix='',paginate=false}={}){const page={blobs:[...rows.keys()].filter(k=>k.startsWith(this.name+'/'+prefix)).map(k=>({key:k.slice(this.name.length+1)}))};return paginate?(async function*(){yield page})():Promise.resolve(page)});
 t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected network request')});
 const user={id:'owner-a',email:'owner-a@example.invalid'},site={siteId:'tenant-a',slug:'a',revision:1,status:'active',business:{name:'Original',description:'Original description'},design:{style:'Modern',primary:'#112233',secondary:'#445566'},features:{products:true},members:[{email:user.email,role:'owner'}],catalog:[{id:'p1',name:'Existing',price:30}],employees:[{id:'e1',name:'Existing'}],servicePlan:{subscriptionStatus:'active'},googleCalendar:{connected:true},businessEmail:{connected:true}};
 const grant={id:crypto.randomUUID(),userId:user.id,email:user.email,siteId:site.siteId,platform:false,scopes:['webfactory.read','webfactory.propose'],expiresAt:Date.now()+86400000};
 const prepare=async()=>{await clientSiteStore().setJSON('sites/tenant-a.json',site);await clientOAuthStore().setJSON(key('grants',grant.id),grant)};
 return {site,user,grant,prepare,rows};
}

test('MCP cancellation uses the connected identity without a portal session and remains idempotent',async t=>{
 const f=fixture(t);f.grant.scopes.push('webfactory.execute');await f.prepare();
 const store=clientCommerceStore(),record={siteId:f.site.siteId,transactionId:'booking-auth',kind:'booking',status:'confirmed',paymentStatus:'due'};
 const recordKey='tenant-a/bookings/booking-auth.json';await store.setJSON(recordKey,record);
 const request=new Request('https://webfactorypr.com/mcp');
 const pending=await requestDirectAction(f.grant,f.user,{operation:'cancel',input:{kind:'booking',transactionId:record.transactionId},requestId:crypto.randomUUID()},'https://webfactorypr.com',request);
 assert.equal(pending.status,'confirmation_required');assert.equal((await store.get(recordKey)).status,'confirmed');
 const args={confirmationId:pending.confirmationId,confirmationText:pending.requiredConfirmation};
 await assert.rejects(confirmDirectAction(f.grant,{...f.user,id:'other'},args,request),{status:404});
 const result=await confirmDirectAction(f.grant,f.user,args,request);
 assert.equal(result.status,'completed');assert.equal(result.ok,true);assert.equal((await store.get(recordKey)).status,'cancelled');
 const first=await store.get(recordKey);await confirmDirectAction(f.grant,f.user,args,request);assert.deepEqual(await store.get(recordKey),first);
});

test('Delegated identity is tenant-bound, cannot escalate platform access and never leaks between calls',async t=>{
 const f=fixture(t);await f.prepare();const admin={...f.user,roles:['admin']};
 assert.equal(authorizedAction(),null);
 await Promise.all([f.user,admin].map(user=>withAuthorizedAction({user,siteId:f.site.siteId,platform:false},async()=>{
  await Promise.resolve();assert.equal((await requireClientUser()).roles,user.roles);
  assert.equal((await requireSiteAccess(f.site.siteId)).site.siteId,f.site.siteId);
  await assert.rejects(requireSiteAccess('tenant-b'),{status:403});
  await assert.rejects(requirePlatformAdmin(),{status:403});
 })));
 assert.equal(authorizedAction(),null);
 await assert.rejects(withAuthorizedAction({user:f.user,siteId:f.site.siteId,platform:false},async()=>{throw Error('handler failure')}),/handler failure/);
 assert.equal(authorizedAction(),null);
});

test('Revoked MCP grant cannot cancel after chat confirmation',async t=>{
 const f=fixture(t);f.grant.scopes.push('webfactory.execute');await f.prepare();
 const request=new Request('https://webfactorypr.com/mcp');
 const pending=await requestDirectAction(f.grant,f.user,{operation:'cancel',input:{kind:'booking',transactionId:'test'},requestId:crypto.randomUUID()},'https://webfactorypr.com',request);
 await clientOAuthStore().setJSON(key('grants',f.grant.id),{...f.grant,revoked:true});
 await assert.rejects(confirmDirectAction(f.grant,f.user,{confirmationId:pending.confirmationId,confirmationText:pending.requiredConfirmation},request),{status:401});
 assert.equal(authorizedAction(),null);
});

async function setup(t,{platform=false,operation='update_catalog',input}={}){
 const f=fixture(t);f.grant.scopes.push('webfactory.execute');
 if(platform){f.grant.platform=true;f.grant.siteId='';f.user.roles=['admin'];}
 await f.prepare();
 const p=await prepareProposal(f.grant,f.user,{operation,siteId:f.site.siteId,input:input||{value:f.site.catalog.map(x=>({...x,price:40}))},requestId:crypto.randomUUID()},'https://webfactorypr.com');
 return {...f,p};
}
test('Execution requires Execute and server-recorded confirmation; owner-bound and connection-bound',async t=>{
 const f=await setup(t);
 await assert.rejects(executeConfirmedProposal(f.p.id,f.user,f.grant),{status:409});
 await assert.rejects(getExecutableProposal(f.p.id,{...f.user,id:'thief'},f.grant),{status:404});
 await assert.rejects(getExecutableProposal(f.p.id,f.user,{...f.grant,id:crypto.randomUUID()}),{status:404});
 await assert.rejects(confirmExecutableProposal(f.p.id,f.user,'yes'),{status:400});
 await revokeExecute(clientOAuthStore(),f.grant.id);
 await assert.rejects(executeConfirmedProposal(f.p.id,f.user,f.grant),{status:403});
});
test('Owner execution reads back actual price, writes sanitized receipt and rejects double execution',async t=>{
 const f=await setup(t);assert.equal(f.p.currentState.catalog[0].price,30);assert.equal(f.p.proposedState.catalog[0].price,40);
 await confirmExecutableProposal(f.p.id,f.user,'CONFIRM');
 const attempts=await Promise.allSettled([executeConfirmedProposal(f.p.id,f.user,f.grant),executeConfirmedProposal(f.p.id,f.user,f.grant)]);
 assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
 const result=attempts.find(x=>x.status==='fulfilled').value;
 assert.equal(result.verified,true);assert.equal(result.status,'executed');assert.equal(result.receipt.after.catalog[0].price,40);
 assert.equal((await getClientSite(f.site.siteId)).catalog[0].price,40);
 const audit=await clientOAuthStore().get('chatgpt/audit/'+result.auditId+'.json');assert.equal(audit.source,'chatgpt-mcp');assert.equal(audit.success,true);
 await assert.rejects(executeConfirmedProposal(f.p.id,f.user,f.grant),{status:409});
});
test('Platform administrator execution records platform-admin action explicitly',async t=>{
 const f=await setup(t,{platform:true});await confirmExecutableProposal(f.p.id,f.user,'CONFIRM');
 const r=await executeConfirmedProposal(f.p.id,f.user,f.grant);assert.equal(r.verified,true);assert.equal(r.receipt.actorType,'platform-admin action');
});
test('Expired proposal fails closed and records expired state',async t=>{
 const f=await setup(t),store=clientOAuthStore(),k=proposalKey(f.p.id),p=await store.get(k);
 await store.setJSON(k,{...p,expiresAt:Date.now()-1});await assert.rejects(executeConfirmedProposal(p.id,f.user,f.grant),{status:409});assert.equal((await store.get(k)).status,'expired');
});
test('Manipulated siteId and payload fail without changing business',async t=>{
 const f=await setup(t),store=clientOAuthStore(),k=proposalKey(f.p.id),p=await store.get(k);
 await store.setJSON(k,{...p,siteId:'tenant-b'});await assert.rejects(confirmExecutableProposal(p.id,f.user,'CONFIRM'),{status:403});
 await store.setJSON(k,{...p,input:{value:[{id:'p1',price:9999}]}});await assert.rejects(confirmExecutableProposal(p.id,f.user,'CONFIRM'),{status:409});
 assert.equal((await getClientSite(f.site.siteId)).catalog[0].price,30);
});
test('Concurrent business edit invalidates confirmed proposal',async t=>{
 const f=await setup(t);await confirmExecutableProposal(f.p.id,f.user,'CONFIRM');
 await clientSiteStore().setJSON('sites/tenant-a.json',{...f.site,revision:2});await assert.rejects(executeConfirmedProposal(f.p.id,f.user,f.grant),{status:409});
});
test('Catalog deletion requires reinforced confirmation and can be cancelled',async t=>{
 const f=await setup(t,{input:{value:[]}});assert.equal(f.p.requiredConfirmation,'CONFIRM DELETION');
 await assert.rejects(confirmExecutableProposal(f.p.id,f.user,'CONFIRM'),{status:400});
 await confirmExecutableProposal(f.p.id,f.user,'CONFIRM DELETION');await cancelExecutableProposal(f.p.id,f.user,f.grant);
 await assert.rejects(executeConfirmedProposal(f.p.id,f.user,f.grant),{status:409});assert.equal((await getClientSite(f.site.siteId)).catalog.length,1);
});
test('Revoking Execute leaves read and propose usable and invalidates confirmed execution',async t=>{
 const f=await setup(t);await confirmExecutableProposal(f.p.id,f.user,'CONFIRM');await revokeExecute(clientOAuthStore(),f.grant.id);
 const grant=await clientOAuthStore().get(key('grants',f.grant.id));assert.deepEqual(grant.scopes,['webfactory.read','webfactory.propose']);
 await authorizeGrant(grant,f.user,'tenant-a');await prepareProposal(grant,f.user,{operation:'update_catalog',input:{value:f.site.catalog},requestId:crypto.randomUUID()},'https://webfactorypr.com');
 await assert.rejects(executeConfirmedProposal(f.p.id,f.user,f.grant),{status:403});
});
test('HTTP success without correct read-after-write is not success and is audited',async t=>{
 const f=await setup(t);await confirmExecutableProposal(f.p.id,f.user,'CONFIRM');
 const proto=Object.getPrototypeOf(clientSiteStore()),original=proto.setJSON;
 t.mock.method(proto,'setJSON',async function(k,data,o){if(k==='sites/tenant-a.json'&&data.revision===2)return {modified:true};return original.call(this,k,data,o)});
 const r=await executeConfirmedProposal(f.p.id,f.user,f.grant);assert.equal(r.verified,false);assert.equal(r.ok,false);assert.equal(r.status,'failed');assert.ok(r.auditId);
 await assert.rejects(executeConfirmedProposal(f.p.id,f.user,f.grant),{status:409});
});

test('MCP Execute exposes direct writers, applies normal changes immediately and confirms deletion only in chat',async t=>{
 const f=fixture(t);f.grant.scopes=['webfactory.read','webfactory.execute'];await f.prepare();
 const rpc=async(name,args)=>{
  const response=await serveMcp(new Request('https://webfactorypr.com/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),f.grant,f.user,{});
  return response.json();
 };
 const listed=await serveMcp(new Request('https://webfactorypr.com/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})}),f.grant,f.user,{});
 const tools=(await listed.json()).result.tools.map(x=>x.name);
 assert.ok(tools.includes('wf_update_catalog'));assert.ok(tools.includes('wf_confirm_action'));assert.ok(!tools.includes('wf_execute_change'));assert.ok(!tools.some(x=>x.startsWith('wf_prepare_')&&x!=='wf_prepare_image_upload'));
 const direct=await rpc('wf_update_catalog',{requestId:crypto.randomUUID(),input:{value:f.site.catalog.map(x=>({...x,price:40}))}});
 assert.ok(!direct.error&&!direct.result.isError);const directBody=JSON.parse(direct.result.content[0].text);assert.equal(directBody.verified,true);assert.equal((await getClientSite(f.site.siteId)).catalog[0].price,40);
 const sensitive=await rpc('wf_update_catalog',{requestId:crypto.randomUUID(),input:{value:[]}});
 assert.ok(!sensitive.error&&!sensitive.result.isError);const pending=JSON.parse(sensitive.result.content[0].text);assert.equal(pending.status,'confirmation_required');assert.equal(pending.requiredConfirmation,'CONFIRM DELETION');assert.equal((await getClientSite(f.site.siteId)).catalog.length,1);
 const denied=await rpc('wf_confirm_action',{confirmationId:pending.confirmationId,confirmationText:'yes'});assert.equal(denied.result.isError,true);assert.equal((await getClientSite(f.site.siteId)).catalog.length,1);
 const done=await rpc('wf_confirm_action',{confirmationId:pending.confirmationId,confirmationText:'CONFIRM DELETION'});assert.ok(!done.error&&!done.result.isError);assert.equal(JSON.parse(done.result.content[0].text).verified,true);assert.equal((await getClientSite(f.site.siteId)).catalog.length,0);
});

test('MCP slug change preserves the old link, site identity and catalog, and retries do not rename again',async t=>{
 const f=fixture(t);f.grant.scopes=['webfactory.read','webfactory.execute'];await f.prepare();
 await clientSiteStore().setJSON('slugs/a.json',{siteId:f.site.siteId});
 const args={operation:'update_slug',input:{value:'distrito-fade'},requestId:crypto.randomUUID()},request=new Request('https://webfactorypr.com/mcp');
 const r=await requestDirectAction(f.grant,f.user,args,'https://webfactorypr.com',request);
 assert.equal(r.verified,true);assert.equal((await getClientSiteBySlug('a')).siteId,f.site.siteId);assert.equal((await getClientSiteBySlug('distrito-fade')).siteId,f.site.siteId);
 const after=await getClientSite(f.site.siteId);assert.deepEqual(after.catalog,f.site.catalog);assert.deepEqual(after.employees,f.site.employees);
 await requestDirectAction(f.grant,f.user,args,'https://webfactorypr.com',request);assert.equal((await getClientSite(f.site.siteId)).revision,after.revision);
 await assert.rejects(requestDirectAction(f.grant,f.user,{...args,siteId:'tenant-b',requestId:crypto.randomUUID()},'https://webfactorypr.com',request),{status:403});
 await assert.rejects(requestDirectAction(f.grant,f.user,{...args,input:{value:'client-admin'},requestId:crypto.randomUUID()},'https://webfactorypr.com',request),{status:400});
});


import {templateImportStore} from './template-import-store.mjs';
import {inspectTemplateArchive} from './template-import-archive.mjs';
import {saveTemplateReview} from './template-import-review.mjs';
import {createTemplateAdaptation} from './template-import-adaptation.mjs';
import {changeTemplateRelease} from './template-import-release.mjs';
async function approvedRecipeFixture(t){
 const f=fixture(t);f.grant.scopes=['webfactory.read','webfactory.execute'];await f.prepare();
 globalThis.Netlify.context={deploy:{context:'deploy-preview'}};
 const source=Buffer.from('UEsDBBQAAAAIADurmF3lJciIJwAAADAAAAAKAAAAaW5kZXguaHRtbLNRTMlPLqksSFXIKMnNsbOBkEn5KZV2bpkVJaVFqTb6YJ6NPlgKAFBLAQIUAxQAAAAIADurmF3lJciIJwAAADAAAAAKAAAAAAAAAAAAAACAAQAAAABpbmRleC5odG1sUEsFBgAAAAABAAEAOAAAAE8AAAAAAA==','base64');
 const report=inspectTemplateArchive(source),id=report.sha256,store=templateImportStore(),actor={id:'fixture-admin'};
 f.rows.set(store.name+'/archives/'+id+'.zip',{data:Uint8Array.from(source).buffer,metadata:{...report,status:'quarantined'},etag:'fixture-source'});
 await saveTemplateReview(store,id,{revision:0,name:'Fixture',category:'Barber',style:'Luxury',sections:['gallery'],decision:'ready_for_conversion',rights:'owned',rightsReference:'Fixture ownership',note:'Fixture review',reviewCompleted:true},actor);
 const adaptation=await createTemplateAdaptation(store,id,{reviewRevision:1,baseTemplateSlug:'northline-barber',selections:[{slot:'gallery',resourceId:'gallery-luxury-image-motion-v1',sourceTemplateSlug:'isla-living'}]},actor);
 const version=adaptation.adaptation.id;
 const release=(action,revision,selected=version)=>changeTemplateRelease(store,id,{action,version:selected,revision,reviewRevision:1,confirmed:true},actor);
 await release('approve',0);await release('activate',1);
 return {...f,release,sourceId:id,templateStore:store,templateActor:actor,recipeRef:'native:'+id+':'+version,request:new Request('https://webfactorypr.com/mcp')};
}
test('approved native recipe requires exact chat confirmation and produces a verified design-only receipt',async t=>{
 const f=await approvedRecipeFixture(t),input={revision:1,recipeRef:f.recipeRef,design:{}};
 const rpc=async(name,args)=>{
  const response=await serveMcp(new Request('https://webfactorypr.com/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),f.grant,f.user,{});
  const {result,error}=await response.json();assert.equal(error,undefined);
  return {error:result.isError,body:JSON.parse(result.content[0].text)};
 };
 const before=await getClientSite(f.site.siteId);
 const preview=await rpc('wf_preview_redesign',{recipeRef:f.recipeRef});assert.ok(!preview.error);assert.equal(preview.body.previewOnly,true);assert.equal(preview.body.sections[0].motionPreset,'gallery-image-reveal-v1');
 const args={requestId:crypto.randomUUID(),input};
 const pending=(await rpc('wf_redesign',args)).body;
 assert.equal(pending.status,'confirmation_required');assert.equal(pending.requiredConfirmation,'CONFIRM SENSITIVE ACTION');
 assert.equal(pending.recipeRef,f.recipeRef);assert.deepEqual(pending.recipeChanges,preview.body.changes);
 assert.deepEqual(await getClientSite(f.site.siteId),before);
 await assert.rejects(executeProposal(pending.confirmationId,f.user,f.request,{},pending.requiredConfirmation),{status:403});
 await assert.rejects(executeConfirmedProposal(pending.confirmationId,f.user,f.grant),{status:409});
 assert.equal((await rpc('wf_confirm_action',{confirmationId:pending.confirmationId,confirmationText:'CONFIRM'})).error,true);
 const confirmed=(await rpc('wf_confirm_action',{confirmationId:pending.confirmationId,confirmationText:pending.requiredConfirmation})).body;
 assert.equal(confirmed.verified,true);assert.equal(confirmed.status,'executed');
 const after=await getClientSite(f.site.siteId);assert.equal(after.revision,2);assert.equal(after.design.templateSlug,'northline-barber');assert.equal(after.design.composition.selections[0].resourceId,'gallery-luxury-image-motion-v1');
 for(const k of ['business','catalog','employees','servicePlan','features','googleCalendar','businessEmail','members'])assert.deepEqual(after[k],before[k]);
 const receipt=await clientOAuthStore().get('chatgpt/audit/'+confirmed.auditId+'.json');assert.deepEqual(Object.keys(receipt.after),['design']);assert.equal(receipt.verified,true);
 assert.equal((await rpc('wf_redesign',args)).body.verified,true);assert.equal((await getClientSite(f.site.siteId)).revision,2);
});
test('withdrawn approved recipe cannot be confirmed or applied after confirmation',async t=>{
 const f=await approvedRecipeFixture(t),input={revision:1,recipeRef:f.recipeRef,design:{}};
 const prepare=()=>prepareProposal(f.grant,f.user,{operation:'redesign',input,requestId:crypto.randomUUID()},'https://webfactorypr.com');
 const pending=await prepare(),confirmed=await prepare();await confirmExecutableProposal(confirmed.id,f.user,confirmed.requiredConfirmation);
 await f.release('deactivate',2);
 await assert.rejects(confirmExecutableProposal(pending.id,f.user,pending.requiredConfirmation),{status:409});
 await assert.rejects(executeConfirmedProposal(confirmed.id,f.user,f.grant),{status:409});
 assert.equal((await getClientSite(f.site.siteId)).revision,1);
});
test('approved recipe withdrawn after the execution claim fails closed with an audit receipt',async t=>{
 const f=await approvedRecipeFixture(t),input={revision:1,recipeRef:f.recipeRef,design:{}};
 const p=await prepareProposal(f.grant,f.user,{operation:'redesign',input,requestId:crypto.randomUUID()},'https://webfactorypr.com');
 await confirmExecutableProposal(p.id,f.user,p.requiredConfirmation);
 const proto=Object.getPrototypeOf(clientOAuthStore()),original=proto.setJSON;let withdrawn=false;
 t.mock.method(proto,'setJSON',async function(k,data,opts){
  const result=await original.call(this,k,data,opts);
  if(!withdrawn&&k.startsWith('chatgpt/audit/')&&data.result==='started'){withdrawn=true;await f.release('deactivate',2);}
  return result;
 });
 const result=await executeConfirmedProposal(p.id,f.user,f.grant);
 assert.equal(withdrawn,true);assert.equal(result.status,'failed');assert.equal(result.verified,false);assert.ok(result.auditId);
 assert.equal((await getClientSite(f.site.siteId)).revision,1);
 await assert.rejects(executeConfirmedProposal(p.id,f.user,f.grant),{status:409});
});


async function historyRpc(f,name,args){
 const response=await serveMcp(new Request('https://webfactorypr.com/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),f.grant,f.user,{});
 const {result,error}=await response.json();assert.equal(error,undefined);
 return {error:result.isError,body:JSON.parse(result.content[0].text)};
}
async function confirmedRecipe(f,recipeRef,revision){
 const p=await requestDirectAction(f.grant,f.user,{operation:'redesign',input:{revision,recipeRef,design:{}},requestId:crypto.randomUUID()},'https://webfactorypr.com',f.request);
 const done=await confirmDirectAction(f.grant,f.user,{confirmationId:p.confirmationId,confirmationText:p.requiredConfirmation},f.request);
 assert.equal(done.verified,true);return {id:p.confirmationId,done};
}
test('MCP history restores composition-only changes and the exact earlier palette overrides without touching commerce',async t=>{
 const f=await approvedRecipeFixture(t);
 const initial={...f.site,design:{...f.site.design,templateSlug:'balance-wellness',templateOverrides:['primary'],style:'Modern'}};
 await clientSiteStore().setJSON('sites/'+f.site.siteId+'.json',initial);
 const one=await confirmedRecipe(f,f.recipeRef,1);
 const first=await getClientSite(f.site.siteId);assert.equal(first.design.composition.selections.length,1);
 const secondRecipe=await createTemplateAdaptation(f.templateStore,f.sourceId,{reviewRevision:1,baseTemplateSlug:'northline-barber',selections:[]},f.templateActor);
 const version=secondRecipe.adaptation.id;
 await f.release('approve',2,version);await f.release('activate',3,version);
 const two=await confirmedRecipe(f,'native:'+f.sourceId+':'+version,2);
 const second=await getClientSite(f.site.siteId);assert.equal(second.design.composition,undefined);
 assert.equal(second.design.templateSlug,first.design.templateSlug);assert.equal(second.design.style,first.design.style);
 const history=(await historyRpc(f,'wf_design_history',{})).body;
 assert.equal(history.revision,3);assert.equal(history.rows.length,2);
 const row=history.rows.find(item=>item.actionId===two.id);
 assert.deepEqual(row.before.composition,first.design.composition);assert.equal(row.after.composition,null);
 assert.deepEqual(row.before.templateOverrides,['style']);assert.deepEqual(row.after.templateOverrides,['style']);
 const input={revision:history.revision,actionId:row.actionId,design:row.before};
 // Direct generic design writes must never bypass the approved-recipe or
 // verified history flow, even when a native variant ID is well formed.
 for(const field of ['composition','publishedComposition'])await assert.rejects(requestDirectAction(f.grant,f.user,{operation:'update_design',input:{value:{[field]:row.before.composition}},requestId:crypto.randomUUID()},'https://webfactorypr.com',f.request),{status:400});
 const {composition,...omitted}=row.before;
 for(const design of [omitted,{...row.before,composition:null},{...row.before,templateOverrides:['primary']}])await assert.rejects(prepareProposal(f.grant,f.user,{operation:'restore_design',input:{...input,design},requestId:crypto.randomUUID()},'https://webfactorypr.com'),{status:409});
 const args={input,requestId:crypto.randomUUID()};
 const pending=(await historyRpc(f,'wf_restore_design',args)).body;
 assert.equal(pending.status,'confirmation_required');assert.equal(pending.requiredConfirmation,'CONFIRM SENSITIVE ACTION');assert.equal(pending.historyActionId,two.id);
 assert.deepEqual(pending.restoreChanges,[{section:'design',field:'composition',before:null,after:first.design.composition}]);
 await assert.rejects(executeProposal(pending.confirmationId,f.user,f.request,{},pending.requiredConfirmation),{status:403});
 assert.equal((await historyRpc(f,'wf_confirm_action',{confirmationId:pending.confirmationId,confirmationText:'CONFIRM'})).error,true);
 assert.deepEqual(await getClientSite(f.site.siteId),second);
 const confirmation=(await historyRpc(f,'wf_confirm_action',{confirmationId:pending.confirmationId,confirmationText:pending.requiredConfirmation})).body;
 assert.equal(confirmation.verified,true);assert.equal(confirmation.status,'executed');
 const restored=await getClientSite(f.site.siteId);
 assert.deepEqual(restored.design.composition,first.design.composition);assert.deepEqual(restored.design.templateOverrides,first.design.templateOverrides);
 assert.equal(restored.revision,4);
 assert.equal((await historyRpc(f,'wf_restore_design',args)).body.verified,true);assert.equal((await getClientSite(f.site.siteId)).revision,4);
 const old=history.rows.find(item=>item.actionId===one.id);
 assert.equal(old.before.composition,null);assert.deepEqual(old.before.templateOverrides,['primary']);
 const undo=await requestDirectAction(f.grant,f.user,{operation:'restore_design',input:{revision:4,actionId:one.id,design:old.before},requestId:crypto.randomUUID()},'https://webfactorypr.com',f.request);
 assert.equal((await confirmDirectAction(f.grant,f.user,{confirmationId:undo.confirmationId,confirmationText:undo.requiredConfirmation},f.request)).verified,true);
 const final=await getClientSite(f.site.siteId);assert.equal(final.revision,5);assert.equal(final.design.templateSlug,'balance-wellness');
 assert.equal(final.design.composition,undefined);assert.deepEqual(final.design.templateOverrides,['primary']);
 for(const k of ['business','catalog','employees','servicePlan','features','googleCalendar','businessEmail','members'])assert.deepEqual(final[k],initial[k]);
 assert.deepEqual(final.themeHistory[0].theme.composition,first.design.composition);
 assert.deepEqual(final.themeHistory[0].theme.templateOverrides,['style']);
});
test('restoration requires the same verified connection and active owner plan; history is rechecked on confirmation',async t=>{
 const f=await approvedRecipeFixture(t),one=await confirmedRecipe(f,f.recipeRef,1);
 const row=(await historyRpc(f,'wf_design_history',{})).body.rows[0];
 const input={revision:2,actionId:one.id,design:row.before},prepare=(grant=f.grant,data=input)=>prepareProposal(grant,f.user,{operation:'restore_design',input:data,requestId:crypto.randomUUID()},'https://webfactorypr.com');
 await assert.rejects(prepare(f.grant,{...input,revision:1}),{status:409});
 await assert.rejects(prepare({...f.grant,scopes:['webfactory.read','webfactory.propose']}),{status:403});
 await assert.rejects(prepare({...f.grant,id:crypto.randomUUID()}),{status:409});
 const storedSite=await getClientSite(f.site.siteId);
 await clientSiteStore().setJSON('sites/'+f.site.siteId+'.json',{...storedSite,servicePlan:{subscriptionStatus:'expired'}});
 await assert.rejects(prepare(),{status:403});
 await clientSiteStore().setJSON('sites/'+f.site.siteId+'.json',storedSite);
 const pending=await prepare();
 const db=clientOAuthStore(),k=proposalKey(one.id),record=await db.get(k,{type:'json'});
 await db.setJSON(k,{...record,result:{...record.result,verified:false}});
 assert.equal((await historyRpc(f,'wf_design_history',{})).body.rows.length,0);
 await assert.rejects(confirmExecutableProposal(pending.id,f.user,pending.requiredConfirmation),{status:409});
 assert.equal((await getClientSite(f.site.siteId)).revision,2);
});
test('legacy four-field history restoration works only when neither snapshot has variants or overrides',async t=>{
 const f=fixture(t);f.grant.scopes.push('webfactory.execute');await f.prepare();
 const p=await requestDirectAction(f.grant,f.user,{operation:'update_design',input:{value:{primary:'#123456'}},requestId:crypto.randomUUID()},'https://webfactorypr.com',new Request('https://webfactorypr.com/mcp'));
 assert.equal(p.verified,true);
 const history=(await historyRpc(f,'wf_design_history',{})).body,row=history.rows[0];
 const {composition,templateOverrides,...legacy}=row.before;
 const proposed=await prepareProposal(f.grant,f.user,{operation:'restore_design',input:{revision:2,actionId:row.actionId,design:legacy},requestId:crypto.randomUUID()},'https://webfactorypr.com');
 await confirmExecutableProposal(proposed.id,f.user,proposed.requiredConfirmation);
 assert.equal((await executeConfirmedProposal(proposed.id,f.user,f.grant)).verified,true);
 assert.equal((await getClientSite(f.site.siteId)).design.primary,f.site.design.primary);
});


test('MCP history disappearing after the execution claim leaves a failed audit receipt and does not write',async t=>{
 const f=await approvedRecipeFixture(t),one=await confirmedRecipe(f,f.recipeRef,1);
 const row=(await historyRpc(f,'wf_design_history',{})).body.rows[0];
 const proposed=await prepareProposal(f.grant,f.user,{operation:'restore_design',input:{revision:2,actionId:one.id,design:row.before},requestId:crypto.randomUUID()},'https://webfactorypr.com');
 await confirmExecutableProposal(proposed.id,f.user,proposed.requiredConfirmation);
 const db=clientOAuthStore(),key=proposalKey(one.id),record=await db.get(key,{type:'json'});
 const proto=Object.getPrototypeOf(db),original=proto.setJSON;let invalidated=false;
 t.mock.method(proto,'setJSON',async function(k,data,opts){
  const r=await original.call(this,k,data,opts);
  if(!invalidated&&k.startsWith('chatgpt/audit/')&&data.result==='started'){invalidated=true;await db.setJSON(key,{...record,result:{...record.result,verified:false}});}
  return r;
 });
 const result=await executeConfirmedProposal(proposed.id,f.user,f.grant);
 assert.equal(invalidated,true);assert.equal(result.status,'failed');assert.equal(result.verified,false);
 assert.equal((await getClientSite(f.site.siteId)).revision,2);
 assert.equal((await getClientSite(f.site.siteId)).design.composition.selections[0].resourceId,'gallery-luxury-image-motion-v1');
 await assert.rejects(executeConfirmedProposal(proposed.id,f.user,f.grant),{status:409});
});
