import {MapPin,Megaphone,Store,Clapperboard} from 'lucide-react'
import {trackDirectoryDirections} from './marketplace-audience'
import {watchAd,adEvent} from './ad-events'
import type {MapPoint} from '../shared/navigation-destinations.mjs'
import DirectionsSheet from './DirectionsSheet'
export type ExploreLocation={id?:string;name:string;address:string;mapsUrl:string;point?:MapPoint;municipalities?:string[];distanceMiles?:number}
export type ExploreRow={key:string;name:string;title?:string;town:string;category?:string;image?:string;video?:string;href:string;sponsored?:boolean;adId?:string;slug?:string;locations:ExploreLocation[]}
export function ExploreCard({row,lang,location,selected=false}:{row:ExploreRow;lang:'en'|'es';location?:ExploreLocation;selected?:boolean}){
 const es=lang==='es',loc=location||row.locations[0]
 return <article ref={watchAd(row.adId)} className="wf-explore-card" data-sponsored={row.sponsored||undefined} data-selected={selected||undefined}>
  <div className="wf-explore-photo">{row.image?<img src={row.image} loading="lazy" alt=""/>:row.video?<video src={row.video} muted playsInline preload="metadata" aria-hidden="true"/>:row.sponsored?<Clapperboard size={28} aria-hidden="true"/>:<Store size={28} aria-hidden="true"/>}</div>
  <div className="wf-explore-info">{row.sponsored&&<span className="wf-sponsored-label"><Megaphone size={13}/>{es?'Patrocinado':'Sponsored'}</span>}<strong>{row.name}</strong>{row.title&&row.title!==row.name&&<small className="wf-explore-offer-title">{row.title}</small>}{(loc?.address||row.town)&&<small><MapPin size={15}/>{selected?loc?.address||row.town:row.town||loc?.address}</small>}{loc?.distanceMiles!==undefined&&<small>{new Intl.NumberFormat(es?'es-PR':'en-US',{maximumFractionDigits:1}).format(loc.distanceMiles)} mi {es?'de ti':'away'}</small>}{!selected&&row.category&&<small><Store size={15}/>{row.category}</small>}</div>
  <div className="wf-explore-actions"><a className="wf-explore-primary" href={row.href}>{row.sponsored?(es?'Ver oferta':'View offer'):(es?'Ver negocio':'View business')}</a>{loc&&<DirectionsSheet lang={lang} name={row.name} locations={location?[location]:row.locations} address={loc.address} point={loc.point} mapsUrl={loc.mapsUrl} image={row.image} sponsored={row.sponsored} onNavigate={locationId=>{if(row.slug)trackDirectoryDirections(row.slug,locationId||loc.id);if(row.sponsored)adEvent(row.adId,"clicks")}}/>}</div>
 </article>
}
