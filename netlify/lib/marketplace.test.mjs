import {consumerConsent,CONSUMER_POLICY_VERSION} from './consumer-policy.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {consumerKey,likedPage,directoryEntry,discoverableSite,publicConsumer,readDirectory,updateConsumer,recordConsumerConsent} from './marketplace.mjs';
import {consumerRegistration} from './consumer-registration.mjs';
import {authorizeSiteUser} from './client-auth.mjs';
const site=(patch={})=>({siteId:'test-business',slug:'test-business',status:'active',business:{name:'Directory test business',category:'Barbería',locations:[{name:'Local',address:'Arecibo, PR',mapsUrl:'https://maps.google.com/?q=Arecibo'}]},servicePlan:{billingModel:'complimentary'},members:[{email:'private@example.invalid',role:'owner'}],googleCalendar:{refreshToken:'SECRET'},businessEmail:{refreshToken:'SECRET'},catalog:[{id:'service',name:'Published service',price:20,active:true},{id:'hidden',active:false}],...patch});
function memory(){const data=new Map();let rev=0;return {data,get:async key=>data.get(key)?.data||null,getWithMetadata:async key=>data.get(key)||null,setJSON:async(key,value,options)=>{const old=data.get(key);if(options.onlyIfNew&&old||options.onlyIfMatch&&old?.etag!==options.onlyIfMatch)return {modified:false};data.set(key,{data:structuredClone(value),etag:String(++rev)});return {modified:true}}}}
test('directory exposes only public effective branch hours with no fabricated schedule',()=>{
 const business=site({hours:{Lunes:{enabled:true,open:'09:00',close:'17:00',privateNote:'SECRET'},Tuesday:{enabled:false},Friday:{enabled:true,open:'invalid',close:'18:00'}},business:{name:'Test',locations:[{id:'branch',name:'Branch',address:'Arecibo',hours:{Monday:{enabled:true,open:'10:00',close:'16:00'},Wednesday:{enabled:true,open:'08:00',close:'12:00'},Thursday:{enabled:false}}}]}})
 const hours=directoryEntry(business).locations[0].hours
 assert.deepEqual(hours,{Monday:{enabled:true,open:'10:00',close:'16:00'},Tuesday:{enabled:false},Wednesday:{enabled:true,open:'08:00',close:'12:00'},Thursday:{enabled:false}})
 assert(!JSON.stringify(hours).includes('SECRET'))
 assert.deepEqual(directoryEntry(site()).locations[0].hours,{})
})
test('directory publishes only eligible storefronts and a strict public allowlist',()=>{
 const entry=directoryEntry(site());assert.equal(entry.name,'Directory test business');assert.deepEqual(entry.municipalities,['Arecibo']);assert.equal(entry.category,'barberias');assert.equal(entry.services.length,1);
 assert(!JSON.stringify(entry).includes('SECRET'));for(const key of ['siteId','members','settings','employees','servicePlan','googleCalendar','businessEmail','paymentRules'])assert.equal(key in entry,false);
 for(const status of ['preview','setup_pending','suspended','deleted'])assert.equal(directoryEntry(site({status})),null);
 assert.equal(discoverableSite(site({deletedAt:'2026-10-23'})),false);assert.equal(discoverableSite(site({servicePlan:{subscriptionStatus:'canceled'}})),false);
 const bad=directoryEntry(site({business:{name:'Test',locations:[{address:'San Juan',mapsUrl:'https://evil.invalid/private'}]}}));assert.equal(bad.locations[0].mapsUrl,'');
});
test('directory filters canonical keys, does not read private stores and reports its scan limit',async()=>{
 const keys=['sites/test-business.json','sites/hidden.json','sites/not-canonical.json'];let reads=0;
 const store={async *list(options){assert.deepEqual(options,{prefix:'sites/',paginate:true});yield {blobs:keys.map(key=>({key}))}},get:async key=>{reads++;return key.includes('hidden')?site({siteId:'hidden',status:'preview'}):site()}};
 const result=await readDirectory(store,{maxSites:2});assert.equal(reads,2);assert.equal(result.entries.length,1);assert.equal(result.truncated,true);
 await assert.rejects(()=>readDirectory(store),/Invalid directory record/);
});
test('consumer storage uses immutable Identity subject, ignores supplied identity and never grants membership',async()=>{
 const store=memory(),a={id:'a',email:'a@example.invalid',name:'A'},b={id:'b',email:'b@example.invalid',name:'B'};
 await recordConsumerConsent(store,a,consumerConsent({adult:true,acceptedTerms:true,policyVersion:CONSUMER_POLICY_VERSION}));
 const profile=await updateConsumer(store,a,{action:'profile',revision:0,name:'Consumer A',municipality:'Arecibo',userId:b.id,role:'admin',members:[{role:'owner'}]},async()=>site());
 assert.equal(profile.name,'Consumer A');assert.equal(profile.revision,1);assert.equal(await store.get(consumerKey(b.id)),null);assert.equal(profile.role,undefined);assert(!consumerKey(a.id).includes(a.email));
 assert.throws(()=>authorizeSiteUser(a,site()),{status:403});assert.deepEqual(publicConsumer(null,b).favorites,[]);
 await assert.rejects(()=>updateConsumer(store,a,{action:'profile',revision:0,name:'stale'},async()=>site()),{status:409});
});
test('favorites validate public entitlement, cap storage and reject stale writes without retrying',async()=>{
 const store=memory(),user={id:'consumer',name:'Consumer'};
 await recordConsumerConsent(store,user,consumerConsent({adult:true,acceptedTerms:true,policyVersion:CONSUMER_POLICY_VERSION}));
 await assert.rejects(()=>updateConsumer(store,user,{action:'favorite',revision:0,slug:'test-business',saved:true},async()=>site({status:'preview'})),{status:404});
 const added=await updateConsumer(store,user,{action:'favorite',revision:0,slug:'test-business',saved:true},async()=>site());assert.deepEqual(added.favorites,['test-business']);
 const removed=await updateConsumer(store,user,{action:'favorite',revision:1,slug:'test-business',saved:false},async()=>{throw Error('Removal must not need a public business')});assert.deepEqual(removed.favorites,[]);
 await assert.rejects(()=>updateConsumer(store,user,{action:'favorite',revision:1,slug:'other',saved:true},async()=>site()),{status:409});
 const conflict={...store,setJSON:async()=>({modified:false})};await assert.rejects(()=>updateConsumer(conflict,user,{action:'profile',revision:2,name:'Concurrent'},async()=>site()),{status:409});
});
const request=(payload,origin='https://preview.example',method='POST')=>new Request('https://preview.example/.netlify/functions/marketplace-register',{method,headers:{Origin:origin,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(payload)}:{})});
test('consumer registration is CSRF protected and forwards only a name, never role or membership',async()=>{
 const calls=[],handler=consumerRegistration({settings:async()=>({disableSignup:false}),signup:async(...args)=>calls.push(args),confirm:async()=>{}}),p={name:'Consumer',email:'USER@example.invalid',password:'a sufficiently long password',phone:'7875550199',municipality:'Arecibo',territory:'PR',acceptedTerms:true,adult:true,policyVersion:CONSUMER_POLICY_VERSION,role:'admin',siteId:'private'};
 assert.equal((await handler(request(p,'https://other.example'))).status,403);assert.equal(calls.length,0);
 assert.equal((await handler(request({...p,password:'short'}))).status,400);assert.equal((await handler(request({...p,acceptedTerms:false}))).status,400);
 const response=await handler(request(p),{});assert.equal(response.status,202);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(calls.length,1);assert.deepEqual(calls[0].slice(0,3),['user@example.invalid',p.password,{full_name:'Consumer'}]);assert(!JSON.stringify(await response.json()).includes(p.password));
});
test('registration preserves disabled provider configuration and bounds confirmation payloads',async()=>{
 let calls=0;const handler=consumerRegistration({settings:async()=>({disableSignup:true}),signup:async()=>calls++,confirm:async()=>calls++});
 assert.equal((await handler(request({name:'Consumer',email:'user@example.invalid',password:'a sufficiently long password',phone:'7875550199',municipality:'Arecibo',territory:'PR',acceptedTerms:true,adult:true,policyVersion:CONSUMER_POLICY_VERSION}))).status,503);assert.equal(calls,0);
 assert.equal((await handler(request({action:'confirm',token:'x'.repeat(2049)}))).status,400);
 assert.equal((await handler(request({action:'confirm',token:'valid-test-token'}))).status,200);assert.equal(calls,1);
 assert.equal((await handler(request(null,'https://preview.example','GET'))).status,405);
});

