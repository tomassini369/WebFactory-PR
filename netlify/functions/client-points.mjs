import {assertSameOrigin,errorResponse,requireSiteCapability} from '../lib/client-auth.mjs';
import {clientCommerceStore} from '../lib/client-store.mjs';
import {isBusinessOwner} from '../lib/commercial-access.mjs';
import {customerPoints,getPointsRules,pointsBalances,pointsSummary,savePointsRules} from '../lib/points.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
export function createPointsHandler({authorize=requireSiteCapability,getStore=clientCommerceStore,clock=Date.now}={}) {
  return async req=>{
    try {
      if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
      const writing=req.method==='POST';
      if(writing)assertSameOrigin(req);
      const raw=writing?await req.text():'';
      if(raw.length>12000)throw fail('Request too large.',413);
      let input;try{input=raw?JSON.parse(raw):{}}catch{throw fail('Invalid request.')}
      if(!input||typeof input!=='object'||Array.isArray(input))throw fail('Invalid request.');
      const query=new URL(req.url).searchParams,siteId=writing?input.siteId:query.get('siteId'),ids=writing?null:query.get('customerIds')?.split(',');
      if(!/^[a-zA-Z0-9_-]{1,120}$/.test(siteId||''))throw fail('Invalid business.');
      const {site,membership}=await authorize(siteId,ids?'customers':'pos'),store=getStore(),now=clock();
      const reply=value=>Response.json({ok:true,...value},{headers:{'Cache-Control':'private, no-store'}});
      // The register sees the balance of the customer in front of it, never a list.
      if(input.action==='check')return reply(await customerPoints(store,site,{email:String(input.customer?.email||''),phone:String(input.customer?.phone||'')},now));
      if(ids) {
        if(ids.length>100||ids.some(id=>!/^[a-zA-Z0-9_-]{1,120}$/.test(id)))throw fail('Invalid request.');
        const rules=await getPointsRules(store,site);
        return reply({enabled:Boolean(rules?.enabled),balances:rules?.enabled?await pointsBalances(store,site,ids,now):{}});
      }
      if(!isBusinessOwner(membership))throw fail('Only the Owner can manage points. / Solo el Dueño puede manejar los puntos.',403);
      if(writing&&input.action!=='save')throw fail('Invalid request.');
      const rules=writing?await savePointsRules(store,site,input.rules,now):await getPointsRules(store,site);
      return reply({rules,summary:await pointsSummary(store,site,rules,now)});
    } catch(error){return errorResponse(error)}
  };
}
export default createPointsHandler();
export const config={rateLimit:{windowLimit:80,windowSize:60,aggregateBy:['ip']}};
