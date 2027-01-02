export type Method='card'|'ath'|'cash'|'other'
export type BookingState='completed'|'upcoming'|'open'|'cancelled'|'no_show'
export type AnalyticsRow={id:string;kind:'order'|'booking';name:string;at:string;day:string;hour:number;weekday:number;customer:''|'new'|'returning';employee?:string}
export type SaleRow=AnalyticsRow&{grossCents:number;refundCents:number;netCents:number;methods:Record<Method,number>;link:boolean;balance:boolean;allocation?:string;suggested?:string;what?:string;tipCents?:number}
export type AppointmentRow=AnalyticsRow&{state:BookingState;lostCents:number}
export type Totals={netCents:number;refundCents:number;count:number;averageCents:number}
/** Only for the Owner. */
export type TeamMember={id:string;name:string;active:boolean;netCents:number;tipCents:number;count:number;previousCents:number;completed:number;noShow:number}
export type AnalyticsReport={
  from:string;to:string;timeZone:string;partial:boolean;otherCurrency:number
  totals:Totals;previous:Totals&{from:string;to:string}
  chart:{unit:'hour'|'day'|'week'|'month';points:{key:string;from:string;to:string;netCents:number;count:number}[]}
  busy:number[][]
  bookings:Record<BookingState,number>&{total:number;cancelledCents:number;noShowCents:number}
  customers:{new:number;returning:number;unidentified:number}
  methods:Record<Method,number>
  channels:{orders:number;bookings:number;links:number}
  items:{name:string;quantity:number;netCents:number}[]
  team?:{revision:number;people:TeamMember[];unassigned:{netCents:number;count:number}}
  sales:SaleRow[];appointments:AppointmentRow[]
}
export const MAX_DAYS:number
export const METHODS:Method[]
export function shiftDay(day:string,amount:number):string
export function daysBetween(from:string,to:string):number
export function localClock(timeZone?:string):(value:string|number|Date)=>{day:string;hour:number;minute:number;weekday:number}|null
export function businessAnalytics(records:unknown[],options:{from:string;to:string;timeZone?:string;now?:number;team?:{employees?:unknown[];members?:unknown[];ledger?:unknown}|null}):AnalyticsReport
export function amounts(record:any):{gross:number;refund:number;net:number}|null
export function byMethod(record:any,gross:number,net:number):Record<Method,number>
