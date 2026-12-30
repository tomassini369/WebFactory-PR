import {businessAnalytics} from '../../shared/business-analytics.mjs';
import {errorResponse,requireSiteCapability} from '../lib/client-auth.mjs';
import {isBusinessOwner} from '../lib/commercial-access.mjs';
import {clientCommerceStore} from '../lib/client-store.mjs';
import {loadAccountingTransactions} from './client-business-accounting.mjs';

// Reads the whole history or fails: a partial total is never shown as complete.
export function createAnalyticsHandler({authorize=requireSiteCapability,getStore=clientCommerceStore,clock=Date.now}={}) {
  return async req=>{
    try {
      if(req.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
      const query=new URL(req.url).searchParams,siteId=query.get('siteId');
      if(!/^[a-zA-Z0-9_-]{1,120}$/.test(siteId||''))throw Object.assign(new Error('Invalid business.'),{status:400});
      const {site,membership}=await authorize(siteId,'analytics');
      const options={from:query.get('from'),to:query.get('to'),timeZone:site.settings?.timezone||'America/Puerto_Rico',now:clock()};
      businessAnalytics([],options);
      // Sales by person stay with the Owner, like the rest of the ledger.
      const store=getStore(),owner=isBusinessOwner(membership);
      const [records,ledger]=await Promise.all([loadAccountingTransactions(store,site.siteId),owner?store.get(`${site.siteId}/accounting/ledger.json`,{type:'json'}):null]);
      const team=owner?{employees:site.employees||[],members:site.members||[],ledger}:null;
      return Response.json({ok:true,report:businessAnalytics(records,{...options,team})},{headers:{'Cache-Control':'private, no-store'}});
    }catch(error){return errorResponse(error);}
  };
}
export default createAnalyticsHandler();
export const config={rateLimit:{windowLimit:60,windowSize:60,aggregateBy:['ip']}};
