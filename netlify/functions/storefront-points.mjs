import {membershipAllowsCapability} from '../../shared/membership-plans.mjs';
import {assertSameOrigin,errorResponse,requireMarketplaceUser} from '../lib/client-auth.mjs';
import {clientCommerceStore,getClientSite} from '../lib/client-store.mjs';
import {emailConfigured,sendEmail} from '../lib/email.mjs';
import {customerPoints} from '../lib/points.mjs';
import {pointsOffer,pointsStep,trustPointsAccount} from '../lib/points-proof.mjs';
import {siteEntitlement} from '../lib/subscription-billing.mjs';
import {endUnfinishedCheckout} from '../lib/unfinished-checkout.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
/** Public: a balance is shown only to whoever proves the email, with a code or a confirmed account. */
export function createStorefrontPointsHandler({getSite=getClientSite,isPublic=site=>siteEntitlement(site).public,getStore=clientCommerceStore,clock=Date.now,deliver=sendEmail,ready=emailConfigured,account=requireMarketplaceUser,pause}={}) {
  return async req=>{
    try {
      if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
      assertSameOrigin(req);
      const raw=await req.text();
      if(raw.length>2000)throw fail('Request too large.',413);
      let input;try{input=JSON.parse(raw)}catch{throw fail('Invalid request.')}
      if(!input||typeof input!=='object'||!/^[a-zA-Z0-9_-]{1,120}$/.test(input.siteId||''))throw fail('Invalid business.');
      const site=await getSite(input.siteId);
      if(!site||!isPublic(site))throw fail('Business site not found.',404);
      const store=getStore(),now=clock(),reply=value=>Response.json({ok:true,...value},{headers:{'Cache-Control':'no-store'}});
      const before=email=>endUnfinishedCheckout(site,{previousTransactionId:input.previousTransactionId,points:true,email},req.url);
      if(!membershipAllowsCapability(site,'pos')) {
        if(input.step==='ready')return reply({available:false});
        throw fail('This business is not using points now. / Este negocio no está usando puntos ahora.');
      }
      if(input.step==='account') {
        const user=await pointsOffer(store,site,ready)&&await account().catch(()=>null),email=user?.confirmedAt?String(user.email||'').trim().toLowerCase():'';
        if(!email)return reply({email:''});
        await before(email);
        const mine=await customerPoints(store,site,{email},now);
        return reply(mine.balance>0?{email,token:await trustPointsAccount(store,site,email,{now}),...mine}:{email:''});
      }
      return reply(await pointsStep(input,{store,site,now,deliver,ready,before,pause}));
    } catch(error){return errorResponse(error)}
  };
}
export default createStorefrontPointsHandler();
export const config={rateLimit:{windowLimit:20,windowSize:60,aggregateBy:['ip']}};
