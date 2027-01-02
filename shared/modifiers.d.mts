export type ModifierOption={id:string;nameEn?:string;nameEs?:string;price:number;active?:boolean;/** Proposed by Factory AI; the owner has not confirmed its price. */unpriced?:true}
/** `min` 0 is optional; `max` 0 has no limit. */
export type ModifierGroup={id:string;nameEn?:string;nameEs?:string;min:number;max:number;options:ModifierOption[]}
type Item={price?:number|null;requiresAppointment?:boolean;modifiers?:ModifierGroup[]}
export type ModifierLine={id:string;quantity:number;modifiers?:string[]}
export const GROUP_LIMIT:number
export const CHOICE_LIMIT:number
export const PICKED_LIMIT:number
export const LINE_NAME_LIMIT:number
export function modifierName(row:{nameEn?:string;nameEs?:string},lang:'es'|'en'):string
export function lineKey(line:{id:string;modifiers?:string[]}):string
export function hasRepeatedLine(lines:{id:string;modifiers?:string[]}[]):boolean
export function unitsOf(lines:{id:string;quantity:number}[],id:string):number
export function modifierGroups(item:Item|undefined|null):ModifierGroup[]
export function hasModifiers(item:Item|undefined|null):boolean
export function pickedModifiers(item:Item|undefined|null,ids?:string[]):ModifierOption[]
export function missingGroup(item:Item|undefined|null,ids?:string[]):ModifierGroup|undefined
export function modifiersValid(item:Item|undefined|null,ids?:string[]):boolean
export function lineUnitCents(item:Item|undefined|null,line:{modifiers?:string[]}):number
export function modifierText(item:Item|undefined|null,ids:string[]|undefined,lang:'es'|'en'):string
export function withModifiers(name:string,text:string):string
export function pricedLine(item:Item,line:{modifiers?:string[]},lang?:'es'|'en'):{name:string;unitAmount:number;baseName?:string;modifiers?:{id:string;name:string;unitAmount:number}[]}
export function cleanModifiers(item:Item&{type?:string}):ModifierGroup[]|undefined
