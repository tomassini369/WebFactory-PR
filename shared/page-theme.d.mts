export type PageMode='light'|'dark'
export type PageModeChoice='auto'|PageMode
export type PageColors={main?:string;second?:string;button?:string}
export const pageModes:readonly PageModeChoice[]
export function toTone(hex:string):{l:number;c:number;h:number}
export function fromTone(tone:{l:number;c:number;h:number}):string
export function modeOf(ground:string):PageMode
export function pageTheme(input:{tone:{bg:string;second?:string;accent:string};own?:PageColors;asked?:string}):{mode:PageMode;natural:PageMode;derived:boolean;vars:Record<string,string>;tokens:Record<string,string>;notes:Array<'moved'|'edge'>}
export function cleanColor(value:unknown):string
export function logoPalette(data:ArrayLike<number>):{button:string;second:string;unsure:boolean}|undefined
