import {placePoint,pointMapsUrl,safeMapsUrl} from '../../shared/public-business-point.mjs';
import {publicClientSite} from './client-store.mjs';
import crypto from 'node:crypto';
import {clientCommerceStore,getClientSiteBySlug} from './client-store.mjs';
import {discoverableSite,directoryEntry} from './marketplace.mjs';
import {withBookingLock} from './booking-lock.mjs';
export const adKey=id=>`marketplace-ads/${id}.json`;
export const offerKey='marketplace-ad-offer.json';
export const adFail=(message,status=400)=>Object.assign(new Error(message),{status});
export const adId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
export function adText(value,min,max){if(typeof value!=='string'||value.trim().length<min||value.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f<>]/.test(value))throw adFail('Invalid advertisement text.');return value.trim()}
export async function saveAd(store,row,saved,revision){if(!Number.isSafeInteger(revision)||revision!==(saved?.data?.revision||0))throw adFail('Campaign changed; reload.',409);if(saved&&!saved.etag)throw adFail('Concurrency unavailable.',503);const next={...row,revision:revision+1};const r=await store.setJSON(adKey(row.id),next,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});if(!r.modified)throw adFail('Campaign changed; reload.',409);return next}
export function validOffer(value){return Boolean(value&&value.enabled===true&&value.approved===true&&value.taxReviewed===true&&typeof value.version==='string'&&Number.isSafeInteger(value.amount)&&value.amount>=100&&value.amount<=10000000&&Number.isInteger(value.days)&&value.days>=1&&value.days<=90&&typeof value.terms==='string'&&value.terms.length>=30&&value.terms.length<=2000)}
export async function adRows(store){const rows=[];let n=0;for await(const page of store.list({prefix:'marketplace-ads/',paginate:true}))for(const blob of page.blobs||[]){if(++n>1000)throw adFail('Campaign listing limit; contact support.',503);const r=await store.get(blob.key,{type:'json'});if(r&&adId(r.id)&&blob.key===adKey(r.id))rows.push(r)}return rows.sort((a,b)=>b.createdAt-a.createdAt)}
export function mediaView(row,query=''){
 return (row.media||[]).map(({type,coverTime},index)=>({type,coverTime,url:'/.netlify/functions/marketplace-ad-media?id='+row.id+'&index='+index+query}));
}
// Interpret old records only at the read boundary. Never republish a formerly
// restricted campaign or rewrite a historical payment as part of a read.
export function campaignState(row){
 if(!row)return 'unavailable';
 if(row.campaignVersion===2 && !Object.hasOwn(row,'moderation'))return row.status;
 if(row.status==='pending_review'||row.status==='rejected')return 'archived';
 if(row.moderation!=='approved'){
  return ['paused','payment_reversed','cancelled'].includes(row.status)?row.status:'archived';
 }
 if(row.status==='approved')return row.checkoutId||row.checkoutParameters?'checkout_pending':'draft';
 return row.status;
}
export function activePlacement(row,now=Date.now()){
 return campaignState(row)==='paid'&&Number.isFinite(row.paidAt)&&row.paidAt>0&&
   row.paidAt<=now&&Number.isFinite(row.endsAt)&&now<row.endsAt;
}
export function discardablePlacement(row){
 return (campaignState(row)==='draft'||row.status==='pending_review')&&
   !row.paidAt&&!row.checkoutId&&!row.checkoutParameters&&!row.paymentIntentId;
}
export function publicAdLocations(row){
 if(row.kind!=='external'||!row.publicLocation||typeof row.publicLocation!=='object')return [];
 const address=typeof row.publicLocation.address==='string'?row.publicLocation.address.trim().slice(0,350):'',point=placePoint(row.publicLocation),mapsUrl=safeMapsUrl(row.publicLocation.mapsUrl);
 if(!address&&!point&&!mapsUrl)return [];
 return [{name:row.brand,address,mapsUrl:pointMapsUrl(point)||mapsUrl,municipalities:row.municipality?[row.municipality]:[],...(point?{point}:{})}];
}
export async function publicAds(store=clientCommerceStore(),getSite=getClientSiteBySlug,now=Date.now(),all=false){
 const rows=await adRows(store),ads=[];for(const row of rows){if(!activePlacement(row,now))continue;if(row.kind==="external"){ads.push({locations:publicAdLocations(row),advertiserKey:crypto.createHash("sha256").update(String(row.siteId||row.brand||row.id)).digest("hex"),media:mediaView(row),destination:row.destination||null,cta:row.cta,promotion:row.promotion||null,id:row.id,title:row.title,body:row.body,brand:row.brand,category:row.category,municipalities:row.municipality?[row.municipality]:[],sponsored:true,startsAt:row.paidAt,endsAt:row.endsAt});continue}const site=await getSite(row.slug);if(!discoverableSite(site)||site.siteId!==row.siteId)continue;const business=directoryEntry(site);
 const linkedItem=row.destination?.startsWith('/sites/')?new URLSearchParams(row.destination.split('?')[1]).get('item'):null;
 const item=linkedItem&&publicClientSite(site).catalog.find(i=>i.id===linkedItem);
 ads.push({...(item?{catalogItem:{id:item.id,type:item.type,price:item.price}}:{}),keywords:item?[item.name,item.nameEs,item.nameEn].join(' '):'',media:mediaView(row),destination:row.destination||null,cta:row.cta,promotion:row.promotion||null,id:row.id,title:row.title,body:row.body,sponsored:true,startsAt:row.paidAt,endsAt:row.endsAt,business})}if(all||!ads.length)return ads;const offset=Math.floor(now/60000)%ads.length;return [...ads.slice(offset),...ads.slice(0,offset)].slice(0,3)
}
export async function adCheckout({store,row,stripe,origin,clock=Date.now}){
 // Persist exact request parameters before Stripe. Recovery reuses the same key/parameters.
 return withBookingLock(store,`locks/marketplace-ad/${row.id}`,async()=>{
  let saved=await store.getWithMetadata(adKey(row.id),{type:'json'}),current=saved?.data;if(!current||!['draft','checkout_pending'].includes(campaignState(current)))throw adFail('Campaign is not ready for payment.',409);
  if(current.checkoutId){const session=await stripe.checkout.sessions.retrieve(current.checkoutId);if(session.status==='open')return session;if(session.payment_status==='paid'||session.status==='complete')throw adFail('Payment awaiting server confirmation.',409);throw adFail('Checkout expired; request administrative review.',409)}
  if(current.checkoutCreatedAt&&clock()-current.checkoutCreatedAt>=23*3600000)throw adFail('Uncertain checkout requires review.',409);
  if(!current.checkoutParameters){
   const suffix=[...crypto.randomBytes(8)].map(n=>String.fromCharCode(97+n%26)).join('');
   const returnPath=current.kind==='external'?'/cuenta':'/client-admin';
   const parameters={mode:'payment',line_items:[{price_data:{currency:'usd',unit_amount:current.offer.amount,product_data:{name:`WebFactory sponsored placement · ${current.offer.days} days`}},quantity:1}],metadata:{webfactory_ad_id:current.id,webfactory_site_id:current.siteId},payment_intent_data:{metadata:{webfactory_ad_id:current.id,webfactory_site_id:current.siteId}},client_reference_id:current.id,success_url:`${origin}${returnPath}?marketplaceAd=${current.id}`,cancel_url:`${origin}${returnPath}?marketplaceAd=${current.id}`,integration_identifier:`webfactory_ad_${suffix}`,custom_text:{submit:{message:current.offer.terms.slice(0,1000)}}};
   current=await saveAd(store,{...current,status:'checkout_pending',checkoutCreatedAt:clock(),checkoutParameters:parameters},saved,current.revision);saved=await store.getWithMetadata(adKey(row.id),{type:'json'});
  }
  const session=await stripe.checkout.sessions.create(current.checkoutParameters,{idempotencyKey:`marketplace-ad-${current.id}`});if(!session.id||!session.url)throw adFail('Checkout unavailable.',503);
  await saveAd(store,{...current,checkoutId:session.id},saved,current.revision);return session;
 });
}
export function isAdEvent(event){if(['charge.refunded','charge.dispute.created'].includes(event?.type))return true;return ['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired'].includes(event?.type)&&Boolean(event?.data?.object?.metadata?.webfactory_ad_id)}
export async function settleAdEvent(event,store=clientCommerceStore(),now=Date.now()){
 if(['charge.refunded','charge.dispute.created'].includes(event.type)){
  const object=event.data.object,intent=typeof object.payment_intent==='string'?object.payment_intent:object.payment_intent?.id;
  const row=(await adRows(store)).find(r=>r.paymentIntentId&&r.paymentIntentId===intent);if(!row)return {ignored:true};if(event.livemode!==false)throw adFail('Sandbox event required.',409);
  return withBookingLock(store,`locks/marketplace-ad/${row.id}`,async()=>{const saved=await store.getWithMetadata(adKey(row.id),{type:'json'});if(saved?.data?.status==='payment_reversed')return {id:row.id,status:'payment_reversed'};await saveAd(store,{...saved.data,status:'payment_reversed',reversalAt:now,reversalType:event.type},saved,saved.data.revision);return {id:row.id,status:'payment_reversed'}});
 }
 if(event.livemode!==false)throw adFail('Sandbox event required.',409);
 const session=event.data.object,id=session.metadata?.webfactory_ad_id;if(!adId(id))throw adFail('Invalid campaign reference.');
 return withBookingLock(store,`locks/marketplace-ad/${id}`,async()=>{
  const saved=await store.getWithMetadata(adKey(id),{type:'json'}),row=saved?.data;if(!row)throw adFail('Campaign unavailable.',503);
  if(session.client_reference_id!==id||session.metadata.webfactory_site_id!==row.siteId||session.currency!=='usd'||session.amount_total!==row.offer.amount||session.mode!=='payment'||row.checkoutId&&row.checkoutId!==session.id)throw adFail('Campaign payment mismatch.',409);
  if(row.status==='paid'||row.status==='paused'||row.status==='payment_reversed')return {id,status:row.status};
  if(!['checkout_pending','payment_failed','expired'].includes(campaignState(row)))throw adFail('Campaign payment needs review.',409);
  if(session.payment_status==='paid'&&session.status==='complete'){
   const paymentIntent=typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id;if(typeof paymentIntent!=='string'||!paymentIntent.startsWith('pi_'))throw adFail('Payment reference unavailable.',409);
   const next=await saveAd(store,{...row,status:'paid',checkoutId:session.id,paymentIntentId:typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id,paidAt:now,endsAt:now+row.offer.days*86400000},saved,row.revision);return{id,status:next.status};
  }
  if(event.type==='checkout.session.async_payment_failed'||event.type==='checkout.session.expired'){
   const next=await saveAd(store,{...row,status:event.type.endsWith('expired')?'expired':'payment_failed',checkoutId:session.id},saved,row.revision);return{id,status:next.status};
  }return {id,status:row.status};
 });
}
