export type PageText='headline'|'book'|'browse'|'services'|'team'|'about'
export type PageSection='about'|'team'|'gallery'|'social'|'music'
export type PageFont=Readonly<{id:string;en:string;file:string;weight:number;wide:number;track:string;lead:number}>
export type PageCustom={mode?:'auto'|'light'|'dark';second?:string;font?:string;corners?:'square'|'soft'|'round';title?:'small'|'large';cover?:'photo';side?:'swap';motion?:'off';texts?:Partial<Record<PageText,{en:string;es:string}>>}
export type Customize={main?:string;second?:string;button?:string;font?:string;corners?:PageCustom['corners']|'style';title?:PageCustom['title']|'normal';cover?:'photo'|'object';side?:'swap'|'normal';motion?:'off'|'on';mode?:'auto'|'light'|'dark'|'style';hide?:PageSection[];show?:PageSection[];texts?:PageCustom['texts'];reset?:string[]}
export const pageFonts:readonly PageFont[]
export function pageFont(id?:string):PageFont|undefined
export function describePageFonts():string
export const pageSections:readonly PageSection[]
export const pageTexts:readonly PageText[]
export function cleanPageCustom(input:unknown):PageCustom|undefined
export function withPageCustom<T extends object>(design:T,value?:unknown):T
export function cleanHiddenSections(value:unknown):PageSection[]
export function readCustomize(input:unknown):Customize|undefined
export function applyCustomize<T extends object>(design:T,hidden:string[]|undefined,change:Customize|undefined):{design:T;hidden:PageSection[]}
export function keepWordsOnly<T extends object>(design:T):T
export function contrast(a:string,b:string):number
export function wordsOn(color:string,grounds:string[]):string
export function classicPalette(colors:{main?:string;second?:string}):{cream?:string;dark?:string}
export function pagePalette(colors:{main?:string;second?:string;button?:string}):Record<string,string>
