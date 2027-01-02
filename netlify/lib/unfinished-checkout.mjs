import {couponCode} from '../../shared/coupons.mjs';
import {cancelPendingCheckout,isStorefrontStripeBooking,isStorefrontStripeOrder} from './cancel-pending-checkout.mjs';
import {clientCommerceStore,commerceKey} from './client-store.mjs';

/** Someone who came back from an unfinished payment gets that discount back. The random id came only to their browser. */
export async function endUnfinishedCheckout(site,{previousTransactionId:id,couponCode:code='',points=false,email},requestUrl) {
  if(typeof id!=='string'||!/^txn_[a-f0-9-]{36}$/.test(id))return;
  const wanted=code?couponCode(code):'';
  const mine=row=>(isStorefrontStripeOrder(row)||isStorefrontStripeBooking(row))&&row.paymentStatus==='pending'&&row.customer?.email?.toLowerCase()===String(email).toLowerCase()&&(wanted?row.couponCode===wanted:points&&row.pointsUsed>0);
  const row=await clientCommerceStore().get(commerceKey(site.siteId,'transactions',id),{type:'json'});
  if(!row||!mine(row))return;
  // Already paid or unreachable: the discount rules decide afterwards.
  await cancelPendingCheckout(site,id,{requestUrl,kind:row.kind,authorize:async current=>{if(!mine(current))throw Object.assign(new Error('Payment requires verification.'),{status:409})}}).catch(()=>{});
}
