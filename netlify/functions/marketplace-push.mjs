import {assertSameOrigin,requireMarketplaceUser,requireSiteAccess,errorResponse} from '../lib/client-auth.mjs';
import {clientCommerceStore,clientSiteStore} from '../lib/client-store.mjs';
import {authJson,readAuthPayload} from '../lib/auth-gateway.mjs';
import {consumerKey,publicConsumer} from '../lib/marketplace.mjs';
import {consumerPushScope,ownerPushScope,pushKeys,updatePushSubscription} from '../lib/marketplace-push.mjs';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});

export function createMarketplacePushHandler({store=clientCommerceStore,profiles=clientSiteStore,user=requireMarketplaceUser,access=requireSiteAccess,settings=pushKeys}={}){
 return async req=>{try{
  if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
  assertSameOrigin(req);
  const input=req.method==='POST'?await readAuthPayload(req):Object.fromEntries(new URL(req.url).searchParams);
  let actor,scope;
  if(input.scope==='owner'){
   if(!/^[\w-]{1,120}$/.test(input.siteId||''))throw fail('Invalid business.');
   const membership=await access(input.siteId,['owner']);
   if(membership.membership?.role!=='owner')throw fail('Owner required.',403);
   actor=membership.user;scope=ownerPushScope(membership.site.siteId);
  }else{
   actor=await user();
   const key=consumerKey(actor.id),row=await profiles().get(key,{type:'json'}),eligibility=publicConsumer(row,actor);
   if(!actor.confirmedAt||row?.status!=='active'||eligibility.restricted||eligibility.needsAcceptance)throw fail('Profile unavailable.',403);
   scope=consumerPushScope(key,Number(row.reviewEpoch||0));
  }
  const keys=await settings();
  if(req.method==='GET')return authJson({ok:true,publicKey:keys?.publicKey??null});
  if(!keys&&!['unsubscribe','status'].includes(input.action))throw fail('Push notifications are unavailable.',503);
  const result=await updatePushSubscription({db:store(),scope,actor,action:input.action,lang:input.lang,subscription:input.subscription});
  return authJson({ok:true,...result});
 }catch(error){return errorResponse(error);}};
}
export default createMarketplacePushHandler();
export const config={rateLimit:{windowLimit:20,windowSize:60,aggregateBy:['ip']}};
