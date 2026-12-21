import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareBusinessOwnerAccount} from './business-owner-onboarding.mjs';
import {claimVerifiedOwnerSites,pendingOwner} from './business-owner-binding.mjs';
import {withHttpOnlyIdentityCookies} from './http-only-auth.mjs';

const email='owner@example.invalid',id='fixture-identity',siteId='site-00000000-0000-4000-8000-000000000001',draftId='draft-fixture-000000001';
const payload={email,name:'Sample Owner',password:'fixture-password-not-real',siteId,draftId,language:'es'};
const confirmed={id,email,confirmedAt:'2026-12-21'};
function fixture(mode='trial'){
 let site={siteId,sourceDraftId:draftId,revision:1,servicePlan:{billingModel:mode==='trial'?'subscription':'complimentary'},members:[{role:'owner',email,pendingOwnerRegistration:true},{role:'employee',email:'employee@example.invalid',userId:'employee-fixture'}]};
 const calls=[],security=new Set(),registration=new Set();
 const deps={
  loadSite:async requested=>requested===siteId?structuredClone(site):null,
  settings:async()=>({autoconfirm:false,disableSignup:false}),
  signup:async(address,_password,data)=>{calls.push('signup');assert.equal(address,email);assert.deepEqual(data,{full_name:'Sample Owner'});return {id,email};},
  prepareSecurity:async user=>{calls.push('security');security.add(user.id);},
  remember:async user=>{calls.push('remember');const created=!registration.has(user.id);registration.add(user.id);return created;},
  welcome:async message=>{calls.push('welcome');assert.equal(message.to,email);assert.equal(message.language,'es');assert(!JSON.stringify(message).includes(payload.password));},
  listSites:async address=>address.toLowerCase()===email?[structuredClone(site)]:[],
  patchSite:async (requested,patch,{expectedRevision})=>{assert.equal(requested,siteId);assert.equal(expectedRevision,site.revision);assert(security.has(id));calls.push('bind');site={...site,...patch,revision:site.revision+1};},
 };
 return {deps,calls,security,registration,site:()=>site,replace:patch=>{site={...site,...patch}}};
}
for(const mode of ['trial','complimentary'])test(mode+' registration never establishes ownership before verified email; enrollment is prepared before binding',async()=>{
 const f=fixture(mode);
 assert.equal(await prepareBusinessOwnerAccount(payload,f.deps),true);
 assert.deepEqual(f.calls,['signup','security','remember','welcome']);
 assert(pendingOwner(f.site(),email));assert.equal(f.site().members[0].userId,undefined);
 assert.equal(await claimVerifiedOwnerSites({id,email},f.deps),false);
 assert.equal(await claimVerifiedOwnerSites(confirmed,f.deps),true);
 assert.deepEqual(f.calls,['signup','security','remember','welcome','security','bind']);
 assert.equal(f.site().members[0].userId,id);assert.equal(f.site().members[0].pendingOwnerRegistration,false);
 assert.equal(f.site().members[1].userId,'employee-fixture');
 assert.equal(await claimVerifiedOwnerSites(confirmed,f.deps),true);
 assert.equal(f.calls.filter(x=>x==='bind').length,1);
});
test('wrong draft, email or deleted site cannot create a user or send email',async()=>{
 for(const p of [{...payload,draftId:'wrong-draft'},{...payload,email:'other@example.invalid'},{...payload,siteId:'wrong'}]){
  const f=fixture();assert.equal(await prepareBusinessOwnerAccount(p,f.deps),false);assert.deepEqual(f.calls,[]);
 }
 const f=fixture();f.replace({deletedAt:'date'});assert.equal(await prepareBusinessOwnerAccount(payload,f.deps),false);assert.deepEqual(f.calls,[]);
});
test('registration rejects unverified settings, mismatched identity and auto-confirmed results',async()=>{
 for(const settings of [{autoconfirm:true},{disableSignup:true,autoconfirm:false},{}]){
  const f=fixture();f.deps.settings=async()=>settings;
  await assert.rejects(prepareBusinessOwnerAccount(payload,f.deps),{status:503});assert.deepEqual(f.calls,[]);
 }
 for(const result of [{id,email:'different@example.invalid'},confirmed,{id,email,confirmed_at:'date'},null]){
  const f=fixture();f.deps.signup=async()=>result;
  await assert.rejects(prepareBusinessOwnerAccount(payload,f.deps),{status:503});assert.deepEqual(f.calls,[]);
 }
});
test('existing account is not modified or sent a second welcome',async()=>{
 const f=fixture();f.deps.signup=async()=>{throw Object.assign(Error('Already exists'),{status:422});};
 assert.equal(await prepareBusinessOwnerAccount(payload,f.deps),false);assert.deepEqual(f.calls,[]);
});
test('registration replay cannot resend welcome after persistence',async()=>{
 const f=fixture();
 await prepareBusinessOwnerAccount(payload,f.deps);await prepareBusinessOwnerAccount(payload,f.deps);
 assert.equal(f.calls.filter(x=>x==='welcome').length,1);
});
test('security store failure during signup never binds the owner; confirmed sign-in repairs state',async()=>{
 const f=fixture();const prepare=f.deps.prepareSecurity;
 f.deps.prepareSecurity=async()=>{throw Error('Unavailable');};
 await assert.rejects(prepareBusinessOwnerAccount(payload,f.deps),/Unavailable/);
 assert(pendingOwner(f.site(),email));assert.equal(f.registration.size,0);
 await assert.rejects(claimVerifiedOwnerSites(confirmed,f.deps),/Unavailable/);
 assert(pendingOwner(f.site(),email));assert(!f.calls.includes('bind'));
 f.deps.prepareSecurity=prepare;
 assert.equal(await claimVerifiedOwnerSites(confirmed,f.deps),true);assert(f.security.has(id));assert.equal(f.site().members[0].userId,id);
});
test('concurrent updates retry a stale revision without overwriting another owner',async()=>{
 const f=fixture();const patch=f.deps.patchSite;let retries=0;
 f.deps.patchSite=async(...args)=>{if(!retries++){f.replace({revision:2});throw Object.assign(Error('Stale'),{status:409});}return patch(...args);};
 assert.equal(await claimVerifiedOwnerSites(confirmed,f.deps),true);assert.equal(f.site().revision,3);
 const other=fixture();other.deps.patchSite=async()=>{other.replace({revision:2,members:[{role:'owner',email,userId:'different-id',pendingOwnerRegistration:false}]});throw Object.assign(Error('Stale'),{status:409});};
 assert.equal(await claimVerifiedOwnerSites(confirmed,other.deps),false);assert.equal(other.site().members[0].userId,'different-id');
});
test('signup cookie buffering discards authentication cookies until verification',async t=>{
 const old=globalThis.Netlify;t.after(()=>{globalThis.Netlify=old;});
 const written=[],context={cookies:{set:cookie=>written.push(cookie)}};
 globalThis.Netlify={context};
 await withHttpOnlyIdentityCookies(context,async()=>{context.cookies.set({name:'nf_jwt',value:'fixture-only'});context.cookies.set({name:'nf_refresh',value:'fixture-only'});context.cookies.set({name:'__Host-wf-session',value:'fixture-only'});},{issueCookies:false});
 assert.deepEqual(written,[]);
 await assert.rejects(withHttpOnlyIdentityCookies(context,async()=>{context.cookies.set({name:'nf_jwt',value:'fixture-only'});throw Error('Verification failed');}));
 assert.deepEqual(written,[]);
 await withHttpOnlyIdentityCookies(context,async()=>{context.cookies.set({name:'nf_jwt',value:'fixture-only'});});
 assert.equal(written.length,1);assert.equal(written[0].httpOnly,true);assert.equal(written[0].secure,true);assert.equal(written[0].sameSite,'Lax');
});
