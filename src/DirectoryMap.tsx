import {useEffect,useId,useMemo,useRef,useState} from 'react'
import {MapPin,ChevronDown,ExternalLink} from 'lucide-react'
import type {Map as MapInstance,Marker as MarkerInstance} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import {useWebFactoryTheme} from './theme'
import {businessName,type DirectoryBusiness} from './marketplace-api'
import {trackDirectoryDirections} from './marketplace-audience'
import './directory-map.css'

type LocationLink={key:string;slug:string;locationId?:string;name:string;address:string;mapsUrl:string;point?:{lat:number;lng:number}}
type Pin=LocationLink & {lat:number;lng:number}
export default function DirectoryMap({entries,lang}:{entries:DirectoryBusiness[];lang:'en'|'es'}){
 const es=lang==='es', {theme}=useWebFactoryTheme()
 const id=useId(), container=useRef<HTMLDivElement>(null)
 const [open,setOpen]=useState(false),[status,setStatus]=useState<'loading'|'ready'|'error'|'gpu'>('loading'),[selected,setSelected]=useState<Pin|null>(null)
 const locations=useMemo<LocationLink[]>(()=>entries.flatMap(b=>b.locations.flatMap((l,i)=>l.mapsUrl?[{key:b.slug+':'+(l.id||i),slug:b.slug,locationId:l.id,name:businessName(b,lang)+(l.name&&l.name!==businessName(b,lang)?' · '+l.name:''),address:l.address,mapsUrl:l.mapsUrl,point:l.point}]:[])),[entries,lang])
 const pins=useMemo<Pin[]>(()=>locations.flatMap(location=>location.point?[{...location,...location.point}]:[]),[locations])
 useEffect(()=>{
   if(!open||!container.current)return
   const target=container.current
   let active=true,map:MapInstance|undefined,markers:MarkerInstance[]=[]
   setStatus('loading');setSelected(null)
   const timeout=window.setTimeout(()=>{if(active)setStatus(s=>s==='loading'?'error':s)},15000)
   void Promise.all([import('maplibre-gl'),import('maplibre-gl/dist/maplibre-gl.css')]).then(([lib])=>{
      if(!active)return
      lib.setWorkerUrl(workerUrl)
      try{map=new lib.Map({container:target,style:'https://tiles.openfreemap.org/styles/'+(theme==='dark'?'fiord':'bright'),center:[-66.45,18.22],zoom:8,cooperativeGestures:true,attributionControl:{compact:true},renderWorldCopies:false})}catch(error){if(active){setStatus(error instanceof Error&&error.name==='GPUInitializationError'?'gpu':'error');if(__WF_PREVIEW_REVIEW__)console.warn('[DirectoryMap] initialization',error instanceof Error?error.name:'UnknownError')}return}
      const current=map
      current.addControl(new lib.NavigationControl({showCompass:false}),'top-right')
      const bounds=new lib.LngLatBounds()
      for(const pin of pins){
        bounds.extend([pin.lng,pin.lat])
        const button=document.createElement('button');button.type='button';button.className='wf-directory-pin';button.setAttribute('aria-label',pin.name);button.textContent='•'
        button.addEventListener('click',()=>setSelected(pin))
        markers.push(new lib.Marker({element:button,anchor:'center'}).setLngLat([pin.lng,pin.lat]).addTo(current))
      }
      if(pins.length===1)current.jumpTo({center:[pins[0].lng,pins[0].lat],zoom:13})
      else if(pins.length>1)current.fitBounds(bounds,{padding:48,maxZoom:14,duration:0})
      current.once('load',()=>{if(active){setStatus('ready');window.clearTimeout(timeout)}})
   }).catch(error=>{if(active){setStatus('error');if(__WF_PREVIEW_REVIEW__)console.warn('[DirectoryMap] module load',error instanceof Error?error.name:'UnknownError')}})
   return()=>{active=false;window.clearTimeout(timeout);for(const marker of markers)marker.remove();map?.remove()}
 },[open,pins,theme])
 return <section className="wf-directory-map" aria-label={es?'Mapa de negocios':'Business map'}>
  <button className="wf-directory-map-toggle" type="button" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}><MapPin size={19}/>{es?'Mapa de negocios':'Business map'}<span>{pins.length}</span><ChevronDown size={18} aria-hidden="true" className={open?'is-open':''}/></button>
  {open&&<div id={id} className="wf-directory-map-panel"><div className="wf-directory-map-box" data-map-status={status} ref={container} aria-label={es?'Mapa interactivo de Puerto Rico':'Interactive map of Puerto Rico'}/>
   {status!=='ready'&&<p role="status">{status==='loading'?(es?'Cargando mapa…':'Loading map…'):status==='gpu'?(es?'El navegador no admite los gráficos del mapa. Usa las ubicaciones disponibles.':'This browser cannot render the map graphics. Use the available locations.'):(es?'El mapa no está disponible. Usa los enlaces de ubicación.':'Map unavailable. Use the location links.')}</p>}
   {selected&&<div className="wf-directory-map-selected"><strong>{selected.name}</strong><small>{selected.address}</small><a href={'#feed-negocios/'+encodeURIComponent(selected.slug)} onClick={()=>setOpen(false)}>{es?'Ver negocio':'View business'}</a><a href={selected.mapsUrl} onClick={()=>trackDirectoryDirections(selected.slug,selected.locationId)} target="_blank" rel="noreferrer">{es?'Cómo llegar':'Directions'} <ExternalLink size={15}/></a></div>}
   {!pins.length&&<p>{es?'Aún no hay ubicaciones con coordenadas publicadas para esta búsqueda.':'No published coordinates for this search yet.'}</p>}
   {!!locations.length&&<details><summary>{es?'Ubicaciones disponibles':'Available locations'}</summary>{locations.map(location=><a key={location.key} href={location.mapsUrl} onClick={()=>trackDirectoryDirections(location.slug,location.locationId)} target="_blank" rel="noreferrer">{location.name}<small>{location.address}</small></a>)}</details>}
   <p className="wf-directory-map-note">{es?'Los marcadores requieren coordenadas publicadas. Las demás ubicaciones se abren en Google Maps.':'Pins require published coordinates. Other locations open in Google Maps.'} <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a></p>
  </div>}
 </section>
}
