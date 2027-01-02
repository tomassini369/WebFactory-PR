import {withPageStyle} from '../../shared/page-styles.mjs';
import {cleanHiddenSections,withPageCustom} from '../../shared/page-custom.mjs';
import { placedPoint } from '../../shared/public-business-point.mjs';
import {cleanModifiers} from '../../shared/modifiers.mjs';
import {serviceFields} from '../../shared/service-mode.mjs'
import {motionKeys} from '../lib/restaurant-motion.mjs'
import {normalizeSocialLinks} from "../../shared/social-links.mjs";
import {normalizeTemplateOverrides} from "../../shared/template-overrides.mjs";
import {normalizeHoursWindow, BUSINESS_WEEK, daySchedule} from '../../shared/business-hours.mjs';
import { sanitizePolicies } from "./publication-review.mjs";
import { cleanText, validEmail } from "./platform-utils.mjs";

import {FACTORY_DEPOSIT_PERCENTS,sanitizeDraftMusic} from "../../shared/builder-capabilities.mjs";

import {getNativeTemplate} from "../../shared/template-library.mjs";
import {writeSiteComposition} from './native-composition-persistence.mjs';

function assetRef(value, draftId) {
  const key = cleanText(value, 700);
  if (!key) return "";
  return key.startsWith(`drafts/${draftId}/`) ? key : "";
}

