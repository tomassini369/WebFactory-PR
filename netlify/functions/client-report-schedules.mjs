import {assertSameOrigin,requireSiteAccess,errorResponse} from '../lib/client-auth.mjs';
import {clientOAuthStore} from '../lib/client-store.mjs';
import {reportOwner,intervals} from '../lib/portal-reports.mjs';
import {jobKey} from '../lib/chatgpt-schedules.mjs';

export function createReportSchedules(authorize=requireSiteAccess){return async function handler(req){
 try{
  if(!['GET','POST'].includes(req.method))return new Response(null,{status:405});
  assertSameOrigin(req);
  const siteId=new URL(req.url).searchParams.get('siteId');
  const {site,user}=await authorize(siteId,['owner']);
  const id=reportOwner(site,user),db=clientOAuthStore();
  const key=frequency=>jobKey({id,siteId:site.siteId},'summary',frequency);
  const fail=(status=400)=>Object.assign(new Error('Reload reports and try again.'),{status});
  const read=async frequency=>{
    const saved=await db.getWithMetadata(key(frequency),{type:'json'});
    const r=saved?.data;
    if(saved&&(!saved.etag||r?.source!=='portal'||r.siteId!==site.siteId||r.ownerId!==user.id||
       r.grantId!==id||r.frequency!==frequency||r.kind!=='summary'))throw fail(409);
    return saved;
  };
  if(req.method==='POST'){
    if(!req.headers.get('content-type')?.includes('application/json'))throw fail();
    const raw=await req.text();
    if(raw.length>1024)throw fail();
    const {frequency,revision,action}=JSON.parse(raw)||{};
    if(!intervals.includes(frequency)||!['enable','pause','remove'].includes(action)||!Number.isSafeInteger(revision))throw fail();
    const saved=await read(frequency);
    if((saved?.data.revision??0)!==revision||(!saved&&action!=='enable'))throw fail(409);
    const row={source:'portal',ownerId:user.id,grantId:id,siteId:site.siteId,kind:'summary',frequency,
      revision:revision+1,paused:action!=='enable',removed:action==='remove'};
    if(!row.removed&&saved)Object.assign(row,{latest:saved.data.latest??null,lastRun:saved.data.lastRun??null});
    const result=await db.setJSON(key(frequency),row,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});
    if(!result.modified)throw fail(409);
  }
  const jobs=await Promise.all(intervals.map(async frequency=>{
    const r=(await read(frequency))?.data;
    return {frequency,revision:r?.revision??0,state:!r||r.removed?'off':r.paused?'paused':'active',
      failed:r?.lastRun?.status==='failed',latest:r?.latest??null};
  }));
  return Response.json({jobs},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return errorResponse(error)}
}
}
export default createReportSchedules();
export const config={rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip']}};
