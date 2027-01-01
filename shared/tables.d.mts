type Site={settings?:{tables?:{enabled?:boolean;count?:number}}}
export const TABLE_LIMIT:number
export function tableCount(site:Site|null|undefined):number
export function normalizeTables(value:unknown):{enabled:boolean;count:number}
export function orderTable(site:Site|null|undefined,value:unknown):number|undefined
export function tableName(table:number|undefined|null,lang:'es'|'en'):string
export function tablePath(slug:string,table:number,locationId?:string):string
export function goesToKitchen(food:unknown,record:{tableNumber?:number;quoteNumber?:string}|null|undefined):boolean
