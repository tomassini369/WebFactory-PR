import {createHash} from 'node:crypto';
import {experienceReviews} from './experience-reviews.mjs';
import {withReviewExperiences,experienceId,experiencePrefix} from './review-experiences.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReviewsHandler} from '../functions/marketplace-reviews.mjs';
import {createAdsHandler} from '../functions/marketplace-ads.mjs';
import {adKey,offerKey,adCheckout,settleAdEvent,publicAds,validOffer} from './marketplace-ads.mjs';
import {updateConsumer,consumerKey,publicConsumer} from './marketplace.mjs';
import {CONSUMER_POLICY_VERSION} from './consumer-policy.mjs';
function memory(){const rows=new Map();let seq=0;return {rows,get:async k=>rows.get(k)?.data||null,getWithMetadata:async k=>rows.get(k)||null,setJSON:async(k,v,o={})=>{const old=rows.get(k);if(o.onlyIfNew&&old||o.onlyIfMatch&&o.onlyIfMatch!==old?.etag)return {modified:false};rows.set(k,{data:structuredClone(v),etag:String(++seq)});return{modified:true}},delete:async k=>rows.delete(k),async *list({prefix}){yield{blobs:[...rows.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))}}}}
const business={siteId:'tenant-a',slug:'tenant-a',status:'active',business:{name:'Fixture',locations:[]},servicePlan:{billingModel:'complimentary'},members:[{email:'owner@example.invalid',userId:'owner',role:'owner'}],catalog:[]};
const consumer={id:'consumer',email:'consumer@example.invalid',confirmedAt:'2026-01-01'};
const request=(payload,query='',method=payload?'POST':'GET',origin='https://preview.example')=>new Request('https://preview.example/.netlify/functions/test'+query,{method,headers:{Origin:origin,'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})});
const active={status:'active',name:'Private name',municipality:'Arecibo',favorites:[],following:[],revision:0,consent:{version:CONSUMER_POLICY_VERSION}};
const id='11111111-1111-4111-8111-111111111111',now=1000000000;
async function fixture(){const db=memory(),profiles=memory();await profiles.setJSON(consumerKey(consumer.id),active);let actor=consumer;const denied=()=>{throw Object.assign(Error('Forbidden'),{status:403})};const handler=createReviewsHandler({store:()=>db,profiles:()=>profiles,user:async()=>actor,admin:async()=>actor.id==='admin'?actor:denied(),site:async slug=>slug===business.slug?business:null,clock:()=>now});return {db,profiles,handler,setActor:a=>actor=a}}
test('following is private, independent of favorites, CAS protected and removed by deletion/minor restriction',async()=>{
 const db=memory();await db.setJSON(consumerKey(consumer.id),active);let p=await updateConsumer(db,consumer,{action:'follow',slug:'tenant-a',saved:true,revision:0},async()=>business);assert.deepEqual(p.following,['tenant-a']);assert.deepEqual(p.favorites,[]);
 await assert.rejects(updateConsumer(db,consumer,{action:'follow',slug:'hidden',saved:true,revision:1},async()=>({...business,status:'preview'})),{status:404});
 await assert.rejects(updateConsumer(db,consumer,{action:'follow',slug:'tenant-a',saved:false,revision:0},async()=>business),{status:409});
 p=await updateConsumer(db,consumer,{action:'minor_review',confirmation:'REVIEW MINOR',revision:1},async()=>business);assert.deepEqual(p.following,[]);assert.deepEqual((await db.get(consumerKey(consumer.id))).following,[]);assert.deepEqual(publicConsumer(await db.get(consumerKey(consumer.id)),consumer).following,[]);
});
const submission={slug:'tenant-a',action:'submit',revision:0,alias:'Public alias',rating:1,text:'This was my actual experience with this fixture service.',experienced:true,independent:true};
// Historical rows remain withdrawable but cannot be submitted as new reviews.
async function legacyFixture(){
 const f=await fixture(),id=createHash('sha256').update(business.slug+':'+consumer.id).digest('hex');
 await f.db.setJSON('marketplace-reviews/'+business.slug+'/'+id+'.json',{id,slug:business.slug,authorKey:consumerKey(consumer.id),status:'pending',revision:0});
 return f;
}
test('legacy submissions and manual publication cannot bypass transaction verification',async()=>{
 const f=await legacyFixture();assert.equal((await f.handler(request(submission))).status,403);
 const mine=await(await f.handler(request(null,'?slug=tenant-a&scope=mine'))).json();assert.equal(mine.review.status,'pending');
 const promote={slug:'tenant-a',action:'moderate',id:mine.review.id,revision:0,decision:'publish',reviewed:true};
 assert.equal((await f.handler(request(promote))).status,403);
 f.setActor({id:'admin'});
 assert.equal((await f.handler(request(promote))).status,409);
 assert.equal((await(await f.handler(request(null,'?slug=tenant-a'))).json()).count,0);
});
test('legacy review withdrawal retains ownership, CSRF and stale revision checks',async()=>{
 const f=await legacyFixture(),withdraw={slug:'tenant-a',action:'withdraw',revision:0};
 assert.equal((await f.handler(request(withdraw,'','POST','https://evil.invalid'))).status,403);
 f.setActor({id:'owner',email:'owner@example.invalid',confirmedAt:'yes'});
 await f.profiles.setJSON(consumerKey('owner'),active);
 assert.equal((await f.handler(request(withdraw))).status,404);
 f.setActor(consumer);
 assert.equal((await f.handler(request({...withdraw,revision:1}))).status,409);
 assert.equal((await f.handler(request(withdraw))).status,200);
 const mine=await(await f.handler(request(null,'?slug=tenant-a&scope=mine'))).json();assert.equal(mine.review.text,'');assert.equal(mine.review.status,'withdrawn');
});
const offer={enabled:true,approved:true,taxReviewed:true,version:'fixture-approved',amount:500,days:7,terms:'Synthetic test terms only; no public price approved.'};
async function adFixture(){const db=memory();let actor='owner',created=0;const handler=createAdsHandler({store:()=>db,admin:async()=>{if(actor!=='admin')throw Object.assign(Error('Admin required'),{status:403});return{id:'admin'}},owner:async siteId=>{if(siteId!=='tenant-a')throw Object.assign(Error('Tenant denied'),{status:403});return{user:consumer,site:business}},site:async slug=>slug===business.slug?business:null,clock:()=>now,uuid:()=>id,safe:()=>{},stripeFactory:()=>({checkout:{sessions:{create:async()=>{created++;return{id:'cs_test',url:'https://checkout.stripe.com/c/pay/test'}}}}})});return{db,handler,admin:()=>actor='admin',created:()=>created}}
test('advertising requires approved commercial terms, owner access and payment; public feed hides unpaid/unpublished/expired',async()=>{
 const f=await adFixture(),apply={siteId:'tenant-a',slug:'tenant-a',action:'apply',offerVersion:offer.version,accepted:true,title:'Fixture ad',body:'Synthetic ad description.'};
 assert.equal(validOffer(null),false);assert.equal((await f.handler(request(apply))).status,409);assert.equal((await f.handler(request({...apply,siteId:'tenant-b'}))).status,403);
 await f.db.setJSON(offerKey,offer);assert.equal((await f.handler(request(apply))).status,200);assert.equal((await f.db.get(adKey(id))).status,'draft');assert.equal((await f.handler(request({siteId:'tenant-a',action:'checkout',id,revision:1}))).status,200);assert.equal(f.created(),1);assert.deepEqual(await publicAds(f.db,async()=>business,now),[]);
 f.admin();assert.equal((await f.handler(request({scope:'admin',action:'moderate',id,revision:1,decision:'approve',reason:'Content reviewed for fixture compliance.',reviewed:true}))).status,400);
 assert.equal((await f.handler(request({siteId:'tenant-b',action:'checkout',id,revision:2}))).status,403);
 assert.deepEqual(await publicAds(f.db,async()=>({...business,status:'suspended'}),now),[]);
});
test('durable ad checkout recovers the same exact Stripe parameters after a lost response',async()=>{
 const db=memory();const row={id,siteId:'tenant-a',slug:'tenant-a',status:'approved',moderation:'approved',offer,revision:1,createdAt:now};await db.setJSON(adKey(id),row);const calls=[];
 const stripe={checkout:{sessions:{create:async(p,o)=>{calls.push({p:structuredClone(p),o});if(calls.length===1)throw Error('lost response');return{id:'cs_test',url:'https://checkout.stripe.com/c/pay/test'}}}}};
 await assert.rejects(adCheckout({store:db,row,stripe,origin:'https://preview.example',clock:()=>now}));assert((await db.get(adKey(id))).checkoutParameters);
 await adCheckout({store:db,row,stripe,origin:'https://changed.invalid',clock:()=>now+1});assert.deepEqual(calls[0],calls[1]);assert.equal(calls[0].p.line_items[0].price_data.unit_amount,500);assert(!JSON.stringify(calls[0]).includes('changed.invalid'));assert(!('payment_method_types' in calls[0].p));
});
test('signed payment fulfillment is idempotent, verifies amount/tenant/session and hides refunded/disputed placements',async()=>{
 const db=memory(),row={id,siteId:'tenant-a',slug:'tenant-a',title:'Fixture ad',body:'Fixture only',status:'checkout_pending',moderation:'approved',offer,revision:1,createdAt:now,checkoutId:'cs_test'};await db.setJSON(adKey(id),row);
 const session={id:'cs_test',mode:'payment',client_reference_id:id,currency:'usd',amount_total:500,payment_status:'paid',status:'complete',payment_intent:'pi_test',metadata:{webfactory_ad_id:id,webfactory_site_id:'tenant-a'}};
 const event={livemode:false,type:'checkout.session.completed',data:{object:session}};
 for(const patch of [{amount_total:1},{currency:'eur'},{id:'cs_other'},{metadata:{webfactory_ad_id:id,webfactory_site_id:'tenant-b'}}])await assert.rejects(settleAdEvent({...event,data:{object:{...session,...patch}}},db,now));
 await settleAdEvent(event,db,now);await settleAdEvent(event,db,now+100);assert.equal((await db.get(adKey(id))).paidAt,now);assert.equal((await publicAds(db,async()=>business,now)).length,1);assert.deepEqual(await publicAds(db,async()=>business,now+8*86400000),[]);
 await settleAdEvent({livemode:false,type:'charge.refunded',data:{object:{payment_intent:'pi_test'}}},db,now+1);assert.deepEqual(await publicAds(db,async()=>business,now+2),[]);await settleAdEvent(event,db,now+3);assert.equal((await db.get(adKey(id))).status,'payment_reversed');
});

test('review reports are private, idempotent and never suppress a negative review automatically',async()=>{
 const f=await legacyFixture(),mine=(await(await f.handler(request(null,'?slug=tenant-a&scope=mine'))).json()).review;
 await f.db.setJSON('marketplace-reviews/'+business.slug+'/'+mine.id+'.json',{id:mine.id,slug:business.slug,authorKey:consumerKey(consumer.id),status:'published',rating:1,revision:1});
 assert.equal((await(await f.handler(request(null,'?slug=tenant-a'))).json()).count,1);
 await updateConsumer(f.profiles,consumer,{action:'delete_profile',confirmation:'DELETE PROFILE',revision:0},async()=>business);
 await updateConsumer(f.profiles,consumer,{action:'accept_policy',adult:true,acceptedTerms:true,policyVersion:CONSUMER_POLICY_VERSION,revision:1},async()=>business);
 assert.equal((await(await f.handler(request(null,'?slug=tenant-a'))).json()).count,0);assert.equal((await f.profiles.get(consumerKey(consumer.id))).reviewEpoch,1);
});
test('an unpaid campaign may be canceled with revision checks and never creates a Stripe charge',async()=>{
 const f=await adFixture();await f.db.setJSON(adKey(id),{id,siteId:'tenant-a',slug:'tenant-a',status:'approved',moderation:'approved',revision:1,offer});assert.equal((await f.handler(request({siteId:'tenant-a',action:'cancel_unpaid',id,revision:0}))).status,409);assert.equal((await f.handler(request({siteId:'tenant-a',action:'cancel_unpaid',id,revision:1}))).status,200);assert.equal((await f.db.get(adKey(id))).status,'cancelled');assert.equal(f.created(),0);
});

test('external advertiser uses own identity, accepted offer and verified sandbox payment', async () => {
 const db=memory(), profiles=memory();
 let actor=consumer, parameters;
 const handler=createAdsHandler({
  store:()=>db, profiles:()=>profiles, consumer:async()=>actor, admin:async()=>({id:'admin'}),
  clock:()=>now, uuid:()=>id, safe:()=>{}, stripeFactory:()=>({checkout:{sessions:{
   create:async input=>{parameters=input;return {id:'cs_test_external',url:'https://checkout.stripe.com/c/pay/test'}}
  }}})
 });
 const apply={scope:'advertiser',action:'apply',brand:'Faro QA',municipality:'Arecibo',category:'barberias',title:'Fixture ad',body:'External brand campaign.',accepted:true,offerVersion:offer.version,siteId:'tenant-a'};
 await db.setJSON(offerKey,offer);
 assert.equal((await handler(request(apply))).status,403);
 await profiles.setJSON(consumerKey(actor.id),active);
 assert.equal((await handler(request({...apply,municipality:"Unknown"}))).status,400);
 assert.equal((await handler(request({...apply,category:"Unknown"}))).status,400);
 for(const publicLocation of [{address:'',mapsUrl:'https://evil.invalid/maps'},{address:'',mapsUrl:'',point:{lat:40,lng:-74}}])assert.equal((await handler(request({...apply,publicLocation}))).status,400);
 assert.equal((await handler(request({...apply,publicLocation:{address:'',mapsUrl:'https://maps.app.goo.gl/abc',point:{lat:18.47,lng:-66.72}}}))).status,200);
 const row=await db.get(adKey(id));
 assert.deepEqual(row.publicLocation,{address:'',mapsUrl:'https://maps.app.goo.gl/abc',point:{lat:18.47,lng:-66.72}});
 assert.notEqual(row.siteId,'tenant-a');
 actor={...consumer,id:'second'};
 await profiles.setJSON(consumerKey(actor.id),active);
 assert.equal((await handler(request({scope:'advertiser',action:'cancel_unpaid',siteId:row.siteId,id,revision:1}))).status,404);
 actor=consumer;
 assert.deepEqual(await publicAds(db,undefined,now),[]);
 assert.equal((await handler(request({scope:'admin',action:'moderate',id,revision:1,decision:'approve',reason:'Reviewed the external brand copy.',reviewed:true}))).status,400);
 assert.equal((await handler(request({scope:'advertiser',action:'checkout',id,revision:1}))).status,200);
 assert.match(parameters.success_url,/\/cuenta\?/);
 await settleAdEvent({type:'checkout.session.completed',livemode:false,data:{object:{id:'cs_test_external',metadata:parameters.metadata,client_reference_id:id,currency:'usd',amount_total:offer.amount,mode:'payment',payment_status:'paid',status:'complete',payment_intent:'pi_external'}}},db,now);
 const [placement]=await publicAds(db,undefined,now);
 assert.equal(placement.brand,apply.brand);
 assert.equal(placement.sponsored,true);
 assert.equal(placement.siteId,undefined);
 assert.equal(placement.createdBy,undefined);
});

test('promotion discovery combines bilingual category, municipality and offer terms',async()=>{
 const {matchesDiscovery,emptyMarketplaceFilters}=await import('../../src/marketplace-model.ts');
 const fields={category:'barberias',municipalities:['Arecibo','Ponce'],text:'Faro · Corte clásico'};
 for(const q of ['BARBERÍAS en Arecibo','barbershops in Ponce','corte clasico','Faro'])
  assert.ok(matchesDiscovery({...emptyMarketplaceFilters,q},fields));
 assert.equal(matchesDiscovery({...emptyMarketplaceFilters,q:'barberías en Caguas'},fields),false);
 assert.equal(matchesDiscovery({...emptyMarketplaceFilters,municipio:'Arecibo'},{text:'Legacy'}),false);
});

test('completed visit authenticates the reviewer, publishes once and isolates the conversation',async()=>{
 const f=await fixture();
 assert.equal((await f.handler(request(submission))).status,403);
 const db=withReviewExperiences(f.db),tx={kind:'booking',transactionId:'visit',siteId:business.siteId,customer:{email:consumer.email},status:'confirmed',updatedAt:'2026-12-01'};
 const key='tenant-a/bookings/visit.json';
 const access={db,profiles:f.profiles,user:async()=>consumer,getSite:async()=>business,owner:async()=>({site:business,membership:{role:'owner'}})};
 const call=(input,method='GET')=>experienceReviews({...access,input:{scope:'experiences',...input},method});
 await db.setJSON(key,tx);assert.deepEqual((await call({})).experiences,[]);
 await db.setJSON(key,{...tx,status:'completed'});const [visit]=(await call({})).experiences;
 assert.equal(visit.id,experienceId(business.siteId,'booking','visit'));assert.equal(visit.review,null);
 const post={...submission,action:'publish',id:visit.id};
 await call(post,'POST');await assert.rejects(call(post,'POST'),{status:409});
 const owner={scope:'owner',siteId:business.siteId,id:visit.id};
 await call({...owner,action:'reply',text:'Gracias por tu visita.',revision:1},'POST');
 await call({...owner,action:'message',text:'Private follow-up',messageId:id},'POST');
 assert.equal((await call({id:visit.id})).messages[0].text,'Private follow-up');
 const pub=await(await f.handler(request(null,'?slug=tenant-a'))).json();
 assert.equal(pub.reviews[0].kind,'booking');assert.equal(pub.reviews[0].reply,'Gracias por tu visita.');assert(!JSON.stringify(pub).includes('Private follow-up'));
 await db.setJSON(key,{...tx,status:'cancelled'});assert.deepEqual((await call({})).experiences,[]);
 await assert.rejects(call({id:visit.id}),{status:404});
 assert(!(experiencePrefix(consumer.email).includes(consumer.email)));
});

test('a review discovery outage does not fail a completed transaction write',async()=>{
 const db=memory(),key='tenant-a/orders/paid-qa.json';
 const tx={kind:'order',transactionId:'paid-qa',siteId:business.siteId,customer:{email:consumer.email},status:'completed',updatedAt:'2026-12-01'};
 let attempts=0;
 const set=db.setJSON.bind(db);
 db.setJSON=async(k,v,o)=>{if(k.startsWith('review-experiences/')){attempts++;throw new Error('Fixture index outage');}return set(k,v,o);};
 const result=await withReviewExperiences(db).setJSON(key,tx);
 assert.equal(result.modified,true);
 assert.equal(attempts,2);
 assert.deepEqual(await db.get(key),tx);
});

test('placement totals are PR-local, isolated and independent of campaign revisions',async()=>{
 const {recordAdEvent}=await import('./placement-stats.mjs');
 const db=memory(),profiles=memory();
 let actor=consumer;
 const handler=createAdsHandler({store:()=>db,profiles:()=>profiles,consumer:async()=>actor,clock:()=>now});
 const time=Date.parse('2026-12-13T03:59:59Z');
 const row={id,kind:'external',revision:7,siteId:'advertiser-'+createHash('sha256').update(actor.id).digest('hex'),status:'paid',moderation:'approved',paidAt:time-1000,endsAt:time+2000};
 await db.setJSON(adKey(id),row);
 await profiles.setJSON(consumerKey(actor.id),active);
 assert.equal(await recordAdEvent(db,id,'views',time),true);
 assert.equal(await recordAdEvent(db,id,'clicks',time+1000),true);
 assert.equal(await recordAdEvent(db,id,'clicks',time+2000),false);
 assert.equal(await recordAdEvent(db,id,'status',time),false);
 const read=async()=> (await handler(request(null,'?scope=advertiser'))).json();
 const result=await read();
 assert.equal(result.campaigns[0].revision,7);
 assert.deepEqual(result.campaigns[0].days,{'2026-12-12':{views:1,clicks:0},'2026-12-13':{views:0,clicks:1}});
 assert.equal((await publicAds(db,null,time,true))[0].days,undefined);
 actor={...consumer,id:'other'};
 await profiles.setJSON(consumerKey(actor.id),active);
 assert.deepEqual((await read()).campaigns,[]);
 await db.setJSON(adKey(id),{...row,status:'paused'});
 assert.equal(await recordAdEvent(db,id,'views',time),false);
});


test('an unavailable PR 152 pilot does not hide local PR 154 ads or leak linked status',async()=>{
 const db=memory(),profiles=memory();let actor=consumer,calls=0;
 const accountId='advertiser-'+createHash('sha256').update(actor.id).digest('hex');
 await db.setJSON(adKey(id),{id,kind:'external',siteId:accountId,brand:'Ordinary',title:'Local campaign',municipality:'Arecibo',category:'tiendas',status:'paid',moderation:'approved',paidAt:now-1000,endsAt:now+2000});
 await db.setJSON('marketplace-ad-stats/'+id+'.json',{'2026-12-12':{views:3,clicks:1}});
 for(const id of [actor.id,'other'])await profiles.setJSON(consumerKey(id),active);
 const handler=createAdsHandler({store:()=>db,profiles:()=>profiles,consumer:async()=>actor,clock:()=>now,isPilotConsumer:actor=>actor.id===consumer.id,pilotLookup:async()=>{calls++;throw new DOMException('Preview timed out','TimeoutError')}});
 const get=async(query,host='deploy-preview-154--webfactorypr.netlify.app')=>{
  const result=await handler(new Request('https://'+host+'/.netlify/functions/marketplace-ads'+query));
  assert.equal(result.status,200);return result.json();
 };
 assert.deepEqual((await get('?scope=public&feed=1')).ads.map(ad=>ad.id),[id]);
 const linked=await get('?scope=advertiser');
 assert.equal(linked.linkedPromotion,null);assert.equal(linked.linkedPromotionUnavailable,true);
 assert.deepEqual(linked.campaigns.map(ad=>[ad.id,ad.days]),[[id,{'2026-12-12':{views:3,clicks:1}}]]);
 actor={...consumer,id:'other'};
 const unrelated=await get('?scope=advertiser');
 assert.equal(unrelated.linkedPromotionUnavailable,undefined);assert.deepEqual(unrelated.campaigns,[]);
 await get('?scope=public&feed=1','preview.example');
 assert.equal(calls,2,'Bridge calls are scoped to public placement and the linked account on PR #154');
});

test('expired placements stay in the account and renewal requires a distinct confirmed payment',async()=>{
 const db=memory(),profiles=memory(),sessions=[];
 await profiles.setJSON(consumerKey(consumer.id),active);
 await db.setJSON(offerKey,offer);
 let time=now;
 const handler=createAdsHandler({store:()=>db,profiles:()=>profiles,consumer:async()=>consumer,
  clock:()=>time,safe:()=>{},stripeFactory:()=>({checkout:{sessions:{create:async input=>{
   const session={id:'cs_test_'+sessions.length,metadata:input.metadata,client_reference_id:input.client_reference_id,
    currency:'usd',amount_total:offer.amount,mode:'payment',payment_status:'paid',status:'complete',payment_intent:'pi_'+sessions.length};
   sessions.push(session);
   return {...session,url:'https://checkout.stripe.com/c/pay/test'};
  }}}})});
 const payload={action:'apply',scope:'advertiser',title:'Fixture ad',brand:'Sample',body:'Example ad placement',category:'barberias',municipality:'Arecibo',accepted:true,offerVersion:offer.version,destination:'https://example.com/menu?q=1'};
 for(const destination of ['javascript:void(0)','https://person@example.org','http://example.org']){
  assert.equal((await handler(request({...payload,destination}))).status,400);
 }
 const checkout=async()=>{
  const created=await (await handler(request(payload))).json();
  assert.equal((await db.get(adKey(created.id))).status,'draft');
  assert.equal((await handler(request({scope:'advertiser',action:'checkout',id:created.id,revision:created.revision}))).status,200);
  assert.deepEqual(await publicAds(db,undefined,time),[]);
  return created.id;
 };
 const paid=i=>settleAdEvent({type:'checkout.session.completed',livemode:false,data:{object:sessions[i]}},db,time);
 const first=await checkout();
 await paid(0);
 assert.equal((await publicAds(db,undefined,time))[0].destination,payload.destination);
 time+=offer.days*86400000;
 const second=await checkout();
 assert.notEqual(first,second);
 await paid(0);
 assert.deepEqual(await publicAds(db,undefined,time),[]);
 await paid(1);
 assert.deepEqual((await publicAds(db,undefined,time)).map(x=>x.id),[second]);
 const account=await(await handler(request(null,'?scope=advertiser'))).json();
 assert.equal(account.campaigns.length,2);
 assert.equal(account.campaigns.find(c=>c.id===first).endsAt,time);
});

test('chart counts new saved interactions after successful profile writes and checks the post',async()=>{
 const {recordAdEvent}=await import('./placement-stats.mjs');
 const db=memory(),profiles=memory();
 await profiles.setJSON(consumerKey(consumer.id),{...active,revision:1});
 await db.setJSON(adKey(id),{kind:'external',status:'paid',paidAt:now-1,endsAt:now+1,moderation:'approved'});
 const change=(action,revision,saved=true)=>updateConsumer(profiles,consumer,{action,revision,post:'p-'+id,saved},null,
  (kind,post)=>recordAdEvent(db,id,kind,now,{post}));
 await change('like_promotion',1);
 await change('like_promotion',2);
 await assert.rejects(change('save_promotion',2));
 await change('save_promotion',3);
 await change('save_promotion',4,false);
 assert.equal(await recordAdEvent(db,id,'likes',now,{post:'p-other'}),false);
 assert.equal(await recordAdEvent(db,id,'shares',now),true);
 const days=await db.get('marketplace-ad-stats/'+id+'.json');
 assert.deepEqual(Object.values(days),[{views:0,clicks:0,likes:1,saves:1,shares:1}]);
});

test('only other visitors contribute to each advertising metric',async()=>{
 const {recordAdEvent}=await import('./placement-stats.mjs');
 const db=memory();
 await db.setJSON(adKey(id),{createdBy:'creator',status:'paid',paidAt:now-1,endsAt:now+1,moderation:'approved'});
 for(const kind of ['views','clicks','shares','likes','saves']){
  for(const who of ['creator','other']){
   assert.equal(await recordAdEvent(db,id,kind,now,{viewer:{id:who},post:'p-'+id}),who==='other');
  }
 }
 assert.deepEqual(Object.values(await db.get('marketplace-ad-stats/'+id+'.json')),[{views:1,clicks:1,likes:1,saves:1,shares:1}]);
});
