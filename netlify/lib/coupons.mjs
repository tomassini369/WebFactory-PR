import crypto from 'node:crypto';
import {COUPON_PLACES,COUPON_USES_MAX,couponCode,couponDiscount,couponPlaces,couponState} from '../../shared/coupons.mjs';
import {localDay} from './business-accounting.mjs';
import {commerceKey} from './client-store.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const HOUR=3600000,DAY=24*HOUR,FREED=['cancelled','expired','failed'],WAITING=['pending','due'];
const keyOf=(siteId,code)=>commerceKey(siteId,'coupons',code);
const today=(site,now)=>localDay(new Date(now).toISOString(),site.settings?.timezone||'America/Puerto_Rico');
const validCode=code=>/^[A-Z0-9]{3,20}$/.test(code);
const whole=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const date=value=>value===''||typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&new Date(value+'T12:00:00Z').toJSON()?.slice(0,10)===value;

const HERE={pos:['at the register','en la caja'],online:['in the online store','en la tienda en línea'],kiosk:['at the kiosk','en el kiosco'],booking:['for appointments','en las citas']};

/** The rules belong to each business; these limits only protect its money. */
export function couponTerms(input) {
  const code=couponCode(input?.code),{kind,value,minimumCents=0,startsOn='',endsOn='',maxUses,oncePerCustomer=false,active=true,places=['pos']}=input||{};
  if(!validCode(code))throw fail('Use 3 to 20 letters and numbers for the code. / Usa de 3 a 20 letras y números en el código.');
  if(!['percent','amount'].includes(kind)||!whole(value,1,kind==='percent'?100:1000000))throw fail('Check the discount. / Revisa el descuento.');
  if(!whole(minimumCents,0,10000000))throw fail('Check the minimum purchase. / Revisa la compra mínima.');
  if(!date(startsOn)||!date(endsOn)||startsOn&&endsOn&&endsOn<startsOn)throw fail('Check the dates. / Revisa las fechas.');
  if(!whole(maxUses,1,COUPON_USES_MAX))throw fail(`Total uses go from 1 to ${COUPON_USES_MAX}. / Los usos en total van de 1 a ${COUPON_USES_MAX}.`);
  if(!Array.isArray(places)||!places.length||places.some(place=>!COUPON_PLACES.includes(place)))throw fail('Choose where the coupon works. / Elige dónde funciona el cupón.');
  if(typeof oncePerCustomer!=='boolean'||typeof active!=='boolean')throw fail('Invalid coupon. / Cupón inválido.');
  return {code,kind,value,minimumCents,startsOn,endsOn,maxUses,oncePerCustomer,active,places:COUPON_PLACES.filter(place=>places.includes(place))};
}

