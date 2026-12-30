import type {Method} from './business-analytics.mjs'
export type MovementKind='in'|'withdrawal'|'expense'|'refund'
export type Group={count:number;cents:number}
export type CashMovement={id:string;at:string;by:string;kind:MovementKind;cents:number;note:string}
export type CashShift={id:string;openedAt:string;openedBy:string;openingCents:number;movements:CashMovement[]}
export type CashTotals={cashCents:number;inCents:number;outCents:number;expectedCents:number;count:number;methods:Record<Method,number>;unspecified:Group;unassigned:Group}
export type CashSale={id:string;at:string;name:string;kind:'order'|'booking';cashCents:number}
export type CashClosing=CashShift&CashTotals&{outside:Group;closedAt:string;closedBy:string;countedCents:number;differenceCents:number;note:string}
export type RegisterView={manager:boolean;open:CashShift|null;last:CashClosing|{closedAt:string;closedBy:string;countedCents:number}|null;totals:(CashTotals&{sales:CashSale[]})|null;outside:Group|null}
export const MOVEMENTS:MovementKind[]
type Scope={locationId?:string;locations?:string[]}
export function shiftTotals(shift:any,records:unknown[],options:Scope&{until:number}):CashTotals&{sales:CashSale[]}
export function changeRegister(register:any,input:any,options:Scope&{records?:unknown[];now:number;actor:{id:string;name:string};manager?:boolean}):{changed:boolean;register:any}
export function closingView(closing:any):CashClosing
export function registerView(register:any,options:Scope&{records?:unknown[]|null;now:number;manager?:boolean}):RegisterView
