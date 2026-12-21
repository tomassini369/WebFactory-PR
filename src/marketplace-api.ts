import {matchesCatalog,matchesDiscovery,type MarketplaceFilters} from './marketplace-model'
import {requestJson} from '../shared/http-client.mjs'
export type DirectoryBusiness={slug:string;name:string;nameEn:string;nameEs:string;category:string;categoryLabel:string;description:string;descriptionEn:string;descriptionEs:string;municipalities:string[];serviceMunicipalities?:string[];locations:Array<{id?:string;municipalities?:string[];name:string;address:string;mapsUrl:string}>;heroUrl:string;logoUrl:string;galleryUrls:string[];services:Array<{id:string;name:string;nameEn:string;nameEs:string;price:number|null;type:string;imageUrl:string;requiresAppointment:boolean}>}
export type ConsumerProfile={likedItems?:Array<{siteId:string;itemId:string}>;likedPromotions?:string[];savedPromotions?:string[];photo?:string;name:string;municipality:string;favorites:string[];following:string[];revision:number;needsAcceptance?:boolean;restricted?:boolean}
export async function marketplaceRequest(path:string,payload?:Record<string,unknown>,signal?:AbortSignal){
 const result=await requestJson('/.netlify/functions/marketplace-'+path,{method:payload?'POST':'GET',signal,...(payload?{headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})},{requireOk:true})
 if(path.split('?')[0]==='directory'&&(!Array.isArray(result.entries)||typeof result.truncated!=='boolean'))throw new Error('Invalid directory response')
 return result
}
export const businessName=(b:DirectoryBusiness,lang:'es'|'en')=>(lang==='es'?b.nameEs:b.nameEn)||b.name

export function catalogItemUrl(slug: string, itemId: string) {
 return '/sites/' + encodeURIComponent(slug) + '?' + new URLSearchParams({item: itemId})
}

export function matchesBusiness(filters:MarketplaceFilters,b:DirectoryBusiness){
 const text=[b.name,b.nameEn,b.nameEs,b.description,b.descriptionEn,b.descriptionEs,b.categoryLabel,...b.services.flatMap(i=>[i.name,i.nameEs,i.nameEn])].join(' ')
 return (!(filters.item||filters.min||filters.max)||b.services.some(i=>matchesCatalog(filters,b.slug,i))) && matchesDiscovery(filters,{serviceMunicipalities:b.serviceMunicipalities,category:b.category,municipalities:b.municipalities,text})
}
