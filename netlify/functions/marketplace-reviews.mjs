import {experienceReviews} from '../lib/experience-reviews.mjs';
import crypto from 'node:crypto';
import {assertSameOrigin,requireMarketplaceUser,requirePlatformStaff,requireSiteAccess,errorResponse} from '../lib/client-auth.mjs';
import {recordPlatformAction} from '../lib/platform-staff.mjs';
import {readAuthPayload,authJson} from '../lib/auth-gateway.mjs';
import {clientCommerceStore,clientSiteStore,getClientSite,getClientSiteBySlug} from '../lib/client-store.mjs';
import {consumerKey,publicConsumer,discoverableSite} from '../lib/marketplace.mjs';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const slugOK=s=>typeof s==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)&&s.length<=64;
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const reviewKey=(slug,id)=>`marketplace-reviews/${slug}/${hash(slug+':'+id)}.json`;
const projection=r=>({id:r.id,kind:r.kind,reply:r.reply,alias:r.alias,rating:r.rating,text:r.text,updatedAt:r.updatedAt,revision:r.revision,helpfulCount:Array.isArray(r.helpful)?r.helpful.length:0});
const reasons=['privacy','spam','conflict','threat','irrelevant','experience_unsubstantiated'];
export function createReviewsHandler({store=clientCommerceStore,profiles=clientSiteStore,user=requireMarketplaceUser,admin=()=>requirePlatformStaff('moderation'),site=getClientSiteBySlug,clock=Date.now}={}){return async req=>{try{
 if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
 assertSameOrigin(req);const url=new URL(req.url),input=req.method==='POST'?await readAuthPayload(req):Object.fromEntries(url.searchParams);
 if(['experiences','owner'].includes(input.scope))return authJson({ok:true,...await experienceReviews({input,method:req.method,db:store(),profiles:profiles(),user,getSite:getClientSite,owner:requireSiteAccess})});
 if(!slugOK(input.slug))throw fail('Invalid business.');const business=await site(input.slug);if(!discoverableSite(business))throw fail('Business unavailable.',404);
 const db=store(),profileStore=profiles();
 if(req.method==='GET'&&input.scope==='mine'){const actor=await user();if(!actor.confirmedAt)throw fail('Confirm your email.',403);const row=await db.get(reviewKey(input.slug,actor.id),{type:'json'});return authJson({ok:true,review:row&&row.slug===business.slug&&(!row.siteId||row.siteId===business.siteId)&&row.authorKey===consumerKey(actor.id)?{...projection(row),status:row.status,revision:row.revision,reason:row.reason||''}:null});}
 if(req.method==='GET'){
  if(input.scope&&input.scope!=='admin')throw fail('Invalid scope.');const internal=input.scope==='admin';if(internal)await admin();
  const offset=Number(input.offset||0);if(!Number.isSafeInteger(offset)||offset<0||offset>10000)throw fail('Invalid review page.');
  const rows=[];let scanned=0,truncated=false;outer:for await(const page of db.list({prefix:`marketplace-reviews/${input.slug}/`,paginate:true}))for(const blob of page.blobs||[]){scanned++;if(internal&&scanned<=offset)continue;if(internal&&scanned>offset+20){truncated=true;break outer}const row=await db.get(blob.key,{type:'json'});if(!row||row.slug!==input.slug||row.siteId&&row.siteId!==business.siteId)continue;
   if(internal)rows.push({...projection(row),status:row.status,revision:row.revision,reason:row.reason||'',reports:row.reports?.length||0,history:row.history||[]});
   else if(row.status==='published'){const p=await profileStore.get(row.authorKey,{type:'json'});if(p&&p.status==='active'&&Number(p.reviewEpoch||0)===Number(row.authorEpoch||0))rows.push(projection(row));}
  }
  rows.sort((a,b)=>b.updatedAt-a.updatedAt);const total=rows.length;
  const query=String(input.q||'').trim().toLocaleLowerCase().slice(0,200),rating=Number(input.rating||0);
  if(!internal&&(!Number.isInteger(rating)||rating<0||rating>5))throw fail('Invalid rating filter.');
  const matched=internal?rows:rows.filter(r=>(!rating||r.rating===rating)&&(!query||[r.alias,r.text].join(' ').toLocaleLowerCase().includes(query)));
  // Pin only a public review that already passed the business, author and visibility checks.
  if(!internal&&input.review){
   const index=matched.findIndex(row=>row.id===input.review);
   if(index>0)matched.unshift(...matched.splice(index,1));
  }
  if(!internal)truncated=matched.length>offset+20;
  const visible=internal?rows:matched.slice(offset,offset+20);
  return authJson({ok:true,reviews:visible,count:visible.length,total:internal?undefined:total,matchedTotal:internal?undefined:matched.length,truncated,nextOffset:truncated?offset+20:null,distribution:internal?undefined:[1,2,3,4,5].map(n=>rows.filter(r=>r.rating===n).length),average:!internal&&total?Math.round(rows.reduce((sum,r)=>sum+r.rating,0)/total*10)/10:null});

 }
 if(input.action==='moderate'){
  const actor=await admin();if(input.reviewed!==true||!['publish','reject'].includes(input.decision)||input.decision==='reject'&&!reasons.includes(input.reason))throw fail('A neutral moderation decision is required.');
  if(typeof input.id!=='string'||!/^[a-f0-9]{64}$/.test(input.id))throw fail('Invalid reference.');
  const key=`marketplace-reviews/${input.slug}/${input.id}.json`,saved=await db.getWithMetadata(key,{type:'json'});if(!saved?.data||saved.data.slug!==input.slug)throw fail('Review unavailable.',404);if(saved.data.status==='withdrawn')throw fail('Withdrawn review.',409);if(input.decision==='publish'&&saved.data.status!=='published'&&!['booking','order'].includes(saved.data.kind))throw fail('A verified transaction is required to publish.',409);
  const response=await save(key,saved,{...saved.data,status:input.decision==='publish'?'published':'rejected',reason:input.decision==='publish'?'compliant':input.reason,history:[...(saved.data.history||[]),{at:clock(),actor:actor.id,decision:input.decision,reason:input.decision==='publish'?'compliant':input.reason}]},input.revision);
  await recordPlatformAction(actor,input.decision==='publish'?'review.publish':'review.reject',business.business?.name||input.slug);
  return response;
 }
 const actor=await user();if(!actor.confirmedAt)throw fail('Confirm your email.',403);const profile=await profileStore.get(consumerKey(actor.id),{type:'json'}),eligible=publicConsumer(profile,actor);if(eligible.needsAcceptance||eligible.restricted)throw fail('Consumer eligibility and policy acceptance required.',403);
 if(input.action==='helpful'){
  if(!/^[a-f0-9]{64}$/.test(input.id||''))throw fail('Invalid review.');
  const key=`marketplace-reviews/${input.slug}/${input.id}.json`,row=await db.getWithMetadata(key,{type:'json'});
  if(!row?.data||row.data.status!=='published'||row.data.slug!==input.slug||row.data.siteId&&row.data.siteId!==business.siteId)throw fail('Review unavailable.',404);
  const author=await profileStore.get(row.data.authorKey,{type:'json'});
  if(author?.status!=='active'||Number(author.reviewEpoch||0)!==Number(row.data.authorEpoch||0))throw fail('Review unavailable.',404);
  if(row.data.authorKey===consumerKey(actor.id))throw fail('Cannot vote on your own review.',403);
  const voter=hash(actor.id),votes=Array.isArray(row.data.helpful)?row.data.helpful:[];
  if(votes.includes(voter))return authJson({ok:true});
  if(votes.length>=10000)throw fail('Vote limit reached.',409);
  if(!row.etag)throw fail('Concurrency unavailable.',503);
  const result=await db.setJSON(key,{...row.data,helpful:[...votes,voter]},{onlyIfMatch:row.etag});
  if(!result.modified)throw fail('Review changed; retry.',409);
  return authJson({ok:true});
 }
 if(input.action==='report'){
  if(!/^[a-f0-9]{64}$/.test(input.id||'')||!reasons.includes(input.reason))throw fail('Select a reporting reason.');const key=`marketplace-reviews/${input.slug}/${input.id}.json`,row=await db.getWithMetadata(key,{type:'json'});if(!row?.data||row.data.status!=='published'||row.data.slug!==business.slug||row.data.siteId&&row.data.siteId!==business.siteId)throw fail('Review unavailable.',404);const reporter=hash(actor.id);if(row.data.reports?.some(r=>r.reporter===reporter))return authJson({ok:true});if((row.data.reports||[]).length>=50)throw fail('Report limit reached.',409);
  return await save(key,row,{...row.data,reports:[...(row.data.reports||[]),{reporter,reason:input.reason,at:clock()}]},input.revision);
 }
 // New reviews use a completed, server-verified transaction in experiences.
 // Preserve the author's ability to remove any historical review.
 if(input.action!=='withdraw')throw fail('A completed transaction is required.',403);
 const key=reviewKey(input.slug,actor.id),saved=await db.getWithMetadata(key,{type:'json'});
 if(!saved?.data||saved.data.slug!==input.slug||saved.data.authorKey!==consumerKey(actor.id))throw fail('Review unavailable.',404);
 return await save(key,saved,{...saved.data,alias:'',text:'',rating:0,status:'withdrawn',reason:'author_withdrawal'},input.revision);
 async function save(key,saved,next,revision){
  if(!Number.isSafeInteger(revision)||revision!==(saved?.data?.revision||0))throw fail('Review changed; reload.',409);if(saved&&!saved.etag)throw fail('Concurrency unavailable.',503);if((next.history||[]).length>50)throw fail('Administrative archival required.',409);
  next={...next,revision:revision+1,updatedAt:clock()};const result=await db.setJSON(key,next,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});if(!result.modified)throw fail('Review changed; reload.',409);return authJson({ok:true});
 }
 }catch(error){return errorResponse(error)}}}
export default createReviewsHandler();
export const config={rateLimit:{windowLimit:20,windowSize:60,aggregateBy:['ip']}};
