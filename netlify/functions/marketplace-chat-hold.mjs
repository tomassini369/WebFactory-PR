import {assertSameOrigin,errorResponse,requirePlatformAdmin} from '../lib/client-auth.mjs';
import {authJson,readAuthPayload} from '../lib/auth-gateway.mjs';
import {clientCommerceStore} from '../lib/client-store.mjs';
import {chatExpiresAt} from '../lib/marketplace-chat-policy.mjs';
import {REVIEW_CHAT_PREFIX} from '../lib/review-chat.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const categories=new Set(['legal_request','active_dispute','safety_investigation','case_closed']);
export function createChatHoldHandler({store=clientCommerceStore,authorize=requirePlatformAdmin,clock=Date.now}={}){
 return async req=>{try{
  if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
  assertSameOrigin(req);
  const actor=await authorize();
  const input=req.method==='POST'?await readAuthPayload(req):Object.fromEntries(new URL(req.url).searchParams);
  if(!/^[\w-]{1,120}$/.test(input.siteId||'')||!/^[a-f0-9]{64}$/.test(input.id||'')||!['direct','review'].includes(input.kind))throw fail('Invalid conversation reference.');
  const key=(input.kind==='review'?REVIEW_CHAT_PREFIX+input.siteId+'/':'marketplace-chat/'+input.siteId+'/threads/')+input.id+'.json';
  const db=store(),saved=await db.getWithMetadata(key,{type:'json',consistency:'strong'}),row=saved?.data;
  if(!row||row.siteId!==input.siteId||row.id!==input.id||row.purged)throw fail('Conversation unavailable.',404);
  if(!saved.etag)throw fail('Concurrency unavailable.',503);
  const projection=row=>({id:row.id,siteId:row.siteId,kind:input.kind,legalHold:!!row.legalHold,purging:!!row.purging,expiresAt:chatExpiresAt(row)});
  if(req.method==='GET')return authJson({ok:true,conversation:projection(row),version:saved.etag});
  if(row.purging||input.version!==saved.etag)throw fail('Conversation changed; reload.',409);
  const hold=input.action==='hold',release=input.action==='release';
  if(!hold&&!release||!categories.has(input.reason)||hold===(input.reason==='case_closed')||typeof input.caseRef!=='string'||!/^[-\w]{4,64}$/.test(input.caseRef)||input.confirmed!==true)throw fail('Confirm a valid retention decision.');
  if(!!row.legalHold===hold)return authJson({ok:true,conversation:projection(row),version:saved.etag});
  const events=row.retentionEvents||[];
  if(events.length>=100)throw fail('Contact support before changing archived history.',409);
  const next={...row,legalHold:hold,retentionEvents:[...events,{actorId:actor.id,at:clock(),hold,reason:input.reason,caseRef:input.caseRef}]};
  const result=await db.setJSON(key,next,{onlyIfMatch:saved.etag});
  if(!result.modified)throw fail('Conversation changed; reload.',409);
  return authJson({ok:true,conversation:projection(next),version:result.etag??null});
 }catch(error){return errorResponse(error);}};
}
export default createChatHoldHandler();
export const config={rateLimit:{windowLimit:20,windowSize:60,aggregateBy:['ip']}};
