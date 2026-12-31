export type Variant={of:string;name:string;nameEn:string;nameEs:string;options:{name:string;value:string}[]}
export type VariantRow={id:string;name?:string;nameEn?:string;nameEs?:string;price?:number|null;variant?:Variant}
export type ProductGroup<T>={key:string;item:T;rows:T[];hasVariants:boolean}
export type ProductOption={name:string;values:string[]}
export const PRODUCT_LIMIT:number
export const ROW_LIMIT:number
export const VARIANT_LIMIT:number
export const OPTION_LIMIT:number
export function variantWord(value:string,lang:'es'|'en'):string
export function productKey(item:VariantRow):string
export function variantLabel(item:VariantRow,lang:'es'|'en'):string
export function productName(item:VariantRow,lang:'es'|'en'):string
export function withVariantName<T extends VariantRow>(item:T):T
export function catalogProducts<T extends VariantRow>(rows:T[]|undefined):ProductGroup<T>[]
export function productCount(rows:VariantRow[]|undefined):number
export function priceRange(rows:VariantRow[]):{min:number;max:number}
export function productOptions(rows:VariantRow[]):ProductOption[]
export function variantFor<T extends VariantRow>(rows:T[],values:string[]):T|undefined
export function patchProduct<T extends VariantRow>(catalog:T[],key:string,patch:Partial<T>):T[]
export function setProductOptions<T extends VariantRow>(catalog:T[],key:string,options:ProductOption[],newId:()=>string):T[]
export function renameOption<T extends VariantRow>(catalog:T[],key:string,index:number,from:string|null,to:string):T[]
export function cleanVariant(item:VariantRow&{type?:string}):Variant|undefined
export function checkCatalogSize(rows:VariantRow[]):void
