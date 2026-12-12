// Shared public discovery filters. Private tenant records never reach the browser.
export const municipalities = ['Adjuntas','Aguada','Aguadilla','Aguas Buenas','Aibonito','Añasco','Arecibo','Arroyo','Barceloneta','Barranquitas','Bayamón','Cabo Rojo','Caguas','Camuy','Canóvanas','Carolina','Cataño','Cayey','Ceiba','Ciales','Cidra','Coamo','Comerío','Corozal','Culebra','Dorado','Fajardo','Florida','Guánica','Guayama','Guayanilla','Guaynabo','Gurabo','Hatillo','Hormigueros','Humacao','Isabela','Jayuya','Juana Díaz','Juncos','Lajas','Lares','Las Marías','Las Piedras','Loíza','Luquillo','Manatí','Maricao','Maunabo','Mayagüez','Moca','Morovis','Naguabo','Naranjito','Orocovis','Patillas','Peñuelas','Ponce','Quebradillas','Rincón','Río Grande','Sabana Grande','Salinas','San Germán','San Juan','San Lorenzo','San Sebastián','Santa Isabel','Toa Alta','Toa Baja','Trujillo Alto','Utuado','Vega Alta','Vega Baja','Vieques','Villalba','Yabucoa','Yauco'] as const
export const marketplaceCategories = [
 {id:'barberias',es:'Barberías',en:'Barbershops'},
 {id:'belleza',es:'Salones y belleza',en:'Salons & beauty'},
 {id:'comida',es:'Comida y café',en:'Food & coffee'},
 {id:'tiendas',es:'Tiendas',en:'Shops'},
 {id:'bienestar',es:'Salud y bienestar',en:'Health & wellness'},
 {id:'servicios',es:'Servicios',en:'Services'},
 {id:'talleres',es:'Talleres',en:'Auto care'},
 {id:'mascotas',es:'Mascotas',en:'Pet care'},
] as const
export type MarketplaceFilters = {q:string;municipio:string;categoria:string;item?:string;date?:string;min?:string;max?:string}
export const emptyMarketplaceFilters:MarketplaceFilters = {q:'',municipio:'',categoria:''}
export function normalizeMarketplaceFilters(value:Partial<MarketplaceFilters>):MarketplaceFilters {
 const scoped=['barberias','tiendas'].includes(value.categoria||'')
 const item=scoped && typeof value.item==='string' && /^[a-z0-9-]+\/[^/?#]{1,160}$/.test(value.item)?value.item:undefined
 const price=(v?:string)=>value.categoria==='tiendas' && typeof v==='string' && /^\d{1,8}(?:\.\d{1,2})?$/.test(v)
 return {
  ...(item?{item}:{}),
  ...(item && value.categoria==='barberias' && /^\d{4}-\d{2}-\d{2}$/.test(value.date||'')?{date:value.date}:{}),
  ...(price(value.min)?{min:value.min}:{}),...(price(value.max)?{max:value.max}:{}),
  q:typeof value.q==='string'?value.q.trim().replace(/\s+/g,' ').slice(0,120):'',
  municipio:municipalities.some(item=>item===value.municipio)?value.municipio!:'',
  categoria:marketplaceCategories.some(item=>item.id===value.categoria)?value.categoria!:'',
 }
}
export function readMarketplaceFilters(search:string):MarketplaceFilters {
 const query=new URLSearchParams(search)
 return normalizeMarketplaceFilters(Object.fromEntries(Array.from(new Set(query.keys()),key=>[key,query.get(key)||''])))
}
export function marketplaceQuery(filters:MarketplaceFilters):string {
 const normalized=normalizeMarketplaceFilters(filters),query=new URLSearchParams()
 for(const key of ['q','municipio','categoria','item','date','min','max'] as const)if(normalized[key])query.set(key,normalized[key])
 return query.size?'?'+query.toString():''
}

export function matchesCatalog(filters:MarketplaceFilters,slug?:string,item?:{id?:string;type?:string;price?:number|null}){
 if(filters.item && filters.item!==slug+'/'+item?.id)return false
 if(filters.min===undefined && filters.max===undefined)return true
 return item?.type==='product' && typeof item.price==='number' && Number.isFinite(item.price) &&
  (filters.min===undefined || item.price>=Number(filters.min)) && (filters.max===undefined || item.price<=Number(filters.max))
}
type DiscoveryFields = {category?:string;municipalities?:string[];serviceMunicipalities?:string[];text?:string}
export function discoveryTokens(value:string){
 return (value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/[a-z0-9]+/g)||[]).filter(t=>!['en','in','de','del','the','of'].includes(t))
}
export function matchesDiscovery(filters:MarketplaceFilters,fields:DiscoveryFields){
 const towns=[...(fields.municipalities||[]),...(fields.serviceMunicipalities||[])]
 if(filters.categoria && filters.categoria!==fields.category || filters.municipio && !towns.includes(filters.municipio))return false
 if(!filters.q)return true
 const category=marketplaceCategories.find(c=>c.id===fields.category)
 const words=discoveryTokens([fields.text,...towns,category?.es,category?.en].join(' '))
 return discoveryTokens(filters.q).every(term=>words.some(word=>word.startsWith(term)))
}
