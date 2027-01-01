import {assertPosLocation} from "../lib/commercial-access.mjs";
import { requirePosAdjustments, saleProfessional } from '../lib/pos-permissions.mjs';
import { requireCashierPos } from '../lib/pos-operations.mjs';
import crypto from "node:crypto";
import { withBookingLock } from "../lib/booking-lock.mjs";
import { assertSameOrigin, errorResponse, requireSiteCapability } from "../lib/client-auth.mjs";
import { clientCommerceStore, commerceKey } from "../lib/client-store.mjs";
import { cleanText } from "../lib/platform-utils.mjs";
import posSale from "./client-pos-sale.mjs";

const markerKey=(siteId,attemptId)=>commerceKey(siteId,"pos-attempts",attemptId);

export function createIdempotentPosSaleHandler({ authorize = requireSiteCapability, getStore = clientCommerceStore, performSale = posSale } = {}) { return async(req)=>{
  try{
    if(req.method!=="POST") return Response.json({ok:false,message:"Method not allowed."},{status:405});
    assertSameOrigin(req);
    const payload=await req.clone().json();
    const {site,membership,user}=await authorize(payload.siteId,"pos");
    assertPosLocation(site,membership,payload);
    if (!['owner','admin'].includes(membership?.role) && membership?.permissions?.collect !== true) throw Object.assign(new Error('Collection permission required / Se requiere permiso de cobro.'),{status:403});
    requirePosAdjustments(membership,payload);
    saleProfessional(site,membership,payload);
    const saleAttemptId=cleanText(payload.saleAttemptId,120).replace(/[^a-zA-Z0-9_-]/g,"");
    if(saleAttemptId.length<8) throw Object.assign(new Error("A valid sale attempt ID is required."),{status:400});

    const store=getStore();
    const key=markerKey(site.siteId,saleAttemptId);
    return await withBookingLock(store, `locks/pos-attempt/${site.siteId}/${saleAttemptId}`, async()=>{
    const fingerprint=crypto.createHash("sha256").update(JSON.stringify({items:payload.items,customer:payload.customer,discountCents:payload.discountCents,tipCents:payload.tipCents,paymentMethod:payload.paymentMethod,
        ...(payload.paymentMethod === 'cash_ath' ? {cashCents:payload.cashCents, athCents:payload.athCents} : {}),...(payload.employeeId?{employeeId:payload.employeeId}:{}),...(payload.couponCode?{couponCode:payload.couponCode}:{}),...(payload.points?{points:payload.points}:{}),...(payload.tableNumber?{tableNumber:payload.tableNumber}:{})})).digest("hex");
    const existing=await store.get(key,{type:"json"});
    if(existing && !['owner','admin'].includes(membership?.role) && existing.actorId !== user.id)throw Object.assign(new Error('Sale attempt belongs to another operator.'),{status:403});
    if(existing?.fingerprint&&existing.fingerprint!==fingerprint)throw Object.assign(new Error("Use a new attempt ID for a changed sale."),{status:409});
    if(existing?.status==="uncertain")throw Object.assign(new Error("This sale requires review before retrying. Check orders and inventory in your portal."),{status:409});
    if(existing?.status==="completed"&&existing?.response){
      return Response.json(existing.response,{headers:{"Cache-Control":"no-store"}});
    }
    if(existing?.status==="processing"){
      throw Object.assign(new Error("This POS sale is already processing. Please wait before trying again."),{status:409});
    }

    await requireCashierPos(site.siteId, store);

    await store.setJSON(key,{
      siteId:site.siteId,actorId:user?.id,
      saleAttemptId,
      fingerprint,
      status:"processing",
      createdAt:new Date().toISOString(),
      updatedAt:new Date().toISOString(),
    });

    const response=await performSale(req);
    const body=await response.clone().json().catch(()=>null);

    if(response.ok&&body?.ok){
      await store.setJSON(key,{
        siteId:site.siteId,actorId:user?.id,
        saleAttemptId,
        fingerprint,
        status:"completed",
        transactionId:body.record?.transactionId||"",
        receiptId:body.receiptId||"",
        response:body,
        createdAt:existing?.createdAt||new Date().toISOString(),
        updatedAt:new Date().toISOString(),
      });
      if(body.record?.transactionId)await store.delete(commerceKey(site.siteId,'pos-processing',body.record.transactionId));
    }else{
      await store.setJSON(key,{
        siteId:site.siteId,actorId:user?.id,
        saleAttemptId,
        fingerprint,
        status:response.status>=500?"uncertain":"failed",
        response:body,
        createdAt:existing?.createdAt||new Date().toISOString(),
        updatedAt:new Date().toISOString(),
      });
    }
    return response;
    });
  }catch(error){return errorResponse(error);}
}; }
export default createIdempotentPosSaleHandler();

export const config={rateLimit:{windowLimit:20,windowSize:60,aggregateBy:["ip"]}};