test('adult eligibility and current-version consent fail closed without collecting birth dates',async()=>{
 const calls=[],handler=consumerRegistration({settings:async()=>({disableSignup:false}),signup:async()=>{calls.push('signup');return {id:'new'}},recordConsent:async(user,receipt)=>calls.push(receipt)});
 const p={name:'Adult',email:'adult@example.invalid',password:'long enough test password',phone:'7875550199',municipality:'Arecibo',territory:'PR',acceptedTerms:true,adult:true,policyVersion:CONSUMER_POLICY_VERSION};
 for(const patch of [{adult:false},{adult:'true'},{policyVersion:'old'},{acceptedTerms:false}])assert.equal((await handler(request({...p,...patch}),{})).status,400);
 assert.equal(calls.length,0);assert.equal((await handler(request(p),{})).status,202);assert.equal(calls[1].version,CONSUMER_POLICY_VERSION);assert.equal(calls[1].adult,true);assert(!JSON.stringify(calls).includes('birth'));assert(Number.isFinite(Date.parse(calls[1].acceptedAt)));
});
test('legacy profiles require acceptance; deletion and minor review erase profile PII with scoped CAS',async()=>{
 const store=memory(),a={id:'private-a'},b={id:'private-b'};
 await store.setJSON(consumerKey(a.id),{name:'Legacy private name',municipality:'Arecibo',favorites:['test-business'],revision:0},{onlyIfNew:true});
 assert.deepEqual(publicConsumer((await store.get(consumerKey(a.id))),a).favorites,[]);
 await assert.rejects(()=>updateConsumer(store,a,{action:'favorite',slug:'test-business',saved:true,revision:0},async()=>site()),{status:403});
 await updateConsumer(store,a,{action:'accept_policy',adult:true,acceptedTerms:true,policyVersion:CONSUMER_POLICY_VERSION,revision:0},async()=>site());
 await updateConsumer(store,a,{action:'profile',name:'Private',municipality:'Arecibo',revision:1},async()=>site());
 await updateConsumer(store,a,{action:'minor_review',confirmation:'REVIEW MINOR',revision:2,userId:b.id},async()=>site());
 let record=await store.get(consumerKey(a.id));assert.equal(record.name,'');assert.equal(record.municipality,'');assert.deepEqual(record.favorites,[]);assert.equal(record.status,'minor_review');assert.equal(await store.get(consumerKey(b.id)),null);
 await assert.rejects(()=>updateConsumer(store,a,{action:'accept_policy',adult:true,acceptedTerms:true,policyVersion:CONSUMER_POLICY_VERSION,revision:3},async()=>site()),{status:403});
 await updateConsumer(store,a,{action:'delete_profile',confirmation:'DELETE PROFILE',revision:3},async()=>site());
 assert.equal((await store.get(consumerKey(a.id))).status,'minor_review','deletion cannot erase an eligibility restriction');
 await assert.rejects(()=>updateConsumer(store,a,{action:'delete_profile',confirmation:'DELETE PROFILE',revision:3},async()=>site()),{status:409});
});
test('self-service profile deletion erases consumer fields and reacceptance never trusts browser timestamps or privileges',async()=>{
 const store=memory(),user={id:'self-delete'};
 await updateConsumer(store,user,{action:'accept_policy',revision:0,adult:true,acceptedTerms:true,policyVersion:CONSUMER_POLICY_VERSION,acceptedAt:'1900-01-01',role:'admin'},async()=>site());
 const receipt=(await store.get(consumerKey(user.id))).consent;assert.notEqual(receipt.acceptedAt,'1900-01-01');assert.equal(receipt.version,CONSUMER_POLICY_VERSION);
 await updateConsumer(store,user,{action:'profile',revision:1,name:'Erase this name',municipality:'Arecibo'},async()=>site());
 await assert.rejects(()=>updateConsumer(store,user,{action:'delete_profile',revision:2,confirmation:'wrong'},async()=>site()),{status:400});
 const result=await updateConsumer(store,user,{action:'delete_profile',revision:2,confirmation:'DELETE PROFILE'},async()=>site());
 assert.equal(result.needsAcceptance,true);assert.equal(result.name,'');assert.deepEqual(result.favorites,[]);
 const deleted=await store.get(consumerKey(user.id));assert.equal(deleted.status,'deleted');assert(!JSON.stringify(deleted).includes('Erase this name'));assert.equal(deleted.consent,undefined);
});

