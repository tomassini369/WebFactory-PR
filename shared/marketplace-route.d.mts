import type {MapPoint} from './navigation-destinations.mjs'
export type Island='mainland'|'culebra'|'vieques'
export type FerryTerminal={id:string;name:string;address:string;point:MapPoint}
export type RouteLeg={kind:'road';from:MapPoint;to:MapPoint;terminal?:FerryTerminal}|{kind:'ferry';from:MapPoint;to:MapPoint;terminal:FerryTerminal;originTerminal:FerryTerminal;island:'culebra'|'vieques'}
export type Itinerary={legs:RouteLeg[];maritime:boolean;start:Island;end:Island}
export const ferryTerminals:Record<Island,FerryTerminal>
export const PR_BOUNDS:[[number,number],[number,number]]
export function islandFor(point:unknown):Island|null
export function ferryOfficialUrl(island?:Island):string
export function routeItinerary(origin:MapPoint,destination:MapPoint):Itinerary|null
export function routeNavigation(point:MapPoint):ReturnType<typeof import('./navigation-destinations.mjs').navigationDestinations>
