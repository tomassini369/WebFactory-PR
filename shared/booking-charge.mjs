/** What a booking costs after a coupon and what is paid now, before tax. The coupon counts on the full price, never only on the deposit. */
export function bookingCharge(paymentRules,priceCents,couponCents=0) {
  const total=Math.max(0,priceCents-couponCents)
  return {total,now:paymentRules?.bookingPayment==='deposit'?Math.round(total*Number(paymentRules.bookingDepositPercent||25)/100):total}
}