export function sanitizeBuilderRequest(payload) {
  const draftId = cleanText(payload.draftId, 80);
  if (!/^[a-zA-Z0-9-]{20,80}$/.test(draftId)) throw new Error("Invalid draft ID.");

  const raw = payload.orderData || {};
  const b = raw.business || {};
  const d = raw.design || {};
  const client = raw.client || {};
  const catalog = Array.isArray(raw.catalog) ? raw.catalog.slice(0, 100) : [];
  const team = Array.isArray(raw.team) ? raw.team.slice(0, 100) : [];
  const hours = raw.hours && typeof raw.hours === "object" ? raw.hours : {};
  const features = raw.features && typeof raw.features === "object" ? raw.features : {};
  const payments = raw.payments && typeof raw.payments === "object" ? raw.payments : {};
  const methods = payments.methods && typeof payments.methods === "object" ? payments.methods : {};

  const customerEmail = cleanText(client.email || b.email, 320);
  const customerName = cleanText(client.name || b.contactName, 180);
  const businessName = cleanText(b.nameEn || b.name || b.nameEs, 180);
  const requestedTemplateSlug = cleanText(d.templateSlug, 80);
  const template = getNativeTemplate(requestedTemplateSlug);

  if (!businessName) throw new Error("Business name is required.");
  if (!customerName) throw new Error("Customer name is required.");
  if (!validEmail(customerEmail)) throw new Error("A valid customer email is required.");

  const sanitizedCatalog = catalog.map((item, index) => {
    const modifiers = cleanModifiers(item);
    return {
    id: cleanText(item.id || `item-${index + 1}`, 120),
    type: item.type === "service" ? "service" : "product",
    name: cleanText(item.nameEn || item.name || item.nameEs, 220),
    nameEn: cleanText(item.nameEn || item.name, 220),
    nameEs: cleanText(item.nameEs, 220),
    price: Math.max(0, Number(item.price || 0)),
    description: cleanText(item.descriptionEn || item.description || item.descriptionEs, 6000),
    descriptionEn: cleanText(item.descriptionEn || item.description, 6000),
    descriptionEs: cleanText(item.descriptionEs, 6000),
    requiresAppointment: Boolean(item.requiresAppointment),
    duration: Math.max(0, Math.min(1440, Number(item.duration || 0))),
    imageAssetKey: assetRef(item.imageAssetKey, draftId),
    imageName: cleanText(item.imageName, 200),
    imageType: cleanText(item.imageType, 120),
    ...(modifiers ? { modifiers } : {}),
  };});

  const sanitizedTeam = team.map((member, index) => ({
    id: cleanText(member.id || `employee-${index + 1}`, 120),
    name: cleanText(member.name, 180),
    role: cleanText(member.roleEn || member.role || member.roleEs, 180),
    roleEn: cleanText(member.roleEn || member.role, 180),
    roleEs: cleanText(member.roleEs, 180),
    photoAssetKey:assetRef(member.photoAssetKey,draftId),
    ...(member.schedule&&typeof member.schedule==='object'?{schedule:Object.fromEntries(BUSINESS_WEEK.map(day=>[day.es,normalizeHoursWindow(member.schedule[day.es]||{enabled:false,open:'09:00',close:'17:00'})]))}:{}),
    serviceIds: Array.isArray(member.serviceIds)
      ? member.serviceIds.slice(0, 100).map((id) => cleanText(id, 120))
      : [],
  }));

  const sanitizedFeatures = Object.fromEntries(
    Object.entries(features).slice(0, 60).map(([key, value]) => [cleanText(key, 80), Boolean(value)]),
  );

  const sanitizedHours = Object.fromEntries(
    Object.entries(hours).slice(0, 14).map(([day, value]) => [
      cleanText(day, 40),
      normalizeHoursWindow(value),
    ]),
  );

  for(const member of sanitizedTeam){
    if(!member.schedule)continue;
    for(const day of BUSINESS_WEEK){
      const work=daySchedule(member.schedule,day.es),business=daySchedule(sanitizedHours,day.es);
      if(work?.enabled&&(!business?.enabled||work.open<business.open||work.close>business.close))throw new Error("Employee hours must be within business hours.");
    }
  }

  const sanitizedPayments = {
    methods: {
      stripe: Boolean(methods.stripe),
      ath: Boolean(methods.ath),
      inPerson: Boolean(methods.inPerson),
    },
    stripe: {
      connection: "connect",
      accountStatus: payments.stripe?.accountStatus === "existing" ? "existing" : "new",
      checkoutExperience: "hosted",
      settlementCurrency: "usd",
      dynamicPaymentMethods: true,
    },
    ath: {
      accountStatus: payments.ath?.accountStatus === "active" ? "active" : "needs_account",
      publicPath: cleanText(payments.ath?.publicPath, 120),
    },
    inPerson: {
      instructions: cleanText(payments.inPerson?.instructions, 1000),
    },
    productPayment: payments.productPayment === "in_person" && methods.inPerson ? "in_person" : "online",
    bookingPayment: ["full", "deposit", "in_person"].includes(payments.bookingPayment) ? payments.bookingPayment : "full",
    bookingDepositPercent: FACTORY_DEPOSIT_PERCENTS.includes(Number(payments.bookingDepositPercent))
      ? Number(payments.bookingDepositPercent)
      : 25,
    sendCustomerReceipt: payments.sendCustomerReceipt !== false,
    allowTips: Boolean(payments.allowTips),
  };

  if (!Object.values(sanitizedPayments.methods).some(Boolean)) {
    throw new Error("At least one website payment method is required.");
  }
  if (sanitizedPayments.bookingPayment === "in_person" && !sanitizedPayments.methods.inPerson) {
    sanitizedPayments.bookingPayment = "full";
  }

  const music=sanitizeDraftMusic(raw.music,draftId,{design:{templateSlug:template?requestedTemplateSlug:""},business:{category:cleanText(b.category,180)}});
  return {
    draftId,music,
    client: {
      name: customerName,
      email: customerEmail,
      phone: cleanText(client.phone || b.phone, 80),
    },
    business: {
      ...serviceFields(b),
      policies: sanitizePolicies(b.policies),
      ...(cleanHiddenSections(b.hiddenSections).length ? {hiddenSections:cleanHiddenSections(b.hiddenSections)} : {}),
      name: businessName,
      nameEn: cleanText(b.nameEn || b.name, 180),
      nameEs: cleanText(b.nameEs, 180),
      contactName: customerName,
      category: cleanText(b.category, 180),
      description: cleanText(b.descriptionEn || b.description || b.descriptionEs, 6000),
      descriptionEn: cleanText(b.descriptionEn || b.description, 6000),
      descriptionEs: cleanText(b.descriptionEs, 6000),
      phone: cleanText(b.phone, 80),
      whatsapp: cleanText(b.whatsapp, 80),
      email: cleanText(b.email || customerEmail, 320),
      address: cleanText(b.address, 500),
      mapsUrl: cleanText(b.mapsUrl, 1500),
      ...(placedPoint(b.point) ? { point: placedPoint(b.point) } : {}),
      ...(Array.isArray(b.socialLinks) ? {socialLinks:normalizeSocialLinks(b.socialLinks)} : {}),
      instagram: cleanText(b.instagram, 300),
      facebook: cleanText(b.facebook, 500),
      x: cleanText(b.x, 500),
      motionAssetKeys: motionKeys(b.motionAssetKeys,draftId),
      heroAssetKey: assetRef(b.heroAssetKey, draftId),
      heroAssetName: cleanText(b.heroAssetName, 200),
      heroAssetType: cleanText(b.heroAssetType, 120),
      galleryAssets: Array.isArray(b.galleryAssets) ? b.galleryAssets.slice(0,100).map((asset) => ({
        assetKey: assetRef(asset?.assetKey, draftId),
        fileName: cleanText(asset?.fileName, 200),
        contentType: cleanText(asset?.contentType, 120),
      })).filter((asset) => asset.assetKey) : [],
      logoAssetKey: assetRef(b.logoAssetKey, draftId),
      logoAssetName: cleanText(b.logoAssetName, 200),
      logoAssetType: cleanText(b.logoAssetType, 120),
    },
    design: writeSiteComposition(withPageCustom(withPageStyle({
      mode: template ? "template_base" : "custom",
      templateSlug: template ? requestedTemplateSlug : "",
      templateCategory: template?.category || "",
      templateName: template?.name || "",
      templateRoute: template ? `/templates/${requestedTemplateSlug}` : "",
      preserveTemplateStructure: Boolean(template),
      templateOverrides: normalizeTemplateOverrides(d.templateOverrides),
      customLayout: ["split","centered","editorial","showcase"].includes(d.customLayout) ? d.customLayout : "split",
      sectionOrder: Array.isArray(d.sectionOrder) ? d.sectionOrder.filter((section) => ["catalog","team","about","gallery","contact"].includes(section)).slice(0,5) : ["catalog","team","about","gallery","contact"],
      style: ["Modern","Luxury","Minimal","Bold"].includes(d.style) ? d.style : "Modern",
      primary: cleanText(d.primary, 30),
      secondary: cleanText(d.secondary, 30),
    },d.pageStyle),d.custom),d.composition),
    features: sanitizedFeatures,
    catalog: sanitizedCatalog,
    team: sanitizedTeam,
    hours: sanitizedHours,
    payments: sanitizedPayments,
  };
}


