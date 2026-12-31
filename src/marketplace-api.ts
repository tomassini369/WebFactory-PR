import {hasPriceRange,matchesCatalog,matchesDiscovery,type MarketplaceFilters} from './marketplace-model'
import {requestJson} from '../shared/http-client.mjs'
export type DirectoryBusiness=import("../shared/service-mode.mjs").ServiceFields & {slug:string;name:string;nameEn:string;nameEs:string;category:string;categoryLabel:string;description:string;descriptionEn:string;descriptionEs:string;municipalities:string[];serviceMunicipalities?:string[];locations:Array<{id?:string;municipalities?:string[];name:string;address:string;mapsUrl:string;point?:{lat:number;lng:number};hours?:import('./ExploreCard').PublicLocationHours}>;heroUrl:string;logoUrl:string;galleryUrls:string[];services:Array<{id:string;name:string;nameEn:string;nameEs:string;price:number|null;priceFrom?:boolean;options?:string;type:string;imageUrl:string;requiresAppointment:boolean}>}
export type ConsumerProfile={likedItems?:Array<{siteId:string;itemId:string}>;likedPromotions?:string[];savedPromotions?:string[];photo?:string;name:string;phone?:string;municipality:string;favorites:string[];following:string[];revision:number;needsAcceptance?:boolean;restricted?:boolean}
export async function marketplaceRequest(path:string,payload?:Record<string,unknown>,signal?:AbortSignal){
 const result=await requestJson('/.netlify/functions/marketplace-'+path,{method:payload?'POST':'GET',signal,...(payload?{headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})},{requireOk:true})
 if(path.split('?')[0]==='directory'&&(!Array.isArray(result.entries)||typeof result.truncated!=='boolean'))throw new Error('Invalid directory response')
 return result
}
export const businessName=(b:DirectoryBusiness,lang:'es'|'en')=>(lang==='es'?b.nameEs:b.nameEn)||b.name

export function catalogItemUrl(slug: string, itemId: string) {
 return '/sites/' + encodeURIComponent(slug) + '?' + new URLSearchParams({item: itemId})
}

const businessSearchFields=(b:DirectoryBusiness)=>({serviceMunicipalities:b.serviceMunicipalities,category:b.category,municipalities:b.municipalities,text:[b.name,b.nameEn,b.nameEs,b.description,b.descriptionEn,b.descriptionEs,b.categoryLabel].join(' ')})
export function matchingBusinessItems(filters:MarketplaceFilters,b:DirectoryBusiness){
 const fields=businessSearchFields(b)
 return b.services.filter(i=>matchesCatalog(filters,b.slug,i)&&(!hasPriceRange(filters)||matchesDiscovery(filters,{...fields,text:[fields.text,i.name,i.nameEs,i.nameEn,i.options].join(' ')})))
}
export function matchesBusiness(filters:MarketplaceFilters,b:DirectoryBusiness){
 if(hasPriceRange(filters))return matchingBusinessItems(filters,b).length>0
 if(filters.item&&!b.services.some(i=>matchesCatalog(filters,b.slug,i)))return false
 const fields=businessSearchFields(b)
 return matchesDiscovery(filters,{...fields,text:[fields.text,...b.services.flatMap(i=>[i.name,i.nameEs,i.nameEn,i.options])].join(' ')})
}
