import {validPuertoRicoPoint} from './navigation-destinations.mjs';
import {municipalities} from './pr-municipalities.mjs';
// Opt-in storefront fulfillment; POS, payment links and reservations retain their contracts.
const orderStates={pickup:['received','preparing','ready','completed'],shipping:['received','preparing','shipped'],delivery:['received','preparing','out_for_delivery','completed']};
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const clean=(value,max=500)=>typeof value==='string'?value.trim().slice(0,max):'';
export function storefrontFulfillmentSettings(site){
 const config=site?.settings?.fulfillment||{};
 return {pickup:config.pickup===true,shipping:config.shipping===true,delivery:config.delivery===true,onsite:config.onsite===true};
}
export function normalizeFulfillmentSettings(site,incoming){
 const previous=storefrontFulfillmentSettings(site);
 if(incoming===undefined)return previous;
 if(!incoming||typeof incoming!=='object'||Object.values(incoming).some(value=>typeof value!=='boolean'))throw fail('Invalid fulfillment settings.');
 const result=Object.fromEntries([...Object.keys(orderStates),'onsite'].map(method=>[method,incoming[method]===undefined?previous[method]:incoming[method]===true]));
 if(result.pickup){
  const locations=(site.business?.locations||[]).filter(row=>row.active!==false);
  if(locations.length?locations.some(row=>!clean(row.address)):!clean(site.business?.address))throw fail('Add an address for every active pickup location before enabling pickup. / Añade una dirección a cada sucursal activa antes de habilitar recogido.');
 }
 if((result.shipping||result.delivery)&&site.paymentRules?.productPayment==='in_person')throw fail('Online payment is required for shipping and direct delivery. / Se requiere pago en línea para envíos y entrega directa.');
 return result;
}
export function availableOrderMethods(site,{productsOnly=true}={}){
 const settings=storefrontFulfillmentSettings(site);
 return Object.keys(orderStates).filter(method=>settings[method]&&(method==='pickup'||productsOnly&&site.paymentRules?.productPayment!=='in_person'));
}
export function normalizeDeliveryAddress(value){
 const address={street:clean(value?.street,180),unit:clean(value?.unit,80),urbanization:clean(value?.urbanization,120),municipality:clean(value?.municipality,80),postalCode:clean(value?.postalCode,10),country:'PR'};
 if(!address.street||!municipalities.includes(address.municipality)||!/^00[679]\d{2}(?:-\d{4})?$/.test(address.postalCode)||value?.country&&value.country!=='PR')throw fail('Enter a complete Puerto Rico address. / Completa una dirección de Puerto Rico.');
 return address;
}
// Private destination metadata. Never copied into the public tracking projection.
export function normalizeConfirmedLocation(value){
 if(value===undefined)return undefined;
 if(!value||!validPuertoRicoPoint(value.point)||(value.instructions!==undefined&&(typeof value.instructions!=='string'||value.instructions.length>500)))throw fail('Invalid confirmed location. / Ubicación confirmada inválida.');
 return {point:{lat:Number(value.point.lat.toFixed(6)),lng:Number(value.point.lng.toFixed(6))},instructions:clean(value.instructions,500)};
}
export function resolveStorefrontFulfillment(site,{kind,kiosk=false,requested,locationId,productsOnly=true}={}){
 if(kiosk)return undefined;
 if(kind==='booking'){
  const onsite=storefrontFulfillmentSettings(site).onsite;
  if(!requested||requested.method==='business')return undefined;
  if(!onsite||requested.method!=='onsite')throw fail('On-site service is not available.',409);
  const location=normalizeConfirmedLocation(requested.location);return {method:'onsite',status:'scheduled',destination:normalizeDeliveryAddress(requested.address),...(location?{location}:{})};
 }
 if(kind!=='order')return undefined;
 const methods=availableOrderMethods(site,{productsOnly});
 if(!methods.length){
  if(requested!=null)throw fail('Fulfillment method is not available for this business.',409);
  return undefined;
 }
 // Pickup-only legacy clients can safely infer the only option. Never infer shipping or delivery.
 const method=requested?.method|| (methods.length===1&&methods[0]==='pickup'?'pickup':'');
 if(!methods.includes(method))throw fail('Choose an available delivery method. / Selecciona una modalidad disponible.');
 const locations=(site.business?.locations||[]).filter(row=>row.active!==false);
 const location=locations.find(row=>row.id===locationId);
 const base={method,status:'received',locationId:location?.id||'',locationName:location?.name||site.business?.name||''};
 if(method==='pickup'){
  const address=clean(locations.length?location?.address:site.business?.address);
  if(!address)throw fail('Pickup location is unavailable. / La sucursal de recogido no está disponible.',409);
  return {...base,address};
 }
 // Merchant opt-in: the order total already includes fulfillment; no provider or separate charge.
 const confirmed=method==='delivery'?normalizeConfirmedLocation(requested.location):undefined;return {...base,destination:normalizeDeliveryAddress(requested.address),...(confirmed?{location:confirmed}:{})};
}
export function normalizeTrackingUrl(value){
 const text=clean(value,2000);
 if(!text)throw fail('Enter the carrier tracking link. / Añade el enlace de rastreo.');
 let url;try{url=new URL(text)}catch{throw fail('Enter a valid HTTPS tracking link.');}
 if(url.protocol!=='https:'||url.username||url.password||!url.hostname.includes('.')||url.hostname==='localhost')throw fail('Enter a valid HTTPS tracking link.');
 return url.href;
}
export function updateStorefrontFulfillment(record,next,trackingUrl){
 const method=record?.fulfillment?.method;
 if(record?.kind!=='order'||record.channel!=='storefront'||!orderStates[method]||method==='pickup'&&record.queueNumber)throw fail('Fulfillment status is unavailable for this order.',409);
 if(!['paid','paid_in_person'].includes(record.paymentStatus)||!['confirmed','completed'].includes(record.status)||record.inventoryNeedsReview||record.inventoryRestockNeedsReview)throw fail('Verify payment and inventory before updating fulfillment.',409);
 const states=orderStates[method],current=states.indexOf(record.fulfillment.status),target=states.indexOf(next);
 if(current<0||target<0||target<current||target>current+1)throw fail('Invalid fulfillment status transition.',409);
 const link=method==='shipping'&&next==='shipped'?normalizeTrackingUrl(trackingUrl||record.fulfillment.trackingUrl):undefined;
 return {...record,fulfillment:{...record.fulfillment,status:next,...(link?{trackingUrl:link}:{})},updatedAt:new Date().toISOString()};
}
export function publicStorefrontFulfillment(record){
 const method=record?.fulfillment?.method;
 if(!orderStates[method])return undefined;
 if(method==='pickup')return {method,status:record.queueNumber?(record.kitchenStatus||'received'):record.fulfillment.status,locationName:record.fulfillment.locationName,address:record.fulfillment.address};
 // Never expose the consumer destination or personal data in a tracking response.
 const result={method,status:record.fulfillment.status};
 if(method==='shipping'&&record.fulfillment.status==='shipped'&&record.fulfillment.trackingUrl){try{result.trackingUrl=normalizeTrackingUrl(record.fulfillment.trackingUrl)}catch{}}
 return result;
}
