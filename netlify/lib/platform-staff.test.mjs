import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {requirePlatformStaff,isPlatformAdmin} from './client-auth.mjs';
import {assertStaffFactor,listStaff,platformHistory,recordPlatformAction,requireSecondFactorOf,staffKey,staffMember} from './platform-staff.mjs';
import {createPlatformTeamHandler} from '../functions/platform-team.mjs';
import {staffOverview} from '../functions/webfactory-admin-overview.mjs';
import {createAdsHandler} from '../functions/marketplace-ads.mjs';
import {createAdminResetHandler} from '../functions/admin-reset-authenticator.mjs';
import {platformAreas} from '../../shared/platform-areas.mjs';
import {renderTeamInvitationEmail} from './platform-email-template.mjs';

function memory(){
 const rows=new Map();let version=0;
 const api={rows,
  get:async key=>rows.has(key)?structuredClone(rows.get(key).data):null,
  getWithMetadata:async key=>rows.has(key)?{data:structuredClone(rows.get(key).data),etag:rows.get(key).etag}:null,
  setJSON:async(key,data,{onlyIfNew,onlyIfMatch}={})=>{
   if(onlyIfNew&&rows.has(key)||onlyIfMatch&&rows.get(key)?.etag!==onlyIfMatch)return {modified:false};
   rows.set(key,{data:structuredClone(data),etag:String(++version)});return {modified:true};
  },
  delete:async key=>{rows.delete(key)},
  list:async({prefix=''}={})=>({blobs:[...rows.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))})};
 return api;
}
const owner={id:'owner',email:'owner@example.invalid',app_metadata:{roles:['admin']}},site='https://qa.example.invalid';
const ask=(handler,body,origin=site)=>handler(new Request(site+'/.netlify/functions/platform-team',body?{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)}:{headers:{Origin:origin}})).then(async response=>({status:response.status,...await response.json()}));
function team(extra={}){
 const store=memory(),mail=[],passwords=[],secured=[],people=new Map([['known@example.invalid',{id:'known',email:'known@example.invalid',confirmedAt:'2026-01-01'}]]);
 const deps={authorize:async()=>owner,getStore:()=>store,findUser:async email=>people.get(email)||null,createUser:async input=>({id:'new-'+input.email,email:input.email}),startPassword:async email=>{passwords.push(email)},configured:()=>true,send:async message=>{mail.push(message)},secure:async person=>{secured.push(person.id)},clock:()=>Date.parse('2026-12-30T12:00:00Z'),...extra};
 return {store,mail,passwords,secured,people,handler:createPlatformTeamHandler(deps)};
}

