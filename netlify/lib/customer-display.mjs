import {hasRepeatedLine,LINE_NAME_LIMIT,pricedLine} from '../../shared/modifiers.mjs';
import {isStorefrontStripeOrder} from './cancel-pending-checkout.mjs';
import crypto from 'node:crypto';
import {payLinkClosed} from './pay-link.mjs';
import {calculateTax} from './webfactory-v3-domain.mjs';
import {requirePosAdjustments} from './pos-permissions.mjs';
import {commerceKey} from './client-store.mjs';
export const displayFail=(message,status=400)=>Object.assign(new Error(message),{status});
export const displayExpired=(state,now)=>!state||state.persistent!==true&&(!Number.isFinite(state.expiresAt)||now>=state.expiresAt);
export const displayKey=id=>`pos-displays/${id}.json`;
export const validDisplayId=id=>/^[a-f0-9]{32}$/.test(id||'');
export const hashDisplayToken=token=>crypto.createHash('sha256').update(token).digest('hex');
export const matchesDisplayToken=(token,hash)=>typeof token==='string'&&/^[a-f0-9]{64}$/.test(token)&&typeof hash==='string'&&hash.length===64&&crypto.timingSafeEqual(Buffer.from(hashDisplayToken(token),'hex'),Buffer.from(hash,'hex'));
export const displayActor=user=>{const id=user?.id||user?.sub;if(!id)throw displayFail('Verified identity required.',403);return String(id)};
export async function mutateDisplay(store,id,change){
 for(let i=0;i<6;i++){
  const row=await store.getWithMetadata(displayKey(id),{type:'json'});
  if(row&&!row.etag)throw displayFail('Concurrency metadata unavailable.',503);
  const next=await change(row?.data||null);
  if(next===null)return row?.data;
  const result=await store.setJSON(displayKey(id),next,row?{onlyIfMatch:row.etag}:{onlyIfNew:true});
  if(result?.modified)return next;
 }
 throw displayFail('Display changed; retry synchronization.',409);
}
export function displayCustomer(value){
 const fields={name:180,email:320,phone:80};
 return Object.fromEntries(Object.entries(fields).map(([key,max])=>[key,typeof value?.[key]==='string'?value[key].trim().slice(0,max):'']));
}
export function displayDraft(site,membership,input){
 if(!Array.isArray(input.items)||input.items.length>50)throw displayFail('Invalid display items.');
 requirePosAdjustments(membership,input);
 if(hasRepeatedLine(input.items))throw displayFail('Invalid quantities.');
 const items=input.items.map(line=>{
  if(!line||!Number.isSafeInteger(line.quantity)||line.quantity<1||line.quantity>20)throw displayFail('Invalid quantities.');
  const item=(site.catalog||[]).find(x=>x.id===line.id&&x.active!==false);
  if(!item||!Number.isFinite(item.price)||item.price<0)throw displayFail('Item unavailable.',409);
  const en=pricedLine(item,line);
  return {id:item.id,nameEn:en.name||item.id,nameEs:pricedLine(item,line,'es').name||item.id,quantity:line.quantity,unitAmount:en.unitAmount,taxable:item.taxable!==false,taxRateOverride:item.taxRateOverride??null};
 });
 const subtotal=items.reduce((s,x)=>s+x.quantity*x.unitAmount,0),discount=Math.min(subtotal,Number(input.discountCents||0)),tip=Number(input.tipCents||0),base=subtotal-discount;
 const tax=items.reduce((s,x)=>s+calculateTax({amountCents:subtotal?Math.round(base*x.quantity*x.unitAmount/subtotal):0,taxable:x.taxable,taxRateOverride:x.taxRateOverride,config:site.taxConfig||{}}).taxCents,0);
 const total=base+(site.taxConfig?.pricesIncludeTax?0:tax)+tip;
 if(![subtotal,discount,tip,tax,total].every(Number.isSafeInteger))throw displayFail('Invalid total.');
 return {customer:displayCustomer(input.customer),items:items.map(({taxable,taxRateOverride,...item})=>item),subtotal,discount,tip,tax,total,taxIncluded:Boolean(site.taxConfig?.pricesIncludeTax)};
}
function displayCheckout(record, expiresAt, now) {
 if(record.payLinkHash){
  if(record.status!=='awaiting_buyer'||payLinkClosed(record,now))return null;
  try{const url=new URL(record.checkoutUrl);return url.protocol==='https:'&&url.pathname==='/pagar'?{url:url.href}:null}catch{return null}
 }
 if(record.paymentStatus!=='pending'||record.status!=='payment_pending'||!Number.isFinite(expiresAt)||expiresAt<=now)return null;
 try{const url=new URL(record.checkoutUrl);if(url.protocol==='https:'&&url.hostname==='checkout.stripe.com'&&!url.port&&!url.username&&!url.password&&/^\/(?:c\/)?pay\//.test(url.pathname))return {url:url.href};}catch{}
 return null;
}
export async function displaySale(store,state){
 const storefrontId=state.storefrontOrderId;
 if(!state.attemptId&&!storefrontId)return null;
 const marker=state.attemptId?await store.get(commerceKey(state.siteId,'pos-attempts',state.attemptId),{type:'json'}):null;
 if(marker&&marker.siteId!==state.siteId)throw displayFail('Sale unavailable.',404);
 const id=marker?.transactionId||(state.attemptId?`txn_pos_${state.attemptId}`:storefrontId);
 const record=await store.get(commerceKey(state.siteId,'transactions',id),{type:'json'})||await store.get(commerceKey(state.siteId,'orders',id),{type:'json'});
 if(!record)return state.attemptId?{payment:'pending'}:null;
 if(record.siteId!==state.siteId)throw displayFail('Sale unavailable.',403);
 if(state.attemptId){
  if(!['pos','pos_remote'].includes(record.source)||String(record.createdBy||'').toLowerCase()!==state.email)throw displayFail('Sale unavailable.',403);
 }else if(record.transactionId!==storefrontId||!isStorefrontStripeOrder(record))return null;
 const paid=record.paymentStatus==='paid'||record.paymentStatus==='paid_in_person'&&record.status==='completed';

 const now=Date.now(),expiresAt=Date.parse(record.checkoutExpiresAt||'');
 const expiredStorefront=!state.attemptId&&Number.isFinite(expiresAt)&&expiresAt<=now;
 const failed=expiredStorefront||payLinkClosed(record,now)||['expired','cancelled','payment_failed','failed'].includes(record.status);
 const checkout=record.source==='pos'?null:displayCheckout(record,expiresAt,now);
 const items=(record.items||[]).map(x=>({id:x.id,nameEn:String(x.name||x.id).slice(0,LINE_NAME_LIMIT),nameEs:String(x.name||x.id).slice(0,LINE_NAME_LIMIT),quantity:x.quantity,unitAmount:x.unitAmount}));
 const totals={customer:displayCustomer(paid||!state.attemptId||record.payLinkHash?null:record.customer),items,subtotal:Number(record.subtotal||0),discount:Number(record.discounts||0),tip:Number(record.tip||0),tax:Number(record.tax||0),total:Number(record.amountTotal||0),taxIncluded:Boolean(record.pricesIncludeTax)};
 return {payment:paid?'paid':failed?'failed':'pending',source:record.source,buyerPaying:Boolean(record.payLinkHash&&record.status!=='awaiting_buyer'&&!paid&&!failed),transactionId:record.transactionId||id,totals,checkout,completedAt:record.v3ArtifactsCreatedAt||record.paidAt||record.createdAt,receipt:state.attemptId&&paid&&record.receiptId?{id:record.receiptId,createdAt:record.paidAt||record.createdAt}:null};
}
export async function publicDisplayView(store,state,site,now){
 let sale=await displaySale(store,state);
 const completedAt=Date.parse(sale?.completedAt||'');
 const completed=sale?.payment==='paid'&&Number.isFinite(completedAt)&&completedAt<=now&&now-completedAt>=3000;
 if(completed)sale={payment:'draft',totals:{items:[],subtotal:0,discount:0,tax:0,tip:0,total:0,taxIncluded:Boolean(site.taxConfig?.pricesIncludeTax)},receipt:null,checkout:null};
 const cashierConnected=now-state.updatedAt<=20000;
 // A saved payment stays verifiable while mobile browsers suspend the cashier.
 // Drafts still disappear after heartbeat loss; paid receipts have a short window.
 const receiptTime=Date.parse(sale?.receipt?.createdAt||'');
 const verifiedPayment=Boolean(sale?.checkout||sale?.buyerPaying||sale?.payment==='paid'&&Number.isFinite(receiptTime)&&receiptTime<=now+5000&&now-receiptTime<5*60000);
 const stale=!cashierConnected&&!verifiedPayment&&!completed;
 // Keep the payment QR usable without leaving customer contact data on an idle display.
 if(!cashierConnected&&sale?.totals)sale={...sale,totals:{...sale.totals,customer:displayCustomer(null)}};
 return {business:{nameEn:site.business?.nameEn||site.business?.name||site.slug,nameEs:site.business?.nameEs||site.business?.nameEn||site.business?.name||site.slug,logoAssetKey:site.business?.logoAssetKey||'',siteId:site.siteId,accent:site.design?.secondary||''},serverNow:now,cashierConnected,updatedAt:state.updatedAt,stale,payment:stale?'disconnected':sale?.payment||'draft',totals:stale?null:sale?.totals||state.draft,receipt:stale?null:sale?.receipt||null,checkout:stale?null:sale?.checkout||null,buyerPaying:!stale&&Boolean(sale?.buyerPaying)};
}
