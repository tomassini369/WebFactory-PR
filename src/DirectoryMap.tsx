import {useEffect,useMemo,useRef,useState} from 'react'
import {Megaphone,Store} from 'lucide-react'
import type {Map as MapInstance,Marker as MarkerInstance,GeoJSONSource} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import {useWebFactoryTheme} from './theme'
import {validPuertoRicoPoint,groupPublicPins} from '../shared/navigation-destinations.mjs'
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
 const alternatives=activePin?groupPublicPins(pins).find(group=>group.pins.some(p=>p.key===activePin.key))?.pins||[]:[]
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
   const initialPins=groupPublicPins(currentPins.current)
   const byKey=new Map(initialPins.map(group=>[group.key,group]))
   const bounds=new lib.LngLatBounds()
   initialPins.forEach(pin=>bounds.extend([pin.lng,pin.lat]))
   if(initialPins.length===1)current.jumpTo({center:[initialPins[0].lng,initialPins[0].lat],zoom:13})
   else if(initialPins.length>1)current.fitBounds(bounds,{padding:48,maxZoom:14,duration:0})
   current.once('load',()=>{
    if(!active)return
    current.addSource(source,{type:'geojson',data:{type:'FeatureCollection',features:initialPins.map(p=>({type:'Feature',properties:{key:p.key,listing_count:p.pins.length},geometry:{type:'Point',coordinates:[p.lng,p.lat]}}))},cluster:true,clusterRadius:48,clusterMaxZoom:17,clusterProperties:{listing_count:["+",["get","listing_count"]] }})
    current.addLayer({id:cluster,type:'circle',source,filter:['has','point_count'],paint:{'circle-radius':1,'circle-opacity':0}})
    current.addLayer({id:leaves,type:'circle',source,filter:['!',['has','point_count']],paint:{'circle-radius':1,'circle-opacity':0}})
    const updateMarkers=()=>{
     if(!active||!current.isSourceLoaded(source))return
     const shown=new Set<string>()
     for(const feature of current.queryRenderedFeatures({layers:[cluster]})){
      if(feature.geometry.type!=='Point')continue
      const clusterId=Number(feature.properties.cluster_id),key='cluster:'+clusterId,[lng,lat]=feature.geometry.coordinates
      if(shown.has(key))continue
      shown.add(key)
      if(markers.has(key))continue
      const button=document.createElement('button');button.type='button';button.className='wf-directory-cluster';button.textContent=String(feature.properties.listing_count)
      button.setAttribute('aria-label',String(feature.properties.listing_count)+(es?' resultados. Acercar mapa':' results. Zoom in'))
      button.addEventListener('click',()=>{void (current.getSource(source) as GeoJSONSource).getClusterExpansionZoom(clusterId).then(zoom=>{if(active)current.easeTo({center:[lng,lat],zoom,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:250})}).catch(()=>{})})
      markers.set(key,new lib.Marker({element:button,anchor:'center'}).setLngLat([lng,lat]).addTo(current))
     }
     for(const feature of current.queryRenderedFeatures({layers:[leaves]})){
      const key=String(feature.properties.key),group=byKey.get(key),pin=group?.pins[0]
      if(!group||!pin||shown.has(key))continue
      shown.add(key)
      if(markers.has(key))continue
      const button=document.createElement('button');button.type='button';button.className='wf-directory-pin';button.dataset.sponsored=String(group.pins.every(p=>p.row.sponsored));button.dataset.grouped=String(group.pins.length>1)
      button.setAttribute('aria-label',group.pins.length>1?(es?group.pins.length+' resultados en esta ubicación':group.pins.length+' results at this location'):pin.row.name+' · '+(pin.location.name||pin.location.address))
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','21');svg.setAttribute('height','21');svg.setAttribute('aria-hidden','true')
      const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',pin.row.sponsored?iconPath.ad:iconPath.store);path.setAttribute('stroke','currentColor');path.setAttribute('fill','none');path.setAttribute('stroke-width','1.8');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);button.append(svg)
      if(group.pins.length>1){button.textContent=String(group.pins.length)}
      button.addEventListener('click',()=>setSelected(pin.key))
      markers.set(key,new lib.Marker({element:button,anchor:'bottom'}).setLngLat([pin.lng,pin.lat]).addTo(current))
     }
     for(const [key,marker] of markers)if(!shown.has(key)){marker.remove();markers.delete(key)}
    }
    current.on('idle',updateMarkers);current.on('moveend',updateMarkers)
    setStatus('ready');window.clearTimeout(timeout)
   })
  }).catch(()=>{if(active)setStatus('error')})
  return()=>{active=false;window.clearTimeout(timeout);for(const marker of markers.values())marker.remove();map?.remove()}
 },[dataKey,theme,lang])
 return <section className="wf-directory-map" aria-label={es?'Mapa de negocios':'Business map'}>
  <div className="wf-directory-map-panel"><div className="wf-directory-map-stage"><div className="wf-directory-map-box" data-map-status={status} data-pin-count={pins.length} ref={container} aria-label={es?'Mapa interactivo de Puerto Rico':'Interactive map of Puerto Rico'}/>
   {status==='ready'&&<div className="wf-map-legend"><span><i><Store size={13}/></i>{es?'Negocio':'Business'}</span><span><i><Megaphone size={13}/></i>{es?'Patrocinado':'Sponsored'}</span></div>}</div>
   {status!=='ready'&&<p role="status">{status==='loading'?(es?'Cargando mapa…':'Loading map…'):status==='gpu'?(es?'El navegador no admite los gráficos del mapa. Usa las ubicaciones disponibles.':'This browser cannot render map graphics. Use the available locations.'):(es?'El mapa no está disponible. Usa las ubicaciones disponibles.':'Map unavailable. Use the available locations.')}</p>}
   {alternatives.length>1&&<div className="wf-map-alternatives" role="group" aria-label={es?"Resultados en esta ubicación":"Results at this location"}>{alternatives.map(pin=><button type="button" key={pin.key} aria-pressed={activePin?.key===pin.key} onClick={()=>setSelected(pin.key)}>{pin.row.sponsored?<Megaphone size={15}/>:<Store size={15}/>}<span>{pin.row.name}{pin.row.sponsored?(es?" · Patrocinado":" · Sponsored"):""}</span></button>)}</div>}
   {activePin&&<ExploreCard row={activePin.row} lang={lang} location={activePin.location} selected/>}
   {!pins.length&&<p role="status">{es?'Aún no hay ubicaciones con coordenadas publicadas para esta búsqueda.':'No published coordinates for this search yet.'}</p>}
  </div>
  {!!rows.length&&<details className="wf-map-available" open={status==='error'||status==='gpu'||!pins.length?true:undefined}><summary>{es?'Ubicaciones disponibles':'Available locations'}</summary><div className="wf-explore-list">{rows.flatMap(row=>row.locations.length?row.locations.map((location,i)=><ExploreCard key={row.key+':'+i} row={row} location={location} lang={lang} selected/>):[<ExploreCard key={row.key} row={row} lang={lang}/>])}</div></details>}
 </section>
}
