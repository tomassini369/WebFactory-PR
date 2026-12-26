import type {MapPoint} from './navigation-destinations.mjs'
export type NearbyFilter={point:MapPoint;radius:number}
export type Located={point?:MapPoint|null}
export const ALL_PUERTO_RICO:0
export const nearbyRadii:readonly number[]
export function validVisitorPoint(point:unknown):point is MapPoint
export function distanceMiles(a:MapPoint,b:MapPoint):number
export function nearbyDistance(locations:Located[]|undefined,nearby:NearbyFilter|null|undefined):number
export function nearbyLocations<T extends Located>(locations:T[],nearby:NearbyFilter|null|undefined):(T & {distanceMiles?:number})[]
export function rankNearby<T>(items:T[],nearby:NearbyFilter|null|undefined,locations:(item:T)=>Located[]|undefined):T[]
export function promotionLocations<T extends Located>(post:{locations?:T[];slug?:string},directory:{slug:string;locations:T[]}[]):T[]
