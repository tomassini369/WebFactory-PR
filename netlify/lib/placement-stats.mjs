import {pilotId,publicPilot} from './preview-pilot-feed.mjs';
import {adKey,adId} from './marketplace-ads.mjs';
export async function recordAdEvent(db,id,kind,now,{preview=false,post}={}){
 if(!adId(id)||!['views','clicks','shares','likes','saves'].includes(kind))return false;
 const pilot=preview&&id===pilotId;
 const row=pilot?await publicPilot():await db.get(adKey(id),{type:'json'});
 if(!row||!(row.endsAt>now))return false;
 const expected=row.promotion&&row.slug?'p-'+encodeURIComponent(row.slug+'/'+row.promotion):'p-'+id;
 if(['likes','saves'].includes(kind)&&post!==expected)return false;
 if(!pilot&&(row.status!=='paid'||row.moderation!=='approved'||!row.paidAt||row.paidAt>now))return false;
 // PR uses UTC-4 year-round. Store daily totals only, independent of billing.
 const day=new Date(now-4*3600000).toISOString().slice(0,10);
 const key='marketplace-ad-stats/'+id+'.json';
 for(let attempt=0;attempt<5;attempt++){
  const prior=await db.getWithMetadata(key,{type:'json'});
  if(prior&&!prior.etag)return false;
  const days=prior?.data||{};
  const counts=days[day]||{views:0,clicks:0};
  const result=await db.setJSON(key,{...days,[day]:{...counts,[kind]:(counts[kind]||0)+1}},prior?{onlyIfMatch:prior.etag}:{onlyIfNew:true});
  if(result.modified)return true;
 }
 return false;
}
