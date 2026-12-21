import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import * as webAuthn from '@simplewebauthn/server';
import { totpCode } from './mfa-totp.mjs';
import { isoCBOR } from '@simplewebauthn/server/helpers';
import { markNewBusinessMfaSetup, assertBusinessEnrollment, issuePrimarySession, renewPosSession, securityState, assertSecondFactor, createMfaService, hash, userPrefix, PRIMARY_COOKIE, revokePrimarySession } from './mfa-security.mjs';
const origin='https://portal.example.com',user={id:'private-user',email:'private@example.com'};
function memory(){const data=new Map();let revision=0;return {data,async get(key){return structuredClone(data.get(key)?.data??null)},async getWithMetadata(key){return structuredClone(data.get(key)??null)},async setJSON(key,value,options={}){const old=data.get(key);if(options.onlyIfNew&&old||options.onlyIfMatch&&old?.etag!==options.onlyIfMatch)return {modified:false};data.set(key,{data:structuredClone(value),etag:String(++revision)});return {modified:true}},async delete(key){data.delete(key)},async list({prefix}){return {blobs:[...data.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}};}
async function setup(){const store=memory(),jar=new Map(),context={cookies:{get:name=>jar.get(name),set:cookie=>{assert.equal(cookie.httpOnly,true);assert.equal(cookie.secure,true);jar.set(cookie.name,cookie.value)},delete:cookie=>jar.delete(cookie.name)}};let clock=Date.now();await issuePrimarySession(user,context,store,clock);const service=createMfaService(store,webAuthn,()=>clock,{totpKey:()=>Buffer.alloc(32,7).toString('base64')});return {store,context,service,clock:()=>clock,advance:value=>clock+=value};}
function credential(){const {publicKey,privateKey}=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});const jwk=publicKey.export({format:'jwk'});return {id:crypto.randomBytes(32).toString('base64url'),privateKey,key:Buffer.from(isoCBOR.encode(new Map([[1,2],[3,-7],[-1,1],[-2,Buffer.from(jwk.x,'base64url')],[-3,Buffer.from(jwk.y,'base64url')]])))};}
function response(options,c,register,changes={}){const clientData=Buffer.from(JSON.stringify({type:register?'webauthn.create':'webauthn.get',challenge:options.challenge,origin,...changes}));const counter=Buffer.alloc(4);counter.writeUInt32BE(register?0:1);const authData=Buffer.concat([crypto.createHash('sha256').update(new URL(origin).hostname).digest(),Buffer.from([register?0x45:0x05]),counter,...(register?[Buffer.alloc(16),Buffer.from([0,32]),Buffer.from(c.id,'base64url'),c.key]:[])]);return {id:c.id,rawId:c.id,type:'public-key',clientExtensionResults:{},response:register?{clientDataJSON:clientData.toString('base64url'),attestationObject:Buffer.from(isoCBOR.encode(new Map([['fmt','none'],['attStmt',new Map()],['authData',authData]]))).toString('base64url'),transports:['internal']}:{clientDataJSON:clientData.toString('base64url'),authenticatorData:authData.toString('base64url'),signature:crypto.sign('sha256',Buffer.concat([authData,crypto.createHash('sha256').update(clientData).digest()]),c.privateKey).toString('base64url')}};}
async function enroll(s){const c=credential(),challenge=await s.service.options(user,s.context,'register',origin);const result=await s.service.verify(user,s.context,{challengeId:challenge.challengeId,response:response(challenge.options,c,true)},'register',origin);return {c,challenge,result};}
test('real WebAuthn enrollment stores public material and hashes recovery codes; challenges cannot replay',async()=>{const s=await setup();await assert.rejects(assertSecondFactor(user,s.context,s.store,true));const {challenge,c,result}=await enroll(s);assert.equal(result.recoveryCodes.length,10);const profile=await s.store.get(`${userPrefix(user)}profile.json`);assert.equal(profile.credentials[0].publicKey,c.key.toString('base64url'));assert.ok(result.recoveryCodes.every(code=>profile.codes.includes(hash(code))&&!JSON.stringify(profile).includes(code)));assert.equal((await securityState(user,s.context,s.store,true,s.clock())).verified,true);await assert.rejects(s.service.verify(user,s.context,{challengeId:challenge.challengeId,response:response(challenge.options,c,true)},'register',origin));});
test('real signed authentication verifies and updates counter, rejecting altered signatures and origins',async()=>{const s=await setup();const {c}=await enroll(s);await issuePrimarySession(user,s.context,s.store,s.clock());await assert.rejects(assertSecondFactor(user,s.context,s.store,false));for(const mutation of ['signature','origin']){const challenge=await s.service.options(user,s.context,'authenticate',origin);const signed=response(challenge.options,c,false,mutation==='origin'?{origin:'https://attacker.example'}:{});if(mutation==='signature')signed.response.signature=crypto.randomBytes(70).toString('base64url');await assert.rejects(s.service.verify(user,s.context,{challengeId:challenge.challengeId,response:signed},'authenticate',origin));assert.equal((await securityState(user,s.context,s.store,true,s.clock())).verified,false);}const challenge=await s.service.options(user,s.context,'authenticate',origin);await s.service.verify(user,s.context,{challengeId:challenge.challengeId,response:response(challenge.options,c,false)},'authenticate',origin);assert.equal((await s.store.get(`${userPrefix(user)}profile.json`)).credentials[0].counter,1);await assertSecondFactor(user,s.context,s.store,true);});
test('recovery codes work once and logout revokes server proof',async()=>{const s=await setup();const {result}=await enroll(s);await issuePrimarySession(user,s.context,s.store,s.clock());await s.service.recover(user,s.context,result.recoveryCodes[0]);await assert.rejects(s.service.recover(user,s.context,result.recoveryCodes[0]));assert.equal((await securityState(user,s.context,s.store,true,s.clock())).recoveryCodesRemaining,9);const token=s.context.cookies.get(PRIMARY_COOKIE);await revokePrimarySession(user,s.context,s.store);s.context.cookies.set({name:PRIMARY_COOKIE,value:token,httpOnly:true,secure:true});await assert.rejects(assertSecondFactor(user,s.context,s.store,true));});
test('fresh password required for initial enrollment; expired and other-session challenges fail',async()=>{const s=await setup();const challenge=await s.service.options(user,s.context,'register',origin);await issuePrimarySession(user,s.context,s.store,s.clock());await assert.rejects(s.service.verify(user,s.context,{challengeId:challenge.challengeId,response:response(challenge.options,credential(),true)},'register',origin));s.advance(300001);await assert.rejects(s.service.options(user,s.context,'register',origin));});
test('last passkey cannot be removed; modifications require recent second-factor proof',async()=>{const s=await setup();const {c}=await enroll(s);await assert.rejects(s.service.remove(user,s.context,c.id),/replacement/);s.advance(300001);await assert.rejects(s.service.options(user,s.context,'register',origin),/Verify/);});
test('clients can disable self-enrolled MFA while platform administrators remain MFA-required',async()=>{
 const s=await setup();await enroll(s);
 const enrolled=await securityState(user,s.context,s.store,false,s.clock());assert.equal(enrolled.required,true);assert.equal(enrolled.policyRequired,false);
 await s.service.disableMfa(user,s.context,origin);
 const disabled=await securityState(user,s.context,s.store,false,s.clock());assert.equal(disabled.required,false);assert.equal(disabled.enrolled,false);assert.equal(disabled.policyRequired,false);
 const adminUser={id:'platform-admin',email:'admin@example.com',roles:['admin']};await issuePrimarySession(adminUser,s.context,s.store,s.clock());
 const adminState=await securityState(adminUser,s.context,s.store,false,s.clock());assert.equal(adminState.required,true);assert.equal(adminState.policyRequired,true);
 await assert.rejects(s.service.disableMfa(adminUser,s.context,origin),{status:403});
});
test('replacing codes invalidates previous codes and other verified sessions',async()=>{const s=await setup();const {result}=await enroll(s);const previous=s.context.cookies.get(PRIMARY_COOKIE);await issuePrimarySession(user,s.context,s.store,s.clock());await s.service.recover(user,s.context,result.recoveryCodes[0]);const rotated=await s.service.rotateCodes(user,s.context);assert.equal(rotated.recoveryCodes.length,10);await assert.rejects(s.service.recover(user,s.context,result.recoveryCodes[1]));s.context.cookies.set({name:PRIMARY_COOKIE,value:previous,httpOnly:true,secure:true});await assert.rejects(assertSecondFactor(user,s.context,s.store,true));});
test('user verification is mandatory even for a correctly signed assertion',async()=>{const s=await setup();const {c}=await enroll(s);await issuePrimarySession(user,s.context,s.store,s.clock());const challenge=await s.service.options(user,s.context,'authenticate',origin);const signed=response(challenge.options,c,false);const data=Buffer.from(signed.response.authenticatorData,'base64url');data[32]=1;signed.response.authenticatorData=data.toString('base64url');signed.response.signature=crypto.sign('sha256',Buffer.concat([data,crypto.createHash('sha256').update(Buffer.from(signed.response.clientDataJSON,'base64url')).digest()]),c.privateKey).toString('base64url');await assert.rejects(s.service.verify(user,s.context,{challengeId:challenge.challengeId,response:signed},'authenticate',origin));});
test('challenge expiration and concurrent recovery consumption fail closed',async()=>{const s=await setup();const {c,result}=await enroll(s);await issuePrimarySession(user,s.context,s.store,s.clock());const challenge=await s.service.options(user,s.context,'authenticate',origin);s.advance(300001);await assert.rejects(s.service.verify(user,s.context,{challengeId:challenge.challengeId,response:response(challenge.options,c,false)},'authenticate',origin));const outcomes=await Promise.allSettled([s.service.recover(user,s.context,result.recoveryCodes[0]),s.service.recover(user,s.context,result.recoveryCodes[0])]);assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);});
const otp=(s,pending)=>totpCode(pending.secret,Math.floor(s.clock()/30000));
async function enrollTotp(s){const pending=await s.service.beginTotp(user,s.context,origin);const result=await s.service.confirmTotp(user,s.context,pending.challengeId,otp(s,pending),origin);return {pending,result}}
test('Authenticator-only enrollment grants proof and hashed recovery codes without plaintext storage',async()=>{const s=await setup(),{pending,result}=await enrollTotp(s);assert.equal(result.recoveryCodes.length,10);const profile=await s.store.get(`${userPrefix(user)}profile.json`);assert.equal(profile.credentials.length,0);assert.ok(!JSON.stringify([...s.store.data]).includes(pending.secret));assert.ok(result.recoveryCodes.every(code=>profile.codes.includes(hash(code))));const state=await securityState(user,s.context,s.store,true,s.clock());assert.equal(state.verified,true);assert.equal(state.authenticatorEnrolled,true);assert.ok(!JSON.stringify(state).includes('encrypted'));await assert.rejects(s.service.removeTotp(user,s.context,origin),/Add a passkey/);await assert.rejects(s.service.confirmTotp(user,s.context,pending.challengeId,otp(s,pending),origin));});
test('Authenticator login rejects reused codes, serializes concurrent use and retains recovery fallback',async()=>{const s=await setup(),{pending,result}=await enrollTotp(s);await issuePrimarySession(user,s.context,s.store,s.clock());await assert.rejects(s.service.authenticateTotp(user,s.context,otp(s,pending),origin),/already used/);s.advance(30000);const outcomes=await Promise.allSettled([s.service.authenticateTotp(user,s.context,otp(s,pending),origin),s.service.authenticateTotp(user,s.context,otp(s,pending),origin)]);assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);await assertSecondFactor(user,s.context,s.store,true);await issuePrimarySession(user,s.context,s.store,s.clock());await s.service.recover(user,s.context,result.recoveryCodes[0]);await assertSecondFactor(user,s.context,s.store,true)});
test('pending enrollment is bound to session, origin, expiry and cancellation',async()=>{for(const mode of ['session','origin','expiry','cancel']){const s=await setup(),p=await s.service.beginTotp(user,s.context,origin);if(mode==='session')await issuePrimarySession(user,s.context,s.store,s.clock());if(mode==='expiry')s.advance(300001);if(mode==='cancel')await s.service.cancelTotp(user,s.context,p.challengeId,origin);await assert.rejects(s.service.confirmTotp(user,s.context,p.challengeId,otp(s,p),mode==='origin'?'https://foreign.example':origin));assert.equal((await securityState(user,s.context,s.store,true,s.clock())).enrolled,false)}});
test('five failed codes block the account across setup challenges',async()=>{const s=await setup(),p=await s.service.beginTotp(user,s.context,origin);for(let i=0;i<5;i++)await assert.rejects(s.service.confirmTotp(user,s.context,p.challengeId,'invalid',origin),{status:401});const next=await s.service.beginTotp(user,s.context,origin);await assert.rejects(s.service.confirmTotp(user,s.context,next.challengeId,otp(s,next),origin),{status:429});s.advance(300001);const fresh=await issuePrimarySession(user,s.context,s.store,s.clock());const retry=await s.service.beginTotp(user,s.context,origin);await s.service.confirmTotp(user,s.context,retry.challengeId,otp(s,retry),origin)});
test('adding and removing factors requires fresh proof and preserves the remaining factor',async()=>{const s=await setup(),{c}=await enroll(s);await issuePrimarySession(user,s.context,s.store,s.clock());await assert.rejects(s.service.beginTotp(user,s.context,origin),/Verify/);const challenge=await s.service.options(user,s.context,'authenticate',origin);await s.service.verify(user,s.context,{challengeId:challenge.challengeId,response:response(challenge.options,c,false)},'authenticate',origin);await enrollTotp(s);await s.service.remove(user,s.context,c.id);assert.equal((await securityState(user,s.context,s.store,true,s.clock())).credentials.length,0);await enroll(s);await s.service.removeTotp(user,s.context,origin);assert.equal((await securityState(user,s.context,s.store,true,s.clock())).authenticatorEnrolled,false)});
test('Authenticator-only accounts cannot register a passkey without second-factor proof',async()=>{const s=await setup();await enrollTotp(s);await issuePrimarySession(user,s.context,s.store,s.clock());await assert.rejects(s.service.options(user,s.context,'register',origin),/Verify/)});
test('invalid encryption key, altered encrypted state and missing replay marker fail closed',async()=>{const s=await setup(),{pending}=await enrollTotp(s);await issuePrimarySession(user,s.context,s.store,s.clock());s.advance(30000);await assert.rejects(s.service.authenticateTotp(user,s.context,otp(s,pending),'https://foreign.example'),{status:403});const noKey=createMfaService(s.store,webAuthn,s.clock,{totpKey:()=>''});await assert.rejects(noKey.authenticateTotp(user,s.context,otp(s,pending),origin),{status:503});const path=`${userPrefix(user)}profile.json`,original=await s.store.get(path);await s.store.setJSON(path,{...original,totp:{...original.totp,encrypted:{...original.totp.encrypted,tag:Buffer.alloc(16).toString('base64')}}});await assert.rejects(s.service.authenticateTotp(user,s.context,otp(s,pending),origin),{status:503});await s.store.setJSON(path,{...original,totp:{encrypted:original.totp.encrypted}});await assert.rejects(s.service.authenticateTotp(user,s.context,otp(s,pending),origin),{status:503});await assert.rejects(assertSecondFactor(user,s.context,s.store,true))});

