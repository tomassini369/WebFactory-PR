type Row={status:string;paymentStatus?:string;start?:string;employeeId?:string}
type Stock={type?:string;trackInventory?:boolean;inventory?:number|null;lowStockThreshold?:number}
export function needsReview(record:Row):boolean
export function dayInZone(value:string|number|Date,timeZone?:string):string
export function bookingsToday<T extends Row>(bookings:T[]|undefined,timeZone?:string,now?:number):{total:number;done:number;next:T|null}
export function lowStock<T extends Stock>(catalog:T[]|undefined):{tracked:number;low:T[]}
export function upcomingForEmployee<T extends Row>(bookings:T[]|undefined,employeeId:string,now?:number):T[]
export function byRelevance(now?:number):(a:{date:string},b:{date:string})=>number
