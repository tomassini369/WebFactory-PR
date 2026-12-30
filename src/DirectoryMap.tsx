import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Truck,Globe,Maximize2,Minimize2,Megaphone,Store,List,X,LocateFixed,Ship} from 'lucide-react'
import type {Map as MapInstance,Marker as MarkerInstance,Popup as PopupInstance,GeoJSONSource} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import {useWebFactoryTheme} from './theme'
import {validPuertoRicoPoint,groupPublicPins} from '../shared/navigation-destinations.mjs'
import {ExploreCard,type ExploreRow,type ExploreLocation} from './ExploreCard'
import type {NearbyDiscovery} from './use-nearby-discovery'
import {ALL_PUERTO_RICO} from '../shared/marketplace-nearby.mjs'
import {NearbyRadiusSlider} from './NearbyRadiusSlider'
import {ferryTerminals,PR_BOUNDS,routeItinerary,type FerryTerminal} from '../shared/marketplace-route.mjs'
import {MapRoutePanel,TerminalPanel} from './MapRoutePanel'
import './directory-map.css'

type Pin={key:string;row:ExploreRow;location:ExploreLocation;lat:number;lng:number}
type MapRuntime={map:MapInstance;refreshPins:()=>void;syncGps:()=>void;syncRoute:()=>void;resize:()=>void;showCard:(pin:Pin|null)=>void}
const source='wf-directory-points',cluster='wf-directory-clusters',leaves='wf-directory-unclustered'
const iconPath={store:'M3 9l2-5h14l2 5v3a3 3 0 0 1-4 2 3 3 0 0 1-5 0 3 3 0 0 1-5 0 3 3 0 0 1-4-2V9m2 5v7h14v-7m-9 7v-5h4v5',ad:'M3 11v3h4l10 5V5L7 10H3v1m4 3 2 6h3l-2-5m10-5 2-2m-2 7 2 2'}
export default function DirectoryMap({rows,lang,nearby=false,nearbyControl,coverage}:{coverage?:ExploreRow;rows:ExploreRow[];lang:'en'|'es';nearby?:boolean;nearbyControl?:NearbyDiscovery}){
 const es=lang==='es',{theme}=useWebFactoryTheme(),container=useRef<HTMLDivElement>(null)
 const inlineHost=useRef<HTMLDivElement>(null),fullHost=useRef<HTMLDivElement>(null),dialog=useRef<HTMLDialogElement>(null),availableDialog=useRef<HTMLDialogElement>(null),card=useRef<HTMLDivElement>(null),expandButton=useRef<HTMLButtonElement>(null)
 // A stable portal host moves between the inline slot and the native modal.
 // MapLibre and its canvas remain mounted; no duplicate map, tiles or camera.
 const [host]=useState(()=>document.createElement('div'))
 // MapLibre keeps this element over the chosen pin; React draws the business card inside it.
 const [cardHost]=useState(()=>document.createElement('div'))
 const [expanded,setExpanded]=useState(false)
 const [routePanel,setRoutePanel]=useState(false),[routeStage,setRouteStage]=useState(0),[terminal,setTerminal]=useState<FerryTerminal|null>(null)
 useLayoutEffect(()=>{inlineHost.current?.appendChild(host);return()=>host.remove()},[host])
 function restoreMap(){
  if(!inlineHost.current||host.parentElement===inlineHost.current)return
  inlineHost.current.appendChild(host);inlineHost.current.style.minHeight='';setExpanded(false);setRoutePanel(false);setTerminal(null)
 }
 function expandMap(){
  if(!dialog.current||!fullHost.current||!inlineHost.current||dialog.current.open)return
  inlineHost.current.style.minHeight=inlineHost.current.getBoundingClientRect().height+'px'
  dialog.current.showModal();fullHost.current.appendChild(host);setExpanded(true)
 }
 function collapseMap(selectedMarker=false,keyboard=false){
  const wasExpanded=dialog.current?.open
  if(wasExpanded){restoreMap();dialog.current?.close()}
  if(selectedMarker&&wasExpanded)requestAnimationFrame(()=>{if(keyboard)card.current?.querySelector<HTMLElement>('.wf-explore-primary')?.focus({preventScroll:true});else card.current?.focus({preventScroll:true});inlineHost.current?.scrollIntoView({block:'nearest',behavior:'instant'})})
  else if(wasExpanded)requestAnimationFrame(()=>expandButton.current?.focus({preventScroll:true}))
 }
 const runtime=useRef<MapRuntime|null>(null)
 const [status,setStatus]=useState<'loading'|'ready'|'error'|'gpu'>('loading'),[selected,setSelected]=useState<string|null>(null)
 const pins=useMemo<Pin[]>(()=>rows.flatMap(row=>row.locations.flatMap((location,i)=>validPuertoRicoPoint(location.point)?[{key:row.key+':'+(location.id||i),row,location,...location.point}]:[])),[rows])
 const dataKey=JSON.stringify(pins.map(p=>[p.key,p.lng,p.lat,p.row.name,!!p.row.sponsored,p.row.markerImage]))
 const currentPins=useRef(pins);currentPins.current=pins
 const gps=nearbyControl?.search||null,gpsKey=gps?JSON.stringify([gps.point.lat,gps.point.lng,gps.radius]):''
 const currentGps=useRef(gps);currentGps.current=gps
 // The map keeps the whole space until somebody touches a place.
 const activePin=pins.find(p=>p.key===selected)
 const routeTarget=selected&&activePin?.key===selected?activePin:null
 const itinerary=useMemo(()=>gps&&routeTarget&&routeTarget.location.point?routeItinerary(gps.point,routeTarget.location.point):null,[gps?.point.lat,gps?.point.lng,routeTarget?.key,routeTarget?.lat,routeTarget?.lng])
 const currentRoute=useRef(itinerary);currentRoute.current=itinerary
 function startNavigation(){if(!itinerary)return;setTerminal(null);setRouteStage(0);setRoutePanel(true);expandMap()}
 const hasUnmapped=rows.some(row=>!row.locations.length||row.locations.some(location=>!validPuertoRicoPoint(location.point)))
 const availableCards=rows.flatMap(row=>row.locations.length?row.locations.map((location,i)=><ExploreCard key={row.key+':'+i} row={row} location={location} lang={lang} selected/>):[<ExploreCard key={row.key} row={row} lang={lang}/>])
 const alternatives=activePin?groupPublicPins(pins).find(group=>group.pins.some(p=>p.key===activePin.key))?.pins||[]:[]
 useEffect(()=>{
  if(!container.current)return
  const target=container.current
  let active=true,map:MapInstance|undefined
  const markers=new Map<string,MarkerInstance>(),seenPins=new Set<string>()
  function pinFace(key:string){
      const face=document.createElement('span');face.className='wf-pin-face';face.setAttribute('aria-hidden','true')
      if(!seenPins.has(key)){face.dataset.arriving='true';seenPins.add(key)}
      return face
  }
  let userMarker:MarkerInstance|undefined,popup:PopupInstance|undefined
  const ferryMarkers=new Map<string,MarkerInstance>()
  setStatus('loading');setSelected(key=>currentPins.current.some(pin=>pin.key===key)?key:null)
  const timeout=window.setTimeout(()=>{if(active)setStatus(s=>s==='loading'?'error':s)},15000)
  void Promise.all([import('maplibre-gl'),import('maplibre-gl/dist/maplibre-gl.css')]).then(([lib])=>{
   if(!active)return
   lib.setWorkerUrl(workerUrl)
   try{map=new lib.Map({container:target,style:'https://tiles.openfreemap.org/styles/'+(theme==='dark'?'fiord':'bright'),center:[-66.45,18.22],zoom:8,cooperativeGestures:false,attributionControl:false,locale:es?{'NavigationControl.ZoomIn':'Acercar','NavigationControl.ZoomOut':'Alejar','AttributionControl.ToggleAttribution':'Atribución del mapa'}:undefined,renderWorldCopies:false})}catch(error){if(active)setStatus(error instanceof Error&&error.name==='GPUInitializationError'?'gpu':'error');return}
   const current=map
   // Bottom corners stack upwards: attribution first keeps it on the edge, with zoom above it.
   current.addControl(new lib.AttributionControl({compact:false}),'bottom-right')
   current.addControl(new lib.NavigationControl({showCompass:false}),'bottom-right')
   let groups=groupPublicPins(currentPins.current),byKey=new Map(groups.map(group=>[group.key,group]))
   const features=()=>({type:'FeatureCollection' as const,features:groups.map(p=>({type:'Feature' as const,properties:{key:p.key,listing_count:p.pins.length},geometry:{type:'Point' as const,coordinates:[p.lng,p.lat]}}))})
   const padding=()=>Math.min(48,Math.floor(Math.min(target.clientWidth,target.clientHeight)/4))
   function fitListings(){
    const bounds=new lib.LngLatBounds()
    groups.forEach(pin=>bounds.extend([pin.lng,pin.lat]))
    if(groups.length===1)current.jumpTo({center:[groups[0].lng,groups[0].lat],zoom:13})
    else if(groups.length>1){
     // Tall photo pins hang above their point, under List/Map and beside the control column.
     const pad=padding(),top=Math.min(124,Math.floor(target.clientHeight*.42)),right=Math.min(88,Math.floor(target.clientWidth/4))
     current.fitBounds(bounds,{padding:{top,bottom:pad,left:pad,right},maxZoom:14,duration:0})
    }
    else current.jumpTo({center:[-66.45,18.22],zoom:8})
   }
   function fitGps(){
    const search=currentGps.current
    if(!search)return
    const {lat,lng}=search.point
    if(currentRoute.current){fitRoute();return}
    if(search.radius===ALL_PUERTO_RICO){current.fitBounds(PR_BOUNDS,{padding:padding(),maxZoom:12,duration:0});return}
    // Fit the visitor's chosen radius, independently of published businesses.
    // Filtering and itinerary planning stay on the device; driving routes are computed by the chosen navigation app.
    const dy=search.radius/69,dx=dy/Math.max(.01,Math.cos(lat*Math.PI/180))
    const low=Math.max(-85.051129,Math.min(85.051129,lat-dy)),high=Math.max(-85.051129,Math.min(85.051129,lat+dy))
    current.fitBounds([[lng-dx,low],[lng+dx,high]],{padding:padding(),maxZoom:15,duration:0})
   }
   function syncGps(){
    const search=currentGps.current
    if(!search){userMarker?.remove();userMarker=undefined;for(const marker of ferryMarkers.values())marker.remove();ferryMarkers.clear();fitListings();return}
    if(!userMarker){
     const dot=document.createElement('span');dot.className='wf-map-user-dot';dot.setAttribute('role','img');dot.setAttribute('aria-label',es?'Mi ubicación GPS':'My GPS location')
     userMarker=new lib.Marker({element:dot,anchor:'center'}).setLngLat([search.point.lng,search.point.lat]).addTo(current)
    }else userMarker.setLngLat([search.point.lng,search.point.lat])
    if(!ferryMarkers.size)for(const port of Object.values(ferryTerminals)){
     const button=document.createElement('button');button.type='button';button.className='wf-ferry-pin';button.title=(es?'Terminal de ':'Terminal of ')+port.name;button.setAttribute('aria-label',button.title)
     const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','21');svg.setAttribute('height','21');svg.setAttribute('aria-hidden','true')
     const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d','M7 12V6h10v6M10 6V3h4v3M3 15l9-4 9 4-3 5H6l-3-5ZM3 22c2 0 2-1 4-1s2 1 5 1 3-1 5-1 2 1 4 1');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.8');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');path.setAttribute('fill','none');svg.append(path)
     const face=pinFace('ferry:'+port.id);face.append(svg);button.append(face)
     button.addEventListener('click',()=>{setSelected(null);setTerminal(port);setRoutePanel(false);expandMap()})
     ferryMarkers.set(port.id,new lib.Marker({element:button,anchor:'bottom'}).setLngLat([port.point.lng,port.point.lat]).addTo(current))
    }
    fitGps()
   }
   function fitRoute(){
    const route=currentRoute.current;if(!route)return
    const bounds=new lib.LngLatBounds()
    for(const leg of route.legs){bounds.extend([leg.from.lng,leg.from.lat]);bounds.extend([leg.to.lng,leg.to.lat])}
    // Reserve the zoom control column and room for tall photo pins above their anchor.
    const pad=padding(),top=Math.min(116,Math.max(0,target.clientHeight-pad-38)),right=Math.min(88,Math.floor(target.clientWidth/3))
    current.fitBounds(bounds,{padding:{top,bottom:pad,left:pad,right},maxZoom:15,duration:0})
   }
   function syncRoute(){
    const itinerary=currentRoute.current
    const routeSource=current.getSource('wf-directory-route') as GeoJSONSource|undefined
    if(!routeSource)return
    // Only ferry links are drawn, as schematic connections. No fabricated road polylines.
    const features=itinerary?.legs.flatMap(leg=>leg.kind==='ferry'?[{type:'Feature' as const,properties:{kind:'ferry'},geometry:{type:'LineString' as const,coordinates:[[leg.from.lng,leg.from.lat],[leg.to.lng,leg.to.lat]]}}]:[])||[]
    routeSource.setData({type:'FeatureCollection',features})
    if(itinerary)fitRoute()
    else if(currentGps.current)fitGps()
   }
   // One canvas and one source, even when filtering changes which pins are visible.
   function refreshPins(){
    groups=groupPublicPins(currentPins.current);byKey=new Map(groups.map(group=>[group.key,group]))
    if(current.getSource(source)){
     for(const marker of markers.values())marker.remove()
     markers.clear()
     ;(current.getSource(source) as GeoJSONSource).setData(features())
    }
    if(!currentGps.current)fitListings()
   }
   function showCard(pin:Pin|null){
    if(!pin){popup?.remove();popup=undefined;return}
    popup??=new lib.Popup({anchor:'bottom',offset:[0,-64],closeButton:false,closeOnClick:false,focusAfterOpen:false,maxWidth:'none',className:'wf-map-popup'}).setDOMContent(cardHost)
    popup.setLngLat([pin.lng,pin.lat])
    if(!popup.isOpen())popup.addTo(current)
    // Center pin and card together in the space left by List/Map above and the controls at the right.
    const box=target.getBoundingClientRect(),row=target.closest('.wf-explore-results')?.querySelector('.mk-results-row')?.getBoundingClientRect()
    const beside=!row||row.right-box.left+8<(box.width-cardHost.offsetWidth)/2
    const top=beside?10:Math.max(10,Math.min(row.bottom-box.top+8,box.height*.4))
    const need=cardHost.offsetHeight+64,y=Math.min(box.height-22,top+need+Math.max(0,(box.height-60-top-need)/2))
    current.easeTo({center:[pin.lng,pin.lat],offset:[box.width<420?-28:0,y-box.height/2],duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:350})
   }
   runtime.current={map:current,refreshPins,syncGps,syncRoute,showCard,resize:()=>{current.resize();if(currentGps.current)fitGps()}}
   syncGps()
   current.once('load',()=>{
    if(!active)return
    groups=groupPublicPins(currentPins.current);byKey=new Map(groups.map(group=>[group.key,group]))
    current.addSource('wf-directory-route',{type:'geojson',data:{type:'FeatureCollection',features:[]}})
    current.addLayer({id:'wf-directory-route-ferry',source:'wf-directory-route',type:'line',filter:['==',['get','kind'],'ferry'],layout:{'line-cap':'round'},paint:{'line-color':'#12bdca','line-width':4,'line-dasharray':[2,2]}})
    current.addSource(source,{type:'geojson',data:features(),cluster:true,clusterRadius:48,clusterMaxZoom:17,clusterProperties:{listing_count:["+",["get","listing_count"] ]}})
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
      const button=document.createElement('button');button.type='button';button.className='wf-directory-pin';button.dataset.pin=pin.key;button.dataset.sponsored=String(group.pins.every(p=>p.row.sponsored));button.dataset.grouped=String(group.pins.length>1)
      button.setAttribute('aria-label',group.pins.length>1?(es?group.pins.length+' resultados en esta ubicación':group.pins.length+' results at this location'):pin.row.name+' · '+(pin.location.name||pin.location.address))
      const face=pinFace(key)
      if(group.pins.length>1)face.textContent=String(group.pins.length)
      else{
       const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','21');svg.setAttribute('height','21');svg.setAttribute('aria-hidden','true')
       const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',pin.row.sponsored?iconPath.ad:iconPath.store);path.setAttribute('stroke','currentColor');path.setAttribute('fill','none');path.setAttribute('stroke-width','1.8');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);face.append(svg)
       if(pin.row.markerImage){
        const image=document.createElement('img');image.alt='';image.decoding='async';image.draggable=false
        image.addEventListener('error',()=>image.remove(),{once:true});image.src=pin.row.markerImage;face.append(image)
       }
      }
      button.append(face)
      button.addEventListener('click',event=>{setSelected(pin.key);setTerminal(null);setRouteStage(0);setRoutePanel(false);if(!currentGps.current)collapseMap(true,event.detail===0)})
      markers.set(key,new lib.Marker({element:button,anchor:'bottom'}).setLngLat([pin.lng,pin.lat]).addTo(current))
     }
     for(const [key,marker] of markers)if(!shown.has(key)){marker.remove();markers.delete(key)}
    }
    current.on('click',event=>{if(!dialog.current?.open&&!(event.originalEvent.target as Element).closest('button'))setSelected(null)})
    current.on('idle',updateMarkers);current.on('moveend',updateMarkers)
    syncGps();syncRoute();setStatus('ready');window.clearTimeout(timeout)
   })
  }).catch(()=>{if(active)setStatus('error')})
  return()=>{active=false;runtime.current=null;window.clearTimeout(timeout);popup?.remove();userMarker?.remove();for(const marker of ferryMarkers.values())marker.remove();for(const marker of markers.values())marker.remove();map?.remove()}
 },[theme,lang])
 useEffect(()=>{setSelected(key=>currentPins.current.some(pin=>pin.key===key)?key:null);runtime.current?.refreshPins()},[dataKey])
 useEffect(()=>{setSelected(null);setRoutePanel(false);setTerminal(null);runtime.current?.syncGps()},[gpsKey])
 useEffect(()=>{runtime.current?.syncRoute()},[itinerary])
 useLayoutEffect(()=>{const frame=requestAnimationFrame(()=>runtime.current?.resize());return()=>cancelAnimationFrame(frame)},[expanded,routePanel,terminal,selected])
 // After the resize above, so the chosen place and its card are what stays on screen.
 useLayoutEffect(()=>{
  const pin=expanded||status!=='ready'?null:routeTarget
  if(!pin){runtime.current?.showCard(null);return}
  const frame=requestAnimationFrame(()=>runtime.current?.showCard(pin))
  return()=>cancelAnimationFrame(frame)
 },[routeTarget?.key,routeTarget?.lat,routeTarget?.lng,expanded,status,gpsKey])
 function closeCard(){const pin=activePin;setSelected(null);if(pin)[...container.current?.querySelectorAll<HTMLElement>('.wf-directory-pin')||[]].find(button=>button.dataset.pin===pin.key)?.focus({preventScroll:true})}
 const towns=coverage?.serviceMunicipalities||[]
 const areaKey=JSON.stringify([coverage?.key,coverage?.serviceMode,towns])
 const online=coverage?.serviceMode==='online'
 const [failedArea,setFailedArea]=useState('')
 useEffect(()=>{
  const map=runtime.current?.map
  if(!coverage||status!=='ready'||!map)return
  let cancelled=false,remove:(()=>void)|undefined
  import('./coverage-layer').then(({drawCoverage})=>{
   if(cancelled||runtime.current?.map!==map||!map.getStyle())return
   remove=drawCoverage(map,towns,online)
   setFailedArea('')
  }).catch(()=>{if(!cancelled)setFailedArea(areaKey)})
  return ()=>{cancelled=true;if(runtime.current?.map===map)remove?.()}
 },[areaKey,status,expanded,theme,lang])
 const coverageCard=coverage&&<ExploreCard row={{...coverage,locations:[],town:''}} lang={lang} selected/>
 return <section className="wf-directory-map" data-map-stage={status} data-routing={Boolean(itinerary)} data-has-pins={!!pins.length} aria-label={es?'Mapa de negocios':'Business map'}>
  <div className="wf-directory-map-panel">
   <div ref={inlineHost} className="wf-map-inline-slot" />
   <dialog ref={dialog} className="wf-map-fullscreen" data-route-open={routePanel||!!terminal} aria-label={es?'Mapa de negocios a pantalla completa':'Full-screen business map'} onCancel={event=>{if(routePanel||terminal){event.preventDefault();setRoutePanel(false);setTerminal(null)}}} onClose={()=>{restoreMap();requestAnimationFrame(()=>{if(!dialog.current?.open&&document.activeElement===document.body)expandButton.current?.focus({preventScroll:true})})}}>
    <div className="wf-map-fullscreen-bar"><strong>{es?'Mapa de negocios':'Business map'}</strong><button type="button" autoFocus onClick={()=>collapseMap()} aria-label={es?'Cerrar pantalla completa':'Exit full screen'}><Minimize2 size={20}/>{es?'Reducir':'Minimize'}</button></div>
    <div ref={fullHost} className="wf-map-full-slot"/>
   </dialog>
   {createPortal(<div className="wf-directory-map-stage" data-route-open={expanded&&(routePanel||!!terminal)}><div className="wf-directory-map-box" data-map-status={status} data-pin-count={pins.length} ref={container} aria-label={es?'Mapa interactivo de Puerto Rico':'Interactive map of Puerto Rico'}/>
    {(status==='ready'||status==='loading'||nearbyControl)&&<div className="wf-map-tools" data-gps={Boolean(gps)}>
     {status==='ready'&&!expanded&&<button ref={expandButton} type="button" className="wf-map-expand" onClick={expandMap} aria-label={es?'Ampliar mapa a pantalla completa':'Expand map to full screen'}><Maximize2 size={18} aria-hidden="true"/><span>{es?'Ampliar':'Expand'}</span></button>}
     {!coverage&&nearbyControl&&<button type="button" className="wf-map-gps" aria-pressed={Boolean(nearbyControl.search)} disabled={nearbyControl.pending} aria-label={nearbyControl.search?(es?'Desactivar GPS':'Turn off GPS'):(es?'Buscar cerca de mi ubicación (GPS)':'Find near my location (GPS)')} onClick={nearbyControl.search?nearbyControl.clear:nearbyControl.request}><LocateFixed size={18} aria-hidden="true"/><span>{nearbyControl.pending?(es?'Localizando…':'Locating…'):nearbyControl.search?(es?'GPS activo':'GPS on'):(es?'Mi ubicación (GPS)':'My location (GPS)')}</span></button>}
     {expanded&&nearbyControl?.search&&<NearbyRadiusSlider radius={nearbyControl.search.radius} onChange={nearbyControl.setRadius} lang={lang}/>}
     {expanded&&nearbyControl?.error&&<p className="wf-map-gps-notice" role="status">{nearbyControl.error==='denied'?(es?'GPS no autorizado.':'GPS denied.'):nearbyControl.error==='timeout'?(es?'GPS tardó demasiado. Intenta nuevamente.':'GPS timed out. Try again.'):(es?'GPS no disponible.':'GPS unavailable.')}</p>}
    </div>}
    {status==='ready'&&itinerary?.maritime&&<div className="wf-route-status"><span aria-hidden="true"/>{es?'Conexión marítima ilustrativa':'Illustrative ferry connection'}</div>}
    {coverage&&status==='ready'&&<div className="wf-coverage-badge" role="status">{online?<Globe size={16}/>:<Truck size={17}/>}
     {failedArea===areaKey?(es?'Mapa de cobertura no disponible':'Coverage unavailable'):coverage.internationalService?(es?'Internacional':'Worldwide'):towns.length===78?(es?'Todo Puerto Rico':'All Puerto Rico'):towns.length===1?towns[0]:towns.length+(es?' municipios':' municipalities')}
    </div>}
    {expanded&&coverageCard&&<div className="wf-map-full-card wf-coverage-card">{coverageCard}</div>}
    {!coverage&&status==='ready'&&!(expanded&&(routePanel||terminal))&&<><div className="wf-map-legend"><span><i><Store size={13}/></i>{es?'Negocio':'Business'}</span><span><i><Megaphone size={13}/></i>{es?'Patrocinado':'Sponsored'}</span>{expanded&&gps&&<span className="wf-map-gps-key"><i aria-hidden="true"/>{es?'Mi ubicación':'My location'}</span>}{expanded&&gps&&<span className="wf-map-ferry-key"><i><Ship size={13}/></i>{es?'Ferry':'Ferry'}</span>}{!expanded&&pins.length>0&&hasUnmapped&&<button type="button" className="wf-map-available-trigger" onClick={()=>availableDialog.current?.showModal()} aria-label={es?'Ver ubicaciones disponibles':'View available locations'}><List size={16}/>{es?'Ubicaciones':'Locations'}</button>}</div></>}
    {expanded&&gps&&!pins.length&&status==='ready'&&!terminal&&<p className="wf-map-empty-notice" role="status">{es?'No hay negocios con ubicación publicada en este radio.':'No businesses with published locations in this radius.'}</p>}
    {expanded&&terminal&&<TerminalPanel terminal={terminal} lang={lang} onClose={()=>setTerminal(null)}/>}
    {expanded&&!terminal&&routePanel&&routeTarget&&itinerary&&<MapRoutePanel row={routeTarget.row} location={routeTarget.location} itinerary={itinerary} lang={lang} stage={routeStage} onStage={setRouteStage} onClose={()=>setRoutePanel(false)}/>}
    {expanded&&!terminal&&!routePanel&&routeTarget&&gps&&<div className="wf-map-full-card"><ExploreCard row={routeTarget.row} location={routeTarget.location} lang={lang} selected viaFerry={itinerary?.maritime} onStartNavigation={itinerary?startNavigation:undefined}/></div>}
    {expanded&&status!=='ready'&&<p role="status" className="wf-map-expanded-notice">{status==='loading'?(es?'Cargando mapa…':'Loading map…'):(es?'Mapa no disponible. Reduce el mapa para ver las ubicaciones.':'Map unavailable. Minimize the map to see locations.')}</p>}
   </div>,host)}
   {status!=='ready'&&<p role="status">{status==='loading'?(es?'Cargando mapa…':'Loading map…'):status==='gpu'?(es?'El navegador no admite los gráficos del mapa. Usa las ubicaciones disponibles.':'This browser cannot render map graphics. Use the available locations.'):(es?'El mapa no está disponible. Usa las ubicaciones disponibles.':'Map unavailable. Use the available locations.')}</p>}
   {activePin&&!expanded&&createPortal(<div ref={card} className="wf-map-selected wf-map-floating" role="group" tabIndex={-1} aria-label={es?'Negocio seleccionado':'Selected listing'} onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();closeCard()}}}>
    <button type="button" className="wf-map-card-close" onClick={closeCard} aria-label={es?'Cerrar ficha':'Close card'}><X size={18} aria-hidden="true"/></button>
    <ExploreCard row={activePin.row} lang={lang} location={activePin.location} selected viaFerry={itinerary?.maritime} onStartNavigation={itinerary?startNavigation:undefined}/>
    {alternatives.length>1&&<div className="wf-map-alternatives" role="group" aria-label={es?"Resultados en esta ubicación":"Results at this location"}>{alternatives.map(pin=><button type="button" key={pin.key} aria-pressed={activePin.key===pin.key} onClick={()=>setSelected(pin.key)}>{pin.row.sponsored?<Megaphone size={15}/>:<Store size={15}/>}<span>{pin.row.name}{pin.row.sponsored?(es?" · Patrocinado":" · Sponsored"):""}</span></button>)}</div>}
   </div>,cardHost)}
   {coverageCard&&!expanded&&<div className="wf-map-selected wf-coverage-card">{coverageCard}</div>}
   {!coverage&&!pins.length&&<p role="status">{nearby?(es?'No hay ubicaciones publicadas dentro del radio seleccionado.':'No published locations within the selected radius.'):(es?'Aún no hay ubicaciones con coordenadas publicadas para esta búsqueda.':'No published coordinates for this search yet.')}</p>}
  </div>
  {!!rows.length&&(status!=='ready'||!pins.length?<details className="wf-map-available" open={status==='error'||status==='gpu'||!pins.length?true:undefined}><summary>{es?'Ubicaciones disponibles':'Available locations'}</summary><div className="wf-explore-list">{availableCards}</div></details>:hasUnmapped&&<dialog className="wf-directions-sheet wf-map-available-sheet" ref={availableDialog} aria-label={es?'Ubicaciones disponibles':'Available locations'}><div className="wf-sheet-heading"><h2>{es?'Ubicaciones disponibles':'Available locations'}</h2><button type="button" onClick={()=>availableDialog.current?.close()} aria-label={es?'Cerrar':'Close'}><X size={20}/></button></div><div className="wf-explore-list">{availableCards}</div></dialog>)}
 </section>
}
