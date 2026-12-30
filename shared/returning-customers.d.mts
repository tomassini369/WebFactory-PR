export const AWAY_DAYS:number[]
export const SHOWN:number
export type AwayCustomer={id:string;name:string;email:string;phone:string;last:string;away:number;visits:number;everyDays:number|null;spentCents:number;contactedAt:string|null;noEmail?:boolean}
export type AwayReport={days:number;total:number;pending:number;back:number;customers:AwayCustomer[]}
export function awayCustomers(records:unknown[],options:{days?:number;timeZone?:string;now?:number;contacted?:Record<string,string>;idOf:(who:string)=>string}):AwayReport
