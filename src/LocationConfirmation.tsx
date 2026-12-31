import {useEffect,useLayoutEffect,useId,useRef,useState,type KeyboardEvent} from 'react'
import {createPortal} from 'react-dom'
import {Crosshair,MapPin,X} from 'lucide-react'
import type {Map as MapInstance,Marker as MarkerInstance} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import {validPuertoRicoPoint,type MapPoint} from '../shared/navigation-destinations.mjs'
import {placePoint} from '../shared/public-business-point.mjs'
import {useWebFactoryTheme} from './theme'
import './directions-sheet.css'

export type ConfirmedLocation={point:MapPoint;instructions:string}
type Props={lang:'en'|'es';address:string;value:ConfirmedLocation|null;onConfirm:(value:ConfirmedLocation|null)=>void;place?:{start:MapPoint|null}}
function LocationMap({point,onPoint,lang}:{point:MapPoint|null;onPoint:(p:MapPoint)=>void;lang:'en'|'es'}){
 const es=lang==='es',{theme}=useWebFactoryTheme(),container=useRef<HTMLDivElement>(null),map=useRef<MapInstance|undefined>(undefined),marker=useRef<MarkerInstance|undefined>(undefined),initial=useRef(point),[state,setState]=useState<'loading'|'ready'|'error'>('loading')
 const latest=useRef(onPoint);latest.current=onPoint
 const shown=useRef(point);shown.current=point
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
    const pin=marker.current=new lib.Marker({color:'#0065b5',draggable:true})
    pin.on('dragend',()=>{const {lat,lng}=pin.getLngLat(),p={lat,lng};if(validPuertoRicoPoint(p))latest.current(p);else if(shown.current)pin.setLngLat([shown.current.lng,shown.current.lat])})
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
/** With `place` it sets where a business or an ad is, for everyone to see; without it, where one order goes. */
export default function LocationConfirmation({lang,address,value,onConfirm,place}:Props){
 const es=lang==='es',id=useId(),dialog=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null),[open,setOpen]=useState(false),[point,setPoint]=useState<MapPoint|null>(null),[instructions,setInstructions]=useState(''),[lat,setLat]=useState(''),[lng,setLng]=useState(''),[notice,setNotice]=useState(''),[gps,setGps]=useState(false)
 const request=useRef(0)
 // Outside the form it belongs to, but still inside the page, so it keeps the colors of that page.
 const trigger=useRef<HTMLDivElement>(null),[host,setHost]=useState<Element|null>(null),placing=Boolean(place)
 useLayoutEffect(()=>{if(placing)setHost(trigger.current?.closest('.mk-root')||document.body)},[placing])
 function select(next:MapPoint){const precise={lat:Number(next.lat.toFixed(6)),lng:Number(next.lng.toFixed(6))};setPoint(precise);setLat(String(precise.lat));setLng(String(precise.lng));setNotice('')}
 function start(){
  const from=value?.point||place?.start||null
  setPoint(from);setLat(from?String(from.lat):'');setLng(from?String(from.lng):'');setInstructions(value?.instructions||'');setNotice('');setOpen(true);dialog.current?.showModal();heading.current?.focus({preventScroll:true})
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
 // Inside another form, Enter on a coordinate must not send that form.
 const enter=(event:KeyboardEvent)=>{if(event.key==='Enter')event.preventDefault()}
 // React also reports these events to a dialog this one was opened from; closing the map must leave that one open.
 const sheet=<dialog className={'wf-directions-sheet wf-location-dialog'+(place?' wf-location-full':'')} ref={dialog} aria-labelledby={id} onCancel={event=>event.stopPropagation()} onClose={event=>{event.stopPropagation();close()}}>
   <div className="wf-sheet-heading"><h2 id={id} ref={heading} tabIndex={-1}>{place?(es?'Marca la ubicación':'Mark the location'):(es?'Confirma tu ubicación':'Confirm your location')}</h2><button type="button" onClick={()=>dialog.current?.close()} aria-label={es?'Cerrar':'Close'}><X/></button></div>
   {(!place||address)&&<><p>{es?'Dirección':'Address'}</p><div className="wf-location-address"><MapPin size={18}/>{address|| (es?'Completa la dirección en el checkout.':'Complete your address in checkout.')}</div></>}
   <p>{place?(es?'Acerca el mapa y toca el lugar exacto. Puedes arrastrar el pin para ajustarlo. Todos podrán ver este punto.':'Zoom in and tap the exact spot. You can drag the pin to adjust it. Everyone will be able to see this point.'):es?'Selecciona el punto o usa GPS. Se guardará con tu pedido o reserva.':'Select the pin or use GPS. It will be saved with your order or appointment.'}</p>
   <div className="wf-location-stage">{open&&<LocationMap lang={lang} point={point} onPoint={select}/>}<button type="button" className="wf-location-gps" disabled={gps} onClick={locate}><Crosshair size={18}/>{gps?(es?'Localizando…':'Locating…'):(es?'Mi ubicación (GPS)':'My location (GPS)')}</button></div>
   <details className="wf-location-coordinates"><summary>{es?'Introducir coordenadas manualmente':'Enter coordinates manually'}</summary><div><label>{es?'Latitud':'Latitude'}<input type="text" inputMode="decimal" value={lat} onKeyDown={enter} onChange={e=>manual(e.target.value,lng)}/></label><label>{es?'Longitud':'Longitude'}<input type="text" inputMode="decimal" value={lng} onKeyDown={enter} onChange={e=>manual(lat,e.target.value)}/></label></div></details>
   {notice&&<p role="status">{notice}</p>}
   {!place&&<label>{es?'Instrucciones (opcional)':'Instructions (optional)'}<textarea maxLength={500} rows={2} value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder={es?'Ej. Entrada por el estacionamiento lateral.':'E.g. Use the side parking entrance.'}/></label>}
   <button className="wf-location-confirm-button" type="button" disabled={!validPuertoRicoPoint(point)} onClick={()=>{if(point&&validPuertoRicoPoint(point)){onConfirm({point,instructions:instructions.trim()});dialog.current?.close()}}}>{place?(es?'Usar este punto':'Use this point'):(es?'Confirmar ubicación':'Confirm location')}</button>
  </dialog>
 return <div className="wf-location-confirm" ref={trigger}><button type="button" className="wf-directions-trigger" onClick={start}><MapPin size={17}/>{place?(value?(es?'Mover el pin':'Move the pin'):(es?'Marcar en el mapa':'Mark on the map')):value?(es?'Editar ubicación confirmada':'Edit confirmed location'):(es?'Confirmar ubicación en el mapa (opcional)':'Confirm map location (optional)')}</button>{value&&<button type="button" className="wf-location-clear" onClick={()=>onConfirm(null)}>{es?(place?'Quitar pin':'Quitar punto'):'Remove pin'}</button>}
  {place?host&&createPortal(sheet,host):sheet}
 </div>
}
/** The pin of a place, beside its Google Maps link. Either one is enough; with both, the map uses the pin. */
export function PlacePin({lang,address='',mapsUrl='',point,onChange}:{lang:'en'|'es';address?:string;mapsUrl?:string;point?:MapPoint|null;onChange:(point:MapPoint|null)=>void}){
 const es=lang==='es',linked=placePoint({mapsUrl})
 return <div className="wf-place-pin wide" data-placed={Boolean(point)}>
  <span>{es?'Pin en el mapa':'Map pin'}</span>
  <LocationConfirmation lang={lang} address={address} value={point?{point,instructions:''}:null} onConfirm={next=>onChange(next?.point||null)} place={{start:linked}}/>
  <small role="status">{point?(es?'Pin colocado: ':'Pin placed: ')+point.lat+', '+point.lng+(mapsUrl?(es?'. El mapa usa el pin, no el enlace.':'. The map uses the pin, not the link.'):'')
   :linked?(es?'El enlace ya marca un punto. Añade un pin si quieres ajustarlo.':'The link already marks a point. Add a pin if you want to adjust it.')
   :(es?'Puedes usar el enlace, el pin o ambos. Sin un pin, un enlace corto no aparece en el mapa.':'You can use the link, the pin or both. Without a pin, a short link does not appear on the map.')}</small>
 </div>
}
