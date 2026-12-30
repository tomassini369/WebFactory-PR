export const COVER_DAYS:number[]
export const WINDOW:number
export type RestockItem={id:string;name:{es:string;en:string};active:boolean;stock:number;minimum:number;sold:number;soldDays:number;daysLeft:number|null;order:number;state:'out'|'soon'|'later';costCents:number|null}
export type RestockPlan={cover:number;tracked:number;uncounted:number;untracked:number;items:RestockItem[]}
export function restockPlan(site:any,records:unknown[],options?:{cover?:number;now?:number;costs?:Record<string,number>}):RestockPlan
export function lastCosts(entries?:unknown[]):Record<string,number>
