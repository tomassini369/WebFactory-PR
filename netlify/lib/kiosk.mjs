import {orderTable,tableCount} from '../../shared/tables.mjs';
import {hasRepeatedLine,pricedLine,unitsOf} from '../../shared/modifiers.mjs';
import {kioskBookingModes,bookingKioskPin} from './kiosk-bookings.mjs';
import crypto from 'node:crypto';
import {buyerWritesLater,payLinkClosed} from './pay-link.mjs';
import {kioskAppearance} from './kiosk-skins.mjs';
import { availableInventory } from './inventory-availability.mjs';
import { cleanText, validEmail } from './platform-utils.mjs';
import { commerceKey } from './client-store.mjs';
import { posCapabilities, posOperations } from './pos-capabilities.mjs';
export const kioskFail = (message, status = 400) => Object.assign(new Error(message), { status });
export const kioskConfigKey = siteId => `${siteId}/pos-kiosk/config.json`;
export const kioskDeviceKey = id => `pos-kiosk-devices/${id}.json`;
export const kioskHash = value => crypto.createHash('sha256').update(value).digest('hex');
export async function mutateKiosk(store, key, change) {
  for (let retry = 0; retry < 6; retry++) {
    const row = await store.getWithMetadata(key, { type: 'json' });
    if (row && !row.etag) throw kioskFail('Concurrency unavailable / Concurrencia no disponible.', 503);
    const next = await change(row?.data || null);
    if (next === null) return row?.data;
    const result = await store.setJSON(key, next, row ? { onlyIfMatch: row.etag } : { onlyIfNew: true });
    if (result.modified) return next;
  }
  throw kioskFail('Device changed; retry / El dispositivo cambió; reintenta.', 409);
}
function onlineProviders(site) {
  const methods = [];
  if (site.paymentRules?.methods?.stripe && site.paymentRules?.stripeConnectedAccountId) methods.push('stripe');
  if (site.paymentRules?.methods?.ath && site.paymentRules?.ath?.credentialsConfigured && site.paymentRules?.ath?.credentialVersion) methods.push('ath_movil');
  return methods;
}
export function kioskPaymentOptions(site,configuration){
  const online=onlineProviders(site);
  const available=['in_person','manual_ath',...online];
  const custom=Array.isArray(configuration?.orderMethods);
  const selected=custom?configuration.orderMethods:site.paymentRules?.productPayment==='in_person'?['in_person']:online;
  const providers=selected.filter(method=>available.includes(method));
  // Existing kiosks retain their previous split options until the owner opts in.
  const splits=custom?[
    ...(providers.includes('stripe')&&providers.includes('in_person')?['cash']:[]),
    ...(providers.includes('stripe')&&providers.includes('manual_ath')?['manual_ath']:[]),
    ...(providers.includes('in_person')&&providers.includes('manual_ath')?['cash_ath']:[])
  ]:['cash','manual_ath','cash_ath'];
  return {available,providers,splits,custom};
}
export function kioskProviders(site,configuration){
  return kioskPaymentOptions(site,configuration).providers;
}
export function kioskBookingProviders(site,balance=false){
  if(!balance&&site.paymentRules?.bookingPayment==='in_person')return ['in_person'];
  return onlineProviders(site);
}
export function kioskCheckoutPayload(site, state, input, configuration) {
  if (!Array.isArray(input.items) || !input.items.length || input.items.length > 20) throw kioskFail('Choose 1–20 items / Escoge 1–20 artículos.');
  if (hasRepeatedLine(input.items)) throw kioskFail('Invalid quantities / Cantidades inválidas.');
  const items = input.items.map(line => {
    if (!line || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) throw kioskFail('Invalid quantities / Cantidades inválidas.');
    const item = (site.catalog || []).find(x => x.id === line.id && x.active !== false && !x.requiresAppointment);
    if (!item || !Number.isFinite(item.price) || item.price < 0) throw kioskFail('Item unavailable / Artículo no disponible.', 409);
    if (item.type === 'product' && item.trackInventory && item.inventory != null && !item.allowBackorder && unitsOf(input.items, item.id) > availableInventory(site, item)) throw kioskFail('Insufficient stock / Inventario insuficiente.', 409);
    const { modifiers } = pricedLine(item, line, input.lang === 'es' ? 'es' : 'en');
    return { id: item.id, quantity: line.quantity, ...(modifiers ? { modifiers: modifiers.map(option => option.id) } : {}) };
  });
  const tableNumber = orderTable(site, input.tableNumber);
  const customer = { name: cleanText(input.customer?.name, 180), email: cleanText(input.customer?.email, 320), phone: cleanText(input.customer?.phone, 80), reviewOptIn: false };
  const later=buyerWritesLater(customer)&&input.paymentProvider==='stripe'&&configuration?.checkoutMode==='qr';
  if (!later && (!customer.name || !validEmail(customer.email))) throw kioskFail('Name and valid email required / Nombre y email válido requeridos.');
  const {providers,splits}=kioskPaymentOptions(site,configuration);
  if(input.splitMethod!==undefined&&(input.paymentProvider!=='stripe'||!['cash','manual_ath'].includes(input.splitMethod)||!splits.includes(input.splitMethod)))throw kioskFail('Split unavailable / División no disponible.',409);
  if(input.paymentMethod==='cash_ath'&&(input.paymentProvider!=='in_person'||!splits.includes('cash_ath')))throw kioskFail('Split unavailable / División no disponible.',409);
  if (!providers.includes(input.paymentProvider)) throw kioskFail('Payment method unavailable / Método de pago no disponible.', 409);
  return { siteId: site.siteId, items, customer, lang: input.lang === 'es' ? 'es' : 'en', locationId: state.locationId, ...(tableNumber ? { tableNumber } : {}), paymentProvider: input.paymentProvider==='manual_ath'?'in_person':input.paymentProvider,
    ...(input.paymentProvider==='manual_ath'?{paymentMethod:'manual_ath'}:{}),
    ...(input.paymentProvider === 'in_person' && input.paymentMethod === 'cash_ath'
      ? {paymentMethod:'cash_ath',cashCents:input.cashCents,athCents:input.athCents} : {}),
    ...(input.paymentProvider === 'stripe' && input.splitMethod !== undefined
      ? {splitMethod:input.splitMethod,manualCents:input.manualCents,stripeCents:input.stripeCents} : {}) };
}
export async function kioskSaleView(store, state) {
  const active = state.active;
  if (!active) return null;
  if(active.reconciledClosed===true)return {status:'review',saleId:state.saleId,canResume:false,canReset:true};
  if(!active.response?.transactionId&&/^[a-f0-9]{64}$/.test(active.attempt||'')){
    const claim=await store.get(`${state.siteId}/checkout-attempts/${kioskHash(active.attempt)}.json`,{type:'json'});
    if(claim?.siteId===state.siteId&&claim.status==='closed')return {status:'review',saleId:state.saleId,canResume:false,canReset:true};
  }
  const transactionId = active.response?.transactionId;
  if (!transactionId) return { status: 'review', saleId: state.saleId, canResume: Boolean(active.payload), canReset: false };
  const kind=active.kind||'order';
  const booking = kind==='booking' ? await store.get(commerceKey(state.siteId,'bookings',transactionId),{type:'json'}) : null;
  const record = await store.get(commerceKey(state.siteId, 'transactions', transactionId), { type: 'json' }) || booking;
  if (!record || record.siteId !== state.siteId || record.transactionId !== transactionId || record.kind !== kind || record.channel !== 'kiosk' || record.locationId !== state.locationId) return { status: 'review', saleId: state.saleId, canReset: false };
  if (record.paymentStatus === 'partial' && record.splitMethod) {
    return {kind,status:'partial',saleId:state.saleId,transactionId,canReset:false,canResume:false,
      total:record.amountTotal,manualCents:record.manualCents,splitMethod:record.splitMethod};
  }
  const paid = ['paid', 'paid_in_person'].includes(record.paymentStatus) && ['confirmed', 'completed'].includes(record.status) && Boolean(record.receiptId && (kind==='booking'||record.inventoryAppliedAt)) && !record.inventoryNeedsReview && !record.athFulfillmentNeedsReview;
  const checkoutCancelled=record.status==='cancelled'&&record.paymentStatus==='cancelled'&&Boolean(record.cancelledByCustomerAt)&&!record.inventoryAppliedAt;
  const cashClosed=checkoutCancelled||payLinkClosed(record)||active.checkoutMode==='qr'&&record.status==='cancelled'&&((record.source==='in_person_order'&&record.paymentStatus==='cancelled'&&!record.inventoryAppliedAt)||(kind==='booking'&&['due','cancelled'].includes(record.paymentStatus)&&!record.inventoryNeedsReview&&!record.athFulfillmentNeedsReview));
  const terminal = Boolean(record.inventoryNeedsReview || record.athFulfillmentNeedsReview) || ['paid', 'paid_in_person'].includes(record.paymentStatus) && !paid || ['failed', 'cancelled', 'expired', 'refunded', 'partially_refunded'].includes(record.paymentStatus) || ['failed', 'cancelled', 'expired', 'payment_failed'].includes(record.status);
  const due = (record.source === 'in_person_order'||kind==='booking') && record.paymentStatus === 'due' && record.status === 'confirmed' && !terminal;
  // Delivery retries update the canonical booking before its transaction mirror.
  // Only expose the status for the same sale, tenant and paired location.
  const confirmation = booking && booking.siteId===state.siteId && booking.transactionId===transactionId && booking.kind==='booking' && booking.channel==='kiosk' && booking.locationId===state.locationId ? booking : record;
  const confirmationEmailStatus = confirmation.customerEmailSent === true ? 'sent' : confirmation.customerEmailDeliveryStatus === 'action_required' ? 'action_required' : 'pending';
  // Expiration, cancellation and failure require inventory reconciliation before
  // the screen can start another order. Browser redirects are never proof.
  return { kind, status: cashClosed ? 'cancelled' : terminal ? 'review' : paid ? 'paid' : due ? 'due' : 'pending', saleId: state.saleId, buyerPaying:Boolean(record.payLinkHash&&record.status!=='awaiting_buyer'&&!paid&&!terminal), checkoutMode:active.checkoutMode==='qr'?'qr':'screen', canReset: paid || cashClosed || due&&active.checkoutMode!=='qr', canResume: !terminal && !cashClosed && !paid && !due && Boolean(active.response?.checkoutUrl), checkoutUrl: !terminal && !cashClosed && !paid && !due ? active.response?.checkoutUrl || '' : '',
    transactionId, ...(kind==='booking'&&(paid||due)?{confirmationEmailStatus}:{}), ...(kind==='booking'&&(paid||due)&&bookingKioskPin(record)?{bookingReference:{code:record.bookingCode,pin:bookingKioskPin(record)}}:{}), total: Number(record.amountTotal || 0), subtotal: Number(record.subtotal || 0), discounts: Number(record.discounts || 0), couponCode: record.couponCode || '', pointsUsed: Number(record.pointsUsed || 0), tax: Number(record.tax || 0), taxIncluded: Boolean(record.pricesIncludeTax ?? state.active.pricesIncludeTax), queueNumber: record.queueNumber || '', ...(record.tableNumber ? { tableNumber: record.tableNumber } : {}),
    receipt: paid ? { id: record.receiptId, createdAt: record.paidAt || record.createdAt } : null,
    items: (record.items || []).map(x => ({ name: String(x.name || ''), quantity: x.quantity, unitAmount: x.unitAmount })) };
}
export async function kioskView(store, state, site) {
  const configuration=await store.get(kioskConfigKey(site.siteId),{type:'json'});
  const payments=kioskPaymentOptions(site,configuration);
  const capabilities = posCapabilities(site, posOperations(configuration));
  const modes=kioskBookingModes(configuration);if(site.features?.bookings===false)modes.newBookings=false;
  return { business: { siteId: site.siteId, nameEn: site.business?.nameEn || site.business?.name || site.slug, nameEs: site.business?.nameEs || site.business?.nameEn || site.business?.name || site.slug,
    logoAssetKey: site.business?.logoAssetKey || '', primary: site.design?.primary || '', secondary: site.design?.secondary || '', locationName: state.locationName, bookingUrl: `/sites/${encodeURIComponent(site.slug)}` },
    teamBookingEnabled:site.settings?.teamBookingEnabled===true, bookingModes:modes, bookingProviders:kioskBookingProviders(site),bookingCharge:{bookingPayment:site.paymentRules?.bookingPayment||'full',bookingDepositPercent:Number(site.paymentRules?.bookingDepositPercent||25)},balanceProviders:kioskBookingProviders(site,true),timezone:site.settings?.timezone||'America/Puerto_Rico',
    appointmentServices:modes.newBookings?(site.catalog||[]).filter(x=>x.active!==false&&x.requiresAppointment&&x.type==='service').map(x=>({id:x.id,nameEn:x.nameEn||x.name,nameEs:x.nameEs||x.name,price:x.price})):[],
    professionals:modes.newBookings?(site.employees||[]).filter(x=>x.active!==false&&(!state.locationId||x.locationIds?.includes(state.locationId))).map(x=>({id:x.id,name:x.name,serviceIds:x.serviceIds||[]})):[],
    presentation: { touchKeyboard:configuration?.touchKeyboard===true, profile: capabilities.profile, appearance:kioskAppearance(configuration?.appearance,site.siteId) }, saleId: state.saleId, tables: tableCount(site), providers: payments.providers, splitOptions:payments.splits, orderQr:configuration?.checkoutMode==='qr', taxConfig: { enabled: site.taxConfig?.enabled !== false, stateRate: site.taxConfig?.stateRate ?? 10.5, municipalRate: site.taxConfig?.municipalRate ?? 1, pricesIncludeTax: Boolean(site.taxConfig?.pricesIncludeTax) },
    catalog: (site.catalog || []).filter(x => x.active !== false && !x.requiresAppointment && Number.isFinite(x.price) && x.price >= 0).map(x => ({ id: x.id, ...(x.variant ? { variant: x.variant } : {}), ...(x.modifiers ? { modifiers: x.modifiers } : {}), type: x.type, nameEn: x.nameEn || x.name || x.nameEs || x.id, nameEs: x.nameEs || x.nameEn || x.name || x.id,
      price: x.price, imageAssetKey: x.imageAssetKey || '', descriptionEn: x.descriptionEn || x.description || '', descriptionEs: x.descriptionEs || x.descriptionEn || x.description || '', taxable: x.taxable !== false, taxRateOverride: x.taxRateOverride ?? null,
      trackInventory: Boolean(x.trackInventory), inventory: x.type === 'product' && x.trackInventory && x.inventory != null ? availableInventory(site, x) : null, allowBackorder: Boolean(x.allowBackorder) })),
    hasAppointments: site.features?.bookings !== false && (site.catalog || []).some(x => x.active !== false && x.requiresAppointment), sale: await kioskSaleView(store, state) };
}


export function kioskOperationSettings(row){
  const settings={
    enabled:row?.enabled===true,
    checkoutMode:row?.checkoutMode==='qr'?'qr':'screen',
    touchKeyboard:row?.touchKeyboard===true,
    ...(Array.isArray(row?.orderMethods)?{orderMethods:row.orderMethods}:{}),
    bookingModes:kioskBookingModes(row)
  };
  return {...settings,settingsVersion:kioskHash(JSON.stringify(settings))};
}
