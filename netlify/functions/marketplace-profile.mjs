import {recordAdEvent} from '../lib/placement-stats.mjs';
import {isLayoutPreview} from '../lib/preview-pilot-feed.mjs';
import {requireMarketplaceUser,assertSameOrigin,errorResponse} from '../lib/client-auth.mjs';
import {readAuthPayload,authJson} from '../lib/auth-gateway.mjs';
import {clientCommerceStore,clientSiteStore,getClientSite,getClientSiteBySlug} from '../lib/client-store.mjs';
import {consumerKey,likedPage,publicConsumer,updateConsumer} from '../lib/marketplace.mjs';
export default async req=>{
 try{
  if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
  assertSameOrigin(req);
  const user=await requireMarketplaceUser();
  if(!user.confirmedAt)return authJson({ok:false,code:'EMAIL_UNCONFIRMED',message:'Confirm your email before using your consumer profile.'},403);
  const store=clientSiteStore();
  const input=req.method==='POST'?await readAuthPayload(req,new URL(req.url).searchParams.has('photo')?512*1024:8192):null;
  const profile=req.method==='GET'?publicConsumer(await store.get(consumerKey(user.id),{type:'json'}),user):await updateConsumer(store,user,input,getClientSiteBySlug,
   (kind,post)=>recordAdEvent(clientCommerceStore(),input.adId||post.slice(2),kind,Date.now(),{post,viewer:user,preview:isLayoutPreview(req)}));
  const offset=new URL(req.url).searchParams.get('likedItems');
  if(req.method==='GET'&&offset!==null)return authJson({ok:true,revision:profile.revision,items:await likedPage(profile,Number(offset),getClientSite)});
  return authJson({ok:true,profile});
 }catch(error){return errorResponse(error)}
};
export const config={rateLimit:{windowLimit:40,windowSize:60,aggregateBy:['ip']}};
