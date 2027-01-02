import {moneyFlow,monthRange} from '../../shared/money-flow.mjs';
import {errorResponse,requireSiteCapability} from '../lib/client-auth.mjs';
import {clientCommerceStore} from '../lib/client-store.mjs';
import {isBusinessOwner} from '../lib/commercial-access.mjs';
import {loadAccountingTransactions} from './client-business-accounting.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const LIMIT=1500;
// Expenses written in the cash register since the first month shown.
async function cashMovements(store,siteId,since) {
  const keys=[];
  for await(const page of store.list({prefix:`${siteId}/cash-register/`,paginate:true}))keys.push(...(page.blobs||[]).map(blob=>blob.key));
  // A closing is named by its closing time, and holds only movements from before it.
  for await(const page of store.list({prefix:`${siteId}/cash-closings/`,paginate:true}))
    keys.push(...(page.blobs||[]).map(blob=>blob.key).filter(key=>Number.parseInt(key.split('/').at(-1),10)>=since));
  if(keys.length>LIMIT)throw fail('Too many cash closings to read. / Hay demasiados cierres de caja para leer.',413);
  const rows=[];
  for(let index=0;index<keys.length;index+=40)
    for(const saved of await Promise.all(keys.slice(index,index+40).map(key=>store.get(key,{type:'json'}))))
      for(const shift of [saved,saved?.open,saved?.last])rows.push(...(shift?.movements||[]));
  return rows;
}
// Read only. Expenses are written and corrected through the accounting ledger.
export function createMoneyFlowHandler({authorize=requireSiteCapability,getStore=clientCommerceStore,clock=Date.now}={}) {
  return async req=>{
    try {
      if(req.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
      const query=new URL(req.url).searchParams,siteId=query.get('siteId');
      if(!/^[a-zA-Z0-9_-]{1,120}$/.test(siteId||''))throw fail('Invalid business.');
      const {site,membership}=await authorize(siteId,'analytics');
      if(!isBusinessOwner(membership))throw fail('Owner access required. / Solo el Dueño puede ver los gastos.',403);
      const options={end:query.get('end'),timeZone:site.settings?.timezone||'America/Puerto_Rico',now:clock()},{first}=monthRange(options.end,options);
      const store=getStore();
      const [records,ledger,cash]=await Promise.all([loadAccountingTransactions(store,site.siteId),store.get(`${site.siteId}/accounting/ledger.json`,{type:'json'}),
        // One day earlier covers every time zone.
        cashMovements(store,site.siteId,Date.parse(first+'-01T00:00:00Z')-864e5)]);
      return Response.json({ok:true,revision:ledger?.revision||0,report:moneyFlow(records,ledger?.entries,{...options,cash})},{headers:{'Cache-Control':'private, no-store'}});
    }catch(error){return errorResponse(error);}
  };
}
export default createMoneyFlowHandler();
export const config={rateLimit:{windowLimit:60,windowSize:60,aggregateBy:['ip']}};
