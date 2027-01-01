import crypto from 'node:crypto';
import {normalizeQuote,quoteDue,quoteNumber,quoteState} from '../../shared/quotes.mjs';
import {createAthCheckout} from './ath-movil.mjs';
import {withBookingLock} from './booking-lock.mjs';
import {sendCustomerCommerceEmail} from './client-notifications.mjs';
import {createInPersonOrder,manageInPersonOrder} from './in-person-orders.mjs';
import {sendBusinessEmail} from './business-email.mjs';
import {issueBuyerReceiptAccess} from './buyer-receipt-access.mjs';
import {cancelPendingCheckout} from './cancel-pending-checkout.mjs';
import {clientCommerceStore,commerceKey} from './client-store.mjs';
import {emailBrand,emailButton,emailFields,emailParagraph,renderEmailLayout} from './email-design.mjs';
import {availableInventory} from './inventory-availability.mjs';
import {publicBaseUrl,validEmail} from './platform-utils.mjs';
import {createReservedStripeCheckout} from './reserved-stripe-checkout.mjs';
import {verifyMerchantCapability} from './stripe-merchant-capability.mjs';
import {createPaymentLinkRecord} from './webfactory-v3-domain.mjs';
import {findPaymentLink,listV3RecordsPage,putV3Record,v3Key} from './webfactory-v3-store.mjs';

const fail=(es,en,status=409)=>Object.assign(new Error(`${en} / ${es}`),{status});
const ATH_WINDOW=30*60000,json={type:'json'};
const zone=site=>site.settings?.timezone||undefined;
export const quotePath=(site,link)=>`/pay/${encodeURIComponent(site.slug)}/${encodeURIComponent(link.token)}`;
const payments=(site,link)=>Promise.all((link.quote.transactionIds||[]).map(id=>clientCommerceStore().get(commerceKey(site.siteId,'transactions',id),json))).then(rows=>rows.filter(row=>row?.siteId===site.siteId&&row.paymentLinkId===link.paymentLinkId));
const stateOf=(site,link,rows,now)=>quoteState(link,rows,{now,timeZone:zone(site)});

