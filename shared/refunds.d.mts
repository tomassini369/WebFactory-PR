export type RefundMethod='cash'|'ath'
type Paid={paymentStatus:string;paymentProvider?:string;paymentMethod?:string;amountTotal:number;refundedAmount?:number;manualRefunds?:Partial<Record<RefundMethod,number>>}
export function manualRefundCents(record:Paid):number
export function manualRefundLeft(record:Paid):number
export function cardRefundLeft(record:Paid):number
export function manualRefundMethod(record:Paid):RefundMethod
