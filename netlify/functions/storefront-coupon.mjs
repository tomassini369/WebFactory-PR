import {couponWhere} from '../../shared/coupons.mjs';
import {membershipAllowsCapability} from '../../shared/membership-plans.mjs';
import {assertSameOrigin,errorResponse} from '../lib/client-auth.mjs';
import {clientCommerceStore,getClientSite} from '../lib/client-store.mjs';
import {findCoupon,listCoupons} from '../lib/coupons.mjs';
import {siteEntitlement} from '../lib/subscription-billing.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
/** Public: says whether the store takes coupons now, and checks one code. It never lists codes. */
export function createStorefrontCouponHandler({getSite=getClientSite,isPublic=site=>siteEntitlement(site).public,getStore=clientCommerceStore,clock=Date.now}={}) {
  return async req=>{
    try {
      if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
      const writing=req.method==='POST';
      if(writing)assertSameOrigin(req);
      const raw=writing?await req.text():'';
      if(raw.length>1000)throw fail('Request too large.',413);
      let input;try{input=raw?JSON.parse(raw):{}}catch{throw fail('Invalid request.')}
      const siteId=writing?input?.siteId:new URL(req.url).searchParams.get('siteId');
      if(!/^[a-zA-Z0-9_-]{1,120}$/.test(siteId||''))throw fail('Invalid business.');
      const site=await getSite(siteId);
      if(!site||!isPublic(site))throw fail('Business site not found.',404);
      const allowed=membershipAllowsCapability(site,'pos'),reply=value=>Response.json({ok:true,...value},{headers:{'Cache-Control':'no-store'}});
      if(!writing)return reply({available:allowed&&(await listCoupons(getStore(),site,clock())).some(coupon=>coupon.state==='ready'&&couponWhere(coupon)!=='pos')});
      if(!allowed)throw fail('We could not find that coupon. / No encontramos ese cupón.');
      return reply({coupon:await findCoupon(getStore(),site,input.code,clock(),'online')});
    } catch(error){return errorResponse(error)}
  };
}
export default createStorefrontCouponHandler();
export const config={rateLimit:{windowLimit:20,windowSize:60,aggregateBy:['ip']}};