test('only the three areas exist, in a fixed order',()=>{
 assert.deepEqual(platformAreas(['finance','support','finance']),['support','finance']);
 for(const value of [[],null,'support',['owner'],['support','admin'],{}])assert.equal(platformAreas(value),null);
});
test('a teammate passes only for an area they were given, and is never a platform owner',async()=>{
 const store=memory(),user={id:'u1',email:'a@example.invalid'};let checked=0;
 await store.setJSON(staffKey('u1'),{userId:'u1',email:user.email,areas:['support'],revision:1});
 const deps={identify:async()=>user,member:who=>staffMember(who,store),factor:async()=>{checked++}};
 const passed=await requirePlatformStaff('support',deps);
 assert.deepEqual(passed.staffAreas,['support']);assert.equal(isPlatformAdmin(passed),false);assert.equal(checked,1);
 assert.deepEqual((await requirePlatformStaff(undefined,deps)).staffAreas,['support']);
 for(const area of ['finance','moderation'])await assert.rejects(requirePlatformStaff(area,deps),{status:403});
 // Removed: the very next request is refused.
 await store.delete(staffKey('u1'));await assert.rejects(requirePlatformStaff('support',deps),{status:403});
 await assert.rejects(requirePlatformStaff(undefined,deps),{status:403});
});
test('the owner passes without being on the list, and a missing second factor stops a teammate',async()=>{
 const passed=await requirePlatformStaff('finance',{identify:async()=>owner,member:async()=>assert.fail('not needed'),factor:async()=>assert.fail('not needed')});
 assert.equal(passed,owner);assert.equal(passed.staffAreas,undefined);
 await assert.rejects(requirePlatformStaff('support',{identify:async()=>({id:'u'}),member:async()=>({areas:['support']}),factor:async()=>{throw Object.assign(Error('mfa'),{status:401})}}),{status:401});
});
test('the same email on another account, or a damaged record, gives no access',async()=>{
 const store=memory();await store.setJSON(staffKey('u1'),{userId:'u1',email:'a@example.invalid',areas:['support']});
 assert.equal(await staffMember({id:'u2',email:'a@example.invalid'},store),null);assert.equal(await staffMember({email:'a@example.invalid'},store),null);
 await store.setJSON(staffKey('u3'),{userId:'u3',areas:['owner']});assert.equal(await staffMember({id:'u3'},store),null);
 assert.equal((await listStaff(store)).length,1);
});
test('someone without a second factor must set one up',async()=>{
 const store=memory(),user={id:'u1',email:'a@example.invalid'};
 await assert.rejects(assertStaffFactor(user,{},store),{status:401});
 await requireSecondFactorOf(user,store);
 const [profile]=[...store.rows].filter(([key])=>key.endsWith('profile.json')).map(([,row])=>row.data);
 assert.equal(profile.forceMfa,true);assert(![...store.rows.keys()].some(key=>key.endsWith('lock')));
});
test('the owner adds a person once, with their permissions, and each step is recorded',async()=>{
 const {handler,mail,passwords,secured,store}=team();
 const added=await ask(handler,{action:'add',email:' New@Example.invalid ',areas:['finance','support'],lang:'es'});
 assert.equal(added.status,200);assert.equal(added.invited,true);assert.deepEqual(added.people[0].areas,['support','finance']);assert.equal(added.people[0].email,'new@example.invalid');
 assert.deepEqual(passwords,['new@example.invalid']);assert.deepEqual(secured,['new-new@example.invalid']);assert.match(mail[0].text,/Soporte, Finanzas/);
 assert(!JSON.stringify(added.people).includes('userId'));
 assert.equal((await ask(handler,{action:'add',email:'new@example.invalid',areas:['support']})).status,409);
 const known=await ask(handler,{action:'add',email:'known@example.invalid',areas:['moderation']});
 assert.equal(known.people.length,2);assert.equal(passwords.length,1,'An existing account keeps its password');
 const person=known.people.find(row=>row.email.startsWith('new'));
 assert.equal((await ask(handler,{action:'update',id:person.id,revision:9,areas:['support']})).status,409);
 const updated=await ask(handler,{action:'update',id:person.id,revision:1,areas:['support']});
 assert.deepEqual(updated.people.find(row=>row.id===person.id).areas,['support']);
 assert.equal((await ask(handler,{action:'update',id:person.id,revision:2,areas:[]})).status,400);
 await ask(handler,{action:'resend',id:person.id});assert.equal(passwords.length,2);
 const removed=await ask(handler,{action:'remove',id:person.id});
 assert.deepEqual(removed.people.map(row=>row.email),['known@example.invalid']);assert.equal(await staffMember({id:'new-new@example.invalid'},store),null);
 assert.deepEqual(removed.history.map(row=>row.action).sort(),['team.add','team.add','team.remove','team.update']);
 assert.equal((await ask(handler,{action:'remove',id:person.id})).status,404);
});
test('the owner, unconfirmed accounts, other sites and bad requests are refused',async()=>{
 const {handler,people,store}=team();people.set('pending@example.invalid',{id:'p',email:'pending@example.invalid'});people.set('boss@example.invalid',{id:'b',email:'boss@example.invalid',confirmedAt:'x',app_metadata:{roles:['webfactory_owner']}});
 for(const email of ['owner@example.invalid','boss@example.invalid','pending@example.invalid'])assert.equal((await ask(handler,{action:'add',email,areas:['support']})).status,409,email);
 for(const body of [{action:'add',email:'x',areas:['support']},{action:'add',email:'a@example.invalid',areas:['owner']},{action:'remove',id:'../x'},{action:'other',id:'a'.repeat(64)}])assert.equal((await ask(handler,body)).status,400);
 assert.equal((await ask(handler,{action:'add',email:'a@example.invalid',areas:['support']},'https://evil.example')).status,403);
 assert.equal(store.rows.size,0);
 const stranger=team({authorize:async()=>{throw Object.assign(Error('no'),{status:403})}});assert.equal((await ask(stranger.handler)).status,403);
});
test('a failed email keeps the access and says so; without email nobody is added',async()=>{
 const broken=team({send:async()=>{throw Error('down')}}),result=await ask(broken.handler,{action:'add',email:'known@example.invalid',areas:['support']});
 assert.equal(result.status,200);assert.equal(result.invited,false);assert.equal(result.people.length,1);
 const off=team({configured:()=>false});assert.equal((await ask(off.handler,{action:'add',email:'known@example.invalid',areas:['support']})).status,503);assert.equal(off.store.rows.size,0);
});
test('history shows the latest first, covers last month, and never breaks the action',async()=>{
 const store=memory(),at=Date.parse('2027-01-02T00:00:00Z');
 for(const [days,target] of [[0,'today'],[3,'december'],[60,'old']])await recordPlatformAction(owner,'business.invite',target,{store:()=>store,clock:()=>at-days*864e5});
 await recordPlatformAction(owner,'made.up','x',{store:()=>store});await recordPlatformAction(owner,'business.invite','x',{store:()=>{throw Error('down')}});
 assert.deepEqual((await platformHistory(store,at)).map(row=>row.target),['today','december']);
});
test('the overview of a teammate carries only what their areas need',async()=>{
 const store=memory();await store.setJSON('sites/a',{siteId:'a',slug:'a',status:'active',business:{name:'A'},members:[{role:'owner',email:'client@example.invalid'}],servicePlan:{}});
 const view=areas=>staffOverview({id:'u',email:'u@example.invalid',staffAreas:areas},()=>store);
 const support=await view(['support']),finance=await view(['finance']),moderation=await view(['moderation']);
 assert.equal(support.clients[0].ownerEmail,'client@example.invalid');assert.equal(finance.clients[0].ownerEmail,'');assert.deepEqual(moderation.clients,[]);assert.deepEqual(moderation.summary,{});
 for(const data of [support,finance,moderation]){assert.equal(data.access.owner,false);assert.deepEqual(Object.keys(data).sort(),['access','administrator','clients','generatedAt','ok','summary'])}
});
test('moderation may pause an ad but not change prices, payments or cancellations',async()=>{
 const store=memory(),handler=createAdsHandler({admin:async()=>({id:'m',staffAreas:['moderation']}),store:()=>store,profiles:()=>store});
 for(const action of ['set_offer','verify','cancel_unpaid','checkout','apply'])assert.equal((await ask(handler,{scope:'admin',action,id:'x'})).status,403,action);
 assert.notEqual((await ask(handler,{scope:'admin',action:'pause',id:'x'})).status,403);
});
test('support cannot reset the second factor of a teammate',async()=>{
 const target={id:'mate',email:'mate@example.invalid'},body={siteId:'business',email:target.email,requestId:'00000000-0000-4000-8000-000000000001',confirmation:'RESET AUTHENTICATOR',requestedByClient:true,identityVerified:true,verificationMethod:'registered-contact-and-business-verification',reason:'Lost customer phone',requestReference:'SUPPORT-2026-1002'};
 const run=isStaff=>{const asked=[];return ask(createAdminResetHandler({authorize:async()=>({id:'s',email:'s@example.invalid',staffAreas:['support']}),isStaff:async user=>{asked.push(user.id);return isStaff},recent:async()=>{},securityStore:memory,getSite:async()=>({siteId:'business',members:[{email:target.email}]}),listUsers:async()=>[target],configured:()=>true}),body).then(result=>({...result,asked}))};
 const mate=await run(true);assert.equal(mate.status,404);assert.deepEqual(mate.asked,['mate']);
 assert.notEqual((await run(false)).status,404);
});
/** Any new endpoint opened to the team has to be added here on purpose. */
test('only these endpoints are open to the team',async()=>{
 const folder=new URL('../functions/',import.meta.url),open={};
 for(const name of (await readdir(folder)).filter(name=>name.endsWith('.mjs')&&!name.includes('.test.'))){
  const source=await readFile(new URL(name,folder),'utf8'),areas=[...source.matchAll(/requirePlatformStaff\(\s*(?:['"](\w+)['"])?\s*\)/g)].map(match=>match[1]||'any');
  if(source.includes('requirePlatformStaff'))open[name.slice(0,-4)]=areas.length?[...new Set(areas)].join():'any';
 }
 assert.deepEqual(open,{'admin-reset-authenticator':'support','admin-security-audit':'support','business-qr':'support','content-claims':'moderation','create-trial-invite':'support','dashboard-appearance':'any','marketplace-ad-media':'moderation','marketplace-ads':'moderation','marketplace-reviews':'moderation','portal-profile':'any','webfactory-admin-overview':'any','webfactory-admin-revenue':'finance'});
});
test('the invitation reads well in both languages and links to the portal',()=>{
 const es=renderTeamInvitationEmail({url:site+'/webfactory-admin/',areas:['moderation'],created:true}),en=renderTeamInvitationEmail({url:site+'/webfactory-admin/',areas:['finance'],created:false,language:'en'});
 assert.match(es.text,/Moderación[\s\S]*contraseña[\s\S]*webfactory-admin/);assert.match(en.text,/Finance[\s\S]*password you already use/);assert(es.html.includes('/webfactory-admin/'));
});
