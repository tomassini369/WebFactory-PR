import {isLayoutPreview,pilotId,publicPilotMedia} from '../lib/preview-pilot-feed.mjs';
import {clientAssetStore,clientCommerceStore,getClientSiteBySlug} from '../lib/client-store.mjs';
import {errorResponse,requirePlatformStaff,requireMarketplaceUser,requireSiteAccess} from '../lib/client-auth.mjs';
import {adId,adKey,adFail,activePlacement} from '../lib/marketplace-ads.mjs';
import {discoverableSite} from '../lib/marketplace.mjs';
import {assetKey} from '../lib/promotion-media.mjs';
import {musicResponse} from './client-asset.mjs';
export default async req=>{
 try{
  if(!['GET','HEAD'].includes(req.method))throw adFail('Method not allowed.',405);
  const params=new URL(req.url).searchParams,id=params.get('id'),index=params.get('index');
  if(!adId(id)||!/^[0-3]$/.test(index||''))throw adFail('Invalid file.',404);
  if(isLayoutPreview(req)&&id===pilotId&&!params.has('review')&&!params.has('own'))return await publicPilotMedia(req,index);
  const row=await clientCommerceStore().get(adKey(id),{type:'json'}),entry=row?.media?.[index];
  if(!entry)throw adFail('File unavailable.',404);
  if(params.get('review')==='1')await requirePlatformStaff('moderation');
  else if(params.get('own')==='1'){
   if(row.kind==='external'){if((await requireMarketplaceUser()).id!==row.createdBy)throw adFail('Unavailable.',404)}
   else await requireSiteAccess(row.siteId,['owner']);
  }else{
   if(!activePlacement(row))throw adFail('Unavailable.',404);
   if(row.kind!=='external'){const site=await getClientSiteBySlug(row.slug);if(!discoverableSite(site)||site.siteId!==row.siteId)throw adFail('Unavailable.',404)}
  }
  const bytes=await clientAssetStore().get(assetKey(id,index),{type:'arrayBuffer'});if(!bytes)throw adFail('Unavailable.',404);
  const response=musicResponse(bytes,req.headers.get('Range'),false);response.headers.set('Content-Type',entry.type);
  return req.method==='HEAD'?new Response(null,{headers:response.headers,status:response.status}):response;
 }catch(error){return errorResponse(error)}
};
export const config={rateLimit:{windowLimit:240,windowSize:60,aggregateBy:['ip']}};
