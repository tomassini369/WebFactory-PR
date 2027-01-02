import crypto from 'node:crypto';
import {pointsFor} from '../../shared/points.mjs';
import {settledReceipt} from './buyer-receipt-access.mjs';
import {withBookingLock} from './booking-lock.mjs';
import {clientCommerceStore,commerceKey,getClientSite,publicClientSite} from './client-store.mjs';
import {cleanText,validEmail} from './platform-utils.mjs';
import {getPointsRules,pointsBase} from './points.mjs';
import {checkoutParameters,startReservedSession} from './reserved-stripe-checkout.mjs';
import {assertStripeWriteAllowed} from './stripe-runtime.mjs';
import {verifyMerchantCapability} from './stripe-merchant-capability.mjs';

// The coupon or points of a sale wait one hour. This plus the 31 minutes of the card page stays inside it.
export const payLinkMinutes=20;
const day=86400000;
const fail=(message,status=409)=>Object.assign(new Error(message),{status});
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const pointerKey=hash=>`pay-links/${hash}.json`;
const sameEmail=(a,b)=>Boolean(a)&&String(a).toLowerCase()===String(b||'').toLowerCase();

/** In a sale charged in person nobody has to dictate a name: the buyer writes it on their own phone. */
export const buyerWritesLater=customer=>!customer.name&&!customer.email;
/** Nobody confirmed it in time. No money moved and no stock was held. */
export const payLinkClosed=(record,now=Date.now())=>record?.status==='awaiting_buyer'&&!(Date.parse(record.payLinkExpiresAt)>now);

/** Freezes the sale and gives it a WebFactory page. Amounts never come from that page. */
export async function openPayLink(site,record,params,{requestUrl,store=clientCommerceStore(),now=Date.now()}={}) {
  assertStripeWriteAllowed({requestUrl});
  if(record.kind!=='order'||record.siteId!==site.siteId||!record.stripeAccountId||!Number.isSafeInteger(record.amountTotal)||record.amountTotal<=0)throw fail('Invalid sale.',400);
  const key=commerceKey(site.siteId,'transactions',record.transactionId);
  const fingerprint=digest(JSON.stringify([record.items,record.amountTotal,record.discounts,record.tax,record.tip,record.splitMethod,record.manualCents,record.stripeAccountId]));
  const repeated=previous=>{
    if(previous.payLinkFingerprint!==fingerprint||previous.paymentStatus!=='pending'||payLinkClosed(previous,now))throw fail('Use a new attempt for this sale. / Usa un intento nuevo para esta venta.');
    return previous;
  };
  const previous=await store.get(key,{type:'json'});
  if(previous)return repeated(previous);
  const token=crypto.randomBytes(24).toString('base64url'),hash=digest(token);
  for(const name of ['customer_email','success_url','cancel_url','expires_at'])params.delete(name);
  await store.setJSON(pointerKey(hash),{siteId:site.siteId,transactionId:record.transactionId,expiresAt:now+day});
  const row={...record,customer:{name:'',email:'',phone:''},status:'awaiting_buyer',paymentStatus:'pending',payLinkHash:hash,payLinkFingerprint:fingerprint,
    payLinkExpiresAt:new Date(now+payLinkMinutes*60000).toISOString(),checkoutParameters:checkoutParameters(params),checkoutUrl:new URL('/pagar#'+token,requestUrl).href};
  const saved=await store.setJSON(key,row,{onlyIfNew:true});
  return saved.modified?row:repeated(await store.get(key,{type:'json'}));
}

