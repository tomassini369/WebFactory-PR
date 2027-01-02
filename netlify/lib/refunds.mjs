import {changeRegister} from '../../shared/cash-register.mjs';
import {manualRefundLeft} from '../../shared/refunds.mjs';
import {assertAthProduction,searchAthPayment} from './ath-movil.mjs';
import {decryptAthCredentials} from './ath-domain.mjs';
import {clientOAuthStore,commerceKey,getClientSite} from './client-store.mjs';
import {findStockOperation} from './inventory-archive.mjs';
import {applyStockOperation,projectStockMovements,stockOperationId} from './inventory-operations.mjs';
import {refundPoints} from './points.mjs';
import {getV3Record,putV3Record} from './webfactory-v3-store.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});

/** Items of a sale that was given back in full return to stock, once. */
export async function restockRefund(siteId,record,store) {
  if(record.kind!=='order'||record.inventoryRestoredAt)return record;
  const original=await findStockOperation(await getClientSite(siteId),stockOperationId('sale',record.transactionId));
  const items=original?original.deltas.map(delta=>({id:delta.itemId,quantity:-delta.quantityDelta})):record.items;
  if(items.length&&((record.inventoryProtocol!==1&&!record.inventoryNeedsReview)||original)) {
    const applied=await applyStockOperation(siteId,{kind:'refund',referenceId:record.transactionId,items,direction:1,reason:'refund'});
    await projectStockMovements(siteId,applied.operation,store);
  }
  if(record.inventoryProtocol!==1&&record.inventoryNeedsReview)return {...record,inventoryRestockNeedsReview:true};
  return {...record,inventoryRestoredAt:new Date().toISOString()};
}
export async function refundReceipt(siteId,record,full) {
  const receipt=record.receiptId&&await getV3Record(siteId,'receipts',record.receiptId);
  if(receipt)await putV3Record(siteId,'receipts',receipt.receiptId,{...receipt,paymentStatus:full?'refunded':'partially_refunded',refundedAmount:Number(record.refundedAmount||0),updatedAt:new Date().toISOString()});
}

/** Cash that left the drawer is written in the open shift. A closed register is left alone and reported. */
async function drawerMovement(store,site,record,entry) {
  const locations=(site.business?.locations||[]).filter(location=>location.active!==false).map(location=>location.id);
  const drawer=locations.length>1?locations.includes(record.locationId)?record.locationId:'':locations[0]||'main';
  if(!drawer)return 'closed';
  const key=`${site.siteId}/cash-register/${drawer}.json`;
  for(let turn=0;turn<6;turn++) {
    const saved=await store.getWithMetadata(key,{type:'json',consistency:'strong'}),shift=saved?.data?.open;
    if([...(shift?.movements||[]),...(saved?.data?.last?.movements||[])].some(row=>row.id===entry.refundId))return 'written';
    if(!shift)return 'closed';
    let change;
    try {change=changeRegister(saved.data,{action:'movement',requestId:entry.refundId,shiftId:shift.id,kind:'refund',amountCents:entry.amount,note:`${record.customer?.name||record.bookingCode||record.transactionId}${entry.reason?` · ${entry.reason}`:''}`},{now:Date.parse(entry.createdAt),actor:entry.by})}
    catch(error){if(error?.status===409)return 'closed';throw error}
    if((await store.setJSON(key,change.register,{onlyIfMatch:saved.etag})).modified)return 'written';
  }
  throw fail('The register is busy. Try again. / La caja está ocupada. Intenta de nuevo.',409);
}
/** What ATH says was given back for this payment, or null when it cannot be asked. */
async function athRefunded(site,record,requestUrl) {
  if(record.paymentProvider!=='ath_movil'||!record.athReferenceNumber||!record.athSessionHash)return null;
  try {
    assertAthProduction(requestUrl);
    const [session,tokens]=await Promise.all([`ath/sessions/${site.siteId}/${record.athSessionHash}.json`,`ath/tokens/${site.siteId}.json`].map(key=>clientOAuthStore().get(key,{type:'json'})));
    if(!session||!tokens?.encrypted)return null;
    const found=await searchAthPayment(decryptAthCredentials(site.siteId,tokens.encrypted),record.athReferenceNumber,session.metadata1,session.metadata2);
    const rows=Array.isArray(found)?found:Array.isArray(found?.data)?found.data:[found?.data||found];
    const row=rows.find(item=>item?.referenceNumber===record.athReferenceNumber),value=row&&Number(row.totalRefundedAmount??row.totalRefundAmount);
    return Number.isFinite(value)?Math.round(value*100):null;
  } catch {return null}
}

