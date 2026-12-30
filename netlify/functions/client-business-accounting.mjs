import { createHash } from 'node:crypto';
import { membershipAllowsCapability } from '../../shared/membership-plans.mjs';
import { assertSameOrigin, errorResponse, requireSiteAccess } from '../lib/client-auth.mjs';
import { clientCommerceStore } from '../lib/client-store.mjs';
import {importApprovedShift} from '../lib/workforce-accounting.mjs';
import {workforceKey} from '../lib/workforce.mjs';
import {withRecurring} from '../../shared/recurring-expenses.mjs';
import { accountingReport, appendEntry, emptyLedger, fail, localDay, reportCsv } from '../lib/business-accounting.mjs';

export async function loadAccountingTransactions(store,siteId) {
  const records=[]; const deadline=Date.now()+20000;
  for (const kind of ['orders','bookings']) {
    for await (const page of store.list({prefix:`${siteId}/${kind}/`,paginate:true})) {
      if (records.length+(page.blobs||[]).length>10000 || Date.now()>deadline) throw fail('Report exceeds the synchronous export limit. No partial report was returned.',413);
      for(let index=0;index<(page.blobs||[]).length;index+=40) {
        if(Date.now()>deadline)throw fail('Report timed out. No partial report was returned.',503);
        const batch=await Promise.all(page.blobs.slice(index,index+40).map(blob=>store.get(blob.key,{type:'json'})));
        if(batch.some(r=>!r||r.siteId!==siteId))throw fail('Business records changed. Reload the report.',409);
        records.push(...batch);
      }
    }
  }
  return records;
}
export function createAccountingHandler({authorize=requireSiteAccess,getStore=clientCommerceStore}={}) { return async req=>{
  try {
    if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
    assertSameOrigin(req);
    const url=new URL(req.url);
    if(Number(req.headers.get('content-length')||0)>20000)throw fail('Request too large.',413);
    const raw=req.method==='POST'?await req.text():'';
    if(raw.length>20000)throw fail('Request too large.',413);
    const payload=raw?JSON.parse(raw):{};
    const siteId=req.method==='POST'?payload.siteId:url.searchParams.get('siteId');
    if(!/^[a-zA-Z0-9_-]{1,120}$/.test(siteId||''))throw fail('Invalid business.');
    // Salary access is deliberately stricter than general employee/payment permissions.
    const {site,user}=await authorize(siteId,['owner']);
    const store=getStore(),key=`${site.siteId}/accounting/ledger.json`;
    const saved=await store.getWithMetadata(key,{type:'json'});
    const ledger=saved?.data||{...emptyLedger(),siteId:site.siteId};
    if(req.method==='POST') {
      if(!['expense','allocation','void','recurring','recurring_stop'].includes(payload.type))throw fail('Workforce and salary operations are archived.',410);
      if(payload.type==='void'&&!withRecurring(ledger.entries||[],localDay(new Date().toISOString(),site.settings?.timezone||'America/Puerto_Rico')).some(entry=>entry.id===payload.targetId&&['expense','allocation'].includes(entry.type)))throw fail('Only commercial costs and allocations may be corrected here.',403);
      if(payload.type==='allocation') {
        const transactions=await loadAccountingTransactions(store,site.siteId);
        if(!transactions.some(e=>e.transactionId===payload.transactionId))throw fail('Transaction does not belong to this business.',404);
      }
      const next=payload.type==='attendance_import'?importApprovedShift(ledger,payload,await store.get(workforceKey(site.siteId),{type:'json'}),site,user.email||user.id):appendEntry(ledger,payload,site,user.email||user.id);
      if(next!==ledger){
        if(saved&&!saved.etag)throw fail('Concurrency information unavailable.',503);
        const result=await store.setJSON(key,next,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});
        if(!result.modified)throw fail('Another owner updated this ledger. Reload and retry.',409);
      }
      return Response.json({ok:true,revision:next.revision},{headers:{'Cache-Control':'private, no-store'}});
    }
    const transactions=await loadAccountingTransactions(store,site.siteId);
    const report=accountingReport(ledger,transactions,site,url.searchParams.get('from'),url.searchParams.get('to'),url.searchParams.get('employeeId')||'');
    const format=url.searchParams.get('format'),snapshot=url.searchParams.get('snapshot');
    if(['csv','xlsx','pdf'].includes(format)){
      if(!membershipAllowsCapability(site,'analytics'))throw fail('Report unavailable for this plan.',403);
      if(snapshot!==null&&snapshot!==createHash('sha256').update(JSON.stringify(report)).digest('hex'))
        throw fail('Report changed. Request a fresh link. / El informe cambió. Solicita otro enlace.',409);
      const es=url.searchParams.get('lang')==='es';
      const types={csv:'text/csv; charset=utf-8',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pdf:'application/pdf'};
      if(format!=='csv'&&report.sales.some(r=>r.currency!=='usd'))throw fail('Review currencies separately.',409);
      let content;
      if(format==='csv')content=reportCsv(report,ledger);
      else{
        const {accountingPdf,accountingWorkbook}=await import('../lib/accounting-files.mjs');
        content=format==='pdf'?await accountingPdf(report,es):accountingWorkbook(report,ledger,es);
      }
      if(Buffer.byteLength(content)>4000000)throw fail('Select a shorter period. / Selecciona un período más corto.',413);
      return new Response(content,{headers:{'Content-Type':types[format],'Content-Disposition':'attachment; filename="business-accounting-'+report.from+'-'+report.to+'.'+format+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
    }
    return Response.json({ok:true,revision:ledger.revision,report},{headers:{'Cache-Control':'private, no-store'}});
  }catch(error){if(error instanceof SyntaxError)return errorResponse(fail('Invalid JSON request.'));return errorResponse(error);}
};
}
export default createAccountingHandler();
export const config={rateLimit:{windowLimit:60,windowSize:60,aggregateBy:['ip']}};
