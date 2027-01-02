import { cancelPendingCheckout, isStorefrontStripeOrder } from './cancel-pending-checkout.mjs';
import { assertCommerceAction, isBusinessOwner } from './commercial-access.mjs';
import { hash, oauthError } from './chatgpt-oauth.mjs';
import { getV3Record } from './webfactory-v3-store.mjs';

import { clientCommerceStore } from './client-store.mjs';
import { displayActor, displayExpired, displayKey, publicDisplayView, validDisplayId } from './customer-display.mjs';
import { kioskOperationSettings, kioskConfigKey, kioskDeviceKey, kioskSaleView } from './kiosk.mjs';
import { posCapabilities, posOperations } from './pos-capabilities.mjs';
import { listPosProcessing } from './pos-recovery.mjs';


export async function posStatus(site, user, membership, displayId, now=Date.now()) {
  const db=clientCommerceStore(), siteId=site.siteId;
  const configuration=await db.get(kioskConfigKey(siteId),{type:'json'});
  const operations=posOperations(configuration);
  const kiosk={...kioskOperationSettings(configuration),sessions:[]};
  const allowed=location=>!membership.locationIds?.length || membership.locationIds.includes(location);
  const devices=(configuration?.devices||[]).filter(row=>row.expiresAt>now);
  if(devices.length>20) throw oauthError('Review kiosk device configuration.',409);
  for(const {id} of devices){
    if(!validDisplayId(id))continue;
    const device=await db.get(kioskDeviceKey(id),{type:'json'});
    if(!device || device.siteId!==siteId || device.id!==id || device.revoked ||
        !(device.expiresAt>now) || !allowed(device.locationId))continue;
    const sale=await kioskSaleView(db,device);
    kiosk.sessions.push({
      locationId:device.locationId, label:device.label, expiresAt:device.expiresAt,
      paired:Boolean(device.deviceHash), sale:sale?.status||'idle', canResume:sale?.canResume===true
    });
  }
  let display=null;
  if(displayId){
    const state=await db.get(displayKey(displayId),{type:'json'});
    if(!state || state.id!==displayId || state.siteId!==siteId || state.actor!==displayActor(user) ||
       state.email!==String(user.email).toLowerCase() || state.revoked || displayExpired(state,now) ||
       !state.deviceHash)throw oauthError('Display unavailable.',403);
    if(!operations.displayEnabled)display={disabled:true};
    else {
      const view=await publicDisplayView(db,state,site,now);
      display={cashierConnected:view.cashierConnected,stale:view.stale,payment:view.payment,updatedAt:view.updatedAt};
    }
  }
  return {operations,capabilities:posCapabilities(site,operations),kiosk,display};
}

export async function pendingSales(site,membership) {
  const rows=await listPosProcessing(site.siteId);
  return {atPortalLimit:rows.length===50,items:rows
    .filter(r=>!membership.locationIds?.length||membership.locationIds.includes(r.locationId))
    .map(r=>({transactionId:r.transactionId,status:r.status,createdAt:r.createdAt,
      locationId:r.locationId,recoveryNeeded:r.posRecoveryNeeded===true}))};
}

function pendingCheckout(site,membership,row) {
  if(!row||row.siteId!==site.siteId||!isBusinessOwner(membership)||!isStorefrontStripeOrder(row)||
     !/^[a-zA-Z0-9_-]{1,160}$/.test(row.transactionId||'')||row.inventoryAppliedAt||
     !['pending','expired'].includes(row.paymentStatus))return null;
  assertCommerceAction(site,membership,row,'cancel_storefront_checkout');
  const {transactionId,locationId,createdAt,paymentStatus,currency,amountTotal}=row;
  return {transactionId,locationId,createdAt,paymentStatus,currency,amountTotal,
    checkoutVersion:hash(JSON.stringify([site.siteId,transactionId,row.stripeSessionId,row.stripeAccountId,
      row.stripeCents,amountTotal,currency,paymentStatus,row.updatedAt]))};
}

export async function storefrontQueue(site,membership,offset) {
  const db=clientCommerceStore(),prefix=site.siteId+'/transactions/',items=[];
  let index=0;
  for await(const page of db.list({prefix,paginate:true})){
    for(const {key} of page.blobs||[]){
      if(index>=offset+50)return {items,nextOffset:index};
      if(index++<offset||!key.startsWith(prefix)||!key.endsWith('.json'))continue;
      const row=await db.get(key,{type:'json'});
      const item=pendingCheckout(site,membership,row);
      if(item&&key===prefix+item.transactionId+'.json')items.push(item);
    }
  }
  return {items,nextOffset:null};
}

export async function cancelStorefront(site,membership,input,requestUrl){
  const db=clientCommerceStore(),id=input.transactionId;
  await cancelPendingCheckout(site,id,{store:db,requestUrl,authorize:row=>{
    if(pendingCheckout(site,membership,row)?.checkoutVersion!==input.checkoutVersion)
      throw oauthError('Checkout changed. Review before cancelling.',409);
  }});
  await verifyOrder(site.siteId,id,false);
  return {ok:true,verified:true};
}

export async function verifyOrder(siteId,id,recovery){
  const db=clientCommerceStore();
  const [order,txn]=await Promise.all(['orders','transactions'].map(kind=>db.get(siteId+'/'+kind+'/'+id+'.json',{type:'json'})));
  const fail=()=>{throw oauthError('Order verification failed. Review before retrying.',409)};
  // A code nobody confirmed was never an order.
  for(const row of !recovery&&!order&&txn?.payLinkHash&&!txn.stripeSessionId?[txn]:[order,txn]){
    if(row?.siteId!==siteId||row.transactionId!==id||row.kind!=='order')fail();
    if(recovery){
      if(row.source!=='pos'||row.status!=='completed'||row.paymentStatus!=='paid_in_person'||
         !row.inventoryOperationId||!row.receiptId||row.receiptId!==order.receiptId)fail();
    }else if(row.status!=='cancelled'||row.paymentStatus!=='cancelled'||row.checkoutUrl||!row.cancelledByCustomerAt)fail();
  }
  if(recovery){
    const receipt=await getV3Record(siteId,'receipts',order.receiptId);
    if(receipt?.siteId!==siteId||receipt.transactionId!==id||receipt.receiptId!==order.receiptId)fail();
  }
}