/**
 * Writes down money the business already gave back in cash or by ATH Móvil. It never moves money.
 * The refund is saved first; repeating the same request finishes whatever was left and never counts twice.
 */
export async function recordManualRefund(site,record,input,{store,actor,etag='',requestUrl='',now=Date.now()}) {
  const refundId=`refund_${input.requestId}`,key=commerceKey(site.siteId,record.kind==='booking'?'bookings':'orders',record.transactionId);
  if(typeof input.requestId!=='string'||!/^[a-zA-Z0-9_-]{8,80}$/.test(input.requestId))throw fail('Invalid request. / Solicitud no válida.');
  const save=async next=>{
    const written=await store.setJSON(key,next,etag?{onlyIfMatch:etag}:{});
    if(etag&&!written.modified)throw fail('This record changed. Reload and try again. / Este registro cambió. Recarga e intenta de nuevo.',409);
    if(etag)etag=(await store.getWithMetadata(key,{type:'json',consistency:'strong'})).etag;
    const mirror=commerceKey(site.siteId,'transactions',next.transactionId);
    if(await store.get(mirror))await store.setJSON(mirror,next);
    return next;
  };
  const same=entry=>entry.method===input.method&&entry.amount===input.amountCents;
  let entry=(record.refundHistory||[]).find(item=>item.refundId===refundId);
  if(entry&&!same(entry))throw fail('Use a new request for a different refund. / Usa una solicitud nueva para otro reembolso.',409);
  if(!entry) {
    if(!['cash','ath'].includes(input.method))throw fail('Choose cash or ATH Móvil. / Elige efectivo o ATH Móvil.');
    if(!['paid','paid_in_person'].includes(record.paymentStatus))throw fail('Only a paid sale can be refunded. / Solo se puede reembolsar una venta pagada.',409);
    if(record.status==='processing'||record.athFulfillmentNeedsReview||record.cashReceiptPending)throw fail('Finish the pending records of this payment first. / Completa primero los registros pendientes de este pago.',409);
    if(!Number.isSafeInteger(input.amountCents)||input.amountCents<1||input.amountCents>manualRefundLeft(record))throw fail('Check the refund amount. / Revisa la cantidad del reembolso.');
    entry={refundId,method:input.method,amount:input.amountCents,reason:String(input.reason||'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,120),by:actor,createdAt:new Date(now).toISOString()};
    const manualRefunds={cash:0,ath:0,...record.manualRefunds};manualRefunds[entry.method]+=entry.amount;
    const refundedAmount=Number(record.refundedAmount||0)+entry.amount,full=refundedAmount>=record.amountTotal;
    record=await save({...record,refundedAmount,manualRefunds,refundHistory:[...(record.refundHistory||[]),entry],
      // An appointment keeps its place in the calendar; cancelling it is another decision.
      ...(record.kind==='booking'?{}:{status:full?'refunded':'partially_refunded'}),updatedAt:entry.createdAt});
  }
  const full=Number(record.refundedAmount)>=record.amountTotal;
  if(full)record=await restockRefund(site.siteId,record,store);
  await refundReceipt(site.siteId,record,full);
  await refundPoints(site.siteId,record,store);
  const drawer=entry.method==='cash'?await drawerMovement(store,site,record,entry):'';
  const confirmed=entry.method==='ath'?await athRefunded(site,record,requestUrl):null;
  const done={...entry,...(drawer?{drawer}:{}),...(confirmed===null?{}:{athConfirmed:confirmed>=Number(record.manualRefunds.ath||0)})};
  return save({...record,refundHistory:record.refundHistory.map(item=>item.refundId===refundId?done:item)});
}
