import {catalogProducts,priceRange as rangeOf,productKey,variantLabel} from '../../shared/variants.mjs';
import {serviceModeOf,withoutStorefront} from '../../shared/service-mode.mjs'
import {BUSINESS_WEEK,daySchedule,isBusinessTime} from '../../shared/business-hours.mjs';
import {placePoint} from '../../shared/public-business-point.mjs';
import {audienceDay} from './marketplace-audience.mjs';
import {normalizeConsumerPhone} from './consumer-contact.mjs';
import {consumerConsent,CONSUMER_POLICY_VERSION} from './consumer-policy.mjs';
import crypto from 'node:crypto';
import {publicClientSite} from './client-store.mjs';
import {siteEntitlement} from './subscription-billing.mjs';
import {hasPriceRange,matchesCatalog,matchesDiscovery,municipalities,normalizeMarketplaceFilters} from '../../src/marketplace-model.ts';

const text=(v,n=160)=>typeof v==='string'?v.trim().slice(0,n):'';
const fold=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const consumerKey=id=>`marketplace/consumers/${crypto.createHash('sha256').update(id).digest('hex')}.json`;
export function discoverableSite(site){
 return Boolean(site&&!site.deletedAt&&['active','trial'].includes(site.status)&&slugPattern.test(site.slug||'')&&siteEntitlement(site).public);
}
function categoryFor(site){
 const value=fold(site.business?.category);
 for(const [id,pattern] of [['barberias',/barber/],['belleza',/beauty|salon|belleza|cosmet|tattoo|tatuaj/],['comida',/restaurant|food|bakery|panader|reposter|comida|cafe|cater|bartend/],['tiendas',/retail|shop|store|tienda/],['bienestar',/health|wellness|salud|bienestar|fitness|gym|gimnas/],['talleres',/auto|carwash|mecan|taller/],['mascotas',/pet|mascot/]])if(pattern.test(value))return id;
 return 'servicios';
}
function addressTowns(address){
 return municipalities.filter(town=>new RegExp(`(?:^|[^a-z])${fold(town)}(?:$|[^a-z])`).test(fold(address)));
}
// Only the already-public business and branch schedules, never employee/calendar data.
function directoryHours(general,branch){
 return Object.fromEntries(BUSINESS_WEEK.flatMap(({en})=>{
  const windows=[daySchedule(general,en),daySchedule(branch,en)].filter(Boolean);
  if(!windows.length)return [];
  if(windows.some(window=>window.enabled===false))return [[en,{enabled:false}]];
  if(windows.some(window=>window.enabled!==true||!isBusinessTime(window.open)||!isBusinessTime(window.close)))return [];
  const open=windows.map(window=>window.open).sort().at(-1),close=windows.map(window=>window.close).sort()[0];
  return [[en,open<close?{enabled:true,open,close}:{enabled:false}]];
 }));
}
const varies=rows=>{const {min,max}=rangeOf(rows);return min!==max};
export function directoryEntry(site,query="",catalogCategory="",priceRange={}){
 if(!discoverableSite(site))return null;
 const pub=publicClientSite(site),b=pub.business;
 const searchable=pub.catalog.filter(item=>pub.features[item.type==="product"?"products":"services"]!==false);
 const serviceMode=serviceModeOf(site.business)
 const sourceLocations=withoutStorefront(serviceMode)?[]:b.locations.length?b.locations:(b.mapsUrl||b.address||b.point)?[{name:b.name,address:b.address,mapsUrl:b.mapsUrl,point:b.point}]:[];
 const locations=sourceLocations.map(l=>{const mapsUrl=safeMap(l.mapsUrl),point=placePoint({point:l.point,mapsUrl});return {id:l.id,municipalities:addressTowns(l.address),name:text(l.name),address:text(l.address,350),mapsUrl,hours:directoryHours(pub.hours,l.hours),...(point?{point}:{})}});
 const mainTowns=addressTowns(b.address);
 const towns=municipalities.filter(town=>locations.some(l=>l.municipalities.includes(town))||mainTowns.includes(town));
 const category=categoryFor(site);
 const businessText=[b.name,b.nameEn,b.nameEs,b.description,b.descriptionEs,b.descriptionEn,b.category].join(' ');
 const serviceMunicipalities=municipalities.filter(town=>Array.isArray(site.business?.serviceMunicipalities)&&site.business.serviceMunicipalities.includes(town));
 const prices=normalizeMarketplaceFilters(priceRange);
 const matchesQuery=item=>matchesDiscovery({q:query,municipio:'',categoria:''},{category,municipalities:towns,serviceMunicipalities,text:[businessText,item.name,item.nameEs,item.nameEn].join(' ')});
 const matching=hasPriceRange(prices)?searchable.filter(item=>matchesCatalog(prices,site.slug,item)&&matchesQuery(item)):catalogCategory===category?searchable:query?searchable.filter(matchesQuery):searchable;
 const products=catalogProducts(matching),items=matching===searchable&&catalogCategory!==category?products.slice(0,12):products;
 return {slug:site.slug,name:text(b.name),nameEn:text(b.nameEn),nameEs:text(b.nameEs),category,categoryLabel:text(b.category),description:text(b.description,400),descriptionEn:text(b.descriptionEn,400),descriptionEs:text(b.descriptionEs,400),municipalities:towns,serviceMode,internationalService:serviceMode==='online'&&site.business.internationalService===true,serviceMunicipalities,locations,heroUrl:b.heroUrl,logoUrl:b.logoUrl,galleryUrls:b.galleryUrls.slice(0,12),services:items.map(({item:i,rows,hasVariants})=>({id:i.id,name:text(hasVariants?i.variant.name:i.name),nameEn:text(hasVariants?i.variant.nameEn:i.nameEn),nameEs:text(hasVariants?i.variant.nameEs:i.nameEs),price:Number.isFinite(i.price)&&i.price>=0?rangeOf(rows).min:null,...(varies(rows)?{priceFrom:true}:{}),...(hasVariants?{options:text(rows.map(row=>variantLabel(row,'es')+' '+variantLabel(row,'en')).join(' '),600)}:{}),type:i.type,imageUrl:i.imageUrl,requiresAppointment:i.requiresAppointment}))};
}
function safeMap(value){try{const url=new URL(value);return url.protocol==='https:'&&['maps.google.com','www.google.com','google.com','maps.app.goo.gl','goo.gl'].includes(url.hostname)?url.href:''}catch{return ''}}
// A bounded directory read uses only the same canonical sites as public storefronts.
// Never scan commerce, members, Identity or OAuth stores to populate discovery.
export async function readDirectory(store,{maxSites=250,budgetMs=6000,clock=Date.now,query="",catalogCategory="",priceRange={}}={}){
 const entries=[],start=clock();let count=0,truncated=false;
 outer:for await(const page of store.list({prefix:'sites/',paginate:true})){
  for(let i=0;i<(page.blobs||[]).length;){
   if(count>=maxSites||clock()-start>budgetMs){truncated=true;break outer}
   const batch=page.blobs.slice(i,i+Math.min(10,maxSites-count));count+=batch.length;i+=batch.length;
   const loaded=await Promise.all(batch.map(async({key})=>{
    if(!/^sites\/[a-zA-Z0-9_-]{1,120}\.json$/.test(key))return null;
    const site=await store.get(key,{type:'json'});
    if(site&&key!==`sites/${site.siteId}.json`)throw new Error('Invalid directory record.');
    return directoryEntry(site,query,catalogCategory,priceRange);
   }));entries.push(...loaded.filter(Boolean));
  }
 }
 return {entries:entries.sort((a,b)=>a.name.localeCompare(b.name)),truncated};
}
function likedCard(site,itemId){
 if(!discoverableSite(site))return null;
 const {business,features,catalog}=publicClientSite(site);
 // The heart belongs to the product; it stays when the size that represented it is hidden.
 const stored=site.catalog.find(row=>row.id===itemId),key=stored?productKey(stored):itemId;
 const rows=catalog.filter(row=>productKey(row)===key),item=rows.find(row=>row.id===itemId)||rows[0],shown=item?.variant||item;
 if(!item||features[item.type==='product'?'products':'services']===false)return null;
 return {slug:site.slug,business:business.name,businessEs:business.nameEs,businessEn:business.nameEn,
  name:shown.name,nameEn:shown.nameEn,nameEs:shown.nameEs,image:item.imageUrl,price:Number.isFinite(item.price)?rangeOf(rows).min:null,...(varies(rows)?{priceFrom:true}:{}),
  action:rows.every(row=>row.inventory===0)?'view':item.requiresAppointment?(features.bookings!==false?'book':'view'):features.cart===false?'view':'buy'};
}

