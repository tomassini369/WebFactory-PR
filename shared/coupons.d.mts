export type CouponTerms={code:string;kind:'percent'|'amount';value:number;minimumCents:number}
export type Coupon=CouponTerms&{startsOn:string;endsOn:string;maxUses:number;oncePerCustomer:boolean;active:boolean}
export type CouponState='ready'|'paused'|'waiting'|'ended'|'used_up'
export type CouponRow=Coupon&{used:number;pending:number;discountCents:number;state:CouponState;createdAt:string}
export const COUPON_USES_MAX:number
export function couponCode(value:unknown):string
export function couponDiscount(coupon:CouponTerms|null|undefined,subtotalCents:number):number
export function couponState(coupon:Coupon,used:number,today:string):CouponState