async function readLink(token,{store,now}) {
  const missing=()=>fail('This payment code is no longer available. / Este código de pago ya no está disponible.',404);
  if(typeof token!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(token))throw missing();
  const hash=digest(token),pointer=await store.get(pointerKey(hash),{type:'json'});
  if(!pointer||!(pointer.expiresAt>now))throw missing();
  const read=group=>store.get(commerceKey(pointer.siteId,group,pointer.transactionId),{type:'json'});
  const [draft,order]=await Promise.all([read('transactions'),read('orders')]),record=order||draft;
  if(!record||record.siteId!==pointer.siteId||record.transactionId!==pointer.transactionId||record.payLinkHash!==hash)throw missing();
  return record;
}
const stateOf=(record,now)=>{
  if(record.paymentStatus==='partial')return 'partial';
  if(['paid','paid_in_person','refunded','partially_refunded'].includes(record.paymentStatus))return 'paid';
  if(record.paymentStatus!=='pending'||payLinkClosed(record,now))return 'closed';
  return record.status==='awaiting_buyer'?'open':'paying';
};
/** The sale as its buyer sees it. Whoever confirmed it is never named here: the code hangs on a public screen. */
export async function payLinkView(token,{account=null,store=clientCommerceStore(),readSite=getClientSite,receipt=settledReceipt,confirm,now=Date.now()}={}) {
  let record=await readLink(token,{store,now});
  if(confirm&&await confirm(record))record=await readLink(token,{store,now});
  const site=await readSite(record.siteId);
  if(!site)throw fail('Business unavailable.',404);
  const status=stateOf(record,now),{business}=publicClientSite(site),rules=await getPointsRules(store,site).catch(()=>null);
  const mine=sameEmail(account?.email,record.customer?.email);
  const done=status==='paid'?await receipt(record,record.siteId,{readSite}).catch(()=>null):null;
  return {status,mine,business:{name:business.name||'',nameEs:business.nameEs||'',nameEn:business.nameEn||'',slug:site.slug||'',logoUrl:business.logoUrl||''},
    items:(record.items||[]).map(({name,quantity,unitAmount})=>({name,quantity,unitAmount})),
    subtotal:record.subtotal,discount:Number(record.discounts||0),tax:Number(record.tax||0),taxIncluded:Boolean(record.pricesIncludeTax??site.taxConfig?.pricesIncludeTax),tip:Number(record.tip||0),
    total:record.amountTotal,charge:record.stripeCents??record.amountTotal,rest:record.splitMethod?{method:record.splitMethod,cents:record.manualCents}:null,
    points:pointsFor(rules,pointsBase(record)),expiresAt:status==='open'?record.payLinkExpiresAt:'',
    account:account?{name:account.name,email:account.email,phone:Boolean(account.phone)}:null,...(done?.status==='ready'?{receipt:done.receipt,timeZone:done.timeZone}:{})};
}

/** The buyer says who they are and gets the card page. A second person cannot take over a sale already being paid. */
export async function confirmPayLink(token,input,{account=null,requestUrl,store=clientCommerceStore(),readSite=getClientSite,capability=verifyMerchantCapability,client,reserve,now=Date.now()}={}) {
  assertStripeWriteAllowed({requestUrl});
  const typed=input?.customer,useAccount=input?.useAccount===true;
  if(useAccount&&!account)throw fail('Sign in again. / Inicia sesión otra vez.',401);
  // The signed-in person is read from the server, so nobody can pay as someone else by editing the page.
  const customer=useAccount?{name:cleanText(account.name||typed?.name,180),email:cleanText(account.email,320).toLowerCase(),phone:cleanText(account.phone,80)}
    :{name:cleanText(typed?.name,180),email:cleanText(typed?.email,320).toLowerCase(),phone:cleanText(typed?.phone,80)};
  if(!customer.name||!validEmail(customer.email))throw fail('Write your name and a valid email. / Escribe tu nombre y un email válido.',400);
  const found=await readLink(token,{store,now}),site=await readSite(found.siteId);
  if(!site||!site.paymentRules?.methods?.stripe||site.paymentRules.stripeConnectedAccountId!==found.stripeAccountId||await capability(found.stripeAccountId)!=='active')throw fail('This business cannot take card payments now. / Este negocio no puede cobrar con tarjeta ahora.');
  return withBookingLock(store,`locks/commerce/${site.siteId}`,async()=>{
    const record=await readLink(token,{store,now}),state=stateOf(record,now);
    if(state==='paid'||state==='partial')throw fail('This sale is already paid. / Esta venta ya está pagada.');
    if(state==='closed')throw fail('This code expired. Ask for a new one. / Este código venció. Pide uno nuevo.',410);
    if(state==='paying'){
      if(!sameEmail(customer.email,record.customer?.email))throw fail('Someone is already paying this sale. / Alguien ya está pagando esta venta.');
      if(record.cardUrl)return {url:record.cardUrl};
    }
    let next=record;
    if(state==='open'){
      const back=new URL('/pagar',requestUrl).href;
      next={...record,customer,status:'checkout_creating',inventoryProtocol:1,inventoryReservationRequired:true,updatedAt:new Date(now).toISOString(),
        checkoutParameters:{...record.checkoutParameters,customer_email:customer.email,success_url:`${back}?listo=1#${token}`,cancel_url:`${back}#${token}`,expires_at:String(Math.floor(now/1000)+31*60)}};
      await store.setJSON(commerceKey(site.siteId,'transactions',record.transactionId),next);
    }
    const saved=await startReservedSession(site,next,{store,client,reserve,
      // Without stock the card page was never asked for: the sale goes back to waiting and the cashier can cancel it.
      undo:state==='open'?()=>store.setJSON(commerceKey(site.siteId,'transactions',record.transactionId),record):undefined});
    return {url:saved.cardUrl};
  });
}
