import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Maximize2,Minimize2,Megaphone,Store,List,X,LocateFixed} from 'lucide-react'
import type {Map as MapInstance,Marker as MarkerInstance,GeoJSONSource} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import {useWebFactoryTheme} from './theme'
import {validPuertoRicoPoint,groupPublicPins} from '../shared/navigation-destinations.mjs'
import {ExploreCard,type ExploreRow,type ExploreLocation} from './ExploreCard'
import type {NearbyDiscovery} from './use-nearby-discovery'
import {nearbyRadii} from '../shared/marketplace-nearby.mjs'
import './directory-map.css'

type Pin={key:string;row:ExploreRow;location:ExploreLocation;lat:number;lng:number}
const source='wf-directory-points',cluster='wf-directory-clusters',leaves='wf-directory-unclustered'
const iconPath={store:'M3 9l2-5h14l2 5v3a3 3 0 0 1-4 2 3 3 0 0 1-5 0 3 3 0 0 1-5 0 3 3 0 0 1-4-2V9m2 5v7h14v-7m-9 7v-5h4v5',ad:'M3 11v3h4l10 5V5L7 10H3v1m4 3 2 6h3l-2-5m10-5 2-2m-2 7 2 2'}
export default function DirectoryMap({rows,lang,nearby=false,nearbyControl}:{rows:ExploreRow[];lang:'en'|'es';nearby?:boolean;nearbyControl?:NearbyDiscovery}){
 const es=lang==='es',{theme}=useWebFactoryTheme(),container=useRef<HTMLDivElement>(null)
 const inlineHost=useRef<HTMLDivElement>(null),fullHost=useRef<HTMLDivElement>(null),dialog=useRef<HTMLDialogElement>(null),availableDialog=useRef<HTMLDialogElement>(null),card=useRef<HTMLDivElement>(null),expandButton=useRef<HTMLButtonElement>(null)
 // A stable portal host moves between the inline slot and the native modal.
 // MapLibre and its canvas remain mounted; no duplicate map, tiles or camera.
 const [host]=useState(()=>document.createElement('div'))
 const [expanded,setExpanded]=useState(false)
 useLayoutEffect(()=>{inlineHost.current?.appendChild(host);return()=>host.remove()},[host])
 function restoreMap(){
  if(!inlineHost.current||host.parentElement===inlineHost.current)return
  inlineHost.current.appendChild(host);inlineHost.current.style.minHeight='';setExpanded(false)
 }
 function expandMap(){
  if(!dialog.current||!fullHost.current||!inlineHost.current||dialog.current.open)return
  inlineHost.current.style.minHeight=inlineHost.current.getBoundingClientRect().height+'px'
  dialog.current.showModal();fullHost.current.appendChild(host);setExpanded(true)
 }
 function collapseMap(selectedMarker=false){
  const wasExpanded=dialog.current?.open
  if(wasExpanded){restoreMap();dialog.current?.close()}
  if(selectedMarker&&wasExpanded)requestAnimationFrame(()=>{card.current?.focus({preventScroll:true});card.current?.scrollIntoView({block:'nearest',behavior:'instant'})})
  else if(wasExpanded)requestAnimationFrame(()=>expandButton.current?.focus({preventScroll:true}))
 }
 const [status,setStatus]=useState<'loading'|'ready'|'error'|'gpu'>('loading'),[selected,setSelected]=useState<string|null>(null)
 const pins=useMemo<Pin[]>(()=>rows.flatMap(row=>row.locations.flatMap((location,i)=>validPuertoRicoPoint(location.point)?[{key:row.key+':'+(location.id||i),row,location,...location.point}]:[])),[rows])
 const dataKey=JSON.stringify(pins.map(p=>[p.key,p.lng,p.lat,p.row.name,!!p.row.sponsored]))
 const currentPins=useRef(pins);currentPins.current=pins
 const activePin=pins.find(p=>p.key===selected)||pins[0]
 const hasUnmapped=rows.some(row=>!row.locations.length||row.locations.some(location=>!validPuertoRicoPoint(location.point)))
 const availableCards=rows.flatMap(row=>row.locations.length?row.locations.map((location,i)=><ExploreCard key={row.key+':'+i} row={row} location={location} lang={lang} selected/>):[<ExploreCard key={row.key} row={row} lang={lang}/>])
 const alternatives=activePin?groupPublicPins(pins).find(group=>group.pins.some(p=>p.key===activePin.key))?.pins||[]:[]
 useEffect(()=>{
  if(!container.current)return
  const target=container.current
  let active=true,map:MapInstance|undefined
  const markers=new Map<string,MarkerInstance>()
  setStatus('loading');setSelected(key=>currentPins.current.some(pin=>pin.key===key)?key:null)
  const timeout=window.setTimeout(()=>{if(active)setStatus(s=>s==='loading'?'error':s)},15000)
  void Promise.all([import('maplibre-gl'),import('maplibre-gl/dist/maplibre-gl.css')]).then(([lib])=>{
   if(!active)return
   lib.setWorkerUrl(workerUrl)
   try{map=new lib.Map({container:target,style:'https://tiles.openfreemap.org/styles/'+(theme==='dark'?'fiord':'bright'),center:[-66.45,18.22],zoom:8,cooperativeGestures:false,attributionControl:false,locale:es?{'NavigationControl.ZoomIn':'Acercar','NavigationControl.ZoomOut':'Alejar','AttributionControl.ToggleAttribution':'Atribución del mapa'}:undefined,renderWorldCopies:false})}catch(error){if(active)setStatus(error instanceof Error&&error.name==='GPUInitializationError'?'gpu':'error');return}
   const current=map
   current.addControl(new lib.NavigationControl({showCompass:false}),'top-right')
   current.addControl(new lib.AttributionControl({compact:false}),'bottom-right')
   // MapLibre's default trackResize observes the unchanged canvas container as the portal moves.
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
      button.addEventListener('click',()=>{setSelected(pin.key);collapseMap(true)})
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
 return <section className="wf-directory-map" data-map-stage={status} data-has-pins={!!pins.length} aria-label={es?'Mapa de negocios':'Business map'}>
  <div className="wf-directory-map-panel">
   <div ref={inlineHost} className="wf-map-inline-slot" />
   <dialog ref={dialog} className="wf-map-fullscreen" aria-label={es?'Mapa de negocios a pantalla completa':'Full-screen business map'} onClose={()=>{restoreMap();requestAnimationFrame(()=>{if(!dialog.current?.open&&document.activeElement===document.body)expandButton.current?.focus({preventScroll:true})})}}>
    <div className="wf-map-fullscreen-bar"><strong>{es?'Mapa de negocios':'Business map'}</strong><button type="button" autoFocus onClick={()=>collapseMap()} aria-label={es?'Cerrar pantalla completa':'Exit full screen'}><Minimize2 size={20}/>{es?'Reducir':'Minimize'}</button></div>
    <div ref={fullHost} className="wf-map-full-slot"/>
   </dialog>
   {createPortal(<div className="wf-directory-map-stage"><div className="wf-directory-map-box" data-map-status={status} data-pin-count={pins.length} ref={container} aria-label={es?'Mapa interactivo de Puerto Rico':'Interactive map of Puerto Rico'}/>
    {(status==='ready'||status==='loading')&&<div className="wf-map-tools">
     {status==='ready'&&!expanded&&<button ref={expandButton} type="button" className="wf-map-expand" onClick={expandMap} aria-label={es?'Ampliar mapa a pantalla completa':'Expand map to full screen'}><Maximize2 size={18} aria-hidden="true"/><span>{es?'Ampliar':'Expand'}</span></button>}
     {nearbyControl&&<button type="button" className="wf-map-gps" aria-pressed={Boolean(nearbyControl.search)} disabled={nearbyControl.pending} aria-label={nearbyControl.search?(es?'Desactivar GPS':'Turn off GPS'):(es?'Buscar cerca de mi ubicación (GPS)':'Find near my location (GPS)')} onClick={nearbyControl.search?nearbyControl.clear:nearbyControl.request}><LocateFixed size={18} aria-hidden="true"/><span>{nearbyControl.pending?(es?'Localizando…':'Locating…'):nearbyControl.search?(es?'GPS activo':'GPS on'):(es?'Mi ubicación (GPS)':'My location (GPS)')}</span></button>}
     {expanded&&nearbyControl?.search&&<select className="wf-map-radius" aria-label={es?'Radio de búsqueda en millas':'Search radius in miles'} value={nearbyControl.search.radius} onChange={event=>nearbyControl.setRadius(Number(event.target.value))}>{nearbyRadii.map(radius=><option key={radius} value={radius}>{radius} mi</option>)}</select>}
     {expanded&&nearbyControl?.error&&<p className="wf-map-gps-notice" role="status">{nearbyControl.error==='denied'?(es?'GPS no autorizado.':'GPS denied.'):nearbyControl.error==='timeout'?(es?'GPS tardó demasiado. Intenta nuevamente.':'GPS timed out. Try again.'):(es?'GPS no disponible.':'GPS unavailable.')}</p>}
    </div>}
    {status==='ready'&&<><div className="wf-map-legend"><span><i><Store size={13}/></i>{es?'Negocio':'Business'}</span><span><i><Megaphone size={13}/></i>{es?'Patrocinado':'Sponsored'}</span>{!expanded&&pins.length>0&&hasUnmapped&&<button type="button" className="wf-map-available-trigger" onClick={()=>availableDialog.current?.showModal()} aria-label={es?'Ver ubicaciones disponibles':'View available locations'}><List size={16}/>{es?'Ubicaciones':'Locations'}</button>}</div></>}
    {expanded&&status!=='ready'&&<p role="status" className="wf-map-expanded-notice">{status==='loading'?(es?'Cargando mapa…':'Loading map…'):(es?'Mapa no disponible. Reduce el mapa para ver las ubicaciones.':'Map unavailable. Minimize the map to see locations.')}</p>}
   </div>,host)}
   {status!=='ready'&&<p role="status">{status==='loading'?(es?'Cargando mapa…':'Loading map…'):status==='gpu'?(es?'El navegador no admite los gráficos del mapa. Usa las ubicaciones disponibles.':'This browser cannot render map graphics. Use the available locations.'):(es?'El mapa no está disponible. Usa las ubicaciones disponibles.':'Map unavailable. Use the available locations.')}</p>}
   {alternatives.length>1&&<div className="wf-map-alternatives" role="group" aria-label={es?"Resultados en esta ubicación":"Results at this location"}>{alternatives.map(pin=><button type="button" key={pin.key} aria-pressed={activePin?.key===pin.key} onClick={()=>setSelected(pin.key)}>{pin.row.sponsored?<Megaphone size={15}/>:<Store size={15}/>}<span>{pin.row.name}{pin.row.sponsored?(es?" · Patrocinado":" · Sponsored"):""}</span></button>)}</div>}
   {activePin&&<div ref={card} className="wf-map-selected" tabIndex={-1} aria-label={es?'Negocio seleccionado':'Selected listing'}><ExploreCard row={activePin.row} lang={lang} location={activePin.location} selected/></div>}
   {!pins.length&&<p role="status">{nearby?(es?'No hay ubicaciones publicadas dentro del radio seleccionado.':'No published locations within the selected radius.'):(es?'Aún no hay ubicaciones con coordenadas publicadas para esta búsqueda.':'No published coordinates for this search yet.')}</p>}
  </div>
  {!!rows.length&&(status!=='ready'||!pins.length?<details className="wf-map-available" open={status==='error'||status==='gpu'||!pins.length?true:undefined}><summary>{es?'Ubicaciones disponibles':'Available locations'}</summary><div className="wf-explore-list">{availableCards}</div></details>:hasUnmapped&&<dialog className="wf-directions-sheet wf-map-available-sheet" ref={availableDialog} aria-label={es?'Ubicaciones disponibles':'Available locations'}><div className="wf-sheet-heading"><h2>{es?'Ubicaciones disponibles':'Available locations'}</h2><button type="button" onClick={()=>availableDialog.current?.close()} aria-label={es?'Cerrar':'Close'}><X size={20}/></button></div><div className="wf-explore-list">{availableCards}</div></dialog>)}
 </section>
}
