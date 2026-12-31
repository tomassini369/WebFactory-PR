import type {MapPoint} from './navigation-destinations.mjs'
export function publicBusinessPoint(value:unknown):MapPoint|null
export function placedPoint(value:unknown):MapPoint|null
export function placePoint(place:{point?:MapPoint|null;mapsUrl?:string}|null|undefined):MapPoint|null
export function pointMapsUrl(point:MapPoint|null|undefined):string
export function safeMapsUrl(value:unknown):string