test('previous preview consent requires fresh acceptance without losing saved preferences',async()=>{
 const store=memory(),user={id:'policy-revision'};
 await store.setJSON(consumerKey(user.id),{name:'Saved name',municipality:'Arecibo',favorites:['test-business'],status:'active',revision:4,consent:{version:'2026-10-25-preview',acceptedAt:'2026-10-24T00:00:00.000Z',adult:true,terms:true,privacy:true}},{onlyIfNew:true});
 assert.equal(publicConsumer(await store.get(consumerKey(user.id)),user).needsAcceptance,true);
 await assert.rejects(()=>updateConsumer(store,user,{action:'favorite',revision:4,slug:'test-business',saved:false},async()=>site()),{status:403});
 await assert.rejects(()=>updateConsumer(store,user,{action:'accept_policy',revision:4,adult:true,acceptedTerms:true,policyVersion:'2026-10-25-preview'},async()=>site()),{status:400});
 const accepted=await updateConsumer(store,user,{action:'accept_policy',revision:4,adult:true,acceptedTerms:true,policyVersion:CONSUMER_POLICY_VERSION},async()=>site());
 assert.equal(accepted.needsAcceptance,false);assert.deepEqual(accepted.favorites,['test-business']);assert.equal(accepted.name,'Saved name');assert.equal(accepted.municipality,'Arecibo');assert.equal(accepted.revision,5);
 assert.equal((await store.get(consumerKey(user.id))).consent.version,CONSUMER_POLICY_VERSION);
});

