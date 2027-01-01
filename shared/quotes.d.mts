export type QuoteState='sent'|'accepted'|'declined'|'paid'|'refunded'|'expired'|'cancelled'
export type QuoteLine={name:string;quantity:number;unitAmount:number;taxable?:boolean;taxRateOverride?:number|null;catalogItemId?:string}
export type QuoteTax={enabled?:boolean;pricesIncludeTax?:boolean;stateRate?:number;municipalRate?:number}
export const QUOTE_LINES:number,QUOTE_MAX_CENTS:number,QUOTE_DAYS:number
export function quoteTotals(lines:QuoteLine[],config?:QuoteTax):{subtotal:number;tax:number;total:number}
export function quoteDay(now?:number,timeZone?:string):string
export function addDays(day:string,days:number):string
export function quoteNumber(id:string):string
