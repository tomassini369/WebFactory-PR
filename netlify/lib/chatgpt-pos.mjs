import { clientCommerceStore } from './client-store.mjs';
import { displayActor, displayExpired, displayKey, publicDisplayView, validDisplayId } from './customer-display.mjs';
import { kioskOperationSettings, kioskConfigKey, kioskDeviceKey, kioskSaleView } from './kiosk.mjs';
import { posCapabilities, posOperations } from './pos-capabilities.mjs';
import { listPosProcessing } from './pos-recovery.mjs';
import { oauthError } from './chatgpt-oauth.mjs';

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