test('catalog search includes active matches beyond the initial twelve',()=>{
 const catalog=Array.from({length:15},(_,index)=>({id:'p'+index,name:'Artículo '+index,type:'product',active:index!==14,price:5}));
 const business=site({catalog});
 assert.equal(directoryEntry(business).services.length,12);
 assert.deepEqual(directoryEntry(business,'articulo 13').services.map(item=>item.id),['p13']);
 assert.deepEqual(directoryEntry(business,'articulo 14').services,[]);
});
test('consumer photo persists across reads and edits, is private, and can be removed',async()=>{
 const {default:sharp}=await import('sharp');
 const store=memory(),user={id:'photo-owner'},key=consumerKey(user.id);
 await store.setJSON(key,{consent:{version:CONSUMER_POLICY_VERSION},revision:0},{onlyIfNew:true});
 const jpeg=await sharp({create:{width:120,height:90,channels:3,background:'#24568a'}}).jpeg().toBuffer();
 const edit=(revision,changes)=>updateConsumer(store,user,{action:'profile',name:'Alex',revision,...changes});
 await edit(0,{photo:'data:image/jpeg;base64,'+jpeg.toString('base64')});
 const saved=publicConsumer(await store.get(key),user).photo;
 assert.match(saved,/^data:image\/webp;base64,/);
 assert.equal((await edit(1,{name:'Sam'})).photo,saved);
 assert.equal(publicConsumer(await store.get(consumerKey('another-user')),{id:'another-user'}).photo,undefined);
 await assert.rejects(edit(2,{photo:'data:image/jpeg;base64,AAAA'}),{status:400});
 assert.equal(publicConsumer(await store.get(key),user).photo,saved);
 assert.equal((await edit(2,{photo:''})).photo,undefined);
});

