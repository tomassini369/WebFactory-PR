import {dropCoupon,holdCoupon,quoteCoupon} from './coupons.mjs';
import {dropPoints,holdPoints,quotePoints} from './points.mjs';

/** One sale takes one discount: a coupon, points, or the one the staff writes. */
export async function quoteSaleDiscount(store,site,payload,sale) {
  const manual=Math.max(0,Math.min(sale.subtotal,Math.round(Number(payload.discountCents||0))));
  if(payload.points&&(manual||payload.couponCode))throw Object.assign(new Error('Use the points or another discount, not both. / Usa los puntos u otro descuento, no los dos.'),{status:400});
  const coupon=await quoteCoupon(store,site,payload,sale),points=await quotePoints(store,site,payload,sale);
  return {cents:coupon?.cents??points?.cents??manual,record:{...(coupon?{couponCode:coupon.code}:{}),...(points?{pointsUsed:points.points}:{})},
    hold:async held=>{await holdCoupon(store,site,coupon,held);await holdPoints(store,site,points,held)},
    drop:async transactionId=>{await dropCoupon(store,site,coupon,transactionId);await dropPoints(store,site,points,transactionId)}};
}
