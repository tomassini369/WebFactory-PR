import {orderTable} from '../../shared/tables.mjs';
import {hasRepeatedLine,pricedLine,unitsOf} from '../../shared/modifiers.mjs';
import {routeKitchenTicket} from '../../shared/kitchen-stations.mjs'
import {quoteSaleDiscount} from '../lib/sale-discount.mjs';
import {manualSplit} from '../lib/manual-split.mjs';
import {reviewVisitUrl} from '../lib/review-experiences.mjs';
import {catalogPriceCents} from '../lib/catalog-price.mjs';
import {assertPosLocation} from "../lib/commercial-access.mjs";
import { requirePosAdjustments, saleProfessional } from '../lib/pos-permissions.mjs';
import { requireCashierPos } from '../lib/pos-operations.mjs';
import { applyCustomerTransaction } from '../lib/customer-transactions.mjs';
import { applyStockOperation,projectStockMovements } from '../lib/inventory-operations.mjs';
import { withBookingLock } from "../lib/booking-lock.mjs";
import crypto from "node:crypto";
import { assertSameOrigin, errorResponse, requireSiteCapability } from "../lib/client-auth.mjs";
import { clientCommerceStore, commerceKey, getClientSite } from "../lib/client-store.mjs";
import { cleanText, validEmail } from "../lib/platform-utils.mjs";
import { calculateTax, createReceiptRecord } from "../lib/webfactory-v3-domain.mjs";
import { putV3Record } from "../lib/webfactory-v3-store.mjs";
import { sendCustomerCommerceEmail, sendBusinessCommerceEmail } from "../lib/client-notifications.mjs";

