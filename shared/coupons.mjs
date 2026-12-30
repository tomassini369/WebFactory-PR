export const COUPON_USES_MAX=2000
export const couponCode=value=>String(value??'').replace(/[\s-]/g,'').toUpperCase()
export const COUPON_PLACES=['pos','online','kiosk','booking']
/** Where a coupon works. Those written before this choice existed stay at the register. */
export const couponPlaces=coupon=>coupon?.places||(coupon?.where==='both'?['pos','online']:coupon?.where==='online'?['online']:['pos'])
/** Cents a coupon takes off, never more than the sale. Zero below its minimum. */
export function couponDiscount(coupon,subtotalCents) {
  if(!coupon||!(subtotalCents>0)||subtotalCents<coupon.minimumCents)return 0
  return Math.min(subtotalCents,coupon.kind==='percent'?Math.round(subtotalCents*coupon.value/100):coupon.value)
}
/** What the Owner sees: ready, paused, not started, ended or used up. */
export function couponState(coupon,used,today) {
  if(!coupon.active)return 'paused'
  if(coupon.endsOn&&today>coupon.endsOn)return 'ended'
  if(used>=coupon.maxUses)return 'used_up'
  return coupon.startsOn&&today<coupon.startsOn?'waiting':'ready'
}
