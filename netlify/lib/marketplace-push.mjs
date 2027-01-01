import {getDeployStore} from '@netlify/blobs';
import {createHash} from 'node:crypto';
import {activeMembership} from './commercial-access.mjs';
import {normalizedEmail} from './review-experiences.mjs';

const hash=s=>createHash('sha256').update(s).digest('hex');
const get=name=>globalThis.Netlify?.env?.get(name)||'';
const allowed=new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com']);
const bytes=(str,n)=>typeof str==='string'&&/^[A-Za-z0-9_-]+$/.test(str)&&Buffer.from(str,'base64url').length===n;
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const DEVICE='marketplace-push-device/',SUBS='marketplace-push-scope/';

export async function pushKeys(){
 const context=globalThis.Netlify?.context?.deploy?.context;
 if(context==='deploy-preview'){
  const keys=await getDeployStore('webfactory-preview-notifications',{consistency:'strong'}).get('marketplace-push.json',{type:'json'});
  return bytes(keys?.publicKey,65)&&bytes(keys?.privateKey,32)&&keys.subject==='https://deploy-preview-154--webfactorypr.netlify.app'?keys:null;
 }
 if(context!=='production'||get('MARKETPLACE_PUSH_ENABLED')!=='true')return null;
 const publicKey=get('MARKETPLACE_PUSH_PUBLIC'),privateKey=get('MARKETPLACE_PUSH_PRIVATE'),subject=get('MARKETPLACE_PUSH_SUBJECT');
 return bytes(publicKey,65)&&bytes(privateKey,32)&&/^mailto:[^\s@]+@[^\s@]+$/.test(subject)?{publicKey,privateKey,subject}:null;
}
function endpointOf(value){
 try{
  const url=new URL(value);
  return typeof value==='string'&&value.length<=2000&&url.protocol==='https:'&&allowed.has(url.hostname)&&!url.port&&!url.username&&!url.password&&!url.hash&&url.pathname.length>1?url.href:null;
 }catch{return null;}
}
export const consumerPushScope=(authorKey,epoch)=>'consumer/'+hash(authorKey+':'+epoch);
export const ownerPushScope=siteId=>'business/'+siteId;
const binding=(scope,actorId,endpoint)=>SUBS+scope+'/'+hash(actorId)+'/'+hash(endpoint)+'.json';

export async function updatePushSubscription({db,scope,actor,action,subscription,lang,clock=Date.now}){
 const endpoint=endpointOf(subscription?.endpoint);
 if(!endpoint||!bytes(subscription?.keys?.auth,16)||!bytes(subscription?.keys?.p256dh,65)||Buffer.from(subscription.keys.p256dh,'base64url')[0]!==4)throw fail('Invalid push subscription.');
 const id=hash(endpoint),device=DEVICE+id+'.json',saved=await db.getWithMetadata(device,{type:'json',consistency:'strong'});
 const current=saved?.data;
 if(action==='status')return {subscribed:!!(current?.scope===scope&&current.actorId===actor.id&&current.subscription?.keys?.auth===subscription.keys.auth)};
 if(current&&!saved.etag)throw fail('Concurrency unavailable.',503);
 if(current?.subscription?.keys?.auth!==undefined&&current.subscription.keys.auth!==subscription.keys.auth)throw fail('Subscription unavailable.',403);
 const ptr=binding(scope,actor.id,endpoint);
 if(action==='unsubscribe'){
  if(current?.scope!==scope||current.actorId!==actor.id)return {};
  if(!(await db.setJSON(device,{removed:true},{onlyIfMatch:saved.etag})).modified)throw fail('Subscription changed.',409);
  // A concurrent re-subscribe may have reused the pointer, so leave it as
  // a harmless index entry. Delivery always checks its current binding.
  return {};
 }
 if(action!=='subscribe')throw fail('Invalid action.');
 await db.setJSON(ptr,{device},{onlyIfNew:true});
 const row={scope,actorId:actor.id,emailHash:hash(normalizedEmail(actor.email)),subscription:{endpoint,keys:{auth:subscription.keys.auth,p256dh:subscription.keys.p256dh}},lang:lang==='es'?'es':'en',updatedAt:clock()};
 if(!(await db.setJSON(device,row,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true})).modified)throw fail('Subscription changed.',409);
 return {};
}

/** Forget every device of a closed consumer account. */
export async function purgeConsumerPush(db,authorKey,epoch){
 const scope=consumerPushScope(authorKey,epoch);
 for await(const page of db.list({prefix:SUBS+scope+'/',paginate:true}))for(const blob of page.blobs||[]){
  const device=(await db.get(blob.key,{type:'json'}))?.device;
  // Another account may be using the same phone by now.
  if(/^marketplace-push-device\/[a-f0-9]{64}\.json$/.test(device||'')&&(await db.get(device,{type:'json'}))?.scope===scope)await db.delete(device);
  await db.delete(blob.key);
 }
}

const isCurrentOwner=(row,site)=>(site.members||[]).some(m=>activeMembership(m)&&m.role==='owner'&&(m.userId?m.userId===row.actorId:hash(normalizedEmail(m.email))===row.emailHash));
export async function notifyMarketplacePush({db,scope,site,route,keys,transport,clock=Date.now}){
 if(keys===undefined)keys=await pushKeys();
 if(!keys)return;
 const owner=scope.startsWith('business/');
 if(!['messages','review'].includes(route)||owner&&!site)return;
 const path=owner?'/client-admin?seccion='+(route==='review'?'reviews':'messages'):'/cuenta#'+(route==='review'?'resenas':'mensajes');
 let scanned=0;
 const deliver=async row=>{
  const es=row.lang==='es',payload={title:es?'Nuevo mensaje privado':'New private message',body:es?'Abre WebFactory PR para verlo.':'Open WebFactory PR to view it.',path};
  const send=transport||(await import('web-push')).default.sendNotification;
  await send(row.subscription,JSON.stringify(payload),{vapidDetails:keys,TTL:300,timeout:1200});
 };
 const tasks=[];
 outer:for await(const page of db.list({prefix:SUBS+scope+'/',paginate:true}))for(const blob of page.blobs||[]){
  if(++scanned>48||tasks.length>=5)break outer;
  const pointer=await db.get(blob.key,{type:'json'});
  if(!/^marketplace-push-device\/[a-f0-9]{64}\.json$/.test(pointer?.device||''))continue;
  const saved=await db.getWithMetadata(pointer.device,{type:'json',consistency:'strong'}),row=saved?.data;
  const endpoint=endpointOf(row?.subscription?.endpoint);
  if(!endpoint||row.scope!==scope||blob.key!==binding(scope,row.actorId,endpoint)||owner&&!isCurrentOwner(row,site))continue;
  if(!Number.isFinite(row.updatedAt)||clock()-row.updatedAt>90*86400000)continue;
  tasks.push(deliver(row).catch(async err=>{
   if([404,410].includes(err?.statusCode)&&saved.etag)await db.setJSON(pointer.device,{removed:true},{onlyIfMatch:saved.etag});
  }));
 }
 await Promise.allSettled(tasks);
}
