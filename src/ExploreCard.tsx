import {businessLink} from './consumer-navigation'
import {catalogItemUrl} from './marketplace-api'
import {Truck,Globe,MapPin,Megaphone,Store,Clapperboard,Clock,Ship,Navigation} from 'lucide-react'
import {trackDirectoryDirections} from './marketplace-audience'
import {watchAd,adEvent} from './ad-events'
import type {MapPoint} from '../shared/navigation-destinations.mjs'
import DirectionsSheet from './DirectionsSheet'
export type PublicLocationHours=Record<string,{enabled:boolean;open?:string;close?:string}>
export type ExploreLocation={id?:string;name:string;address:string;mapsUrl:string;point?:MapPoint;municipalities?:string[];distanceMiles?:number;hours?:PublicLocationHours}
export type ExploreRow=import("../shared/service-mode.mjs").ServiceFields & {bookingItem?:string;key:string;name:string;title?:string;town:string;category?:string;image?:string;markerImage?:string;video?:string;href:string;sponsored?:boolean;adId?:string;slug?:string;locations:ExploreLocation[]}
function todayHours(hours:PublicLocationHours|undefined,es:boolean){
 const day=new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:'America/Puerto_Rico'}).format(new Date())
 const today=hours?.[day]
 if(!today)return es?'Horario de hoy no publicado':'Today’s hours not published'
 if(!today.enabled)return es?'Hoy: cerrado':'Today: closed'
 if(!today.open||!today.close)return es?'Horario de hoy no publicado':'Today’s hours not published'
 const time=(value:string)=>{const [hour,minute]=value.split(':').map(Number);return new Intl.DateTimeFormat(es?'es-PR':'en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'}).format(new Date(Date.UTC(2000,0,1,hour,minute)))}
 return (es?'Hoy: ':'Today: ')+time(today.open)+' – '+time(today.close)
}
export function ExploreCard({row,lang,location,selected=false,onStartNavigation,viaFerry=false}:{row:ExploreRow;lang:'en'|'es';location?:ExploreLocation;selected?:boolean;onStartNavigation?:()=>void;viaFerry?:boolean}){
 const es=lang==='es',loc=location||row.locations[0]
 const online=row.serviceMode==='online',visits=row.serviceMode==='mobile'||row.serviceMode==='hybrid'
 const towns=row.serviceMunicipalities||[]
 const area=row.internationalService?(es?'Internacional':'Worldwide'):towns.length===78?(es?'Todo Puerto Rico':'All Puerto Rico'):towns.join(', ')
 return <article ref={watchAd(row.adId)} className="wf-explore-card" data-route={onStartNavigation?true:undefined} data-sponsored={row.sponsored||undefined} data-selected={selected||undefined}>
  <div className="wf-explore-photo">{row.image?<img src={row.image} loading="lazy" alt=""/>:row.video?<video src={row.video} muted playsInline preload="metadata" aria-hidden="true"/>:row.sponsored?<Clapperboard size={28} aria-hidden="true"/>:<Store size={28} aria-hidden="true"/>}</div>
  <div className="wf-explore-info">{row.sponsored&&<span className="wf-sponsored-label"><Megaphone size={13}/>{es?'Patrocinado':'Sponsored'}</span>}<strong>{row.name}</strong>{row.title&&row.title!==row.name&&<small className="wf-explore-offer-title">{row.title}</small>}{(online||visits)&&<small className="wf-service-label">{online?<Globe size={15}/>:<Truck size={15}/>}{online?(es?'Exclusivamente online':'Online only'):loc?(es?'Local y a domicilio':'Storefront and home visits'):(es?'Servicio a domicilio':'Home visits')}</small>}{area&&!loc&&<small className="wf-service-towns">{area}</small>}{(loc?.address||row.town)&&<small><MapPin size={15}/>{selected?loc?.address||row.town:row.town||loc?.address}</small>}{viaFerry&&<small className="wf-route-tag"><Ship size={15}/>{es?'Vía ferry · Ceiba':'Via ferry · Ceiba'}</small>}{selected&&loc&&<small className="wf-explore-hours"><Clock size={15} aria-hidden="true"/>{todayHours(loc.hours,es)}</small>}{loc?.distanceMiles!==undefined&&<small>{new Intl.NumberFormat(es?'es-PR':'en-US',{maximumFractionDigits:1}).format(loc.distanceMiles)} mi {es?'de ti':'away'}</small>}{!selected&&row.category&&<small><Store size={15}/>{row.category}</small>}</div>
  {!loc&&(online||visits)&&row.slug&&!row.sponsored?<div className="wf-explore-actions">
   <a className="wf-explore-primary" href={businessLink(row.bookingItem?catalogItemUrl(row.slug,row.bookingItem):'/negocios/'+encodeURIComponent(row.slug)+'#servicios')}>{row.bookingItem?(es?'Reservar':'Book'):(es?'Ver servicios':'View services')}</a>
   <a className="wf-explore-primary wf-service-contact" href={'/cuenta?negocio='+encodeURIComponent(row.slug)+'#mensajes'}>{es?'Contactar':'Contact'}</a>
  </div>:<div className="wf-explore-actions"><a className="wf-explore-primary" href={row.href}>{row.sponsored?(es?'Ver oferta':'View offer'):(es?'Ver negocio':'View business')}</a>{onStartNavigation?<button type="button" className="wf-route-start" onClick={onStartNavigation}><Navigation size={15}/>{es?'Iniciar navegación':'Start navigation'}</button>:loc&&<DirectionsSheet lang={lang} name={row.name} locations={location?[location]:row.locations} address={loc.address} point={loc.point} mapsUrl={loc.mapsUrl} image={row.image} sponsored={row.sponsored} onNavigate={locationId=>{if(row.slug)trackDirectoryDirections(row.slug,locationId||loc.id);if(row.sponsored)adEvent(row.adId,"clicks")}}/>}</div>}
 </article>
}
