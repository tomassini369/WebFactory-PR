import {chatExpired,chatExpiresAt} from './marketplace-chat-policy.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const MAX_MESSAGES=500;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const sitePattern=/^[\w-]{1,120}$/;
const reviewPattern=/^[a-f0-9]{64}$/;
export const REVIEW_CHAT_PREFIX='marketplace-review-chat/';
const chatKey=(siteId,id)=>REVIEW_CHAT_PREFIX+siteId+'/'+id+'.json';

export async function reviewChat({db,siteId,id,owner,method,messageId,text,now=Date.now()}){
 if(!sitePattern.test(siteId)||!reviewPattern.test(id))throw fail('Invalid conversation.');
 const key=chatKey(siteId,id),saved=await db.getWithMetadata(key,{type:'json',consistency:'strong'});
 let row=saved?.data;
 if(row&&(row.siteId!==siteId||row.id!==id))throw fail('Conversation unavailable.',404);
 // Prior preview builds saved each message separately. Treat that data as read-only
 // and adopt only an active conversation on the first send.
 if(!saved){
  const legacy='review-messages/'+siteId+'/'+id+'/',messages=[];
  for await(const page of db.list({prefix:legacy,paginate:true}))for(const file of page.blobs||[]){
   const key=file.key.slice(legacy.length),match=/^(business|consumer)-([a-f0-9-]{36})\.json$/i.exec(key);
   if(!match||!uuid.test(match[2]))continue;
   const message=await db.get(file.key,{type:'json',consistency:'strong'});
   if(message&&message.sender===match[1]&&typeof message.text==='string'&&Number.isFinite(message.sent))messages.push({...message,id:match[2]});
   if(messages.length>MAX_MESSAGES)throw fail('Conversation limit reached.',409);
  }
  if(messages.length){
   messages.sort((a,b)=>a.sent-b.sent);
   row={siteId,id,updatedAt:messages.at(-1).sent,messages};
  }
 }
 const active=row&&!row.purged&&!chatExpired(row,now);
 const messages=active?row.messages||[]:[];
 if(method==='GET')return {messages,expiresAt:active?chatExpiresAt(row):null};
 if(typeof messageId!=='string'||!uuid.test(messageId)||typeof text!=='string'||!text.trim()||text.length>2000||/[\x00-\x08\x0b\x0c\x0e-\x1f<>]/.test(text))throw fail('Invalid message.');
 const sender=owner?'business':'consumer',body=text.trim();
 const duplicate=messages.find(m=>m.id===messageId&&m.sender===sender);
 if(duplicate){if(duplicate.text!==body)throw fail('Message identifier already used.',409);return {};}
 if(messages.length>=MAX_MESSAGES)throw fail('Conversation limit reached.',409);
 if(saved&&!saved.etag)throw fail('Concurrency unavailable.',503);
 const sent=Math.max(now,active?row.updatedAt+1:now),next={siteId,id,updatedAt:sent,messages:[...messages,{id:messageId,sender,text:body,sent}],...(active&&row.legalHold?{legalHold:true}:{}),...(row?.retentionEvents?{retentionEvents:row.retentionEvents}:{})};
 const result=await db.setJSON(key,next,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});
 if(!result.modified)throw fail('Conversation changed; retry.',409);
 return {added:true};
}

export async function purgeReviewChat(db,key,now=Date.now()){
 const match=/^marketplace-review-chat\/([\w-]{1,120})\/([a-f0-9]{64})\.json$/.exec(key);
 if(!match)return false;
 const saved=await db.getWithMetadata(key,{type:'json',consistency:'strong'}),row=saved?.data;
 if(!saved?.etag||!row||row.purged||row.siteId!==match[1]||row.id!==match[2]||!chatExpired(row,now))return false;
 const result=await db.setJSON(key,{siteId:row.siteId,id:row.id,updatedAt:row.updatedAt,purged:true,...(row.retentionEvents?{retentionEvents:row.retentionEvents}:{})},{onlyIfMatch:saved.etag});
 return result.modified;
}
