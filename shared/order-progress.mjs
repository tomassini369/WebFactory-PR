/** What the buyer sees while an order moves. It only repeats what the business recorded: no times, no guesses. */
const paid=order=>['paid','paid_in_person','partially_refunded'].includes(order.paymentStatus)
export function orderProgress(order){
 const method=order.fulfillment?.method||'pickup'
 // A shipment ends when the business hands it over: nobody records its arrival.
 const steps=method==='shipping'?['received','preparing','shipped']:['received','preparing',method==='delivery'?'out_for_delivery':'ready','completed']
 if(order.paymentStatus==='refunded'||order.status==='refunded')return {state:'refunded',steps:[],step:-1}
 if(['cancelled','failed','expired'].includes(order.status)||['cancelled','failed','expired'].includes(order.paymentStatus))return {state:'cancelled',steps:[],step:-1}
 if(!paid(order))return {state:order.paymentStatus==='due'?'due':'confirming',steps:[],step:-1}
 const recorded=order.fulfillment?order.fulfillment.status:order.kitchenStatus,step=steps.indexOf(recorded||'')
 return step<0?{state:'paid',steps:[],step:-1}:{state:recorded,steps,step}
}
