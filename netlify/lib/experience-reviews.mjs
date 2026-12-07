import {notifyMarketplacePush,consumerPushScope,ownerPushScope} from './marketplace-push.mjs';
import {reviewChat} from './review-chat.mjs';
import {consumerKey,publicConsumer,discoverableSite} from './marketplace.mjs';
import {completedExperience,experienceId,experiencePrefix,normalizedEmail} from './review-experiences.mjs';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
async function rows(db,prefix){
  const result=[];
  for await(const page of db.list({prefix,paginate:true}))for(const file of page.blobs||[]){
    const row=await db.get(file.key,{type:'json'});if(row)result.push(row);
  }
  return result;
}
function clean(value,min,max){
  if(typeof value!=='string'||value.trim().length<min||value.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f<>]/.test(value))throw fail('Invalid text.');
  return value.trim();
}
export async function experienceReviews({input,method,db,profiles,user,getSite,owner,notify=notifyMarketplacePush}){
  const asOwner=input.scope==='owner';
  let actor,profile,business,authorKey;
  if(asOwner){
    if(!/^[\w-]{1,120}$/.test(input.siteId||''))throw fail('Invalid business.');
    const access=await owner(input.siteId,['owner']);
    if(access.membership?.role!=='owner')throw fail('Owner required.',403);
    business=access.site;
  }else{
    actor=await user();authorKey=consumerKey(actor.id);
    if(!actor.confirmedAt||!actor.email)throw fail('Confirm your email.',403);
    profile=await profiles.get(authorKey,{type:'json'});
    const eligible=publicConsumer(profile,actor);
    if(eligible.restricted||eligible.needsAcceptance)throw fail('Profile unavailable.',403);
  }
  async function experience(ptr){
    if(!ptr||!['booking','order'].includes(ptr.kind))return null;
    const tx=await db.get(ptr.siteId+'/'+ptr.kind+'s/'+ptr.id+'.json',{type:'json'});
    if(!completedExperience(tx)||tx.siteId!==ptr.siteId||tx.transactionId!==ptr.id||normalizedEmail(tx.customer?.email)!==normalizedEmail(actor.email))return null;
    const site=await getSite(ptr.siteId);
    if(!discoverableSite(site))return null;
    const id=experienceId(ptr.siteId,ptr.kind,ptr.id);
    return {id,site,kind:ptr.kind,date:tx.completedAt||tx.updatedAt,item:tx.items?.[0]?.name||tx.serviceName||'',locationId:tx.locationId||''};
  }
  const prefix='marketplace-reviews/';
  const detail=r=>({id:r.id,alias:r.alias,text:r.text,rating:r.rating,revision:r.revision,reply:r.reply||'',resolved:!!r.resolved,kind:r.kind,locationId:r.locationId||'',date:r.updatedAt});
  if(method==='GET'&&!input.id){
    if(asOwner){
      const all=await rows(db,prefix+business.slug+'/'),reviews=[];
      for(const r of all){
        if(r.status!=='published'||r.siteId&&r.siteId!==business.siteId)continue;
        const p=await profiles.get(r.authorKey,{type:'json'});
        if(p?.status==='active'&&Number(p.reviewEpoch||0)===Number(r.authorEpoch||0))reviews.push(detail(r));
      }
      return {reviews:reviews.sort((a,b)=>b.date-a.date)};
    }
    const experiences=[];
    for(const ptr of await rows(db,experiencePrefix(actor.email))){
      const x=await experience(ptr);if(!x)continue;
      const r=await db.get(prefix+x.site.slug+'/'+x.id+'.json',{type:'json'});
      if(r&&(r.authorKey!==authorKey||r.authorEpoch!==(profile.reviewEpoch||0)))continue;
      experiences.push({id:x.id,name:x.site.business?.name||x.site.business?.nameEs||x.site.business?.nameEn||x.site.slug,photo:x.site.business?.heroUrl||x.site.business?.logoUrl||'',slug:x.site.slug,date:x.date,item:x.item,kind:x.kind,review:r?{...detail(r),status:r.status}:null});
    }
    return {experiences:experiences.sort((a,b)=>new Date(b.date)-new Date(a.date))};
  }
  if(!validId(input.id))throw fail('Invalid review.');
  let x;
  if(!asOwner){
    x=await experience(await db.get(experiencePrefix(actor.email)+input.id+'.json',{type:'json'}));
    if(x?.id!==input.id)throw fail('Experience unavailable.',404);
    business=x.site;
  }
  const key=prefix+business.slug+'/'+input.id+'.json';
  const saved=await db.getWithMetadata(key,{type:'json'}),r=saved?.data;
  if(r&&(r.siteId!==business.siteId||!asOwner&&r.authorKey!==authorKey))throw fail('Review unavailable.',404);
  if(r){
    const author=asOwner?await profiles.get(r.authorKey,{type:'json'}):profile;
    if(author?.status!=='active'||Number(author.reviewEpoch||0)!==r.authorEpoch)throw fail('Review unavailable.',404);
  }
  if(method==='GET'||input.action==='message'){
    if(r?.status!=='published'){
      if(method==='GET')return {messages:[],expiresAt:null};
      throw fail('Review unavailable.',409);
    }
    const result=await reviewChat({db,siteId:business.siteId,id:input.id,owner:asOwner,method,messageId:input.messageId,text:input.text});
    if(method==='GET')return result;
    if(result.added)await notify({db,site:business,scope:asOwner?consumerPushScope(r.authorKey,r.authorEpoch):ownerPushScope(business.siteId),route:'review'}).catch(()=>{});
    return {};
  }
  if(input.revision!==(r?.revision||0)||saved&&!saved.etag)throw fail('Reload review.',409);
  let next;
  if(asOwner){
    if(r?.status!=='published')throw fail('Review unavailable.',404);
    if(input.action==='reply')next={...r,reply:clean(input.text,1,2000)};
    else if(input.action==='resolve')next={...r,resolved:true};
    else throw fail('Invalid action.');
  }else{
    if(input.action!=='publish'||!Number.isInteger(input.rating)||input.rating<1||input.rating>5||input.independent!==true)throw fail('Invalid review.');
    if(r?.status==='rejected'||(business.members||[]).some(m=>m.userId===actor.id||normalizedEmail(m.email)===normalizedEmail(actor.email)))throw fail('Not eligible.',403);
    next={...r,id:x.id,siteId:business.siteId,slug:business.slug,authorKey,authorEpoch:profile.reviewEpoch||0,kind:x.kind,locationId:x.locationId,alias:clean(input.alias,2,40),text:clean(input.text,20,2000),rating:input.rating,status:'published',resolved:false,createdAt:r?.createdAt||Date.now(),updatedAt:Date.now()};
  }
  const result=await db.setJSON(key,{...next,revision:input.revision+1},saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});
  if(!result.modified)throw fail('Reload review.',409);
  return {};
}
