import {isBasicMembership} from '../../shared/membership-plans.mjs';
import {lastCosts,restockPlan} from '../../shared/restock-plan.mjs';
import {errorResponse,requireSiteCapability} from '../lib/client-auth.mjs';
import {clientCommerceStore} from '../lib/client-store.mjs';
import {isBusinessOwner} from '../lib/commercial-access.mjs';
import {loadAccountingTransactions} from './client-business-accounting.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
// Read only: receiving goods uses the audited inventory adjustment.
export function createRestockHandler({authorize=requireSiteCapability,getStore=clientCommerceStore,clock=Date.now}={}) {
  return async req=>{
    try {
      if(req.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
      const query=new URL(req.url).searchParams,siteId=query.get('siteId');
      if(!/^[a-zA-Z0-9_-]{1,120}$/.test(siteId||''))throw fail('Invalid business.');
      const {site,membership}=await authorize(siteId,'catalog');
      if(!isBusinessOwner(membership))throw fail('Owner access required. / Solo el Dueño puede ver esta lista.',403);
      if(isBasicMembership(site))throw fail('Inventory requires Standard or Premium. / El inventario requiere Standard o Premium.',403);
      const options={cover:Number(query.get('cover')||30),now:clock()};
      const empty=restockPlan(site,[],options);
      if(!empty.tracked)return Response.json({ok:true,plan:empty},{headers:{'Cache-Control':'private, no-store'}});
      const store=getStore();
      const [records,ledger]=await Promise.all([loadAccountingTransactions(store,site.siteId),store.get(`${site.siteId}/accounting/ledger.json`,{type:'json'})]);
      return Response.json({ok:true,plan:restockPlan(site,records,{...options,costs:lastCosts(ledger?.entries)})},{headers:{'Cache-Control':'private, no-store'}});
    }catch(error){return errorResponse(error);}
  };
}
export default createRestockHandler();
export const config={rateLimit:{windowLimit:60,windowSize:60,aggregateBy:['ip']}};
