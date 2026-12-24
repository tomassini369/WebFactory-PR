// Local-only proximity filtering. Never put the visitor's point into API requests or URL state.
import {validPuertoRicoPoint} from './navigation-destinations.mjs'
export const nearbyRadii=[1,5,10,25]
export function validVisitorPoint(point){
 return !!point&&Number.isFinite(point.lat)&&Number.isFinite(point.lng)&&Math.abs(point.lat)<=90&&Math.abs(point.lng)<=180
}
export function distanceMiles(a,b){
 if(!validVisitorPoint(a)||!validVisitorPoint(b))return Infinity
 const rad=Math.PI/180,dLat=(b.lat-a.lat)*rad,dLng=(b.lng-a.lng)*rad
 const h=Math.sin(dLat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLng/2)**2
 return 3958.7613*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))))
}
export function nearbyDistance(locations,nearby){
 if(!nearby)return Infinity
 return Math.min(Infinity,...(locations||[]).filter(l=>validPuertoRicoPoint(l.point)).map(l=>distanceMiles(nearby.point,l.point)))
}
export function nearbyLocations(locations,nearby){
 if(!nearby)return locations
 return (locations||[]).filter(l=>validPuertoRicoPoint(l.point)).map(l=>({...l,distanceMiles:distanceMiles(nearby.point,l.point)})).filter(l=>l.distanceMiles<=nearby.radius).sort((a,b)=>a.distanceMiles-b.distanceMiles)
}
export function rankNearby(items,nearby,locations){
 if(!nearby)return items
 return items.map(item=>({item,distance:nearbyDistance(locations(item),nearby)})).filter(row=>row.distance<=nearby.radius).sort((a,b)=>a.distance-b.distance).map(row=>row.item)
}
export function promotionLocations(post,directory){
 return post.locations?.length?post.locations:directory.find(b=>b.slug===post.slug)?.locations||[]
}
