import {businessAnalytics} from '../../shared/business-analytics.mjs';
import {errorResponse,requireSiteCapability} from '../lib/client-auth.mjs';
import {clientCommerceStore} from '../lib/client-store.mjs';
import {loadAccountingTransactions} from './client-business-accounting.mjs';

// Reads the whole history or fails: a partial total is never shown as complete.
export function createAnalyticsHandler({authorize=requireSiteCapability,getStore=clientCommerceStore,clock=Date.now}={}) {
  return async req=>{
    try {
      if(req.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
      const query=new URL(req.url).searchParams,siteId=query.get('siteId');
      if(!/^[a-zA-Z0-9_-]{1,120}$/.test(siteId||''))throw Object.assign(new Error('Invalid business.'),{status:400});
      const {site}=await authorize(siteId,'analytics');
      const options={from:query.get('from'),to:query.get('to'),timeZone:site.settings?.timezone||'America/Puerto_Rico',now:clock()};
      businessAnalytics([],options);
      const records=await loadAccountingTransactions(getStore(),site.siteId);
      return Response.json({ok:true,report:businessAnalytics(records,options)},{headers:{'Cache-Control':'private, no-store'}});
    }catch(error){return errorResponse(error);}
  };
}
export default createAnalyticsHandler();
export const config={rateLimit:{windowLimit:60,windowSize:60,aggregateBy:['ip']}};
