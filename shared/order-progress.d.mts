export type OrderStep='received'|'preparing'|'ready'|'shipped'|'out_for_delivery'|'completed'
export type OrderState=OrderStep|'due'|'confirming'|'paid'|'cancelled'|'refunded'
export function orderProgress(order:{status?:string;paymentStatus?:string;kitchenStatus?:string;fulfillment?:{method:string;status:string}}):{state:OrderState;steps:OrderStep[];step:number}
