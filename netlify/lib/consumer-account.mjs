import {createHash} from 'node:crypto';
import {customerActivity,customerPointsList} from './customer-activity.mjs';
import {experienceReviews} from './experience-reviews.mjs';
import {activePlacement,adRows} from './marketplace-ads.mjs';
import {archived,visibleMessage} from './marketplace-chat-thread.mjs';
import {consumerKey,publicConsumer,updateConsumer} from './marketplace.mjs';
import {purgeConsumerPush} from './marketplace-push.mjs';
import {experienceId,experiencePrefix} from './review-experiences.mjs';
import {deleteStorePrefix} from './store-maintenance.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
async function* records(db,prefix,limit=2000){
 let seen=0;
 for await(const page of db.list({prefix,paginate:true}))for(const blob of page.blobs||[]){
  if(++seen>limit)return;
  const row=await db.get(blob.key,{type:'json'});
  if(row)yield row;
 }
}

/** Everything this person gave the Marketplace or can already see in "Mi cuenta", and nothing a business wrote for itself. */
export async function exportConsumer({db,profiles,user,getSite,clock=Date.now}){
 const key=consumerKey(user.id),saved=await profiles.get(key,{type:'json'}),profile=publicConsumer(saved,user);
 const account={email:user.email,emailConfirmed:Boolean(user.confirmedAt)};
 const base={generatedAt:new Date(clock()).toISOString(),account,profile:{...profile,consent:saved?.consent||null}};
 if(profile.restricted||profile.needsAcceptance)return base;
 const ask={store:db,email:user.email,getSite,now:clock()};
 const [activity,points,reviews]=await Promise.all([
  customerActivity(ask),customerPointsList(ask),
  experienceReviews({input:{scope:'experiences'},method:'GET',db,profiles,user:async()=>user,getSite}),
 ]);
 const epoch=Number(saved.reviewEpoch||0),chats=[];
 for await(const pointer of records(db,`marketplace-chat-index/${key}/${epoch}/`)){
  const row=await db.get(`marketplace-chat/${pointer.siteId}/threads/${pointer.id}.json`,{type:'json'});
  if(row?.authorKey!==key||row.epoch!==epoch||row.purged||row.purging)continue;
  const site=await getSite(row.siteId),older=[];
  for(const segment of row.segments||[])older.push(...await archived(db,row,segment));
  const since=Number(row.consumerClearedThrough||0);
  chats.push({business:site?.business?.name||site?.slug||'',messages:[...older,...(row.messages||[])].filter(message=>message.sent>since).map(message=>visibleMessage(row,message)).filter(message=>!message.deleted).map(({sender,text,sent,file})=>({from:sender==='consumer'?'me':'business',text:text||'',at:new Date(sent).toISOString(),...(file?{file:file.name||file.kind}:{})}))});
 }
 return {...base,bookingsAndOrders:[...activity.upcoming,...activity.past],bookingsAndOrdersIncomplete:Boolean(activity.more),points,reviews:reviews.experiences.filter(row=>row.review).map(({name,item,date,review})=>({business:name,item,date,...review})),chats};
}

async function withdrawReviews({db,user,key,getSite}){
 for await(const pointer of records(db,experiencePrefix(user.email))){
  const site=await getSite(pointer.siteId);
  if(!site?.slug)continue;
  const at=`marketplace-reviews/${site.slug}/${experienceId(pointer.siteId,pointer.kind,pointer.id)}.json`,saved=await db.getWithMetadata(at,{type:'json'}),row=saved?.data;
  if(row?.authorKey!==key||row.status==='withdrawn')continue;
  // A moderation decision stays on record; the words and the name do not.
  const next={...row,alias:'',text:'',rating:0,...(row.status==='rejected'?{}:{status:'withdrawn',reason:'author_withdrawal'}),revision:Number(row.revision||0)+1,updatedAt:Date.now()};
  if(!saved.etag||!(await db.setJSON(at,next,{onlyIfMatch:saved.etag})).modified)throw fail('Review changed. Try again.',409);
 }
}

/** Why this login cannot be closed from the Marketplace, or an empty text when it can. */
export async function accountHold({db,user,sites,isPlatform,now=Date.now()}){
 if(isPlatform)return 'platform';
 // A business login closes from its own portal, where the page and the membership are handled too.
 if(sites.length)return 'business';
 const advertiser='advertiser-'+createHash('sha256').update(user.id).digest('hex');
 return (await adRows(db)).some(row=>row.siteId===advertiser&&activePlacement(row,now))?'ads':'';
}

/**
 * Order matters: what others can see goes first and the login goes last, so a
 * failure half way leaves an account that can still enter and ask again.
 */
export async function closeConsumer({db,profiles,user,getSite,revoke,removeLogin}){
 const key=consumerKey(user.id),saved=await profiles.get(key,{type:'json'}),epoch=Number(saved?.reviewEpoch||0);
 await withdrawReviews({db,user,key,getSite});
 await purgeConsumerPush(db,key,epoch);
 await deleteStorePrefix(db,`marketplace-chat-index/${key}/`);
 // Raising the epoch also hides every private chat; each one expires by itself.
 await updateConsumer(profiles,user,{action:'delete_profile',confirmation:'DELETE PROFILE',revision:publicConsumer(saved,user).revision});
 await revoke(user);
 await removeLogin(user);
}