/** Contact details are kept only as a fingerprint, enough to recognize the same customer. */
function fingerprints(siteId,customer) {
  const phone=String(customer?.phone||'').replace(/\D/g,'').slice(-10),email=String(customer?.email||'').trim().toLowerCase();
  return [email,phone.length===10?phone:''].filter(Boolean).map(value=>crypto.createHash('sha256').update(`${siteId}:${value}`).digest('hex').slice(0,24));
}
/** A use waits for its payment. The sale itself says whether it was paid or let go. */
export async function settledUses(store,siteId,uses,now) {
  const rows=await Promise.all(uses.map(async use=>{
    if(!use.held)return use;
    const sale=await store.get(commerceKey(siteId,'transactions',use.id),{type:'json',consistency:'strong'});
    if(!sale)return now-Date.parse(use.at)>HOUR?null:use;
    if(FREED.includes(sale.paymentStatus))return null;
    // Nobody reports these as abandoned: an ATH checkout stops working after seven days, and a Stripe
    // checkout that never opened (no stock, provider down) cannot be resumed after one.
    const limit=sale.paymentStatus!=='pending'?0:sale.paymentProvider==='ath_movil'?7*DAY:sale.checkoutParameters&&!sale.stripeSessionId?DAY:0;
    if(limit&&now-Date.parse(use.at)>limit)return null;
    if(WAITING.includes(sale.paymentStatus)&&sale.balancePaymentStatus!=='paid')return use;
    const {held:_,...paid}=use;return paid;
  }));
  return rows.filter(Boolean);
}
function check(coupon,uses,{site,subtotal,customer,transactionId,channel='pos',now}) {
  const {maxUses,startsOn,endsOn,active}=coupon,day=today(site,now),mine=uses.find(use=>use.id===transactionId);
  // The same sale keeps the discount it already holds, whatever changed since.
  if(mine)return mine.cents;
  if(!couponPlaces(coupon).includes(channel))throw fail(`This coupon does not work ${HERE[channel][0]}. / Este cupón no funciona ${HERE[channel][1]}.`);
  if(!active||endsOn&&day>endsOn||startsOn&&day<startsOn)throw fail('This coupon is not available today. / Este cupón no está disponible hoy.');
  if(uses.length>=maxUses)throw fail('This coupon has no uses left. / Este cupón ya no tiene usos disponibles.');
  if(subtotal!==undefined&&subtotal<coupon.minimumCents)throw fail(`This coupon needs a purchase of at least $${(coupon.minimumCents/100).toFixed(2)}. / Este cupón requiere una compra de al menos $${(coupon.minimumCents/100).toFixed(2)}.`);
  if(coupon.oncePerCustomer&&customer) {
    const who=fingerprints(site.siteId,customer);
    if(!who.length)throw fail('This coupon needs the customer email or phone. / Este cupón necesita el email o el teléfono del cliente.');
    const past=uses.filter(use=>use.who?.some(value=>who.includes(value)));
    if(past.length&&past.every(use=>use.held))throw fail('This customer has an unfinished payment or order with this coupon. / Este cliente tiene un pago o una orden sin completar con este cupón.');
    if(past.length)throw fail('This customer already used this coupon. / Este cliente ya usó este cupón.');
  }
  return subtotal===undefined?0:couponDiscount(coupon,subtotal);
}
const read=async(store,siteId,code)=>validCode(code)?store.getWithMetadata(keyOf(siteId,code),{type:'json',consistency:'strong'}):null;
const unknown=()=>fail('We could not find that coupon. / No encontramos ese cupón.');

/** Terms the register needs to show the discount. The sale checks everything again. */
export async function findCoupon(store,site,code,now=Date.now(),channel='pos') {
  const saved=await read(store,site.siteId,couponCode(code));
  if(!saved?.data)throw unknown();
  check(saved.data,await settledUses(store,site.siteId,saved.data.uses,now),{site,channel,now});
  const {kind,value,minimumCents,oncePerCustomer}=saved.data;
  return {code:saved.data.code,kind,value,minimumCents,oncePerCustomer};
}
/** Discount for this sale, or null without a coupon. Nothing is written yet. */
export async function quoteCoupon(store,site,payload,{subtotal,customer,transactionId='',channel='pos',now=Date.now()}) {
  if(payload.couponCode===undefined||payload.couponCode==='')return null;
  if(Number(payload.discountCents||0)>0)throw fail('Use the coupon or another discount, not both. / Usa el cupón u otro descuento, no los dos.');
  const code=couponCode(payload.couponCode),saved=await read(store,site.siteId,code);
  if(!saved?.data)throw unknown();
  const cents=check(saved.data,await settledUses(store,site.siteId,saved.data.uses,now),{site,subtotal,customer,transactionId,channel,now});
  // The person charging already read a total aloud, so a different one is never charged.
  if(payload.couponCents!==undefined&&payload.couponCents!==cents)throw fail('The coupon or the prices changed. Apply it again. / El cupón o los precios cambiaron. Aplícalo de nuevo.');
  return {code,cents};
}
/** Holds one use for the sale. Two registers can never take the last one. */
export async function holdCoupon(store,site,quote,{subtotal,customer,transactionId,channel='pos',now=Date.now()}) {
  if(!quote)return;
  for(let turn=0;turn<6;turn++) {
    const saved=await read(store,site.siteId,quote.code);
    if(!saved?.data)throw unknown();
    const uses=await settledUses(store,site.siteId,saved.data.uses,now);
    if(check(saved.data,uses,{site,subtotal,customer,transactionId,channel,now})!==quote.cents)throw fail('The coupon or the prices changed. Apply it again. / El cupón o los precios cambiaron. Aplícalo de nuevo.');
    if(uses.some(use=>use.id===transactionId))return;
    const next={...saved.data,uses:[...uses,{id:transactionId,at:new Date(now).toISOString(),cents:quote.cents,held:true,who:fingerprints(site.siteId,customer)}]};
    if((await store.setJSON(keyOf(site.siteId,quote.code),next,{onlyIfMatch:saved.etag})).modified)return;
  }
  throw fail('The coupon is busy. Try again. / El cupón está ocupado. Intenta de nuevo.');
}
/** Gives a use back when its checkout never came to exist. A saved sale always decides for itself. */
export async function dropCoupon(store,site,quote,transactionId) {
  if(!quote||await store.get(commerceKey(site.siteId,'transactions',transactionId),{type:'json',consistency:'strong'}))return;
  for(let turn=0;turn<6;turn++) {
    const saved=await read(store,site.siteId,quote.code);
    if(!saved?.data?.uses.some(use=>use.id===transactionId&&use.held))return;
    if((await store.setJSON(keyOf(site.siteId,quote.code),{...saved.data,uses:saved.data.uses.filter(use=>use.id!==transactionId)},{onlyIfMatch:saved.etag})).modified)return;
  }
}

