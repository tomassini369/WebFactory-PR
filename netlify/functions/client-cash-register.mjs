import {changeRegister,closingView,registerView} from '../../shared/cash-register.mjs';
import {assertSameOrigin,errorResponse,requireSiteCapability} from '../lib/client-auth.mjs';
import {clientCommerceStore} from '../lib/client-store.mjs';
import {assertPosLocation} from '../lib/commercial-access.mjs';
import {displayActor} from '../lib/customer-display.mjs';
import {loadAccountingTransactions} from './client-business-accounting.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const HISTORY=30;
export function createCashRegisterHandler({authorize=requireSiteCapability,getStore=clientCommerceStore,clock=Date.now}={}) {
  return async req=>{
    try {
      if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
      const writing=req.method==='POST',query=new URL(req.url).searchParams;
      if(writing)assertSameOrigin(req);
      const raw=writing?await req.text():'';
      if(raw.length>4000)throw fail('Request too large.',413);
      const input=raw?JSON.parse(raw):{};
      if(!input||typeof input!=='object'||Array.isArray(input))throw fail('Invalid request.');
      const siteId=writing?input.siteId:query.get('siteId'),locationId=String((writing?input.locationId:query.get('locationId'))||'');
      if(!/^[a-zA-Z0-9_-]{1,120}$/.test(siteId||'')||!/^[a-zA-Z0-9_-]{0,120}$/.test(locationId))throw fail('Invalid business.');
      const {site,user,membership}=await authorize(siteId,'pos'),manager=['owner','admin'].includes(membership?.role);
      if(!manager&&membership?.permissions?.collect!==true)throw fail('Collection permission required / Se requiere permiso de cobro.',403);
      const locations=(site.business?.locations||[]).filter(location=>location.active!==false).map(location=>location.id);
      if(locationId?!locations.includes(locationId):locations.length>1)throw fail('Choose the branch. / Selecciona la sucursal.');
      assertPosLocation(site,membership,{locationId});
      const store=getStore(),drawer=locationId||'main',key=`${site.siteId}/cash-register/${drawer}.json`,archive=`${site.siteId}/cash-closings/${drawer}/`;
      const reply=value=>Response.json({ok:true,...value},{headers:{'Cache-Control':'private, no-store'}});
      const archiveKey=closing=>`${archive}${String(Date.parse(closing.closedAt)).padStart(15,'0')}-${closing.id}.json`;
      const saved=await store.getWithMetadata(key,{type:'json',consistency:'strong'}),register=saved?.data||null;

      if(!writing&&query.get('history')) {
        if(!manager)throw fail('Only the owner can see earlier closings. / Solo el Dueño puede ver cierres anteriores.',403);
        const keys=[];
        for await(const page of store.list({prefix:archive,paginate:true}))keys.push(...(page.blobs||[]).map(blob=>blob.key));
        const recent=(await Promise.all(keys.sort().reverse().slice(0,HISTORY).map(item=>store.get(item,{type:'json'})))).filter(Boolean);
        if(register?.last&&!recent.some(row=>row.id===register.last.id))recent.unshift(register.last);
        return reply({closings:recent.slice(0,HISTORY).map(closingView)});
      }

      const options={now:clock(),manager,locationId,locations};
      // Only a closing or the owner's detail needs every payment.
      const load=()=>loadAccountingTransactions(store,site.siteId);
      if(!writing)return reply({register:registerView(register,{...options,records:manager&&query.get('detail')?await load():null})});

      const records=input.action==='close'?await load():null;
      const change=changeRegister(register,input,{...options,now:clock(),records:records||[],actor:{id:displayActor(user),name:String(user.userMetadata?.full_name||user.email||'')}});
      if(change.changed) {
        if(saved&&!saved.etag)throw fail('Concurrency information unavailable.',503);
        // The last closing is kept in the register until the next one replaces
        // it, so it is archived first and a failed write never loses it.
        if(input.action==='close'&&register?.last)await store.setJSON(archiveKey(register.last),register.last);
        const result=await store.setJSON(key,change.register,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});
        if(!result.modified)throw fail('The register changed. Review it again. / La caja cambió. Revísala de nuevo.',409);
      }
      return reply({register:registerView(change.register,{...options,records})});
    }catch(error){return errorResponse(error instanceof SyntaxError?fail('Invalid JSON request.'):error);}
  };
}
export default createCashRegisterHandler();
export const config={rateLimit:{windowLimit:90,windowSize:60,aggregateBy:['ip']}};
