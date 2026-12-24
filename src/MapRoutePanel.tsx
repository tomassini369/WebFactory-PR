import {useEffect,useState} from 'react'
import {Car,Ship,Store,X,ExternalLink,MapPin,ArrowRight} from 'lucide-react'
import {ferryOfficialUrl,routeNavigation,type FerryTerminal,type Itinerary,type RouteLeg} from '../shared/marketplace-route.mjs'
import type {ExploreRow,ExploreLocation} from './ExploreCard'
import googleMapsIcon from './assets/navigation/google-maps.webp'
import wazeIcon from './assets/navigation/waze.png'
import appleMapsIcon from './assets/navigation/apple-maps.png'
import {trackDirectoryDirections} from './marketplace-audience'
import {adEvent} from './ad-events'
export type RoadPreview={coordinates:[number,number][];distance:number;duration:number}
export function useRoutePreview(itinerary:Itinerary|null){
 const [state,setState]=useState<{key?:string;status:'idle'|'loading'|'ready'|'unavailable';routes:RoadPreview[]}>({status:'idle',routes:[]})
 const key=itinerary?JSON.stringify(itinerary.legs.filter(l=>l.kind==='road').map(({from,to})=>({from,to}))):''
 useEffect(()=>{
  if(!key){setState({status:'idle',routes:[]});return}
  const controller=new AbortController()
  setState({key,status:'loading',routes:[]})
  void fetch('/.netlify/functions/marketplace-route',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"legs":'+key+'}',signal:controller.signal,cache:'no-store'}).then(async response=>{
   if(!response.ok)throw new Error('unavailable')
   const {routes}=await response.json()
   if(!Array.isArray(routes)||routes.length!==JSON.parse(key).length)throw new Error('unavailable')
   if(!controller.signal.aborted)setState({key,status:'ready',routes})
  }).catch(()=>{if(!controller.signal.aborted)setState({key,status:'unavailable',routes:[]})})
  return()=>controller.abort()
 },[key])
 return state.key===key?state:{status:key?'loading':'idle',routes:[]} as typeof state
}
const providers={google:{label:'Google Maps',icon:googleMapsIcon},waze:{label:'Waze',icon:wazeIcon},apple:{label:'Apple Maps',icon:appleMapsIcon}}
function Providers({point,lang,onNavigate}:{point:RouteLeg['to'];lang:'en'|'es';onNavigate?:()=>void}){
 return <div className="wf-route-providers" aria-label={lang==='es'?'Aplicaciones de navegación':'Navigation apps'}>{routeNavigation(point).map(link=><a key={link.provider} href={link.url} target="_blank" rel="noopener noreferrer" onClick={onNavigate}><span className={'wf-provider-icon wf-provider-'+link.provider}><img src={providers[link.provider as keyof typeof providers].icon} alt=""/></span><strong>{providers[link.provider as keyof typeof providers].label}</strong></a>)}</div>
}
export function MapRoutePanel({row,location,itinerary,lang,onClose,stage,onStage}:{row:ExploreRow;location:ExploreLocation;itinerary:Itinerary;lang:'es'|'en';onClose:()=>void;stage:number;onStage:(n:number)=>void}){
 const es=lang==='es',current=itinerary.legs[Math.min(stage,itinerary.legs.length-1)]
 const nameOf=(leg:RouteLeg)=>leg.kind==='ferry'?(es?'Ferry a ':'Ferry to ')+leg.terminal.name:leg.terminal?(es?'Terminal de ':'Terminal of ')+leg.terminal.name:row.name
 const ferry=itinerary.legs.find(leg=>leg.kind==='ferry')
 return <section className="wf-route-sheet" aria-label={es?'Cómo llegar':'Directions'}>
  <div className="wf-sheet-handle" aria-hidden="true"/>
  <div className="wf-sheet-heading"><h2>{es?'Cómo llegar':'Directions'}</h2><button type="button" onClick={onClose} aria-label={es?'Cerrar ruta':'Close directions'}><X size={22}/></button></div>
  <div className="wf-route-destination">{row.image&&<img src={row.image} alt=""/>}<div><strong>{row.name}</strong><small>{location.address||row.town}</small>{ferry&&<small className="wf-route-tag"><Ship size={14}/>{es?'Vía ferry':'Via ferry'} · Ceiba</small>}</div></div>
  <ol className="wf-route-steps">{itinerary.legs.map((leg,index)=>{
   const Icon=leg.kind==='ferry'?Ship:leg.terminal?Car:Store
   return <li key={index} data-current={index===stage}><button type="button" onClick={()=>onStage(index)} aria-current={index===stage?'step':undefined}><span className="wf-route-step-dot"/><Icon size={21}/><span>{index+1}. {nameOf(leg)}</span>{index===stage&&<span className="wf-route-step-active">{es?'Actual':'Current'}</span>}</button></li>
  })}</ol>
  {current.kind==='road'?<><div className="wf-route-stage-label">{current.terminal?(es?'Navegar a la terminal':'Navigate to terminal'):(es?'Navegar al negocio':'Navigate to business')}</div><Providers point={current.to} lang={lang} onNavigate={()=>{if(!current.terminal){if(row.slug)trackDirectoryDirections(row.slug,location.id);if(row.sponsored)adEvent(row.adId,'clicks')}}}/></>:<a className="wf-route-ferry-action" href={ferryOfficialUrl(current.island)} target="_blank" rel="noopener noreferrer"><Ship size={18}/>{es?'Consultar horarios y boletos':'Check schedules and tickets'}<ExternalLink size={15}/></a>}
  {itinerary.maritime&&<div className="wf-route-footer">{ferry&&current.kind!=='ferry'&&<a href={ferryOfficialUrl(ferry.kind==='ferry'?ferry.island:undefined)} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>{es?'Horarios y boletos del ferry':'Ferry schedules and tickets'}</a>}{stage<itinerary.legs.length-1&&<button type="button" className="wf-route-next" onClick={()=>onStage(stage+1)}>{es?'Continuar ruta':'Continue route'}<ArrowRight size={16}/></button>}</div>}
 </section>
}
export function TerminalPanel({terminal,lang,onClose}:{terminal:FerryTerminal;lang:'es'|'en';onClose:()=>void}){
 const es=lang==='es'
 return <section className="wf-route-sheet wf-terminal-panel" aria-label={es?'Terminal marítima':'Ferry terminal'}><div className="wf-sheet-heading"><h2><Ship size={21}/> {es?'Terminal':'Terminal'} · {terminal.name}</h2><button type="button" onClick={onClose} aria-label={es?'Cerrar terminal':'Close terminal'}><X size={22}/></button></div><p><MapPin size={16}/> {terminal.address}</p><Providers point={terminal.point} lang={lang}/><a className="wf-route-ferry-action" href={ferryOfficialUrl(terminal.id==='culebra'||terminal.id==='vieques'?terminal.id:undefined)} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>{es?'Horarios y boletos del ferry':'Ferry schedules and tickets'}</a></section>
}
