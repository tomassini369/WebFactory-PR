import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {registerClient,beginAuthorization,consent,exchangeToken,authenticateToken,revokeGrant,revokeExecute,randomToken,allowedRedirect,key} from './chatgpt-oauth.mjs';
const origin='https://webfactorypr.com',redirect='https://chatgpt.com/connector_platform_oauth_redirect';
class Store{rows=new Map();async get(k){return structuredClone(this.rows.get(k)?.data||null)}async getWithMetadata(k){return structuredClone(this.rows.get(k)||null)}async setJSON(k,data,options={}){const old=this.rows.get(k);if(options.onlyIfNew&&old||options.onlyIfMatch&&old?.etag!==options.onlyIfMatch)return {modified:false};this.rows.set(k,{data:structuredClone(data),etag:crypto.randomUUID()});return {modified:true}}}
async function setup(){const store=new Store(),client=await registerClient(store,{redirect_uris:[redirect]}),verifier=randomToken(),challenge=crypto.createHash('sha256').update(verifier).digest('base64url');const args={client_id:client.client_id,redirect_uri:redirect,response_type:'code',code_challenge_method:'S256',code_challenge:challenge,scope:'webfactory.read webfactory.propose',state:'state',resource:origin+'/mcp'};const requestId=await beginAuthorization(store,args,origin);const c=await consent(store,requestId,{id:'u1',email:'OWNER@example.com'},{siteId:'tenant-a',allowWrites:true});const tokenArgs={grant_type:'authorization_code',code:new URL(c.redirect).searchParams.get('code'),code_verifier:verifier,client_id:client.client_id,redirect_uri:redirect,resource:args.resource};return {store,client,args,requestId,c,tokenArgs};}
test('OAuth rejects malicious callback domains, suffixes and client impersonation',async()=>{for(const url of ['https://chatgpt.com.evil.test/connector_platform_oauth_redirect','https://chatgpt.com/connector/oauth/a?next=evil','http://chatgpt.com/connector_platform_oauth_redirect','javascript:alert(1)'])assert.equal(allowedRedirect(url),false);await assert.rejects(registerClient(new Store(),{redirect_uris:['https://evil.test']}));const s=await setup();await assert.rejects(beginAuthorization(s.store,{...s.args,client_id:'unknown'},origin));});
test('PKCE, exact resource and redirect bind authorization code',async()=>{const s=await setup();for(const change of [{code_verifier:randomToken()},{resource:'https://other.test/mcp'},{redirect_uri:'https://evil.test'},{client_id:'wrong'}])await assert.rejects(exchangeToken(s.store,{...s.tokenArgs,...change},origin));const tokens=await exchangeToken(s.store,s.tokenArgs,origin);const grant=await authenticateToken(s.store,'Bearer '+tokens.access_token,origin);assert.equal(grant.siteId,'tenant-a');assert.equal(grant.email,'owner@example.com');assert.equal(grant.platform,false);assert.equal(new URL(s.c.redirect).searchParams.get('iss'),origin);});
test('Code and consent are single-use; concurrent token exchange yields one token',async()=>{const s=await setup();const attempts=await Promise.allSettled([exchangeToken(s.store,s.tokenArgs,origin),exchangeToken(s.store,s.tokenArgs,origin)]);assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);await assert.rejects(consent(s.store,s.requestId,{id:'u1',email:'owner@example.com'},{siteId:'other'}));});
test('Refresh rotation detects replay and revokes the entire connection',async()=>{const s=await setup(),t=await exchangeToken(s.store,s.tokenArgs,origin);const args={grant_type:'refresh_token',refresh_token:t.refresh_token,client_id:s.client.client_id,resource:origin+'/mcp'};const rotated=await exchangeToken(s.store,args,origin);await assert.rejects(exchangeToken(s.store,args,origin));await assert.rejects(authenticateToken(s.store,'Bearer '+rotated.access_token,origin),{status:401});});
test('Revocation and token expiry fail closed; tokens stored as hashes',async()=>{const s=await setup(),t=await exchangeToken(s.store,s.tokenArgs,origin);for(const k of s.store.rows.keys())assert.ok(!k.includes(t.access_token)&&!k.includes(t.refresh_token));await assert.rejects(authenticateToken(s.store,'Bearer '+t.access_token,origin,Date.now()+901000),{status:401});await revokeGrant(s.store,s.c.grant.id);await assert.rejects(authenticateToken(s.store,'Bearer '+t.access_token,origin),{status:401});});
test('Consent can narrow scope; foreign MCP resource cannot reuse a bearer token',async()=>{const s=await setup(),id=await beginAuthorization(s.store,s.args,origin),c=await consent(s.store,id,{id:'u1',email:'owner@example.com'},{siteId:'tenant-a'});assert.deepEqual(c.grant.scopes,['webfactory.read']);const t=await exchangeToken(s.store,s.tokenArgs,origin);await assert.rejects(authenticateToken(s.store,'Bearer '+t.access_token,'https://preview.test'),{status:401});assert.ok(await s.store.get(key('grants',c.grant.id)));});

