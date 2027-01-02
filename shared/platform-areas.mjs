/** What a member of the WebFactory team may be given. Everything else stays with the platform owner. */
export const PLATFORM_AREAS=Object.freeze(['support','moderation','finance']);
/** The valid areas of a request, in a fixed order, or null when it asks for anything else. */
export function platformAreas(value){
 if(!Array.isArray(value)||!value.length||value.some(area=>!PLATFORM_AREAS.includes(area)))return null;
 return PLATFORM_AREAS.filter(area=>value.includes(area));
}
