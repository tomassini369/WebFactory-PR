import {noteFailure} from './error-alerts.mjs';
import {withBookingLock} from './booking-lock.mjs';
import {clientCommerceStore} from './client-store.mjs';
import {stripeClient} from './reserved-stripe-checkout.mjs';

const wait=4000,asked=new Map();
const settle=input=>import('../functions/stripe-connect-webhook.mjs').then(module=>module.finalizeStripeCheckout(input));

/** Stripe normally tells the server about a payment. When that notice is late or never comes, whoever waits on the
    screen makes the server ask Stripe itself. The browser proves nothing: only Stripe's own answer, matching the saved
    sale in every detail, settles it, with the same lock and the same steps as the notice. True if the sale may have changed. */
export async function confirmStripeCheckout(record,{store,client,finalize=settle,clock=Date.now}={}){
 const {siteId,transactionId,stripeAccountId:account,stripeSessionId:id}=record||{};
 if(record?.paymentStatus!=='pending'||!siteId||!transactionId||!account||!id)return false;
 const now=clock(),key=siteId+'/'+transactionId;
 if(now-(asked.get(key)??-Infinity)<wait)return false;
 if(asked.size>=500)asked.delete(asked.keys().next().value);
 asked.set(key,now);
 try{
  const session=await (client||stripeClient()).checkout.sessions.retrieve(id,{expand:['payment_intent.latest_charge']},{stripeAccount:account});
  if(session.status!=='complete'||session.payment_status!=='paid')return false;
  const intent=session.payment_intent,charge=intent?.latest_charge,amount=Number(record.stripeCents??record.amountTotal);
  if(session.id!==id||session.metadata?.flow!=='webfactory_client_commerce'||session.metadata.site_id!==siteId||session.metadata.transaction_id!==transactionId
   ||session.currency!=='usd'||session.amount_total!==amount||intent?.status!=='succeeded'||intent.amount_received!==amount||!charge?.paid||charge.refunded||charge.amount_refunded||charge.disputed)throw new Error('mismatch');
  await withBookingLock(store||clientCommerceStore(),`locks/commerce/${siteId}`,()=>finalize({session:{...session,payment_intent:intent.id},account,created:charge.created}));
  return true;
 }catch(error){
  // The sale stays pending and the page keeps waiting; a notice being handled right now holds the lock (409).
  if(error?.status!==409)noteFailure(500,{name:'checkout-confirmation'});
  if(error?.status!==409)console.error('checkout-confirmation',{reason:error?.message==='mismatch'?'mismatch':'unavailable',status:Number(error?.statusCode||error?.status)||500});
  return error?.status===409;
 }
}