test('Execute requires fresh explicit consent and can be revoked independently',async()=>{
 const s=await setup();assert.ok(!s.c.grant.scopes.includes('webfactory.execute'));
 const args={...s.args,scope:'webfactory.read webfactory.propose webfactory.execute'};
 const id=await beginAuthorization(s.store,args,origin),denied=await consent(s.store,id,{id:'u1',email:'owner@example.com'},{siteId:'tenant-a',allowWrites:true});
 assert.deepEqual(denied.grant.scopes,['webfactory.read','webfactory.propose']);
 const direct=await beginAuthorization(s.store,args,origin),directOnly=await consent(s.store,direct,{id:'u1',email:'owner@example.com'},{siteId:'tenant-a',allowWrites:false,allowExecute:true});
 assert.deepEqual(directOnly.grant.scopes,['webfactory.read','webfactory.execute']);
 const next=await beginAuthorization(s.store,args,origin),allowed=await consent(s.store,next,{id:'u1',email:'owner@example.com'},{siteId:'tenant-a',allowWrites:true,allowExecute:true});
 assert.ok(allowed.grant.scopes.includes('webfactory.execute'));
 await revokeExecute(s.store,allowed.grant.id);assert.deepEqual((await s.store.get(key('grants',allowed.grant.id))).scopes,['webfactory.read','webfactory.propose']);
 await assert.rejects(exchangeToken(s.store,{...s.tokenArgs,scope:'webfactory.execute'},origin));
});

test('omitted resource binds authorization, exchange and refresh to this MCP', async () => {
 const {store, args, tokenArgs} = await setup();
 const {resource, scope, ...request} = args;
 for (const invalid of ['', 'https://other.test/mcp']) {
  await assert.rejects(beginAuthorization(store, {...request, resource: invalid}, origin));
 }
 const requestId = await beginAuthorization(store, request, origin);
 const {grant, redirect: callback} = await consent(store, requestId, {id:'reviewer', email:'reviewer@example.com'}, {siteId:'test'});
 assert.equal(grant.resource, resource);
 assert.deepEqual(grant.scopes, ['webfactory.read']);
 const exchange = {...tokenArgs, code: new URL(callback).searchParams.get('code')};
 delete exchange.resource;
 await assert.rejects(exchangeToken(store, {...exchange, resource:''}, origin));
 const tokens = await exchangeToken(store, exchange, origin);
 const refresh = {grant_type:'refresh_token', client_id:args.client_id, refresh_token:tokens.refresh_token};
 await assert.rejects(exchangeToken(store, refresh, 'https://other.test'));
 const renewed = await exchangeToken(store, refresh, origin);
 const authorized = await authenticateToken(store, 'Bearer ' + renewed.access_token, origin);
 assert.equal(authorized.id, grant.id);
});

test('Directory callback cannot create a platform grant', async () => {
 const {directoryRedirect}=await import('./chatgpt-oauth.mjs');
 const {store,args}=await setup();
 const client=await registerClient(store,{redirect_uris:[directoryRedirect]});
 const id=await beginAuthorization(store,{...args,client_id:client.client_id,redirect_uri:directoryRedirect},origin);
 await assert.rejects(consent(store,id,{id:'admin',email:'admin@example.invalid'},{platform:true}),{status:403});
 const {grant}=await consent(store,id,{id:'owner',email:'owner@example.invalid'},{siteId:'tenant-a'});
 assert.equal(grant.platform,false);
});
