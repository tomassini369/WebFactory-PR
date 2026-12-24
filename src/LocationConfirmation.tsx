import {useEffect,useId,useRef,useState} from 'react'
import {Crosshair,MapPin,X} from 'lucide-react'
import type {Map as MapInstance,Marker as MarkerInstance} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import {validPuertoRicoPoint,type MapPoint} from '../shared/navigation-destinations.mjs'
import {useWebFactoryTheme} from './theme'
import './directions-sheet.css'

export type ConfirmedLocation={point:MapPoint;instructions:string}
type Props={lang:'en'|'es';address:string;value:ConfirmedLocation|null;onConfirm:(value:ConfirmedLocation|null)=>void}
function LocationMap({point,onPoint,lang}:{point:MapPoint|null;onPoint:(p:MapPoint)=>void;lang:'en'|'es'}){
 const es=lang==='es',{theme}=useWebFactoryTheme(),container=useRef<HTMLDivElement>(null),map=useRef<MapInstance|undefined>(undefined),marker=useRef<MarkerInstance|undefined>(undefined),initial=useRef(point),[state,setState]=useState<'loading'|'ready'|'error'>('loading')
 const latest=useRef(onPoint);latest.current=onPoint
 useEffect(()=>{
  if(!container.current)return
  let alive=true,instance:MapInstance|undefined
  setState('loading')
  const timeout=window.setTimeout(()=>{if(alive)setState(s=>s==='loading'?'error':s)},15000)
  void Promise.all([import('maplibre-gl'),import('maplibre-gl/dist/maplibre-gl.css')]).then(([lib])=>{
   if(!alive||!container.current)return
   lib.setWorkerUrl(workerUrl)
   try{
    const start=initial.current
    instance=new lib.Map({container:container.current,style:'https://tiles.openfreemap.org/styles/'+(theme==='dark'?'fiord':'bright'),center:start?[start.lng,start.lat]:[-66.45,18.22],zoom:start?15:8,attributionControl:false,locale:es?{'NavigationControl.ZoomIn':'Acercar','NavigationControl.ZoomOut':'Alejar','AttributionControl.ToggleAttribution':'Atribución del mapa'}:undefined,renderWorldCopies:false})
    map.current=instance
    instance.addControl(new lib.NavigationControl({showCompass:false}),'top-right');instance.addControl(new lib.AttributionControl({compact:false}),'bottom-right')
    marker.current=new lib.Marker({color:'#0065b5'})
    instance.on('click',e=>{const p={lat:e.lngLat.lat,lng:e.lngLat.lng};if(validPuertoRicoPoint(p))latest.current(p)})
    instance.once('load',()=>{if(alive){setState('ready');window.clearTimeout(timeout)}})
   }catch{if(alive)setState('error')}
  }).catch(()=>{if(alive)setState('error')})
  return()=>{alive=false;window.clearTimeout(timeout);marker.current?.remove();marker.current=undefined;map.current=undefined;instance?.remove()}
 },[theme])
 useEffect(()=>{
  if(state!=='ready'||!point||!map.current||!marker.current)return
  marker.current.setLngLat([point.lng,point.lat]).addTo(map.current)
  if(!map.current.getBounds().contains([point.lng,point.lat])||map.current.getZoom()<12)map.current.jumpTo({center:[point.lng,point.lat],zoom:15})
 },[point,state])
 return <><div ref={container} className="wf-location-map" data-status={state} aria-label={es?'Marca tu ubicación en Puerto Rico':'Pin your location in Puerto Rico'}/>{state!=='ready'&&<p role="status">{state==='loading'?(es?'Cargando mapa…':'Loading map…'):(es?'El mapa no está disponible. Puedes usar GPS o introducir coordenadas.':'The map is unavailable. You can use GPS or enter coordinates.')}</p>}</>
}
export default function LocationConfirmation({lang,address,value,onConfirm}:Props){
 const es=lang==='es',id=useId(),dialog=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null),[open,setOpen]=useState(false),[point,setPoint]=useState<MapPoint|null>(null),[instructions,setInstructions]=useState(''),[lat,setLat]=useState(''),[lng,setLng]=useState(''),[notice,setNotice]=useState(''),[gps,setGps]=useState(false)
 const request=useRef(0)
 function select(next:MapPoint){const precise={lat:Number(next.lat.toFixed(6)),lng:Number(next.lng.toFixed(6))};setPoint(precise);setLat(String(precise.lat));setLng(String(precise.lng));setNotice('')}
 function start(){
  setPoint(value?.point||null);setLat(value?String(value.point.lat):'');setLng(value?String(value.point.lng):'');setInstructions(value?.instructions||'');setNotice('');setOpen(true);dialog.current?.showModal();heading.current?.focus({preventScroll:true})
 }
 function close(){request.current++;setGps(false);setOpen(false)}
 function locate(){
  if(!navigator.geolocation){setNotice(es?'GPS no disponible.':'GPS unavailable.');return}
  const key=++request.current;setGps(true);setNotice('')
  navigator.geolocation.getCurrentPosition(result=>{if(request.current!==key)return;setGps(false);const p={lat:result.coords.latitude,lng:result.coords.longitude};if(validPuertoRicoPoint(p))select(p);else setNotice(es?'La ubicación debe estar en Puerto Rico.':'Location must be in Puerto Rico.')},()=>{if(request.current===key){setGps(false);setNotice(es?'No se pudo acceder al GPS. Selecciona el punto manualmente.':'Could not access GPS. Select the point manually.')}},{enableHighAccuracy:true,timeout:12000,maximumAge:0})
 }
 function manual(a:string,b:string){
  setLat(a);setLng(b);const p={lat:Number(a),lng:Number(b)}
  setPoint(a.trim()&&b.trim()&&validPuertoRicoPoint(p)?p:null)
 }
 return <div className="wf-location-confirm"><button type="button" className="wf-directions-trigger" onClick={start}><MapPin size={17}/>{value?(es?'Editar ubicación confirmada':'Edit confirmed location'):(es?'Confirmar ubicación en el mapa (opcional)':'Confirm map location (optional)')}</button>{value&&<button type="button" className="wf-location-clear" onClick={()=>onConfirm(null)}>{es?'Quitar punto':'Remove pin'}</button>}
  <dialog className="wf-directions-sheet wf-location-dialog" ref={dialog} aria-labelledby={id} onClose={close}>
   <div className="wf-sheet-heading"><h2 id={id} ref={heading} tabIndex={-1}>{es?'Confirma tu ubicación':'Confirm your location'}</h2><button type="button" onClick={()=>dialog.current?.close()} aria-label={es?'Cerrar':'Close'}><X/></button></div>
   <p>{es?'Dirección':'Address'}</p><div className="wf-location-address"><MapPin size={18}/>{address|| (es?'Completa la dirección en el checkout.':'Complete your address in checkout.')}</div>
   <p>{es?'Selecciona el punto o usa GPS. Se guardará con tu pedido o reserva.':'Select the pin or use GPS. It will be saved with your order or appointment.'}</p>
   <div className="wf-location-stage">{open&&<LocationMap lang={lang} point={point} onPoint={select}/>}<button type="button" className="wf-location-gps" disabled={gps} onClick={locate}><Crosshair size={18}/>{gps?(es?'Localizando…':'Locating…'):(es?'Mi ubicación (GPS)':'My location (GPS)')}</button></div>
   <details className="wf-location-coordinates"><summary>{es?'Introducir coordenadas manualmente':'Enter coordinates manually'}</summary><div><label>{es?'Latitud':'Latitude'}<input type="text" inputMode="decimal" value={lat} onChange={e=>manual(e.target.value,lng)}/></label><label>{es?'Longitud':'Longitude'}<input type="text" inputMode="decimal" value={lng} onChange={e=>manual(lat,e.target.value)}/></label></div></details>
   {notice&&<p role="status">{notice}</p>}
   <label>{es?'Instrucciones (opcional)':'Instructions (optional)'}<textarea maxLength={500} rows={2} value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder={es?'Ej. Entrada por el estacionamiento lateral.':'E.g. Use the side parking entrance.'}/></label>
   <button className="wf-location-confirm-button" type="button" disabled={!validPuertoRicoPoint(point)} onClick={()=>{if(point&&validPuertoRicoPoint(point)){onConfirm({point,instructions:instructions.trim()});dialog.current?.close()}}}>{es?'Confirmar ubicación':'Confirm location'}</button>
  </dialog>
 </div>
}