const {resetClientAuthenticator,validateResetRequest}=await import('./admin-authenticator-reset.mjs');
const {assertRecentSecondFactor}=await import('./mfa-security.mjs');
async function resetFixture(){
 const s=await setup();await enroll(s);const actor={...user,roles:['admin']},target={id:'customer-account',email:'customer@example.com'};
 const jar=new Map(),context={cookies:{get:name=>jar.get(name),set:cookie=>jar.set(cookie.name,cookie.value),delete:cookie=>jar.delete(cookie.name)}};
 await issuePrimarySession(target,context,s.store,s.clock());const pending=await s.service.beginTotp(target,context,origin);
 const codes=await s.service.confirmTotp(target,context,pending.challengeId,totpCode(pending.secret,Math.floor(s.clock()/30000)),origin);
 const payload={requestId:crypto.randomUUID(),confirmation:'RESET AUTHENTICATOR',requestedByClient:true,identityVerified:true,verificationMethod:'registered-contact-and-business-verification',reason:'Lost customer phone',requestReference:'SUPPORT-2026-1002'};
 let sends=0;const reset=overrides=>resetClientAuthenticator({actor,target,siteId:'business',context:s.context,store:s.store,payload,clock:s.clock,notify:async()=>{sends++;return {accepted:[target.email]}},...overrides});
 return {...s,actor,target,targetContext:context,targetToken:context.cookies.get(PRIMARY_COOKIE),payload,pending,codes,reset,sends:()=>sends};
}
test('support reset revokes every old primary proof and recovery code even in the same millisecond; fresh password and new MFA required',async()=>{
 const s=await resetFixture();const secondJar=new Map(),second={cookies:{get:name=>secondJar.get(name),set:cookie=>secondJar.set(cookie.name,cookie.value)}};
 await issuePrimarySession(s.target,second,s.store,s.clock());await s.service.recover(s.target,second,s.codes.recoveryCodes[0]);
 const result=await s.reset();assert.equal(result.notification,'accepted');assert.equal(s.sends(),1);
 for(const context of [s.targetContext,second]){const state=await securityState(s.target,context,s.store,false,s.clock());assert.equal(state.required,true);assert.equal(state.needsLogin,true);assert.equal(state.verified,false);await assert.rejects(s.service.beginTotp(s.target,context,origin));await assert.rejects(s.service.recover(s.target,context,s.codes.recoveryCodes[1]));}
 await issuePrimarySession(s.target,s.targetContext,s.store,s.clock());assert.equal((await securityState(s.target,s.targetContext,s.store,false,s.clock())).needsLogin,false);
 await assert.rejects(assertSecondFactor(s.target,s.targetContext,s.store,false));
 const pending=await s.service.beginTotp(s.target,s.targetContext,origin);const confirmed=await s.service.confirmTotp(s.target,s.targetContext,pending.challengeId,totpCode(pending.secret,Math.floor(s.clock()/30000)),origin);
 assert.equal(confirmed.recoveryCodes.length,10);await assertSecondFactor(s.target,s.targetContext,s.store,false);
 assert.equal((await s.store.get(`${userPrefix(s.target)}profile.json`)).lastResetAuditId,s.payload.requestId);
});
test('support reset requires fresh administrator MFA and protects admin accounts and unverified requests',async()=>{
 const s=await resetFixture();const before=await s.store.get(`${userPrefix(s.target)}profile.json`);
 for(const payload of [{...s.payload,requestedByClient:false},{...s.payload,identityVerified:false},{...s.payload,verificationMethod:'email-only'}])await assert.rejects(s.reset({payload}));
 await assert.rejects(s.reset({actor:{...s.actor,roles:[]}}));await assert.rejects(s.reset({target:{...s.target,roles:['admin']}}));await assert.rejects(s.reset({target:s.actor}));
 s.advance(300001);await assert.rejects(s.reset());await assert.rejects(assertRecentSecondFactor(s.actor,s.context,s.store,s.clock()));
 assert.deepEqual(await s.store.get(`${userPrefix(s.target)}profile.json`),before);assert.equal(s.sends(),0);
});
test('reset notification is at most one attempt on an uncertain SMTP response; same request cannot target another identity',async()=>{
 const s=await resetFixture();let sends=0;const notify=async()=>{sends++;throw Error('SMTP reply lost')};
 const result=await s.reset({notify});assert.equal(result.notification,'review_required');
 await s.reset({notify});assert.equal(sends,1);
 await assert.rejects(s.reset({target:{id:'different-client',email:'different@example.com'},notify}));
 const audit=await s.store.get(`support-resets/${s.payload.requestId}.json`);assert.equal(audit.status,'reset');assert.equal(audit.notification,'review_required');assert.ok(!JSON.stringify(audit).includes(s.pending.secret));
});
test('audit persistence failure cannot reset client security, and existing passkeys are preserved',async()=>{
 const s=await resetFixture();const before=await s.store.get(`${userPrefix(s.target)}profile.json`),write=s.store.setJSON.bind(s.store);
 s.store.setJSON=async(key,...args)=>{if(key.startsWith('support-resets/'))throw Error('Audit storage unavailable');return write(key,...args)};
 await assert.rejects(s.reset());assert.deepEqual(await s.store.get(`${userPrefix(s.target)}profile.json`),before);assert.equal(s.sends(),0);
 s.store.setJSON=write;await write(`${userPrefix(s.target)}profile.json`,{...before,credentials:[{id:'retained-passkey',publicKey:'public-material'}]});
 const result=await s.reset();assert.equal(result.passkeysPreserved,1);assert.equal((await s.store.get(`${userPrefix(s.target)}profile.json`)).credentials[0].id,'retained-passkey');
});
test('concurrent support resets cannot notify twice or grant a session',async()=>{
 const s=await resetFixture();const results=await Promise.allSettled([s.reset(),s.reset()]);assert.ok(results.some(result=>result.status==='fulfilled'));assert.equal(s.sends(),1);
 assert.equal((await securityState(s.target,s.targetContext,s.store,false,s.clock())).verified,false);
});
test('lost audit completion after SMTP cannot cause notification resend on a retry',async()=>{
 const s=await resetFixture(),write=s.store.setJSON.bind(s.store);let sends=0;
 s.store.setJSON=async(key,value,...args)=>{if(key.startsWith('support-resets/')&&value.completedAt)throw Error('Completion write lost');return write(key,value,...args)};
 const notify=async()=>{sends++;return {accepted:[s.target.email]}};
 await assert.rejects(s.reset({notify}));s.store.setJSON=write;
 assert.equal((await s.reset({notify})).notification,'review_required');assert.equal(sends,1);
 assert.equal((await securityState(s.target,s.targetContext,s.store,false,s.clock())).verified,false);
});

