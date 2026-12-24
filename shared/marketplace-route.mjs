// Terminal pins: coordinates from Puerto Rico Ferry's official "Ver en el mapa" links.
// https://puertoricoferry.com/routes-schedules/ceiba-culebra/
// https://puertoricoferry.com/routes-schedules/ceiba-vieques/
// Public connection geometry is a schematic ferry link, not a vessel navigation track.
import {validPuertoRicoPoint,navigationDestinations} from './navigation-destinations.mjs'
export const ferryTerminals={
 mainland:{id:'ceiba',name:'Ceiba',address:'Marina Dr., Roosevelt Roads, Ceiba, PR 00735',point:{lat:18.2299683,lng:-65.6183551}},
 culebra:{id:'culebra',name:'Culebra',address:'Calle Pedro Márquez, Culebra, PR 00775',point:{lat:18.3010075,lng:-65.302315}},
 vieques:{id:'vieques',name:'Vieques',address:'Calle Morropo, Vieques, PR 00765',point:{lat:18.1523725,lng:-65.4428525}}
}
export const PR_BOUNDS=[[-67.36,17.86],[-65.15,18.57]]
// Island bounding boxes cover the inhabited islands, not all offshore waters.
// Never infer an island for an invalid/out-of-territory GPS point.
export function islandFor(point){
 if(!validPuertoRicoPoint(point))return null
 const {lat,lng}=point
 if(lat>=18.265&&lat<=18.37&&lng>=-65.38&&lng<=-65.18)return 'culebra'
 if(lat>=18.065&&lat<=18.17&&lng>=-65.62&&lng<=-65.25)return 'vieques'
 if(lat>=17.90&&lat<=18.56&&lng>=-67.31&&lng<=-65.58)return 'mainland'
 return null
}
export function ferryOfficialUrl(island){return island==='culebra'||island==='vieques'?'https://www.puertoricoferry.com/routes-schedules/ceiba-'+island+'/':'https://www.puertoricoferry.com/'}
export function routeItinerary(origin,destination){
 const start=islandFor(origin),end=islandFor(destination)
 if(!start||!end)return null
 const legs=[]
 let at=origin
 const road=(to,terminal)=>{legs.push({kind:'road',from:at,to,terminal});at=to}
 const ferry=(from,to)=>{const a=ferryTerminals[from],b=ferryTerminals[to];legs.push({kind:'ferry',from:a.point,to:b.point,terminal:b,originTerminal:a,island:from==='mainland'?to:from});at=b.point}
 if(start!==end){
  road(ferryTerminals[start].point,ferryTerminals[start])
  if(start!=='mainland')ferry(start,'mainland')
  if(end!=='mainland')ferry('mainland',end)
 }
 road(destination)
 return {legs,maritime:start!==end,start,end}
}
// Only the current terrestrial stage is handed to an external navigation app.
export function routeNavigation(point){
 return navigationDestinations({point}).map(link=>{
  if(link.provider!=='google')return link
  const url=new URL(link.url);url.searchParams.set('travelmode','driving');url.searchParams.set('dir_action','navigate');return {...link,url:url.href}
 })
}
