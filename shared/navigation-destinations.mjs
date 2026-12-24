// Only a user-selected/published point, never a geocoded guess or a map viewport.
export function validPuertoRicoPoint(value){
 return !!value && typeof value.lat==='number' && typeof value.lng==='number' &&
  Number.isFinite(value.lat)&&Number.isFinite(value.lng)&&value.lat>=17.75&&value.lat<=18.65&&value.lng>=-68&&value.lng<=-65.05;
}
export function navigationDestinations({point,mapsUrl,address}={}){
 if(validPuertoRicoPoint(point)){
  const coordinates=point.lat+','+point.lng;
  return [
   {provider:'google',url:'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(coordinates)},
   {provider:'waze',url:'https://waze.com/ul?ll='+encodeURIComponent(coordinates)+'&navigate=yes&utm_source=webfactorypr'},
   {provider:'apple',url:'https://maps.apple.com/?daddr='+encodeURIComponent(coordinates)+'&dirflg=d'},
  ];
 }
 let url;
 try{
  const existing=new URL(mapsUrl);
  const mapsHost=['maps.google.com','maps.app.goo.gl'].includes(existing.hostname)||['www.google.com','google.com'].includes(existing.hostname)&&existing.pathname.startsWith('/maps')||existing.hostname==='goo.gl'&&existing.pathname.startsWith('/maps/');
  if(existing.protocol==='https:'&&!existing.username&&!existing.password&&!existing.port&&mapsHost)url=existing.href;
 }catch{}
 if(!url&&typeof address==='string'&&address.trim())url='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(address.trim());
 return url?[{provider:'google',url}]:[];
}