/** What the business sees. */
async function businessQuote(site,link,now){
 const {transactionIds,...quote}=link.quote;
 const rows=await payments(site,link),state=stateOf(site,link,rows,now);
 return {quoteId:link.paymentLinkId,number:quoteNumber(link.paymentLinkId),title:link.title,path:quotePath(site,link),createdAt:link.createdAt,...quote,state,due:quoteDue(quote,state),
  payments:rows.filter(row=>row.paidAt).map(row=>({part:row.quotePart||'full',amount:row.amountTotal,method:row.paymentMethod||'card',paidAt:row.paidAt,status:row.paymentStatus}))};
}
/** What the customer with the private link sees. Their email and phone never leave the server. */
export async function publicQuote(site,link,now=Date.now()){
 const {customer,lines,subtotal,tax,total,deposit=0,depositPercent=0,note,validUntil}=link.quote,state=stateOf(site,link,await payments(site,link),now);
 return {number:quoteNumber(link.paymentLinkId),customerName:customer.name,hasEmail:Boolean(customer.email),lines:lines.map(({name,quantity,unitAmount})=>({name,quantity,unitAmount})),subtotal,tax,total,deposit,depositPercent,due:quoteDue(link.quote,state),note,validUntil,createdAt:link.createdAt,state};
}
export async function createQuote(site,input,{requestId,createdBy='',now=Date.now()}){
 if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(requestId||''))throw fail('Solicitud inválida.','Invalid request.',400);
 const {title,quote}=normalizeQuote(site,input,now),stamp=new Date(now).toISOString();
 // The id comes from this one click, so a repeated request never makes a second quote.
 const record={...createPaymentLinkRecord({siteId:site.siteId,slug:site.slug,input:{paymentLinkId:`plink-q-${requestId}`,title,amount:quote.total},createdBy,now:stamp}),quote};
 const key=v3Key(site.siteId,'payment-links',record.paymentLinkId),saved=await clientCommerceStore().get(key,json);
 if(saved)return businessQuote(site,saved,now);
 await putV3Record(site.siteId,'payment-links',record.paymentLinkId,record,{onlyIfNew:true});
 return businessQuote(site,record,now);
}
/** Quotes share storage with payment links: walk their pages until there is a full page of quotes. */
export async function listQuotes(site,{cursor='',limit=50,now=Date.now()}={}){
 const found=[];let next=cursor;
 do{const page=await listV3RecordsPage(site.siteId,'payment-links',{limit:limit-found.length,cursor:next||''});found.push(...page.records.filter(row=>row.quote));next=page.nextCursor}while(next&&found.length<limit);
 return {quotes:await Promise.all(found.map(row=>businessQuote(site,row,now))),nextCursor:next||null};
}
/** One change at a time per quote, always from its saved state. */
function change(site,id,action){
 const store=clientCommerceStore(),key=v3Key(site.siteId,'payment-links',id);
 return withBookingLock(store,`locks/quotes/${site.siteId}/${crypto.createHash('sha256').update(id).digest('hex')}`,async()=>{
  const saved=await store.getWithMetadata(key,json);let etag=saved?.etag;
  if(!etag||saved.data?.siteId!==site.siteId||saved.data.paymentLinkId!==id||!saved.data.quote)throw fail('Cotización no encontrada.','Quote not found.',404);
  const save=async record=>{record={...record,updatedAt:new Date().toISOString()};await putV3Record(site.siteId,'payment-links',id,record,{onlyIfMatch:etag});etag=(await store.getWithMetadata(key,json))?.etag;return record};
  return action(saved.data,save);
 });
}
/** Ends a payment someone left open. It throws unless that payment can no longer be completed. */
async function closeOpenPayment(site,row,{requestUrl,now,client}){
 if(row.paymentStatus!=='pending')return;
 if(row.paymentProvider==='ath_movil'){
  if(row.checkoutUrl&&now-Date.parse(row.createdAt)<ATH_WINDOW)throw fail('Hay un pago de ATH Móvil abierto. Termínalo o intenta otra vez en 30 minutos.','An ATH Móvil payment is open. Finish it or try again in 30 minutes.');
  return;
 }
 if(!row.stripeSessionId){
  // The card page never reached anyone; after its half hour it cannot be paid either.
  if(now-Date.parse(row.createdAt)<35*60000)throw fail('Se está preparando un pago. Intenta otra vez en unos minutos.','A payment is being prepared. Try again in a few minutes.');
  return;
 }
 try{await cancelPendingCheckout(site,row.transactionId,{authorize:async()=>{},requestUrl,client})}
 catch{throw fail('Este pago se está confirmando. No pagues otra vez; revisa en unos minutos.','This payment is being confirmed. Do not pay again; check in a few minutes.')}
}
export const cancelQuote=(site,id,{requestUrl,now=Date.now(),client}={})=>change(site,id,async(link,save)=>{
 const rows=await payments(site,link),state=stateOf(site,link,rows,now);
 if(['paid','refunded'].includes(state))throw fail('El cliente ya pagó esta cotización.','The customer already paid this quote.');
 if(state==='deposit')throw fail('El cliente ya pagó el depósito. Para cancelarla, reembolsa el depósito en Ver órdenes.','The customer already paid the deposit. To cancel it, refund the deposit in View orders.');
 if(state!=='cancelled'){for(const row of rows)await closeOpenPayment(site,row,{requestUrl,now,client});link=await save({...link,active:false})}
 return businessQuote(site,link,now);
});
const day=(value,es)=>new Intl.DateTimeFormat(es?'es-PR':'en-US',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(value+'T12:00:00Z'));
const usd=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
export function renderQuoteEmail(site,link,language,state='sent'){
 const es=language==='es',brand=emailBrand(site,language),quote=link.quote,url=publicBaseUrl()+quotePath(site,link),number=quoteNumber(link.paymentLinkId);
 const subject=es?`Cotización de ${brand.name}: ${link.title}`:`Quote from ${brand.name}: ${link.title}`;
 const due=quoteDue(quote,state),owes=state==='deposit';
 const hello=owes?es?`Hola, ${quote.customer.name}. Ya puedes pagar el balance de tu cotización de ${brand.name}.`:`Hello, ${quote.customer.name}. You can now pay the balance of your quote from ${brand.name}.`:es?`Hola, ${quote.customer.name}. ${brand.name} te envió una cotización. Ábrela para ver los detalles, aceptarla y pagar.`:`Hello, ${quote.customer.name}. ${brand.name} sent you a quote. Open it to see the details, accept it and pay.`;
 const fields=[[es?'Cotización':'Quote',`${link.title} · #${number}`],...quote.lines.map(line=>[`${line.quantity} × ${line.name}`,usd(line.quantity*line.unitAmount)]),...(quote.tax?[['IVU',usd(quote.tax)]]:[]),['Total',usd(quote.total)],...(quote.deposit?[[es?`Depósito (${quote.depositPercent}%)`:`Deposit (${quote.depositPercent}%)`,usd(quote.deposit)+(owes?es?' · pagado':' · paid':'')],[es?'Balance':'Balance',usd(quote.total-quote.deposit)]]:[]),...(owes?[]:[[es?'Precio válido hasta':'Price valid until',day(quote.validUntil,es)]])];
 return {language,subject,text:`${hello}\n\n${fields.map(([label,value])=>`${label}: ${value}`).join('\n')}\n\n${url}`,html:renderEmailLayout({brand,language,title:subject,bodyHtml:emailParagraph(hello)+`<table role="presentation" width="100%" cellspacing="0" cellpadding="0">${emailFields(fields)}</table>`+(quote.note?emailParagraph(quote.note):'')+emailButton(brand,url,owes?es?`Pagar ${usd(due.amount)}`:`Pay ${usd(due.amount)}`:es?'Ver cotización':'See the quote')})};
}
export const emailQuote=(site,id,{language,now=Date.now(),deliver=sendBusinessEmail}={})=>change(site,id,async(link,save)=>{
 if(!link.quote.customer.email)throw fail('Esta cotización no tiene correo del cliente. Comparte el enlace.','This quote has no customer email. Share the link.');
 const state=stateOf(site,link,await payments(site,link),now);
 if(!['sent','accepted','deposit'].includes(state))throw fail('Esta cotización ya no está abierta.','This quote is no longer open.');
 if(now-Date.parse(link.quote.emailedAt||'')<60000)throw fail('Ya la enviaste. Espera un minuto para enviarla otra vez.','You just sent it. Wait a minute to send it again.');
 await deliver(site,{to:link.quote.customer.email,...renderQuoteEmail(site,link,language==='en'?'en':'es',state)});
 return businessQuote(site,await save({...link,quote:{...link.quote,emailedAt:new Date(now).toISOString()}}),now);
});
/** The customer's answer. Saying the same thing twice changes nothing. */
export async function answerQuote(site,token,{answer,reason=''},{now=Date.now(),deliver=sendBusinessEmail}={}){
 if(!['accepted','declined'].includes(answer))throw fail('Respuesta inválida.','Invalid answer.',400);
 const found=await findPaymentLink(site.siteId,token);
 if(!found?.quote||found.active===false)throw fail('Esta cotización no está disponible.','This quote is unavailable.',404);
 let fresh=false;
 const link=await change(site,found.paymentLinkId,async(link,save)=>{
  const state=stateOf(site,link,await payments(site,link),now);
  if(state===answer||answer==='accepted'&&['paid','deposit'].includes(state))return link;
  if(state==='expired')throw fail('Esta cotización venció. Pídele al negocio una nueva.','This quote expired. Ask the business for a new one.');
  if(state!=='sent')throw fail('Esta cotización ya tiene una respuesta.','This quote already has an answer.');
  fresh=true;
  return save({...link,quote:{...link.quote,status:answer,answeredAt:new Date(now).toISOString(),...(answer==='declined'&&String(reason).trim()?{declineReason:String(reason).trim().slice(0,500)}:{})}});
 });
 if(fresh&&site.business?.email){
  const es=site.settings?.locale==='es',yes=answer==='accepted',{customer,total,declineReason}=link.quote,subject=es?`${customer.name} ${yes?'aceptó':'rechazó'} tu cotización`:`${customer.name} ${yes?'accepted':'declined'} your quote`;
  const body=`${link.title} · #${quoteNumber(link.paymentLinkId)} · ${usd(total)}`+(declineReason?`\n\n${es?'Motivo':'Reason'}: ${declineReason}`:'');
  // The answer is saved; a mailbox that fails never undoes it.
  await deliver(site,{to:site.business.email,subject,text:body,language:es?'es':'en',brandSite:site}).catch(()=>{});
 }
 return publicQuote(site,link,now);
}
/** What one payment of a quote sells. Products leave the stock with the first payment; a deposit lists them without a price. */
function saleOf(site,link,due){
 const id=link.paymentLinkId,quote=link.quote,es=site.settings?.locale==='es';
 // A price was promised: what is in stock is set aside, and the rest is sold as made to order.
 const lines=quote.lines.map((line,i)=>{
  const item=line.catalogItemId&&(site.catalog||[]).find(item=>item.id===line.catalogItemId&&item.active!==false),left=item?availableInventory(site,item):null;
  const stocked=item&&(item.type!=='product'||!item.trackInventory||left==null||item.allowBackorder||left>=line.quantity);
  return {id:stocked?item.id:`${id}-${i+1}`,name:line.name,quantity:line.quantity,unitAmount:line.unitAmount,product:Boolean(stocked&&item.type==='product')};
 });
 const included=quote.total===quote.lines.reduce((sum,line)=>sum+line.quantity*line.unitAmount,0),net=due.amount-due.tax;
 const part=name=>({id:`${id}-${due.part}`,name:`${name} · ${link.title}`.slice(0,250),quantity:1,unitAmount:included?due.amount:net});
 const items=due.part==='full'?lines.map(({product,...line})=>line):due.part==='balance'?[part(es?'Balance de la cotización':'Quote balance')]
  :[part(es?`Depósito ${quote.depositPercent}%`:`Deposit ${quote.depositPercent}%`),...lines.filter(line=>line.product).map(({product,...line})=>({...line,unitAmount:0}))];
 return {items,subtotal:net,tax:due.tax,amountTotal:due.amount,quotePart:due.part};
}
const remember=(link,id)=>({...link,quote:{...link.quote,transactionIds:[...(link.quote.transactionIds||[]).filter(old=>old!==id),id].slice(-50)}});
/** Money the business received itself. The id comes from the quote and its part, so a repeated click records it once. */
export const recordQuotePayment=(site,id,{part,method},{actor={},requestUrl,now=Date.now(),client,deliver}={})=>change(site,id,async(link,save)=>{
 if(!['cash','manual_ath','other'].includes(method))throw fail('Escoge cómo te pagaron.','Choose how you were paid.',400);
 const rows=await payments(site,link),state=stateOf(site,link,rows,now),due=quoteDue(link.quote,state),store=clientCommerceStore();
 if(!due||due.part!==part)throw fail('Esta cotización cambió. Ábrela otra vez antes de registrar el pago.','This quote changed. Open it again before recording the payment.');
 for(const row of rows)await closeOpenPayment(site,row,{requestUrl,now,client});
 const transactionId='txn_q_hand_'+crypto.createHash('sha256').update(`${id}:${part}`).digest('hex').slice(0,40),stamp=new Date(now).toISOString();
 link=remember(link,transactionId);
 if(link.quote.status==='sent')link={...link,quote:{...link.quote,status:'accepted',answeredAt:stamp}};
 link=await save(link);
 const key=commerceKey(site.siteId,'transactions',transactionId);let record=await store.get(key,json);
 if(record?.status!=='confirmed'&&record?.paymentStatus!=='paid_in_person')record=await createInPersonOrder(site,record||{transactionId,siteId:site.siteId,kind:'order',paymentLinkId:id,quoteNumber:quoteNumber(id),customer:link.quote.customer,...saleOf(site,link,due),currency:'usd',paymentMethod:method,createdById:String(actor.id||'').slice(0,180),createdBy:String(actor.email||actor.id||'').slice(0,320),createdAt:stamp,updatedAt:stamp});
 record=await manageInPersonOrder(site.siteId,transactionId,'mark_paid');
 // The payment is recorded; a mailbox that fails never undoes it.
 if(record.customer?.email&&!record.customerEmailSent)await sendCustomerCommerceEmail(site,record,...(deliver?[deliver]:[])).then(async()=>{const sent={...record,customerEmailSent:true};await store.setJSON(key,sent);await store.setJSON(commerceKey(site.siteId,'orders',transactionId),sent)}).catch(()=>{});
 return businessQuote(site,link,now);
});
/** Each payment of a quote is made once: an open payment is taken up again, and another starts only when the last one is closed. */
export const checkoutQuote=(site,id,payload,{attempt,requestUrl,now=Date.now(),client,merchant=verifyMerchantCapability}={})=>change(site,id,async(link,save)=>{
 const provider=payload.paymentProvider||'stripe',quote=link.quote,store=clientCommerceStore();
 if(!['stripe','ath_movil'].includes(provider))throw fail('Método de pago inválido.','Unsupported payment provider.',400);
 const rows=await payments(site,link),state=stateOf(site,link,rows,now),due=quoteDue(quote,state);
 if(['paid','refunded'].includes(state))throw fail('Esta cotización ya está pagada.','This quote is already paid.');
 if(!['accepted','deposit'].includes(state))throw fail('Acepta la cotización antes de pagar.','Accept the quote before paying.');
 const email=quote.customer.email||String(payload.customer?.email||'').trim().toLowerCase().slice(0,320);
 if(!validEmail(email))throw fail('Escribe un correo válido para tu recibo.','Enter a valid email for your receipt.',400);
 for(const row of rows){
  if(row.paymentStatus!=='pending')continue;
  const ends=row.paymentProvider==='ath_movil'?Date.parse(row.createdAt)+ATH_WINDOW:Date.parse(row.checkoutExpiresAt||'');
  if(row.checkoutUrl&&(row.paymentProvider==='ath_movil')===(provider==='ath_movil')&&ends-now>60000&&row.customer.email===email&&(row.quotePart||'full')===due.part)return {ok:true,checkoutUrl:row.checkoutUrl,transactionId:row.transactionId,reused:true};
  await closeOpenPayment(site,row,{requestUrl,now,client});
 }
 const accountId=site.paymentRules?.stripeConnectedAccountId;
 if(provider==='stripe'){
  if(!accountId||!site.paymentRules?.methods?.stripe)throw fail('Este negocio no tiene pagos con tarjeta conectados.','Card payments are not connected for this business.');
  if(await merchant(accountId)!=='active')throw fail('Este negocio todavía no puede cobrar con tarjeta.','This business must finish Stripe verification before accepting payments.');
 }
 const transactionId=`txn_q_${provider==='ath_movil'?'ath_':''}${attempt}`,stamp=new Date(now).toISOString();
 // Written first, so a checkout with an uncertain result is never forgotten.
 await save(remember(link,transactionId));
 const sale=saleOf(site,link,due),access=await issueBuyerReceiptAccess(site.siteId,transactionId),back=`${quotePath(site,link)}?checkout=success&receipt=${encodeURIComponent(access.token)}`;
 const record={transactionId,siteId:site.siteId,kind:'order',source:'payment_link',paymentLinkId:id,quoteNumber:quoteNumber(id),customer:{...quote.customer,email},...sale,currency:'usd',paymentStatus:'pending',status:'payment_pending',buyerReceiptHash:access.hash,createdAt:stamp,updatedAt:stamp};
 if(provider==='ath_movil')return createAthCheckout(site,record,{lang:payload.lang,requestUrl,returnUrl:back});
 const params=new URLSearchParams({mode:'payment',success_url:`${publicBaseUrl()}${back}&session_id={CHECKOUT_SESSION_ID}`,cancel_url:publicBaseUrl()+quotePath(site,link),customer_email:email,client_reference_id:transactionId,'metadata[flow]':'webfactory_client_commerce','metadata[site_id]':site.siteId,'metadata[transaction_id]':transactionId,'metadata[kind]':'order','metadata[source]':'payment_link','metadata[payment_link_id]':id});
 const lines=sale.items.filter(line=>line.unitAmount>0),sum=lines.reduce((total,line)=>total+line.quantity*line.unitAmount,0);
 [...lines,...(due.amount>sum?[{name:'Puerto Rico IVU',quantity:1,unitAmount:due.amount-sum}]:[])].forEach((line,i)=>{
  const at=`line_items[${i}]`;
  params.set(`${at}[price_data][currency]`,'usd');params.set(`${at}[price_data][product_data][name]`,line.name);params.set(`${at}[price_data][unit_amount]`,String(line.unitAmount));params.set(`${at}[quantity]`,String(line.quantity));
 });
 const saved=await createReservedStripeCheckout(site,{...record,stripeAccountId:accountId},params,{requestUrl,store,client});
 return {ok:true,checkoutUrl:saved.checkoutUrl,transactionId};
});