export function createPosSaleHandler({ authorize = requireSiteCapability, getStore = clientCommerceStore } = {}) { return async (req) => {
  try {
    if (req.method !== "POST") return Response.json({ ok: false, message: "Method not allowed." }, { status: 405 });
    assertSameOrigin(req);
    const payload = await req.json();
    let { site, user, membership } = await authorize(payload.siteId, "pos");
    assertPosLocation(site,membership,payload);
    if (!['owner','admin'].includes(membership?.role) && membership?.permissions?.collect !== true) throw Object.assign(new Error('Collection permission required / Se requiere permiso de cobro.'),{status:403});
    requirePosAdjustments(membership,payload);
    const employeeId=saleProfessional(site,membership,payload);
    const tableNumber=orderTable(site,payload.tableNumber);
    await requireCashierPos(site.siteId, getStore());
    return await withBookingLock(clientCommerceStore(), `locks/commerce/${site.siteId}`, async () => {
    site = await getClientSite(site.siteId);

    const requested = Array.isArray(payload.items) ? payload.items.slice(0, 50) : [];
    if (!requested.length) throw Object.assign(new Error("Add at least one item to the sale."), { status: 400 });

  if (hasRepeatedLine(requested)) throw Object.assign(new Error("Use unique catalog items and quantities between 1 and 20."), { status: 400 });
  for (const entry of requested) {
    const quantity = Number(entry.quantity ?? 1);
    if (!entry.id || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      throw Object.assign(new Error("Use unique catalog items and quantities between 1 and 20."), { status: 400 });
    }
  }
    const items = requested.map((entry) => {
      const item = (site.catalog || []).find((candidate) => candidate.id === entry.id && candidate.active !== false);
      if (!item) throw Object.assign(new Error("A selected item is unavailable."), { status: 409 });
      const quantity = Math.max(1, Math.min(100, Math.floor(Number(entry.quantity || 1))));
      if (item.type === "product" && item.trackInventory && item.inventory !== null && item.inventory !== undefined) {
        const available = Number(item.inventory || 0);
        if (!item.allowBackorder && unitsOf(requested, item.id) > available) {
          throw Object.assign(new Error(`${item.name || "Item"} does not have enough inventory.`), { status: 409 });
        }
      }
      catalogPriceCents(item.price);
      return {
        id: item.id,
        ...pricedLine(item, entry),
        quantity,
        taxable: item.taxable !== false,
        taxRateOverride: item.taxRateOverride ?? null,
      };
    });

    for (const field of ['discountCents','tipCents']) {
      if (payload[field] !== undefined && (!Number.isSafeInteger(Number(payload[field])) || Number(payload[field]) < 0)) throw Object.assign(new Error('Discount and tip must be nonnegative integer cents.'), {status:400});
    }
    if (items.some(item => !Number.isSafeInteger(item.unitAmount))) throw Object.assign(new Error('Catalog price is invalid.'), {status:409});
    const subtotal = items.reduce((sum, item) => sum + item.unitAmount * item.quantity, 0);
    const saleDiscount = await quoteSaleDiscount(clientCommerceStore(), site, payload, {subtotal, customer:payload.customer});
    const discount = saleDiscount.cents;
    const tip = Math.max(0, Math.round(Number(payload.tipCents || 0)));
    const discountedBase = Math.max(0, subtotal - discount);

    let tax = 0;
    if (subtotal > 0) {
      for (const item of items) {
        const lineGross = item.unitAmount * item.quantity;
        const ratio = subtotal ? lineGross / subtotal : 0;
        const lineAfterDiscount = Math.max(0, Math.round(discountedBase * ratio));
        const result = calculateTax({
          amountCents: lineAfterDiscount,
          taxable: item.taxable,
          taxRateOverride: item.taxRateOverride,
          config: site.taxConfig || {},
        });
        tax += Number(result.taxCents || 0);
      }
    }

    const total = Math.max(0, discountedBase + (site.taxConfig?.pricesIncludeTax ? 0 : tax) + tip);
    if (!Number.isSafeInteger(total)) throw Object.assign(new Error('Sale total is invalid.'), {status:400});
    const paymentMethod = ["cash","manual_ath","other","cash_ath"].includes(payload.paymentMethod) ? payload.paymentMethod : "cash";
    const transactionId = `txn_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const customer = {
      name: cleanText(payload.customer?.name, 180),
      email: cleanText(payload.customer?.email, 320).toLowerCase(),
      phone: cleanText(payload.customer?.phone, 80),
      reviewOptIn: payload.customer?.reviewOptIn === true,
    };
    if (customer.email && !validEmail(customer.email)) throw Object.assign(new Error("Customer email is invalid."), { status: 400 });

    let customerId = '';
    const record = {
      transactionId,
      inventoryProtocol:1,
      posAttemptId:cleanText(payload.saleAttemptId,120).replace(/[^a-zA-Z0-9_-]/g,''),
      posAttemptFingerprint:crypto.createHash('sha256').update(JSON.stringify({items:payload.items,customer:payload.customer,discountCents:payload.discountCents,tipCents:payload.tipCents,paymentMethod:payload.paymentMethod,
        ...(payload.paymentMethod === 'cash_ath' ? {cashCents:payload.cashCents, athCents:payload.athCents} : {}),...(payload.employeeId?{employeeId:payload.employeeId}:{}),...(payload.couponCode?{couponCode:payload.couponCode}:{}),...(payload.points?{points:payload.points}:{}),...(payload.tableNumber?{tableNumber:payload.tableNumber}:{})})).digest('hex'),
      siteId: site.siteId,
      locationId:cleanText(payload.locationId,120),
      kind: "order",
      source: "pos",
      customer,
      customerId,
      items: items.map(({ taxable, taxRateOverride, ...item }) => item),
      subtotal,
      discounts: discount,
      tax,
      tip,
      amountTotal: total,
      currency: "usd",
      paymentMethod,
      ...manualSplit(payload, total),
      paymentStatus: "paid_in_person",
      status: "completed",
      paidAt: now,
      completedAt: now,
      createdAt: now,
      updatedAt: now,
      ...saleDiscount.record,...(employeeId?{employeeId}:{}),...(tableNumber?{tableNumber}:{}),createdById:user.id,createdBy: cleanText(user.email || user.id, 320),
    };

    if(tableNumber||site.kitchenRouting?.enabled===true){
      const ticket=routeKitchenTicket(site,{...record,kitchenStatus:'received',queueNumber:'Q'+Date.parse(now)})
      if(tableNumber||ticket.kitchenWork)Object.assign(record,ticket)
    }

    await saleDiscount.hold({subtotal,customer,transactionId});
    // Persist the transaction before the stock side effect so an interrupted
    // sale still has a reference for administrative recovery.
    await clientCommerceStore().setJSON(commerceKey(site.siteId,'pos-processing',transactionId),{transactionId});
    await clientCommerceStore().setJSON(commerceKey(site.siteId,'transactions',transactionId),{...record,status:'processing'});
    const applied=await applyStockOperation(site.siteId,{kind:'sale',referenceId:transactionId,items,reason:'pos_sale'});
    await projectStockMovements(site.siteId,applied.operation,clientCommerceStore());
    if(customer.email||customer.phone){const profile=await applyCustomerTransaction(site.siteId,record);customerId=profile.customerId;record.customerId=customerId;}
    record.inventoryAppliedAt=applied.operation.appliedAt;
    record.inventoryOperationId=applied.operation.id;

    const receipt = createReceiptRecord({ siteId: site.siteId, transaction: record });
    await putV3Record(site.siteId, "receipts", receipt.receiptId, receipt);
    record.receiptId = receipt.receiptId;

    if (customer.email) {
      try {
        await sendCustomerCommerceEmail(site, record);
        record.customerEmailSent = true;
      } catch (error) {
        console.error("pos-customer-email", transactionId, error?.message || error);
      }
    }
    if (site.business?.email) {
      try {
        await sendBusinessCommerceEmail(site, record);
        record.businessEmailSent = true;
      } catch (error) {
        console.error("pos-business-email", transactionId, error?.message || error);
      }
    }

    const reviewSettings = site.reviewSettings || {};
    if (reviewSettings.enabled && reviewSettings.includeOrders !== false && customer.email) {
      const reviewRequestId = `review-${crypto.randomUUID()}`;
      await putV3Record(site.siteId, "review-requests", reviewRequestId, {
        reviewRequestId,
        siteId: site.siteId,
      locationId:cleanText(payload.locationId,120),
        transactionId,
        kind: "order",
        customer: { name: customer.name || "", email: customer.email, reviewOptIn: customer.reviewOptIn === true },
        verifiedExperience: true,
          reviewUrl: reviewVisitUrl(site.siteId,'order',transactionId),
        status: "pending",
        dueAt: new Date(Date.now() + Math.max(0, Number(reviewSettings.delayHours ?? 2)) * 3600000).toISOString(),
        createdAt: now,
        updatedAt: now,
      });
      record.reviewRequestId = reviewRequestId;
    }

    await clientCommerceStore().setJSON(commerceKey(site.siteId, "orders", transactionId), record);
    await clientCommerceStore().setJSON(commerceKey(site.siteId, "transactions", transactionId), record);

    if(!record.posAttemptId)await clientCommerceStore().delete(commerceKey(site.siteId,'pos-processing',transactionId));
    return Response.json({ ok: true, record, receiptId: receipt.receiptId }, { headers: { "Cache-Control": "no-store" } });
    });
  } catch (error) {
    return errorResponse(error);
  }
}; }
export default createPosSaleHandler();