const row=(coupon,uses,site,now)=>{
  const {uses:_,where:_where,...terms}=coupon;
  return {...terms,places:couponPlaces(coupon),used:uses.filter(use=>!use.held).length,pending:uses.filter(use=>use.held).length,discountCents:uses.reduce((sum,use)=>sum+(use.held?0:use.cents),0),state:couponState(coupon,uses.length,today(site,now))};
};
/** Whether customers can use some coupon here now. It never says which. */
export const couponsReady=async(store,site,channel,now=Date.now())=>(await listCoupons(store,site,now)).some(coupon=>coupon.state==='ready'&&coupon.places.includes(channel));
export async function listCoupons(store,site,now=Date.now()) {
  const keys=[];
  for await(const page of store.list({prefix:`${site.siteId}/coupons/`,paginate:true}))keys.push(...(page.blobs||[]).map(blob=>blob.key));
  const saved=(await Promise.all(keys.map(key=>store.get(key,{type:'json',consistency:'strong'})))).filter(Boolean);
  const rows=await Promise.all(saved.map(async coupon=>row(coupon,await settledUses(store,site.siteId,coupon.uses,now),site,now)));
  return rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
/** Creates a coupon or changes its rules. Its past uses always stay. */
export async function saveCoupon(store,site,input,{create,now=Date.now()}) {
  let terms=couponTerms(input);
  const key=keyOf(site.siteId,terms.code),at=new Date(now).toISOString();
  for(let turn=0;turn<6;turn++) {
    const saved=await read(store,site.siteId,terms.code);
    if(create&&saved?.data) {
      // A lost answer sends the same coupon again.
      if(Object.keys(terms).every(name=>JSON.stringify(saved.data[name])===JSON.stringify(terms[name])))return row(saved.data,await settledUses(store,site.siteId,saved.data.uses,now),site,now);
      throw fail('You already have a coupon with that code. / Ya tienes un cupón con ese código.',409);
    }
    if(!create&&!saved?.data)throw fail('We could not find that coupon. / No encontramos ese cupón.',404);
    // A page opened before this choice existed must not move the coupon somewhere else.
    if(saved?.data&&input.places===undefined)terms={...terms,places:couponPlaces(saved.data)};
    const next=saved?.data?{...saved.data,...terms,updatedAt:at}:{...terms,uses:[],createdAt:at,updatedAt:at};
    if((await store.setJSON(key,next,saved?.data?{onlyIfMatch:saved.etag}:{onlyIfNew:true})).modified)return row(next,await settledUses(store,site.siteId,next.uses,now),site,now);
  }
  throw fail('The coupon is busy. Try again. / El cupón está ocupado. Intenta de nuevo.',409);
}
