import type {ModifierGroup} from './modifiers.mjs'
type Names={nameEn?:string;nameEs?:string}
type Dish={id:string;requiresAppointment?:boolean;modifiers?:ModifierGroup[]}
export type ProposedExtras={
  /** `targets` are positions of the proposed catalog or IDs of the draft. An empty list of options removes the group. */
  extras?:{targets:(number|string)[];kind:'remove'|'add'|'choose';nameEn:string;nameEs:string;options:{nameEn:string;nameEs:string;price:number|null}[]}[]
  extraPrices?:{name:string;price:number}[]
}
export type PaidExtra<T>=Names&{price:number;unpriced:boolean;mixed:boolean;items:T[]}
export const EXTRA_KINDS:Record<'remove'|'add',{nameEn:string;nameEs:string}>
export function isFoodBusiness(business:{templateSlug?:string;category?:string}):boolean
export function canHaveExtras(item:{requiresAppointment?:boolean}|undefined):boolean
export function statedAmounts(text:string):Set<number>
export function readProposedExtras(raw:unknown,options:{indexOf?:(index:number)=>number;ids?:Set<string>;stated?:string}):ProposedExtras
export function applyProposedExtras<T extends Dish>(catalog:T[],proposal:ProposedExtras,idAt:(index:number)=>string|undefined,newId:(kind:string)=>string):T[]
export function priceExtra<T extends Dish>(catalog:T[],name:string,price:number):T[]
export function dropUnpriced<T extends Dish>(catalog:T[],name?:string):T[]
export function pricedExtras<T extends Dish>(catalog:T[]):PaidExtra<T>[]
export function unpricedCount(catalog:Dish[]):number
export function compactExtras(modifiers:unknown):unknown[]
