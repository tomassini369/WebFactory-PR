import {assertSameOrigin,requireSiteAccess,errorResponse} from '../lib/client-auth.mjs';
import {moves,previewMoves,executeCheckedMoves} from '../lib/chatgpt-agenda.mjs';
import {membershipAllowsCapability} from '../../shared/membership-plans.mjs';
import {siteEntitlement} from '../lib/subscription-billing.mjs';
import {z} from 'zod';

const input=z.object({siteId:z.string().min(1).max(120),moves,
  planVersion:z.string().regex(/^[a-f0-9]{64}$/).optional()}).strict();

export default async function handler(req){
 try{
  if(req.method!=='POST')return new Response(null,{status:405});
  assertSameOrigin(req);
  if(!req.headers.get('content-type')?.includes('application/json'))return new Response(null,{status:415});
  const raw=await req.text();
  const parsed=raw.length<=6000&&input.safeParse(JSON.parse(raw));
  if(!parsed||!parsed.success)return Response.json({ok:false},{status:400});
  const data=parsed.data;
  const check=async()=>{
    const {user,site}=await requireSiteAccess(data.siteId,['owner']);
    if(!user.id||site.siteId!==data.siteId||!membershipAllowsCapability(site,'bookings')||!siteEntitlement(site).public)
      throw Object.assign(new Error('Booking access required.'),{status:403});
    return {site,user};
  };
  const {site,user}=await check();
  const scope={id:'portal:'+user.id};
  const reply=value=>Response.json({ok:true,...value},{headers:{'Cache-Control':'no-store'}});
  if(!data.planVersion){
    const plan=await previewMoves(site,scope,data.moves);
    return reply({planVersion:plan.planVersion,timezone:plan.timezone,items:plan.items});
  }
  const {verified,results}=await executeCheckedMoves(site,scope,data,async()=>{
    const current=await check();
    return current.user.id===user.id?current.site:null;
  });
  return reply({verified,results});
 }catch(error){return errorResponse(error instanceof SyntaxError?Object.assign(new Error('Invalid input.'),{status:400}):error)}
}
export const config={rateLimit:{windowLimit:20,windowSize:60,aggregateBy:['ip']}};
