import {assertSameOrigin,errorResponse,requireSiteAccess} from '../lib/client-auth.mjs';
import {readAuthPayload,authJson} from '../lib/auth-gateway.mjs';
import {clientCommerceStore,clientSiteStore,getClientSiteBySlug} from '../lib/client-store.mjs';
import {discoverableSite} from '../lib/marketplace.mjs';
import {audienceDay,audienceReport,ensureStart,validVisit,visitKey,linkedVisit} from '../lib/marketplace-audience.mjs';
export default async req=>{
 try{
  assertSameOrigin(req);
  const db=clientCommerceStore(),params=new URL(req.url).searchParams;
  if(req.method==='GET'){
   const {site}=await requireSiteAccess(params.get('siteId'),['owner']);
   return authJson({ok:true,...await audienceReport(db,clientSiteStore(),site,params.get('week')==='previous',Date.now(),params.get('detail')==='1')});
  }
  if(req.method!=='POST')return new Response(null,{status:405});
  const p=await readAuthPayload(req,2048),now=Date.now();
  if(!validVisit(p.visit)||typeof p.slug!=='string'||!/^[-a-z0-9]{1,80}$/.test(p.slug))return new Response(null,{status:400});
  const site=await getClientSiteBySlug(p.slug);
  if(!discoverableSite(site))return new Response(null,{status:404});
  if(p.kind==='visits'){
   if(p.visit.slice(0,10)!==audienceDay(now)||!['feed','search','promotion','profile'].includes(p.source))return new Response(null,{status:400});
   await ensureStart(db,site.siteId,now);
   await db.setJSON(visitKey(site.siteId,p.visit),{at:now,kind:'visits',source:p.source,promotion:typeof p.promotion==='string'?p.promotion.slice(0,500):''},{onlyIfNew:true});
  }else if(p.kind==='directoryDirections'){
   const location=site.business?.locations?.find(l=>l.active!==false&&l.id===p.location);
   if(!location||p.visit.slice(0,10)!==audienceDay(now))return new Response(null,{status:400});
   await ensureStart(db,site.siteId,now);
   await db.setJSON(site.siteId+'/marketplace-audience/'+audienceDay(now)+'/directory-'+p.visit,{kind:'directions',location:location.name},{onlyIfNew:true});
  }else{
   if(!['calls','whatsapp','directions','starts'].includes(p.kind))return new Response(null,{status:400});
   const visit=await linkedVisit(db,site.siteId,p.visit);
   if(visit){
    const location=(site.business?.locations||[]).find(l=>l.id===p.location)?.name||'';
    await db.setJSON(site.siteId+'/marketplace-audience/'+audienceDay(now)+'/'+p.kind+'-'+p.visit+'-'+encodeURIComponent(location),{kind:p.kind,location,promotion:visit.promotion},{onlyIfNew:true});
   }
  }
  return authJson({ok:true});
 }catch(error){return errorResponse(error)}
};
export const config={rateLimit:{windowLimit:90,windowSize:60,aggregateBy:['ip']}};
