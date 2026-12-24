import {useId,useMemo} from 'react'
import {List,Map as MapIcon,Store} from 'lucide-react'
import type {DirectoryBusiness} from './marketplace-api'
import {businessName} from './marketplace-api'
import type {PromotionPostData} from './PromotionPost'
import {marketplaceCategories,type MarketplaceFilters} from './marketplace-model'
import {ExploreCard,type ExploreRow,type ExploreLocation} from './ExploreCard'
import DirectoryMap from './DirectoryMap'
import './factory-view-control.css'
import './factory-press-motion.css'
import './directory-map.css'
import {nearbyLocations,promotionLocations,type NearbyFilter} from '../shared/marketplace-nearby.mjs'
import type {NearbyDiscovery} from './use-nearby-discovery'

export function ExploreViewSwitch({mode,onMode,lang}:{mode:"list"|"map";onMode:(mode:"list"|"map")=>void;lang:'en'|'es'}){
 const es=lang==='es',id=useId()
 return <div className="wf-explore-switch-row"><div className="factory-view-controls wf-explore-switch" data-view={mode}><div className="factory-radio-options" role="radiogroup" aria-label={es?'Vista de resultados':'Results view'}>{([{value:'list',Icon:List,label:es?'Lista':'List'},{value:'map',Icon:MapIcon,label:es?'Mapa':'Map'}] as const).map(({value,Icon,label})=><label key={value} className="factory-radio"><input type="radio" name={id} checked={mode===value} onChange={()=>onMode(value)}/><span className="factory-radio-name factory-motion-surface"><Icon size={17}/>{label}</span></label>)}</div></div></div>
}
export default function ExploreResults({entries,posts,lang,filters,mode,nearby,nearbyControl,account=false,directory=entries}:{entries:DirectoryBusiness[];posts:PromotionPostData[];lang:'en'|'es';filters:MarketplaceFilters;mode:"list"|"map";nearby?:NearbyFilter|null;nearbyControl?:NearbyDiscovery;account?:boolean;directory?:DirectoryBusiness[]}){
 const es=lang==='es'
 const rows=useMemo<ExploreRow[]>(()=>{
  const category=(key?:string)=>marketplaceCategories.find(c=>c.id===key)?.[lang]
  const scope=(locations:ExploreLocation[])=>nearbyLocations(filters.municipio?locations.filter(l=>l.municipalities?.includes(filters.municipio)):locations,nearby)
  const businesses=entries.map(b=>({key:b.slug,name:businessName(b,lang),town:b.municipalities.join(' · '),category:category(b.category)||b.categoryLabel,image:b.heroUrl||b.galleryUrls?.[0]||b.services.find(i=>i.imageUrl)?.imageUrl||b.logoUrl,markerImage:b.heroUrl||b.galleryUrls?.[0]||b.logoUrl,href:(account?'#explorar-negocios/':'#feed-negocios/')+encodeURIComponent(b.slug),slug:b.slug,locations:scope(b.locations)}))
  const sponsored=posts.filter(p=>p.sponsored).map(p=>{const business=directory.find(b=>b.slug===p.slug);return {key:p.id,name:p.brand||p.title,title:p.title,town:(p.municipalities||[]).join(' · '),category:category(p.category),image:p.media.find(m=>!m.type.startsWith('video'))?.url,markerImage:business?.heroUrl||business?.galleryUrls?.[0]||business?.logoUrl||p.media.find(m=>!m.type.startsWith('video'))?.url,video:p.media.find(m=>m.type.startsWith('video'))?.url,href:(account?'#explorar-ofertas/':'#feed-ofertas/')+encodeURIComponent(p.id),sponsored:true,adId:p.adId,slug:p.slug,locations:scope(promotionLocations(p,directory))}})
  // Keep the existing visit order and interleave sponsored placements with business cards.
  const result:ExploreRow[]=[]
  for(let i=0;i<Math.max(businesses.length,sponsored.length);i++){if(businesses[i])result.push(businesses[i]);if(sponsored[i])result.push(sponsored[i])}
  return nearby?result.filter(row=>row.locations.length).sort((a,b)=>(a.locations[0].distanceMiles??Infinity)-(b.locations[0].distanceMiles??Infinity)):result
 },[entries,posts,lang,filters.municipio,nearby,account,directory])
 return <section className="wf-explore-results" aria-label={es?'Resultados de búsqueda':'Search results'}>

  {mode==='map'?<DirectoryMap rows={rows} lang={lang} nearby={Boolean(nearby)} nearbyControl={nearbyControl}/>:<div className="wf-explore-list">{rows.map(row=><ExploreCard key={row.key} row={row} lang={lang}/>)}{!rows.length&&<div className="mk-empty mk-business-empty"><Store size={30}/><div><h3>{nearby?(es?'No hay ubicaciones publicadas dentro del radio seleccionado.':'No published locations within the selected radius.'):(es?'No hay negocios ni patrocinados que coincidan con esta búsqueda.':'No businesses or sponsored listings match this search.')}</h3></div>{!nearby&&<a className="mk-create-link" href="/crear">{es?'Crear mi página':'Create my website'}</a>}</div>}</div>}
 </section>
}
