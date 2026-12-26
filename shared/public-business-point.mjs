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
