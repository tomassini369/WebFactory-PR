import {useEffect,useMemo,useRef,useState} from 'react'
import {Megaphone,Store} from 'lucide-react'
import type {Map as MapInstance,Marker as MarkerInstance,GeoJSONSource} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import {useWebFactoryTheme} from './theme'
import {validPuertoRicoPoint} from '../shared/navigation-destinations.mjs'
import {ExploreCard,type ExploreRow,type ExploreLocation} from './ExploreCard'
import './directory-map.css'

type Pin={key:string;row:ExploreRow;location:ExploreLocation;lat:number;lng:number}
const source='wf-directory-points',cluster='wf-directory-clusters',leaves='wf-directory-unclustered'
const iconPath={store:'M3 9l2-5h14l2 5v3a3 3 0 0 1-4 2 3 3 0 0 1-5 0 3 3 0 0 1-5 0 3 3 0 0 1-4-2V9m2 5v7h14v-7m-9 7v-5h4v5',ad:'M3 11v3h4l10 5V5L7 10H3v1m4 3 2 6h3l-2-5m10-5 2-2m-2 7 2 2'}
export default function DirectoryMap({rows,lang}:{rows:ExploreRow[];lang:'en'|'es'}){
 const es=lang==='es',{theme}=useWebFactoryTheme(),container=useRef<HTMLDivElement>(null)
 const [status,setStatus]=useState<'loading'|'ready'|'error'|'gpu'>('loading'),[selected,setSelected]=useState<string|null>(null)
 const pins=useMemo<Pin[]>(()=>rows.flatMap(row=>row.locations.flatMap((location,i)=>validPuertoRicoPoint(location.point)?[{key:row.key+':'+(location.id||i),row,location,...location.point}]:[])),[rows])
 const dataKey=JSON.stringify(pins.map(p=>[p.key,p.lng,p.lat,p.row.name,!!p.row.sponsored]))
 const currentPins=useRef(pins);currentPins.current=pins
 const activePin=pins.find(p=>p.key===selected)||pins[0]
 useEffect(()=>{
  if(!container.current)return
  const target=container.current
  let active=true,map:MapInstance|undefined
  const markers=new Map<string,MarkerInstance>()
  setStatus('loading');setSelected(null)
  const timeout=window.setTimeout(()=>{if(active)setStatus(s=>s==='loading'?'error':s)},15000)
  void Promise.all([import('maplibre-gl'),import('maplibre-gl/dist/maplibre-gl.css')]).then(([lib])=>{
   if(!active)return
   lib.setWorkerUrl(workerUrl)
   try{map=new lib.Map({container:target,style:'https://tiles.openfreemap.org/styles/'+(theme==='dark'?'fiord':'bright'),center:[-66.45,18.22],zoom:8,cooperativeGestures:true,attributionControl:{compact:true},renderWorldCopies:false})}catch(error){if(active)setStatus(error instanceof Error&&error.name==='GPUInitializationError'?'gpu':'error');return}
   const current=map
   current.addControl(new lib.NavigationControl({showCompass:false}),'top-right')
   const initialPins=currentPins.current
   const byKey=new Map(initialPins.map(pin=>[pin.key,pin]))
   const bounds=new lib.LngLatBounds()
   initialPins.forEach(pin=>bounds.extend([pin.lng,pin.lat]))
   if(initialPins.length===1)current.jumpTo({center:[initialPins[0].lng,initialPins[0].lat],zoom:13})
   else if(initialPins.length>1)current.fitBounds(bounds,{padding:48,maxZoom:14,duration:0})
   current.once('load',()=>{
    if(!active)return
    current.addSource(source,{type:'geojson',data:{type:'FeatureCollection',features:initialPins.map(p=>({type:'Feature',properties:{key:p.key},geometry:{type:'Point',coordinates:[p.lng,p.lat]}}))},cluster:true,clusterRadius:48,clusterMaxZoom:17})
    current.addLayer({id:cluster,type:'circle',source,filter:['has','point_count'],paint:{'circle-color':'#0065b5','circle-radius':19,'circle-stroke-color':'#fff','circle-stroke-width':2}})
    current.addLayer({id:cluster+'-count',type:'symbol',source,filter:['has','point_count'],layout:{'text-field':['get','point_count_abbreviated'],'text-size':15},paint:{'text-color':'#fff'}})
    current.addLayer({id:leaves,type:'circle',source,filter:['!',['has','point_count']],paint:{'circle-radius':1,'circle-opacity':0}})
    const updateMarkers=()=>{
     if(!active||!current.isSourceLoaded(source))return
     const shown=new Set<string>()
     for(const feature of current.queryRenderedFeatures({layers:[leaves]})){
      const key=String(feature.properties.key),pin=byKey.get(key)
      if(!pin||shown.has(key))continue
      shown.add(key)
      if(markers.has(key))continue
      const button=document.createElement('button');button.type='button';button.className='wf-directory-pin';button.dataset.sponsored=String(!!pin.row.sponsored)
      button.setAttribute('aria-label',pin.row.name+' · '+(pin.location.name||pin.location.address))
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','21');svg.setAttribute('height','21');svg.setAttribute('aria-hidden','true')
      const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',pin.row.sponsored?iconPath.ad:iconPath.store);path.setAttribute('stroke','currentColor');path.setAttribute('fill','none');path.setAttribute('stroke-width','1.8');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);button.append(svg)
      button.addEventListener('click',()=>setSelected(key))
      markers.set(key,new lib.Marker({element:button,anchor:'bottom'}).setLngLat([pin.lng,pin.lat]).addTo(current))
     }
     for(const [key,marker] of markers)if(!shown.has(key)){marker.remove();markers.delete(key)}
    }
    current.on('idle',updateMarkers);current.on('moveend',updateMarkers)
    current.on('click',cluster,event=>{const feature=event.features?.[0];if(!feature||feature.geometry.type!=='Point')return;const [lng,lat]=feature.geometry.coordinates;void (current.getSource(source) as GeoJSONSource).getClusterExpansionZoom(Number(feature.properties.cluster_id)).then(zoom=>{if(active)current.easeTo({center:[lng,lat],zoom,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:250})}).catch(()=>{})})
    current.on('mouseenter',cluster,()=>{current.getCanvas().style.cursor='pointer'});current.on('mouseleave',cluster,()=>{current.getCanvas().style.cursor=''})
    setStatus('ready');window.clearTimeout(timeout)
   })
  }).catch(()=>{if(active)setStatus('error')})
  return()=>{active=false;window.clearTimeout(timeout);for(const marker of markers.values())marker.remove();map?.remove()}
 },[dataKey,theme])
 return <section className="wf-directory-map" aria-label={es?'Mapa de negocios':'Business map'}>
  <div className="wf-directory-map-panel"><div className="wf-directory-map-stage"><div className="wf-directory-map-box" data-map-status={status} data-pin-count={pins.length} ref={container} aria-label={es?'Mapa interactivo de Puerto Rico':'Interactive map of Puerto Rico'}/>
   {status==='ready'&&<div className="wf-map-legend"><span><i><Store size={13}/></i>{es?'Negocio':'Business'}</span><span><i><Megaphone size={13}/></i>{es?'Patrocinado':'Sponsored'}</span></div>}</div>
   {status!=='ready'&&<p role="status">{status==='loading'?(es?'Cargando mapa…':'Loading map…'):status==='gpu'?(es?'El navegador no admite los gráficos del mapa. Usa las ubicaciones disponibles.':'This browser cannot render map graphics. Use the available locations.'):(es?'El mapa no está disponible. Usa las ubicaciones disponibles.':'Map unavailable. Use the available locations.')}</p>}
   {activePin&&<ExploreCard row={activePin.row} lang={lang} location={activePin.location} selected/>}
   {!pins.length&&<p role="status">{es?'Aún no hay ubicaciones con coordenadas publicadas para esta búsqueda.':'No published coordinates for this search yet.'}</p>}
  </div>
  {!!rows.length&&<details className="wf-map-available" open={status==='error'||status==='gpu'||!pins.length?true:undefined}><summary>{es?'Ubicaciones disponibles':'Available locations'}</summary><div className="wf-explore-list">{rows.flatMap(row=>row.locations.length?row.locations.map((location,i)=><ExploreCard key={row.key+':'+i} row={row} location={location} lang={lang} selected/>):[<ExploreCard key={row.key} row={row} lang={lang}/>])}</div></details>}
 </section>
}