// The preview exception never changes stored enrollment or creates MFA proof.
test('preview MFA exception requires trusted deploy metadata, opt-in and a valid primary login',async t=>{
 const previous=globalThis.Netlify;t.after(()=>{globalThis.Netlify=previous});const s=await setup();let context='deploy-preview',enabled=true;globalThis.Netlify={context:{deploy:{get context(){return context}}},env:{get:key=>key==='WEBFACTORY_PREVIEW_SKIP_MFA'&&enabled?'true':''}};
 let state=await securityState(user,s.context,s.store,true,s.clock());assert.equal(state.required,false);assert.equal(state.previewBypass,true);assert.equal(state.verified,false);await assertSecondFactor(user,s.context,s.store,true);
 const missing={cookies:{get:()=>null}};assert.equal((await securityState(user,missing,s.store,true,s.clock())).required,true);await assert.rejects(assertSecondFactor(user,missing,s.store,true));
 for(const value of ['production','branch-deploy','dev','unknown','']){context=value;assert.equal((await securityState(user,s.context,s.store,true,s.clock())).required,true);await assert.rejects(assertSecondFactor(user,s.context,s.store,true));}
 context='deploy-preview';enabled=false;assert.equal((await securityState(user,s.context,s.store,true,s.clock())).required,true);
});
test('preview MFA exception preserves enrolled factors and does not satisfy recent MFA for sensitive security actions',async t=>{
 const previous=globalThis.Netlify;t.after(()=>{globalThis.Netlify=previous});const s=await setup();await enroll(s);await issuePrimarySession(user,s.context,s.store,s.clock());const before=JSON.stringify([...s.store.data]);globalThis.Netlify={context:{deploy:{context:'deploy-preview'}},env:{get:key=>key==='WEBFACTORY_PREVIEW_SKIP_MFA'?'true':''}};
 const state=await securityState(user,s.context,s.store,true,s.clock());assert.equal(state.required,false);assert.equal(state.enrolled,true);assert.equal(state.verified,false);await assert.rejects(assertRecentSecondFactor(user,s.context,s.store,s.clock()));assert.equal(JSON.stringify([...s.store.data]),before);
 globalThis.Netlify.context.deploy.context='production';assert.equal((await securityState(user,s.context,s.store,true,s.clock())).required,true);await assert.rejects(assertSecondFactor(user,s.context,s.store,true));
});

