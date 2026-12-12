import {createHash} from 'node:crypto';
// Preview 154 reviews the layout using the already public campaign in preview 152.
const campaignPreview='https://deploy-preview-152--webfactorypr.netlify.app';
export const pilotId='6910dc05-d8c9-48c6-b90f-1c07c501db06';
export function isLayoutPreview(req){
 return new URL(req.url).hostname==='deploy-preview-154--webfactorypr.netlify.app';
}
export async function publicPilot(){
 const response=await fetch(campaignPreview+'/.netlify/functions/marketplace-ads?scope=public&feed=1',{
  redirect:'error',signal:AbortSignal.timeout(5000)
 });
 if(!response.ok)throw Error('Public campaign feed unavailable');
 const {ads}=await response.json();
 const ad=ads.find(ad=>ad.id===pilotId&&ad.endsAt>Date.now());
 return ad?{...ad,municipalities:['San Juan']}:undefined;
}
export async function publicPilotMedia(req,index){
 const range=req.headers.get('range');
 const response=await fetch(campaignPreview+'/.netlify/functions/marketplace-ad-media?id='+pilotId+'&index='+index,{
  method:req.method,headers:range?{Range:range}:{},redirect:'error',signal:AbortSignal.timeout(15000)
 });
 const headers=new Headers({'Cache-Control':'private, no-store'});
 for(const name of ['Content-Type','Content-Range','Accept-Ranges','Content-Length']){
  if(response.headers.has(name))headers.set(name,response.headers.get(name));
 }
 return new Response(response.body,{status:response.status,headers});
}

// The linked consumer is identified only after the advertiser authentication checks.
export function pilotConsumer(actor){
 return Boolean(actor?.confirmedAt && pilotEmailMatches(actor));
}
export function pilotEmailMatches(actor){
 return Boolean(typeof actor?.email==='string' &&
  createHash('sha256').update(actor.email.trim().toLowerCase()).digest('hex')==='b7a89d49a9a6b2a450b3e2de571cbe316aeb578aa4f61c4c4c16f5e67d2d0a3d');
}
