import {getUser} from '@netlify/identity';
import {assertSameOrigin,errorResponse} from '../lib/client-auth.mjs';
import {readAuthPayload} from '../lib/auth-gateway.mjs';
import {clientCommerceStore} from '../lib/client-store.mjs';
import {recordAdEvent} from '../lib/placement-stats.mjs';
import {isLayoutPreview} from '../lib/preview-pilot-feed.mjs';

export const config={rateLimit:{windowLimit:90,windowSize:60,aggregateBy:['ip']}};
export default async function handler(req){
 try{
  if(req.method!=='POST')return new Response(null,{status:405});
  assertSameOrigin(req);
  const {id,kind}=await readAuthPayload(req,512);
  const viewer=await getUser();
  // Do not treat an expired or unresolved session as an anonymous view.
  if(!viewer&&/(?:^|;\s*)(nf_jwt|nf_refresh|__Host-wf-session)=/.test(req.headers.get('cookie')||''))return new Response(null,{status:204});
  if(['views','clicks','shares'].includes(kind))await recordAdEvent(clientCommerceStore(),id,kind,Date.now(),{viewer,preview:isLayoutPreview(req)});
  return new Response(null,{status:204});
 }catch(error){return errorResponse(error)}
}