test('a consumer can revisit and remove a liked promotion independently of saves',async()=>{
 const store=memory(),user={id:'liked-feed'},post='p-tenant%2Fservice';
 await recordConsumerConsent(store,user,consumerConsent({adult:true,acceptedTerms:true,policyVersion:CONSUMER_POLICY_VERSION}));
 await updateConsumer(store,user,{action:'like_promotion',post,saved:true,revision:0});
 const profile=publicConsumer(await store.get(consumerKey(user.id)),user);
 assert.deepEqual(profile.likedPromotions,[post]);
 assert.deepEqual(profile.savedPromotions,[]);
 const updated=await updateConsumer(store,user,{action:'like_promotion',post,saved:false,revision:profile.revision});
 assert.deepEqual(updated.likedPromotions,[]);
});

import {matchesCatalog,matchesDiscovery,readMarketplaceFilters,marketplaceQuery} from '../../src/marketplace-model.ts';
import {alternateAdvertisers} from '../../src/promotion-order.ts';
test('physical locations and owner-declared coverage stay distinct',()=>{
 const entry=directoryEntry(site({business:{name:'Mobile',address:'Ponce, PR',locations:[{id:'north',address:'Arecibo'}],serviceMunicipalities:['Dorado','Invalid']}}));
 assert.deepEqual(entry.municipalities,['Arecibo','Ponce']);
 assert.deepEqual(entry.serviceMunicipalities,['Dorado']);
 assert.deepEqual(entry.locations[0].municipalities,['Arecibo']);
 assert(matchesDiscovery({municipio:'Dorado'},entry));
 assert(!matchesDiscovery({municipio:'San Juan'},entry));
});
test('general price range and item identity survive a round trip and match one published item',()=>{
 const filter=readMarketplaceFilters('?categoria=tiendas&min=0&max=15&item=shop%2Fp1');
 assert.deepEqual(readMarketplaceFilters(marketplaceQuery(filter)),filter);
 assert(matchesCatalog(filter,'shop',{id:'p1',type:'product',price:0}));
 for(const item of [{id:'p2',type:'product',price:3},{id:'p1',type:'product',price:null},{id:'p1',type:'product',price:16}])assert(!matchesCatalog(filter,'shop',item));
 assert(!matchesCatalog(filter,'other',{id:'p1',type:'product',price:1}));
 assert.equal(readMarketplaceFilters('?categoria=belleza&min=1&date=2026-01-01').min,'1');
 assert(matchesCatalog(filter,'shop',{id:'p1',type:'service',price:10}));
 assert(matchesCatalog(readMarketplaceFilters('?max=15'),'barber',{id:'cut',type:'service',price:15}));
 assert(!matchesCatalog(readMarketplaceFilters('?max=15'),'barber',{id:'cut',type:'service',price:null}));
 assert.equal(readMarketplaceFilters('?min=-5').min,undefined);
});
test('eligible sponsors rotate independently of organic order',()=>{
 const posts=['a','a','b','c','c'].map((slug,n)=>({slug,id:String(n),sponsored:true})).concat([{slug:'organic',id:'5',sponsored:false}]);
 assert.deepEqual(alternateAdvertisers(posts).map(p=>p.id),['0','2','3','1','4','5']);
});

import {startFeedAt} from '../../src/promotion-order.ts';
test('opening a card starts the feed at that result and preserves all filtered entries',()=>{
 const entries=['a','c','d'].map(id=>({id}));
 const key=entry=>entry.id;
 assert.deepEqual(startFeedAt(entries,'c',key).map(key),['c','d','a']);
 assert.equal(startFeedAt(entries,'filtered-out',key),entries);
 assert.equal(startFeedAt(entries,undefined,key),entries);
 assert.deepEqual(entries.map(key),['a','c','d']);
});

test('welcome email follows explicit consent and only the first account write',async()=>{
 for(const language of ['es','en']){
  const sent=[],user={id:'new'},p={language,name:'Test',email:'new@example.invalid',password:'a sufficiently long password',phone:'7875550199',municipality:'Arecibo',territory:'PR',acceptedTerms:true,adult:true,policyVersion:CONSUMER_POLICY_VERSION};
  let written=false;
  const handler=consumerRegistration({settings:async()=>({disableSignup:false}),signup:async()=>user,verifyExisting:async()=>user,
   recordConsent:async()=>{const modified=!written;written=true;return {modified}},welcome:async mail=>sent.push(mail)});
  assert.equal((await handler(request({...p,adult:false}))).status,400);
  assert.equal(written,false);
  for(const action of ['signup','complete'])assert.equal((await handler(request({...p,action}))).status,202);
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,p.email);
  assert.equal(sent[0].language,language);
  assert.ok(!sent[0].text.includes(p.password));
 }
});

