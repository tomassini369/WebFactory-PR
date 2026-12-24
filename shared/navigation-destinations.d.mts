export interface MapPoint {lat:number;lng:number}
export function validPuertoRicoPoint(value:unknown):value is MapPoint
export function navigationDestinations(value?:{point?:MapPoint|null;mapsUrl?:string;address?:string}):Array<{provider:'google'|'waze'|'apple';url:string}>

export function groupPublicPins<T extends MapPoint>(pins:T[]):Array<MapPoint & {key:string;pins:T[]}>
