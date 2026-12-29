import type {Map as MapInstance} from 'maplibre-gl'
import type {Feature,Polygon,MultiPolygon} from 'geojson'
import {PR_BOUNDS} from '../shared/marketplace-route.mjs'
// US Census county boundaries, state 72. Source: plotly/datasets, geojson-counties-fips.json.
// Only the 78 Puerto Rico municipio geometries are bundled. Never use their centers as destinations.
import areas from './municipal-areas.json'

export function drawCoverage(map:MapInstance,towns:string[],online:boolean){
 const features:Feature<Polygon|MultiPolygon>[]=[]
 let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity
 if(!online)for(const name of towns){
  if(!Object.hasOwn(areas,name))continue
  const geometry=areas[name as keyof typeof areas] as Polygon|MultiPolygon
  const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates
  for(const polygon of polygons)for(const [x,y] of polygon[0]){
   west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y)
  }
  features.push({type:'Feature',properties:{name},geometry})
 }
 if(features.length){
  const before=map.getStyle().layers.find(l=>l.type==='symbol')?.id
  map.addSource('wf-coverage',{type:'geojson',data:{type:'FeatureCollection',features}})
  map.addLayer({id:'wf-coverage-area',type:'fill',source:'wf-coverage',paint:{'fill-color':'#0bbba7','fill-opacity':0.34}},before)
  map.addLayer({id:'wf-coverage-edge',type:'line',source:'wf-coverage',paint:{'line-color':'#00bca5','line-width':2}},before)
 }
 const bounds:typeof PR_BOUNDS=features.length?[[west,south],[east,north]]:PR_BOUNDS
 map.fitBounds(bounds,{duration:0,padding:Math.min(44,Math.floor(Math.min(map.getContainer().clientWidth,map.getContainer().clientHeight)/5))})
 return ()=>{
  for(const id of ['wf-coverage-edge','wf-coverage-area'])if(map.getLayer(id))map.removeLayer(id)
  if(map.getSource('wf-coverage'))map.removeSource('wf-coverage')
 }
}
