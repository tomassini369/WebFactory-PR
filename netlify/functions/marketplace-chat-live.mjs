import {assertSameOrigin,errorResponse,requireMarketplaceUser,requireSiteAccess} from '../lib/client-auth.mjs';
import {authJson,readAuthPayload} from '../lib/auth-gateway.mjs';
import {clientCommerceStore,clientSiteStore,getClientSiteBySlug} from '../lib/client-store.mjs';
import {chatExpired} from '../lib/marketplace-chat-policy.mjs';
import {openThread,participant,typingKey} from '../lib/marketplace-chat-thread.mjs';

// A pause this long ends "typing"; a phone that goes offline cannot leave it on.
export const TYPING_MS=7000;
/** What moves in an open conversation: who is typing, and whether there is something new to load. */
export function createChatLiveHandler({
 store=clientCommerceStore,profileStore=clientSiteStore,consumer=requireMarketplaceUser,
 accessSite=requireSiteAccess,siteBySlug=getClientSiteBySlug,clock=Date.now
}={}){
 return async req=>{try{
  if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
  assertSameOrigin(req);
  const input=req.method==='POST'?await readAuthPayload(req):Object.fromEntries(new URL(req.url).searchParams);
  const db=store(),profiles=profileStore();
  const {site,id,owner,access}=await participant({input,profiles,consumer,accessSite,siteBySlug});
  const {row}=await openThread({db,profiles,site,id,owner,authorKey:access.authorKey,profile:access.profile});
  // Nothing is kept about a conversation that does not exist or is over.
  if(!row||row.purged||row.purging||chatExpired(row,clock()))return authJson({ok:true,typing:false,stamp:''});
  const mine=owner?'business':'consumer',peer=owner?'consumer':'business';
  if(req.method==='POST'){
   if(typeof input.typing!=='boolean')throw Object.assign(new Error('Invalid state.'),{status:400});
   await db.setJSON(typingKey(site.siteId,id,mine),{at:input.typing?clock():0});
   return authJson({ok:true});
  }
  const at=Number((await db.get(typingKey(site.siteId,id,peer),{type:'json',consistency:'strong'}))?.at||0);
  const sent=(row.messages||[]).findLast(m=>m.sender===peer)?.sent||0;
  return authJson({ok:true,typing:at>sent&&clock()-at<TYPING_MS,readThrough:row[peer+'ReadAt']||0,stamp:(row.generation??'legacy')+':'+row.updatedAt+':'+(row.revision||0)});
 }catch(error){return errorResponse(error);}};
}
export default createChatLiveHandler();
export const config={rateLimit:{windowLimit:240,windowSize:60,aggregateBy:['ip']}};