// Resolve current public details by stable site ID, even after a slug change.
export async function likedPage(profile,offset,load){
 if(!Number.isSafeInteger(offset)||offset<0||offset>=100)throw Object.assign(new Error('Invalid page.'),{status:400});
 const sites=new Map();
 return Promise.all((profile.likedItems||[]).slice(offset,offset+10).map(async ref=>{
  if(!sites.has(ref.siteId))sites.set(ref.siteId,load(ref.siteId));
  const site=await sites.get(ref.siteId);
  return {...ref,card:site?.siteId===ref.siteId?likedCard(site,ref.itemId):null};
 }));
}

export function publicConsumer(profile,user){
 const restricted=profile?.status==='minor_review',deleted=profile?.status==='deleted';
 const needsAcceptance=profile?.consent?.version!==CONSUMER_POLICY_VERSION||deleted;
 if(restricted||needsAcceptance)return {name:'',municipality:'',favorites:[],following:[],revision:Number(profile?.revision||0),needsAcceptance,restricted};
 return {likedItems:Array.isArray(profile?.likedItems)?profile.likedItems.slice(0,100):[],likedPromotions:Array.isArray(profile?.likedPromotions)?profile.likedPromotions.slice(0,100):[],savedPromotions:Array.isArray(profile?.savedPromotions)?profile.savedPromotions.slice(0,100):[],...(profile?.photo?{photo:profile.photo}:{}),needsAcceptance:false,restricted:false,name:text(profile?.name||user.name,100),phone:normalizeConsumerPhone(profile?.phone),municipality:municipalities.includes(profile?.municipality)?profile.municipality:'',following:Array.isArray(profile?.following)?profile.following.filter(v=>typeof v==='string'&&v.length<=64&&slugPattern.test(v)).slice(0,100):[],favorites:Array.isArray(profile?.favorites)?profile.favorites.filter(v=>typeof v==='string'&&v.length<=64&&slugPattern.test(v)).slice(0,100):[],revision:Number(profile?.revision||0)};
}
export async function updateConsumer(store,user,payload,loadBySlug,onInteraction){
 let interaction;
 const key=consumerKey(user.id),record=await store.getWithMetadata(key,{type:'json'});
 const current=publicConsumer(record?.data,user);
 if(!Number.isInteger(payload.revision)||payload.revision!==current.revision)throw Object.assign(new Error('Profile changed. Reload before saving.'),{status:409});
 let next;
 if(payload.action==='minor_review'||payload.action==='delete_profile'){
  if(payload.confirmation!==(payload.action==='minor_review'?'REVIEW MINOR':'DELETE PROFILE'))throw Object.assign(new Error('Confirmation required.'),{status:400});
  next={name:'',municipality:'',favorites:[],following:[],status:payload.action==='minor_review'||record?.data?.status==='minor_review'?'minor_review':'deleted',requestedAt:new Date().toISOString()};
 }else if(payload.action==='accept_policy'){
  if(record?.data?.status==='minor_review')throw Object.assign(new Error('Eligibility review required.'),{status:403});
  const consent=consumerConsent(payload);
  next={...publicConsumer({...record?.data,consent,status:'active'},user),consent,status:'active'};
 }else if(current.restricted||current.needsAcceptance)throw Object.assign(new Error('Consumer eligibility and policy acceptance required.'),{status:403});
 else if(payload.action==='profile'){
  const name=text(payload.name,100),municipality=text(payload.municipality);
  if(!name||municipality&&!municipalities.includes(municipality))throw Object.assign(new Error('Invalid profile.'),{status:400});
  next={...current,name,municipality};
  if(payload.phone!==undefined){const phone=normalizeConsumerPhone(payload.phone);if(payload.phone!==''&&!phone)throw Object.assign(new Error('Invalid phone.'),{status:400});next.phone=phone;}
  if(payload.photo!==undefined){
   if(payload.photo==='')next.photo='';
   else{
    if(typeof payload.photo!=='string'||payload.photo.length>500000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(payload.photo))throw Object.assign(new Error('Invalid profile photo.'),{status:400});
    const {encodeProfileImage}=await import('./profile-image.mjs');
    try{
     const image=await encodeProfileImage(Buffer.from(payload.photo.slice(23),'base64'));
     next.photo='data:image/webp;base64,'+image.toString('base64');
    }catch{throw Object.assign(new Error('Invalid profile photo.'),{status:400})}
   }
  }
 }else if(['save_promotion','like_promotion'].includes(payload.action)){
  const id=payload.post;
  if(typeof id!=='string'||id.length>500||!/^p-[A-Za-z0-9_%!.~*'()-]+$/.test(id)||typeof payload.saved!=='boolean')throw Object.assign(Error('Invalid promotion.'),{status:400});
  const field=payload.action==='like_promotion'?'likedPromotions':'savedPromotions';
  if(payload.saved&&!current[field]?.includes(id))interaction=payload.action==='like_promotion'?'likes':'saves';
  const savedPromotions=(current[field]||[]).filter(value=>value!==id);
  if(payload.saved){if(savedPromotions.length>=100)throw Object.assign(Error('Saved limit reached.'),{status:400});savedPromotions.push(id)}
  next={...current,[field]:savedPromotions};
 }else if(payload.action==='like_item'){
  const {siteId,itemId,saved,slug}=payload;
  if(typeof saved!=='boolean'||![siteId,itemId].every(v=>typeof v==='string'&&v.trim()&&v.length<=256))
   throw Object.assign(new Error('Invalid catalog reference.'),{status:400});
  const likedItems=current.likedItems.filter(ref=>ref.siteId!==siteId||ref.itemId!==itemId);
  if(saved){
   if(typeof slug!=='string'||slug.length>64||!slugPattern.test(slug))throw Object.assign(new Error('Invalid business.'),{status:400});
   const site=await loadBySlug(slug);
   if(site?.siteId!==siteId||site.slug!==slug||!likedCard(site,itemId))throw Object.assign(new Error('Item unavailable.'),{status:404});
   if(likedItems.length>=100)throw Object.assign(new Error('Catalog like limit reached.'),{status:400});
   likedItems.unshift({siteId,itemId});
  }
  next={...current,likedItems};
 }else if(['favorite','follow'].includes(payload.action)){
  const slug=text(payload.slug,64);
  if(!slugPattern.test(slug)||typeof payload.saved!=='boolean')throw Object.assign(new Error('Invalid favorite.'),{status:400});
  const business=payload.saved?await loadBySlug(slug):payload.action==='follow'?await Promise.resolve().then(()=>loadBySlug(slug)).catch(()=>null):null;
  if(payload.saved&&!discoverableSite(business))throw Object.assign(new Error('Business unavailable.'),{status:404});
  const field=payload.action==='follow'?'following':'favorites',favorites=current[field].filter(v=>v!==slug);
  if(payload.saved){if(favorites.length>=100)throw Object.assign(new Error('Favorite limit reached.'),{status:400});favorites.push(slug)}
  next={...current,[field]:favorites};
  if(field==='following'&&business?.siteId&&current.following.includes(slug)!==payload.saved){
   const day=audienceDay(Date.now()),cutoff=audienceDay(Date.now()-22*86400000);
   const history=(record?.data?.audienceFollows||[]).filter(c=>c.day>=cutoff);
   const entry=history.find(c=>c.day===day&&c.site===business.siteId&&c.saved===payload.saved);
   if(entry)entry.count++;else history.push({day,site:business.siteId,saved:payload.saved,count:1});
   next.audienceFollows=history;
  }
 }else throw Object.assign(new Error('Invalid profile action.'),{status:400});
 next={...(record?.data||{}),...next,revision:current.revision+1};
 if(['minor_review','delete_profile'].includes(payload.action))next={name:'',municipality:'',favorites:[],following:[],status:next.status,requestedAt:next.requestedAt,revision:next.revision,reviewEpoch:Number(record?.data?.reviewEpoch||0)+1,...(record?.data?.reviewHistory?{reviewHistory:record.data.reviewHistory}:{})};
 if(record&&!record.etag)throw Object.assign(new Error('Profile unavailable.'),{status:503});
 const result=await store.setJSON(key,next,record?{onlyIfMatch:record.etag}:{onlyIfNew:true});
 if(!result.modified)throw Object.assign(new Error('Profile changed. Reload before saving.'),{status:409});
 if(interaction&&onInteraction){
  try{await onInteraction(interaction,payload.post)}catch{/* The profile change is already durable. */}
 }
 return publicConsumer(next,user);
}
export async function recordConsumerConsent(store,user,consent,name='',contact={}){
 const key=consumerKey(user.id);
 // Signup never overwrites an existing profile, restriction or acceptance.
 return store.setJSON(key,{name,municipality:municipalities.includes(contact.municipality)?contact.municipality:'',phone:normalizeConsumerPhone(contact.phone),favorites:[],following:[],revision:0,status:'active',consent},{onlyIfNew:true});
}
