// Optional storefront fulfillment. Existing POS, payment links and bookings keep their contracts.
const pickupStates=['received','preparing','ready','completed'];
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const cleanAddress=value=>typeof value==='string'?value.trim().slice(0,500):'';
export function storefrontFulfillmentSettings(site){
 return {pickup:site?.settings?.fulfillment?.pickup===true};
}
export function normalizeFulfillmentSettings(site,incoming){
 const previous=storefrontFulfillmentSettings(site);
 if(incoming===undefined)return previous;
 if(!incoming||typeof incoming!=='object'||typeof incoming.pickup!=='boolean')throw fail('Invalid fulfillment settings.');
 if(incoming.pickup){
  const locations=(site.business?.locations||[]).filter(row=>row.active!==false);
  if(locations.length?locations.some(row=>!cleanAddress(row.address)):!cleanAddress(site.business?.address))throw fail('Add an address for every active pickup location before enabling pickup. / Añade una dirección a cada sucursal activa antes de habilitar recogido.');
 }
 return {pickup:incoming.pickup};
}
export function resolveStorefrontFulfillment(site,{kind,kiosk=false,requested,locationId}={}){
 // Never interpret storefront options in POS, paired kiosks, payment links or bookings.
 if(kiosk||kind!=='order')return undefined;
 const {pickup}=storefrontFulfillmentSettings(site);
 if(!pickup){
  if(requested!=null)throw fail('Pickup is not available for this business.',409);
  return undefined;
 }
 if(requested!=null&&requested.method!=='pickup')throw fail('Invalid fulfillment method.');
 const locations=(site.business?.locations||[]).filter(row=>row.active!==false);
 const location=locations.find(row=>row.id===locationId);
 const address=cleanAddress(locations.length?location?.address:site.business?.address);
 if(!address)throw fail('Pickup location is unavailable. / La sucursal de recogido no está disponible.',409);
 return {method:'pickup',status:'received',locationId:location?.id||'',locationName:location?.name||site.business?.name||'',address};
}
export function updatePickupStatus(record,next){
 if(record?.kind!=='order'||record.channel!=='storefront'||record.fulfillment?.method!=='pickup'||record.queueNumber)throw fail('Pickup status is unavailable for this order.',409);
 if(!['paid','paid_in_person'].includes(record.paymentStatus)||!['confirmed','completed'].includes(record.status)||record.inventoryNeedsReview||record.inventoryRestockNeedsReview)throw fail('Verify payment and inventory before updating fulfillment.',409);
 const current=pickupStates.indexOf(record.fulfillment.status);
 const target=pickupStates.indexOf(next);
 if(current<0||target<0||target<current||target>current+1)throw fail('Invalid pickup status transition.',409);
 return {...record,fulfillment:{...record.fulfillment,status:next},updatedAt:new Date().toISOString()};
}
export function publicPickup(record){
 if(record?.fulfillment?.method!=='pickup')return undefined;
 return {method:'pickup',status:record.queueNumber?(record.kitchenStatus||'received'):record.fulfillment.status,locationName:record.fulfillment.locationName,address:record.fulfillment.address};
}
