import {validPuertoRicoPoint} from './navigation-destinations.mjs';
// Coordinates are taken from an explicitly published destination, never from a map viewport or a residential profile.
const allowedHosts=new Set(['www.google.com','google.com','maps.google.com']);
const pair=/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;
export function publicBusinessPoint(value){
  try{
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||!allowedHosts.has(url.hostname))return null;
    if(url.hostname!=='maps.google.com'&&!url.pathname.startsWith('/maps'))return null;
    const marker=url.pathname.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)(?:!|$)/);
    const explicit=marker||pair.exec(url.searchParams.get('query')||url.searchParams.get('q')||'');
    if(!explicit)return null;
    const lat=Number(explicit[1]),lng=Number(explicit[2]);
    // Puerto Rico and its outlying islands; this is a bounds check, not address geocoding.
    if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<17.75||lat>18.65||lng< -68||lng> -65.05)return null;
    return {lat,lng};
  }catch{return null}
}
/** The pin its owner placed on the map. Rounded to about 10 cm and only inside Puerto Rico; anything else is no pin. */
export function placedPoint(value){
  const lat=Number(value?.lat),lng=Number(value?.lng);
  if(typeof value?.lat!=='number'||typeof value?.lng!=='number'||!validPuertoRicoPoint({lat,lng}))return null;
  return {lat:Number(lat.toFixed(6)),lng:Number(lng.toFixed(6))};
}
/** A published place may have a pin, a Google Maps link or both. The pin says exactly where it is, so it wins. */
export const placePoint=place=>placedPoint(place?.point)||publicBusinessPoint(place?.mapsUrl);
export const pointMapsUrl=point=>point?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(point.lat+','+point.lng):'';
/** Any Google Maps link, short ones included; other hosts are never shown. */
export function safeMapsUrl(value){
  try{
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||url.port)return '';
    const maps=['maps.google.com','maps.app.goo.gl'].includes(url.hostname)||['www.google.com','google.com'].includes(url.hostname)&&url.pathname.startsWith('/maps')||url.hostname==='goo.gl'&&url.pathname.startsWith('/maps/');
    return maps?url.href:'';
  }catch{return ''}
}