test('verified shared accounts enter the profile only after successful registration',async()=>{
 const sent=[];
 const handler=consumerRegistration({settings:async()=>({disableSignup:false}),
  verifyExisting:async()=>({id:'registered',confirmedAt:'2026-12-12'}),
  recordConsent:async()=>({modified:true}),welcome:async mail=>sent.push(mail)});
 const data={action:'complete',language:'es',name:'QA',email:'new@example.invalid',password:'fixture',phone:'7875550199',municipality:'Arecibo',territory:'PR',acceptedTerms:true,adult:true,policyVersion:CONSUMER_POLICY_VERSION};
 const result=await handler(request(data));
 assert.equal(result.status,201);
 assert.deepEqual(await result.json(),{ok:true,confirmationRequired:false});
 assert.equal(sent.length,1);
 assert.match(sent[0].subject,/bienvenida/);
});

test('catalog likes are private, tenant scoped, revision checked and removable after unpublishing',async()=>{
 const store=memory(),user={id:'consumer'},key=consumerKey(user.id);
 await store.setJSON(key,{consent:{version:CONSUMER_POLICY_VERSION},revision:0,likedPromotions:['promo']},{onlyIfNew:true});
 const like=(patch={},business=site())=>updateConsumer(store,user,{action:'like_item',siteId:'test-business',slug:'test-business',itemId:'service',saved:true,revision:0,...patch},async()=>business);
 await assert.rejects(like({siteId:'foreign'}),{status:404});
 await assert.rejects(like({itemId:'hidden'}),{status:404});
 await assert.rejects(like({},site({features:{services:false}})),{status:404});
 await like();
 await assert.rejects(like(),{status:409});
 const p=await like({revision:1});
 assert.deepEqual(p.likedItems,[{siteId:'test-business',itemId:'service'}]);
 assert.deepEqual(p.likedPromotions,['promo']);
 assert.equal(await store.get(consumerKey('other')),null);
 const cards=await likedPage(p,0,async()=>site({slug:'changed'}));
 assert.equal(cards[0].card.slug,'changed');
 assert(!JSON.stringify(cards).includes('SECRET'));
 assert.equal((await likedPage(p,0,async()=>null))[0].card,null);
 assert.deepEqual((await like({revision:2,saved:false},null)).likedItems,[]);
});

test('directory searches prices across all public catalog items, including beyond the default preview',()=>{
 const catalog=Array.from({length:14},(_,i)=>({id:'svc'+i,name:i===13?'Haircut':'Other service '+i,type:'service',active:true,price:i===13?20:100}));
 const business=site({catalog});
 assert.deepEqual(directoryEntry(business,'','',{min:'15',max:'25'}).services.map(i=>i.id),['svc13']);
 assert.deepEqual(directoryEntry(business,'Other','',{max:'25'}).services,[]);
});

test('registration contact is private, scoped and erased with the profile',async()=>{
 const store=memory(),user={id:'contact-qa'};
 const consent=consumerConsent({adult:true,acceptedTerms:true,policyVersion:CONSUMER_POLICY_VERSION});
 await recordConsumerConsent(store,user,consent,'QA',{phone:'(787) 555-0199',municipality:'Arecibo',territory:'PR'});
 assert.equal(publicConsumer(await store.get(consumerKey(user.id)),user).phone,'+17875550199');
 assert.equal(publicConsumer(await store.get(consumerKey(user.id)),user).municipality,'Arecibo');
 await updateConsumer(store,user,{action:'delete_profile',revision:0,confirmation:'DELETE PROFILE'},async()=>site());
 assert.equal((await store.get(consumerKey(user.id))).phone,undefined);
});

