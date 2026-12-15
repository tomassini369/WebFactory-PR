export function pendingNotice(r, es) {
 if (['cancelled','failed','refunded','expired','completed','no_show'].includes(r.status)) return ''
 if (r.status==='pending_approval') return es?'Aprobar reserva':'Approve booking'
 if (r.status==='payment_review_required') return es?'Revisar pago':'Review payment'
 if (r.paymentStatus==='due') return es?'Cobro pendiente':'Payment due'
 return ''
}
