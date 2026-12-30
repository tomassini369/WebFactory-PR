import crypto from 'node:crypto';
import {awayCustomers} from '../../shared/returning-customers.mjs';
import {assertSameOrigin,errorResponse,requireSiteCapability} from '../lib/client-auth.mjs';
import {clientCommerceStore,clientEventStore} from '../lib/client-store.mjs';
import {isBusinessOwner} from '../lib/commercial-access.mjs';
import {preferenceKey} from '../lib/marketing-preferences.mjs';
import {loadAccountingTransactions} from './client-business-accounting.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const YEAR=366*864e5;
// Only an identifier and a date are kept for each contact, never the email or phone.
export function createReturningCustomersHandler({authorize=requireSiteCapability,getStore=clientCommerceStore,getEvents=clientEventStore,clock=Date.now}={}) {
  return async req=>{
    try {
      if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
      const writing=req.method==='POST',query=new URL(req.url).searchParams;
      if(writing)assertSameOrigin(req);
      const raw=writing?await req.text():'';
      if(raw.length>1000)throw fail('Request too large.',413);
      const input=raw?JSON.parse(raw):{};
      if(!input||typeof input!=='object'||Array.isArray(input))throw fail('Invalid request.');
      const siteId=writing?input.siteId:query.get('siteId');
      if(!/^[a-zA-Z0-9_-]{1,120}$/.test(siteId||''))throw fail('Invalid business.');
      const {site,membership}=await authorize(siteId,'customers');
      if(!isBusinessOwner(membership))throw fail('Owner access required. / Solo el Dueño puede ver esta lista.',403);
      const store=getStore(),key=`${site.siteId}/customer-contacts.json`,now=clock();
      const reply=value=>Response.json({ok:true,...value},{headers:{'Cache-Control':'private, no-store'}});

      if(writing) {
        if(!/^[a-f0-9]{32}$/.test(input.id||'')||typeof input.contacted!=='boolean')throw fail('Invalid request.');
        for(let attempt=0;attempt<4;attempt++) {
          const saved=await store.getWithMetadata(key,{type:'json',consistency:'strong'});
          if(saved&&!saved.etag)throw fail('Concurrency information unavailable.',503);
          const contacts=Object.fromEntries(Object.entries(saved?.data?.contacts||{}).filter(([,at])=>now-Date.parse(at)<YEAR));
          if(input.contacted)contacts[input.id]=new Date(now).toISOString();else delete contacts[input.id];
          const result=await store.setJSON(key,{siteId:site.siteId,contacts},saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});
          if(result.modified)return reply({contactedAt:contacts[input.id]||null});
        }
        throw fail('The list changed. Try again. / La lista cambió. Intenta de nuevo.',409);
      }

      const idOf=who=>crypto.createHash('sha256').update(site.siteId+'\n'+who).digest('hex').slice(0,32);
      const options={days:Number(query.get('days')||60),timeZone:site.settings?.timezone||'America/Puerto_Rico',now,idOf};
      awayCustomers([],options);
      const [records,saved]=await Promise.all([loadAccountingTransactions(store,site.siteId),store.get(key,{type:'json',consistency:'strong'})]);
      const report=awayCustomers(records,{...options,contacted:saved?.contacts||{}}),events=getEvents();
      report.customers=await Promise.all(report.customers.map(async person=>({...person,
        noEmail:Boolean(person.email&&(await events.get(preferenceKey(site.siteId,person.email),{type:'json'}))?.unsubscribed)})));
      return reply({report});
    }catch(error){return errorResponse(error instanceof SyntaxError?fail('Invalid JSON request.'):error);}
  };
}
export default createReturningCustomersHandler();
export const config={rateLimit:{windowLimit:60,windowSize:60,aggregateBy:['ip']}};