test('directory exposes map points only for explicit public business locations',()=>{
 const entry=directoryEntry(site({business:{name:'Public business',address:'San Juan',mapsUrl:'https://maps.google.com/?q=18.45,-66.1',locations:[]},consumer:{address:'PRIVATE ADDRESS'}}));
 assert.deepEqual(entry.locations[0].point,{lat:18.45,lng:-66.1});
 assert.doesNotMatch(JSON.stringify(entry),/PRIVATE ADDRESS/);
 const viewport=directoryEntry(site({business:{name:'Test',locations:[{address:'San Juan',mapsUrl:'https://www.google.com/maps/@18.45,-66.1,15z'}]}}));
 assert.equal(viewport.locations[0].point,undefined);
});

import {normalizeClientSection} from '../functions/client-admin.mjs'
import {publicClientSite} from './client-store.mjs'
import {sanitizeBuilderRequest} from './builder-request.mjs'
import {sanitizeFactoryProposal} from '../functions/builder-ai.mjs'
test('mobile coverage protects stored storefronts through unrelated edits and restores them for hybrid service',()=>{
 const s=site()
 s.business.address='PRIVATE STREET'
 s.business.locations[0].address='PRIVATE STREET'
 s.business=normalizeClientSection(s,'business',{serviceMode:'mobile',serviceMunicipalities:['Ponce','Ponce']})
 s.business=normalizeClientSection(s,'business',{phone:'7875550100'})
 assert.deepEqual(directoryEntry(s).serviceMunicipalities,['Ponce'])
 assert.deepEqual(directoryEntry(s).locations,[])
 assert.doesNotMatch(JSON.stringify(publicClientSite(s)),/PRIVATE STREET|maps\.google/)
 s.business=normalizeClientSection(s,'business',{serviceMode:'hybrid'})
 assert.equal(directoryEntry(s).locations[0].address,'PRIVATE STREET')
})
test('online coverage, explicit clearing and invalid selections',()=>{
 const update=value=>normalizeClientSection(site(),'business',value)
 assert.equal(update({serviceMode:'online',internationalService:true}).serviceMunicipalities.length,78)
 assert.deepEqual(update({serviceMode:'local',serviceMunicipalities:['Ponce']}).serviceMunicipalities,[])
 for(const mode of ['mobile','online','hybrid','other'])assert.throws(()=>update({serviceMode:mode,serviceMunicipalities:[]}),{status:400})
 assert.throws(()=>update({serviceMode:'mobile',serviceMunicipalities:['Other']}),{status:400})
})
test('builder and partial Factory proposals retain mobile coverage',()=>{
 const business={name:'Test',contactName:'Owner',email:'qa@example.invalid',serviceMode:'mobile',serviceMunicipalities:['Ponce']}
 const result=sanitizeBuilderRequest({draftId:'a'.repeat(22),orderData:{business,payments:{methods:{inPerson:true}}}})
 assert.equal(result.business.serviceMode,'mobile')
 assert.deepEqual(sanitizeFactoryProposal({business},{partial:true}).business.serviceMunicipalities,['Ponce'])
})

test('a business pin reaches the public page and the directory, never a hidden address',()=>{
 const pin={lat:18.47,lng:-66.72},base={...site(),features:{maps:true}};
 const save=(value,current=base)=>({...current,business:normalizeClientSection(current,'business',value)});
 let shop=save({address:'Arecibo, PR',mapsUrl:'https://maps.google.com/?q=18.2,-65.4',point:pin,locations:[{id:'a',name:'Main',address:'Arecibo, PR',mapsUrl:'',point:pin},{id:'b',name:'Other',address:'Arecibo, PR',mapsUrl:'',point:{lat:40,lng:-74}}]});
 assert.deepEqual(publicClientSite(shop).business.point,pin);
 assert.deepEqual(directoryEntry(shop).locations.map(l=>l.point),[pin,undefined]);
 // A partial edit leaves the pin; null removes it.
 assert.deepEqual(save({phone:'787-555-0100'},shop).business.point,pin);
 assert.equal(publicClientSite(save({point:null},shop)).business.point,undefined);
 assert.deepEqual(directoryEntry(save({locations:[],address:'',mapsUrl:''},shop)).locations[0].point,pin);
 shop=save({serviceMode:'mobile',serviceMunicipalities:['Ponce']},shop);
 assert.doesNotMatch(JSON.stringify(publicClientSite(shop)),/18\.47/);
});
