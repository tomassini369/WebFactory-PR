import crypto from 'node:crypto';
import {consumerKey,discoverableSite,publicConsumer} from './marketplace.mjs';

export const fail=(message,status=400)=>Object.assign(new Error(message),{status});
export const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
export const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export const messageIdPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export const segmentKey=(row,digest)=>'marketplace-chat/'+row.siteId+'/archive/'+row.id+'/'+(row.generation?row.generation+'/':'')+digest+'.json';
export async function archived(db,row,segment){
 if(!valid(segment.digest))throw fail('Invalid history segment.',503);
 const data=await db.get(segmentKey(row,segment.digest),{type:'json',consistency:'strong'});
 if(!Array.isArray(data)||hash(JSON.stringify(data))!==segment.digest)throw fail('History unavailable.',503);
 return data;
}
export function visibleMessage(row, message){
 if(!message)return;
 const change=row.changes?.[message.sender+':'+message.id];
 if(!change)return message;
 const {file,...rest}=message;
 return {...rest,...(file&&!change.deleted?{file}:{}),...change};
}
export async function findMessage(db,row,sender,id){
 let message=(row?.messages||[]).find(m=>m.id===id&&m.sender===sender);
 for(const s of row?.segments||[]){
  if(message)break;
  if(s.ids&&!s.ids.includes(sender+':'+id))continue;
  message=(await archived(db,row,s)).find(m=>m.id===id&&m.sender===sender);
 }
 return message;
}

const photoPattern=/^data:(image\/webp);base64,([A-Za-z0-9+/]+=*)$/;
/** The consumer's profile photo, read by the chat's own endpoint. */
export function consumerPhoto(profile){
 const [,type,data]=photoPattern.exec(profile?.photo||'')||[];
 return data?{type,bytes:Buffer.from(data,'base64')}:null;
}
/** What the round picture of a contact shows: the photo of a person or the logo of a business. */
export const consumerImage=(siteId,id,profile)=>photoPattern.test(profile?.photo||'')
 ?'/.netlify/functions/marketplace-chat-file?'+new URLSearchParams({scope:'owner',siteId,id,photo:hash(profile.photo).slice(0,16)}):'';
export const businessImage=site=>site?.business?.logoAssetKey
 ?'/.netlify/functions/client-asset?'+new URLSearchParams({siteId:site.siteId,key:site.business.logoAssetKey}):'';

/** The signed-in consumer, only while the account may use private messages. */
export async function consumerAccess({consumer,profiles}){
 const actor=await consumer();
 if(!actor.confirmedAt)throw fail('Confirm email.',403);
 const authorKey=consumerKey(actor.id),profile=await profiles.get(authorKey,{type:'json'});
 const eligibility=publicConsumer(profile,actor);
 if(profile?.status!=='active'||eligibility.restricted||eligibility.needsAcceptance)throw fail('Profile unavailable.',403);
 return {actor,authorKey,profile};
}
export const consumerThreadId=(site,actor,profile)=>hash(site.siteId+':'+actor.id+':'+Number(profile.reviewEpoch||0));

/** Which side of which conversation a request speaks for. */
export async function participant({input,profiles,consumer,accessSite,siteBySlug}){
 const owner=input.scope==='owner';
 let site,id,access={};
 if(owner){
  if(!/^[\w-]{1,120}$/.test(input.siteId||''))throw fail('Invalid business.');
  const granted=await accessSite(input.siteId,['owner']);
  if(granted.membership.role!=='owner')throw fail('Owner required.',403);
  site=granted.site;id=input.id;
 }else{
  access=await consumerAccess({consumer,profiles});
  if(!/^[a-z0-9-]{1,64}$/.test(input.slug||''))throw fail('Invalid business.');
  site=await siteBySlug(input.slug);
  if(!discoverableSite(site))throw fail('Business unavailable.',404);
  id=consumerThreadId(site,access.actor,access.profile);
 }
 if(!valid(id))throw fail('Invalid conversation.');
 return {site,id,owner,access};
}
/** Loads one thread for one of its two participants, or fails. */
export async function openThread({db,profiles,site,id,owner,authorKey,profile}){
 const key='marketplace-chat/'+site.siteId+'/threads/'+id+'.json',saved=await db.getWithMetadata(key,{type:'json'}),row=saved?.data;
 // The name the inbox already shows, so a directly opened thread is not anonymous.
 let contact=owner?'':site.business?.name||'',image=owner?'':businessImage(site),person;
 if(row){
  if(row.siteId!==site.siteId||row.id!==id||!owner&&row.authorKey!==authorKey)throw fail('Conversation unavailable.',404);
  const p=owner?await profiles.get(row.authorKey,{type:'json'}):profile;
  if(p?.status!=='active'||publicConsumer(p,{}).needsAcceptance||Number(p.reviewEpoch||0)!==row.epoch)throw fail('Conversation unavailable.',404);
  if(owner){contact=p.name||'';image=consumerImage(site.siteId,id,p);person=p;}
 }else if(owner)throw fail('Conversation unavailable.',404);
 return {key,saved,row,contact,image,person};
}

// Kept apart from the image code, which only the upload needs.
export const filesPrefix=(siteId,id)=>'marketplace-chat/'+siteId+'/files/'+id+'/';
export const chatFileKey=(siteId,id,sender,messageId)=>filesPrefix(siteId,id)+sender+'-'+messageId.toLowerCase();
/** Apart from the thread, so typing never collides with sending. */
export const typingKey=(siteId,id,sender)=>'marketplace-chat/'+siteId+'/typing/'+id+'-'+sender+'.json';
/** What a message keeps about its file. */
export const messageFile=({kind,name,type,size,width,height,seconds,wave})=>({kind,name,type,size,...(kind==='photo'?{width,height}:kind==='voice'?{seconds,wave}:{})});
