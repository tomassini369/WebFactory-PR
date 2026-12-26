import test from 'node:test';import assert from 'node:assert/strict';
import {publicTenant,renderTenantHtml,buildTenantSitemap} from './tenant-seo.mjs';
const site={siteId:'a',slug:'nova',status:'active',business:{name:'Nova',nameEs:'Nova ES',descriptionEn:'Book here'},servicePlan:{billingModel:'complimentary'},settings:{locale:'en'}};
const shell='<html lang="es"><head><title>Old</title><meta name="description" content="old"><link rel="canonical" href="https://webfactorypr.com/"><script type="application/ld+json">{"name":"Old"}</script></head><body><div id="root"></div><script src="/assets/app.js"></script></body></html>';
test('tenant HTML has initial metadata without altering the built SPA shell or leaking secrets',()=>{const html=renderTenantHtml(shell,{...site,secret:'never',ownerEmail:'private@example.invalid'});assert.match(html,/<title>Nova<\/title>/);assert.match(html,/https:\/\/webfactorypr.com\/sites\/nova/);assert.match(html,/Book here/);assert.match(html,/<script src="\/assets\/app.js">/);assert.ok(!html.includes('private@example')&&!html.includes('never')&&!html.includes('Old'));assert.equal((html.match(/rel="canonical"/g)||[]).length,1)});
test('HTML/JSON injection is escaped, ES and preview metadata are correct',()=>{const html=renderTenantHtml(shell,{...site,business:{nameEs:'</title><img src=x onerror=alert(1)>"',descriptionEs:'hello </script>'},settings:{locale:'es'}},{indexable:false});assert.match(html,/lang="es-PR"/);assert.match(html,/noindex, nofollow/);assert.ok(!html.includes('<img src=x')&&!html.includes('hello </script>'))});
test('hidden, expired and malformed tenants are excluded',()=>{assert.equal(publicTenant(site),true);assert.equal(publicTenant({...site,status:'paused'}),false);assert.equal(publicTenant({...site,slug:'../../admin'}),false);assert.equal(publicTenant({...site,servicePlan:{subscriptionStatus:'trial',trialEndsAt:'2000-01-01'}}),false)});
test('sitemap paginates, filters entitlement and never emits incomplete success on limits',async()=>{const data=new Map([['sites/a.json',site],['sites/b.json',{...site,siteId:'b',slug:'hidden',status:'paused'}],['sites/c.json',{...site,siteId:'c',slug:'other'}]]);const store={list:()=>({async *[Symbol.asyncIterator](){yield {blobs:[{key:'sites/a.json'},{key:'sites/b.json'}]};yield {blobs:[{key:'sites/c.json'}]}}}),get:async key=>data.get(key)};const xml=await buildTenantSitemap(store);assert.match(xml,/https:\/\/webfactorypr.com\/crear<\/loc>/);assert.match(xml,/https:\/\/webfactorypr.com\/builder<\/loc>/);assert.match(xml,/sites\/nova/);assert.match(xml,/sites\/other/);assert.ok(!xml.includes('sites/hidden'));await assert.rejects(buildTenantSitemap(store,{maxSites:2}),{status:503});let clock=0;await assert.rejects(buildTenantSitemap(store,{clock:()=>clock+=100,budgetMs:1}),{status:503})});

test('tenant GPS policy is enabled only for eligible direct fulfillment documents',async()=>{
 const {createTenantPageHandler}=await import('../functions/tenant-page.mjs')
 const req=new Request('https://webfactorypr.com/sites/nova')
 const handler=flags=>createTenantPageHandler({lookup:async()=>({...site,settings:{fulfillment:flags}}),loadShell:async()=>shell})
 for(const flags of [{},{pickup:true},{shipping:true}]){
  assert.equal((await handler(flags)(req,{params:{slug:'nova'}})).headers.get('permissions-policy'),'camera=(), microphone=(), geolocation=()')
 }
 for(const flags of [{delivery:true},{onsite:true}]){
  assert.equal((await handler(flags)(req,{params:{slug:'nova'}})).headers.get('permissions-policy'),'camera=(), microphone=(), geolocation=(self)')
 }
});
