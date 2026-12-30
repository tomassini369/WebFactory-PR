import type {RecurringExpense} from './recurring-expenses.mjs'
export const MONTHS:number
export type MoneyExpense={id:string;date:string;description:string;category:'operations'|'inventory_purchase'|'team';cents:number;fixable:boolean;fixed:boolean}
export type MoneyMonth={month:string;partial:boolean;inCents:number;outCents:number;leftCents:number;orderCents:number;bookingCents:number;taxCents:number;tipCents:number;refundCents:number;usedCents:number;
  groups:{key:string;name:string;category:MoneyExpense['category'];cents:number;count:number}[];expenses:MoneyExpense[];cash:{id:string;date:string;note:string;cents:number}[]}
export type MoneyFlowReport={first:string;last:string;current:string;otherCurrency:number;recurring:RecurringExpense[];months:MoneyMonth[]}
export const shiftMonth:(month:string,amount:number)=>string
export const cashEntryId:(id:string)=>string
export function monthRange(end?:string|null,options?:{timeZone?:string;now?:number}):{current:string;last:string;first:string}
export function moneyFlow(records:unknown[],entries?:unknown[],options?:{end?:string|null;cash?:unknown[];timeZone?:string;now?:number}):MoneyFlowReport
