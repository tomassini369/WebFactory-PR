export const stations:Record<string,[string,string]>
export type KitchenWork={version:number;lines:{station:string;state:'received'|'preparing'|'ready'}[]}
export type KitchenEdit={version:number;expected:string;action:'split'|'assign'|'advance'|'reopen';index?:number;station?:string}
export function kitchenDay(format:Intl.DateTimeFormat,time:number|Date,previous?:boolean):string
export type KitchenRouting={enabled:boolean;minutes:number;labels:Record<string,string>;routes:{id:string;station:string}[]}
