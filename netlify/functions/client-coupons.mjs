import {assertSameOrigin,errorResponse,requireSiteCapability} from '../lib/client-auth.mjs';
import {clientCommerceStore} from '../lib/client-store.mjs';
import {isBusinessOwner} from '../lib/commercial-access.mjs';
import {findCoupon,listCoupons,saveCoupon} from '../lib/coupons.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
export function createCouponsHandler({authorize=requireSiteCapability,getStore=clientCommerceStore,clock=Date.now}={}) {
  return async req=>{
    try {
      if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
      const writing=req.method==='POST';
      if(writing)assertSameOrigin(req);
      const raw=writing?await req.text():'';
      if(raw.length>4000)throw fail('Request too large.',413);
      let input;try{input=raw?JSON.parse(raw):{}}catch{throw fail('Invalid request.')}
      if(!input||typeof input!=='object'||Array.isArray(input))throw fail('Invalid request.');
      const siteId=writing?input.siteId:new URL(req.url).searchParams.get('siteId');
      if(!/^[a-zA-Z0-9_-]{1,120}$/.test(siteId||''))throw fail('Invalid business.');
      const {site,membership}=await authorize(siteId,'pos'),store=getStore(),now=clock();
      const reply=value=>Response.json({ok:true,...value},{headers:{'Cache-Control':'private, no-store'}});
      // The register asks for one code and never receives the list.
      if(input.action==='check')return reply({coupon:await findCoupon(store,site,input.code,now)});
      if(!isBusinessOwner(membership))throw fail('Only the Owner can manage coupons. / Solo el Dueño puede manejar los cupones.',403);
      if(!writing)return reply({coupons:await listCoupons(store,site,now)});
      if(!['create','update'].includes(input.action))throw fail('Invalid request.');
      return reply({coupon:await saveCoupon(store,site,input.coupon,{create:input.action==='create',now})});
    } catch(error){return errorResponse(error)}
  };
}
export default createCouponsHandler();
export const config={rateLimit:{windowLimit:40,windowSize:60,aggregateBy:['ip']}};
