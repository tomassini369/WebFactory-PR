import {assertOwnPosRecord} from "../lib/commercial-access.mjs";
import { errorResponse, requireSiteCapability } from "../lib/client-auth.mjs";
import { confirmStripeCheckout } from "../lib/checkout-confirmation.mjs";
import { clientCommerceStore, commerceKey } from "../lib/client-store.mjs";
import { payLinkClosed } from "../lib/pay-link.mjs";
import { cleanText } from "../lib/platform-utils.mjs";

export default async(req)=>{
  try{
    if(req.method!=="GET")return Response.json({ok:false,message:"Method not allowed."},{status:405});
    const url=new URL(req.url);
    const siteId=cleanText(url.searchParams.get("siteId"),120);
    const transactionId=cleanText(url.searchParams.get("transactionId"),160);
    const {site,membership,user}=await requireSiteCapability(siteId,"pos");
    const read=async()=>await clientCommerceStore().get(commerceKey(site.siteId,"orders",transactionId),{type:"json"})||await clientCommerceStore().get(commerceKey(site.siteId,"transactions",transactionId),{type:"json"});
    let record=await read();
    if(!record||!["pos_remote","pos"].includes(record.source))throw Object.assign(new Error("POS transaction not found."),{status:404});
    assertOwnPosRecord(site,membership,user,record);
    if(await confirmStripeCheckout(record))record=await read();
    return Response.json({ok:true,transaction:{transactionId:record.transactionId,manualCents:record.manualCents,splitMethod:record.splitMethod,paymentStatus:record.paymentStatus,status:payLinkClosed(record)?"expired":record.status,buyerPaying:Boolean(record.payLinkHash&&record.status!=="awaiting_buyer"),receiptId:record.receiptId||"",amountTotal:Number(record.amountTotal||0)}},{headers:{"Cache-Control":"no-store"}});
  }catch(error){return errorResponse(error);}
};
