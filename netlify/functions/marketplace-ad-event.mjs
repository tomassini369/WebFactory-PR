import {assertSameOrigin,errorResponse} from '../lib/client-auth.mjs';
import {readAuthPayload} from '../lib/auth-gateway.mjs';
import {clientCommerceStore} from '../lib/client-store.mjs';
import {adKey,adId} from '../lib/marketplace-ads.mjs';

export const config={rateLimit:{windowLimit:90,windowSize:60,aggregateBy:['ip']}};
export async function recordAdEvent(db,id,kind,now){
 if(!adId(id)||!['views','clicks'].includes(kind))return false;
 const row=await db.get(adKey(id),{type:'json'});
 if(row?.kind!=='external'||row.status!=='paid'||row.moderation!=='approved'||!row.paidAt||row.paidAt>now||!(row.endsAt>now))return false;
 // PR uses UTC-4 year-round. Store daily totals only, independent of billing.
 const day=new Date(now-4*3600000).toISOString().slice(0,10);
 const key='marketplace-ad-stats/'+id+'.json';
 for(let attempt=0;attempt<5;attempt++){
  const prior=await db.getWithMetadata(key,{type:'json'});
  if(prior&&!prior.etag)return false;
  const days=prior?.data||{};
  const counts=days[day]||{views:0,clicks:0};
  const result=await db.setJSON(key,{...days,[day]:{...counts,[kind]:counts[kind]+1}},prior?{onlyIfMatch:prior.etag}:{onlyIfNew:true});
  if(result.modified)return true;
 }
 return false;
}
export default async function handler(req){
 try{
  if(req.method!=='POST')return new Response(null,{status:405});
  assertSameOrigin(req);
  const {id,kind}=await readAuthPayload(req,512);
  await recordAdEvent(clientCommerceStore(),id,kind,Date.now());
  return new Response(null,{status:204});
 }catch(error){return errorResponse(error)}
}