test('POS renewal extends a valid session without resetting MFA proof or reviving revoked/expired sessions',async()=>{
 const s=await setup();await enroll(s);const token=s.context.cookies.get(PRIMARY_COOKIE),key=`${userPrefix(user)}sessions/${hash(token)}.json`;
 const before=await s.store.get(key);s.advance(3*3600000);await renewPosSession(user,s.context,s.store,s.clock());const after=await s.store.get(key);assert(after.expiresAt>before.expiresAt);assert.equal(after.verifiedAt,before.verifiedAt);assert.equal(after.issuedAt,before.issuedAt);assert.equal(after.version,before.version);await assert.rejects(assertRecentSecondFactor(user,s.context,s.store,s.clock()),{status:403});
 await revokePrimarySession(user,s.context,s.store);s.context.cookies.set({name:PRIMARY_COOKIE,value:token,httpOnly:true,secure:true});await assert.rejects(renewPosSession(user,s.context,s.store,s.clock()),{status:401});
 const expired=await setup();expired.advance(8*3600000+1);await assert.rejects(renewPosSession(user,expired.context,expired.store,expired.clock()),{status:401});
});

test('POS renewal cannot revive a primary session invalidated by a security reset',async()=>{
 const s=await setup(),token=s.context.cookies.get(PRIMARY_COOKIE),key=`${userPrefix(user)}sessions/${hash(token)}.json`,before=await s.store.get(key);
 await s.store.setJSON(`${userPrefix(user)}profile.json`,{resetEpoch:'security-reset'});s.advance(3*3600000);await assert.rejects(renewPosSession(user,s.context,s.store,s.clock()),{status:401});assert.deepEqual(await s.store.get(key),before);
});

test('new unprivileged business accounts can defer initial enrollment, never sensitive operations or admin MFA',async()=>{
 const s=await setup();
 await markNewBusinessMfaSetup(user,s.store);
 const state=await securityState(user,s.context,s.store,true,s.clock());
 assert.equal(state.enrollmentPending,true);assert.equal(state.policyRequired,true);assert.equal(state.required,false);
 await assert.rejects(assertBusinessEnrollment(user,s.context,s.store),/Complete two-factor/);
 const admin={...user,roles:['admin']};
 assert.equal((await securityState(admin,s.context,s.store,true,s.clock())).required,true);
 assert.equal((await securityState(user,{cookies:{get:()=>null}},s.store,true,s.clock())).required,true);
 await enroll(s);
 const enrolled=await securityState(user,s.context,s.store,true,s.clock());
 assert.equal(enrolled.enrollmentPending,false);assert.equal(enrolled.required,true);assert.equal(enrolled.verified,true);
 await assert.rejects(s.service.disableMfa(user,s.context,origin),/required/);
});
