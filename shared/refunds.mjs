const cents=value=>Math.max(0,Math.round(Number(value)||0))
const sum=refunds=>cents(refunds?.cash)+cents(refunds?.ath)
/** Card refunds go through Stripe; everything else was collected by the business and is given back by it. */
export const manualRefundCents=record=>sum(record?.manualRefunds)
export function manualRefundLeft(record) {
  if(!record||!['paid','paid_in_person'].includes(record.paymentStatus))return 0
  const byCard=record.paymentStatus==='paid'&&record.paymentProvider!=='ath_movil'
  // A split sale keeps its card part for Stripe.
  const received=record.splitMethod?cents(record.manualCents):byCard?0:cents(record.amountTotal)
  return Math.max(0,received-manualRefundCents(record))
}
export function cardRefundLeft(record) {
  if(!record||record.paymentStatus!=='paid'||record.paymentProvider==='ath_movil')return 0
  return Math.max(0,cents(record.stripeCents??record.amountTotal)-(cents(record.refundedAmount)-manualRefundCents(record)))
}
/** How the customer paid, to offer the same way back first. */
export function manualRefundMethod(record) {
  if(record?.splitMethod)return record.splitMethod==='cash'?'cash':'ath'
  return record?.paymentProvider==='ath_movil'||['ath_movil','manual_ath'].includes(record?.paymentMethod)?'ath':'cash'
}
