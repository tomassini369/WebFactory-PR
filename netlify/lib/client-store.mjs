import {normalizePageStyle,withPageStyle} from '../../shared/page-styles.mjs';
import {cleanPageCustom} from '../../shared/page-custom.mjs';
import {tableCount} from '../../shared/tables.mjs';
import { placedPoint } from '../../shared/public-business-point.mjs';
import {withoutStorefront} from '../../shared/service-mode.mjs'
import {storefrontFulfillmentSettings} from '../../shared/storefront-fulfillment.mjs';
import {publicCarousels,eligibleMembers} from '../../shared/page-carousels.mjs';
import {withReviewExperiences} from './review-experiences.mjs';
import {withCustomerActivity} from './customer-activity-index.mjs';
import {withV3RecordIndex} from './v3-record-index.mjs';
import {teamPhotoUrl} from "../../shared/team-photo.mjs";
import {isBasicMembership} from "../../shared/membership-plans.mjs";
import {publicSiteMusic} from "../../shared/site-music.mjs";
import {normalizeSocialLinks} from "../../shared/social-links.mjs";
import {withOrderTurnIndex} from './order-turn-index.mjs';
import {indexedCommerceStore} from './booking-date-index.mjs';
import { availableInventory, reservedQuantity } from './inventory-availability.mjs';
import crypto from "node:crypto";
import {currentIndexedSites,repairMemberIndex,changedMembershipEmails} from "./member-index.mjs";
import { claimPublicSiteSlug, renamePublicSiteSlug } from "./client-site-slug.mjs";
import { getStore } from "@netlify/blobs";
import { previewStore } from "./preview-store.mjs";
import { cleanText } from "./platform-utils.mjs";
import {normalizeTemplateOverrides} from '../../shared/template-overrides.mjs';
import {readSiteComposition,publicSiteComposition,prepareCompositionForSave} from './native-composition-persistence.mjs';

function isProduction() {
  return globalThis.Netlify?.context?.deploy?.context === "production";
}

function scopedStore(name) {
  if (isProduction()) return getStore(name, { consistency: "strong" });
  // Branch deploys and local runs keep a store per deploy.
  return previewStore(name, globalThis.Netlify?.context?.deploy?.context === "deploy-preview" ? undefined : "");
}

export const clientSiteStore = () => scopedStore("webfactory-client-sites");
export const clientAssetStore = () => scopedStore("webfactory-client-assets");
export const clientOrderTurnIndexStore = () => scopedStore("webfactory-order-turn-index");
export const clientCommerceStore = () => withCustomerActivity(withReviewExperiences(indexedCommerceStore(withOrderTurnIndex(withV3RecordIndex(scopedStore("webfactory-client-commerce")), clientOrderTurnIndexStore))));
export const clientEventStore = () => scopedStore("webfactory-client-events");
export const clientBackupStore = () => scopedStore("webfactory-client-backups");
export const clientOAuthStore = () => scopedStore("webfactory-client-oauth");

export function normalizeSiteDesign(design = {}) {
  const templateSlug = cleanText(design.templateSlug, 80);
  return readSiteComposition(withPageStyle({
    ...design,
    mode: design.mode || (templateSlug ? "template_base" : "custom"),
    templateSlug,
    templateCategory: cleanText(design.templateCategory, 180),
    templateName: cleanText(design.templateName, 220),
    templateRoute: templateSlug
      ? cleanText(design.templateRoute, 500) || `/templates/${templateSlug}`
      : "",
    preserveTemplateStructure: Boolean(design.preserveTemplateStructure ?? templateSlug),
  }));
}

export function normalizeEmail(value) {
  return cleanText(value, 320).toLowerCase();
}

export function emailHash(value) {
  return crypto.createHash("sha256").update(normalizeEmail(value)).digest("hex");
}

export function slugify(value, fallback = "business") {
  const slug = String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return slug || fallback;
}

export function siteKey(siteId) {
  return `sites/${cleanText(siteId, 120)}.json`;
}

export async function getClientSite(siteId) {
  if (!siteId) return null;
  const site = await clientSiteStore().get(siteKey(siteId), { type: "json" });
  return site ? {...site, revision:Number(site.revision||0), design: normalizeSiteDesign(site.design || {})} : null;
}

export async function getClientSiteBySlug(slug) {
  const pointer = await clientSiteStore().get(`slugs/${slugify(slug)}.json`, { type: "json" });
  return pointer?.siteId ? getClientSite(pointer.siteId) : null;
}

function themeSnapshot(design){
  if(!design)return null;
  const {templateSlug='',templateName='',templateCategory='',style='Modern',primary='#0B1529',secondary='#3C86F6'}=design;
  if(!['Modern','Luxury','Minimal','Bold'].includes(style)||![primary,secondary].every(v=>/^#[a-f0-9]{6}$/i.test(v))||
     (templateSlug&&!/^[a-z0-9-]{1,80}$/.test(templateSlug)))return null;
  const {composition}=readSiteComposition(design);
  return {templateSlug,templateName,templateCategory,style,primary,secondary,templateOverrides:normalizeTemplateOverrides(design.templateOverrides),...(normalizePageStyle(design.pageStyle,templateSlug)?{pageStyle:design.pageStyle}:{}),...(cleanPageCustom(design.custom)?{custom:cleanPageCustom(design.custom)}:{}),...(composition?{composition}:{})};
}

export async function saveClientSite(site) {
  if (!site?.siteId || !site?.slug) throw new Error("Client site requires siteId and slug.");
  const store=clientSiteStore();
  const previous=await store.getWithMetadata(siteKey(site.siteId),{type:'json'});
  if(site.design)site={...site,design:prepareCompositionForSave(site.design,previous?.data?.design)};
  if(previous){
    if(!previous.etag)throw Object.assign(new Error('Business concurrency metadata unavailable.'),{status:503});
    if(Number(site.revision)!==Number(previous.data.revision||0)+1)throw Object.assign(new Error('Business changed. Reload before saving.'),{status:409});
    // A bounded, server-owned history of theme changes, never assets or customer data.
    const history=previous.data.themeHistory||[];
    const before=themeSnapshot(previous.data.design);
    const after=themeSnapshot(site.design);
    const changed=before&&after&&JSON.stringify(before)!==JSON.stringify(after);
    if(changed||history.length)site={...site,themeHistory:changed?
      [{revision:previous.data.revision||0,at:new Date().toISOString(),theme:before},...history].slice(0,10):history};
    else if(site.themeHistory){site={...site};delete site.themeHistory;}
    // Operation markers are server-owned and cannot be erased by another edit.
    site={...site,...(previous.data.stockOperations?{stockOperations:previous.data.stockOperations}:{})};
    if(previous.data.stockReservations)site={...site,stockReservations:previous.data.stockReservations};
    if(previous.data.inventoryArchive)site={...site,inventoryArchive:previous.data.inventoryArchive};
    else if(site.inventoryArchive)throw Object.assign(new Error('Inventory archive metadata is server-owned.'),{status:400});
    for(const reservation of Object.values(previous.data.stockReservations||{})){
      if(reservation.state!=='held')continue;
      for(const line of reservation.lines||[]){
        const item=(site.catalog||[]).find(item=>item.id===line.id);
        if(!item||item.type!=='product'||!item.trackInventory||item.inventory==null||(!item.allowBackorder&&Number(item.inventory)<reservedQuantity(previous.data,line.id)))throw Object.assign(new Error('Resolve active stock reservations before changing this product.'),{status:409});
      }
    }
  }else if(site.stockOperations||site.stockReservations||site.inventoryArchive)throw Object.assign(new Error('Inventory markers cannot be supplied when creating a business.'),{status:400});
  // All site writers respect existing aliases, including provisioning and edits.
  const indexedEmails=changedMembershipEmails(previous?.data?.members||[],site.members||[]);
  for(const email of indexedEmails)await repairMemberIndex(store,site.siteId,email);
  await claimPublicSiteSlug(store, site.siteId, slugify(site.slug));
  const saved=await store.setJSON(siteKey(site.siteId),site,previous?{onlyIfMatch:previous.etag}:{onlyIfNew:true});
  if(!saved.modified)throw Object.assign(new Error('Business changed. Reload before saving.'),{status:409});
  for(const email of indexedEmails){try{await repairMemberIndex(store,site.siteId,email)}catch{ /* Canonical membership authorizes; seeded index preserves discoverability. */ }}
  return site;
}

export async function patchClientSite(siteId, patch, {expectedRevision} = {}) {
  const current = await getClientSite(siteId);
  if (!current) throw new Error("Client site was not found.");
  if(expectedRevision!==undefined&&Number(expectedRevision)!==Number(current.revision||0))throw Object.assign(new Error('Business changed. Reload before saving.'),{status:409});
  return saveClientSite({
    ...current,
    ...patch,
    revision: Number(current.revision || 0) + 1,
    updatedAt: new Date().toISOString(),
  });
}

export async function renameClientSiteSlug(siteId, requestedSlug, expectedRevision) {
  return renamePublicSiteSlug({
    siteId, requestedSlug, expectedRevision,
    loadSite: getClientSite, patchSite: patchClientSite, store: clientSiteStore(),
  });
}

export async function sitesForEmail(email) {
  return (await currentIndexedSites(clientSiteStore(),email)).map(site=>({...site,revision:Number(site.revision||0),design:normalizeSiteDesign(site.design||{})}));
}

export function publicTeamMembers(site) {
  return eligibleMembers(site);
}

export function publicClientSite(site) {
  if (!site) return null;
  const basic=isBasicMembership(site);
  const hideLocation=withoutStorefront(site.business?.serviceMode)
  return {
    siteId: site.siteId,
    slug: site.slug,
    status: site.status,
    revision: site.revision,
    business: {
      policies: site.business?.policies || {},
      name: site.business?.name || "",
      nameEn: site.business?.nameEn || site.business?.name || "",
      nameEs: site.business?.nameEs || "",
      category: site.business?.category || "",
      description: site.business?.description || "",
      descriptionEn: site.business?.descriptionEn || site.business?.description || "",
      descriptionEs: site.business?.descriptionEs || "",
      phone: site.business?.phone || "",
      whatsapp: site.business?.whatsapp || "",
      email: site.business?.email || "",
      address: hideLocation?"":site.business?.address || "",
      mapsUrl: hideLocation?"":site.business?.mapsUrl || "",
      ...(!hideLocation && placedPoint(site.business?.point) ? { point: placedPoint(site.business.point) } : {}),
      locations: (site.business?.locations || []).filter((location) => location.active !== false).map((location) => ({ id: location.id, name: location.name, address: hideLocation?"":location.address, phone: location.phone, mapsUrl: hideLocation?"":location.mapsUrl, ...(!hideLocation && placedPoint(location.point) ? { point: placedPoint(location.point) } : {}), hours: location.hours || {} })),
      ...(Array.isArray(site.business?.socialLinks) ? {socialLinks:normalizeSocialLinks(site.business.socialLinks)} : {}),
      instagram: site.business?.instagram || "",
      facebook: site.business?.facebook || "",
      x: site.business?.x || "",
      logoUrl: site.business?.logoAssetKey
        ? `/.netlify/functions/client-asset?siteId=${encodeURIComponent(site.siteId)}&key=${encodeURIComponent(site.business.logoAssetKey)}`
        : "",
      ...(site.business?.motionAssetKeys?{motionUrls:Object.fromEntries(Object.entries(site.business.motionAssetKeys).map(([slot,key])=>
        [slot,'/.netlify/functions/client-asset?siteId='+encodeURIComponent(site.siteId)+'&key='+encodeURIComponent(key)]))}:{}),
      heroUrl: site.business?.heroAssetKey
        ? `/.netlify/functions/client-asset?siteId=${encodeURIComponent(site.siteId)}&key=${encodeURIComponent(site.business.heroAssetKey)}`
        : "",
      aboutUrls: (site.business?.aboutAssetKeys||[]).map(key=>key
        ? `/.netlify/functions/client-asset?siteId=${encodeURIComponent(site.siteId)}&key=${encodeURIComponent(key)}` : ''),
      carousels:publicCarousels(site),
      galleryLayout: site.business?.galleryLayout,
      hiddenSections: site.business?.hiddenSections || [],
      galleryUrls: Array.isArray(site.business?.galleryAssetKeys)
        ? site.business.galleryAssetKeys.map((key) => `/.netlify/functions/client-asset?siteId=${encodeURIComponent(site.siteId)}&key=${encodeURIComponent(key)}`)
        : [],
    },
    design: publicSiteComposition(normalizeSiteDesign(site.design || {})),
    music: publicSiteMusic(site),
    features: { ...site.features, ...(basic?{cart:false}:{}), calendar: Boolean(site.features?.calendar && site.googleCalendar?.connected) },
    catalog: (site.catalog || []).filter((item) => item.active !== false).map((item) => ({
      id: item.id,
      ...(item.variant ? { variant: item.variant } : {}),
      ...(item.modifiers ? { modifiers: item.modifiers } : {}),
      type: item.type,
      name: item.name,
      nameEn: item.nameEn || item.name || "",
      nameEs: item.nameEs || "",
      description: item.description,
      descriptionEn: item.descriptionEn || item.description || "",
      descriptionEs: item.descriptionEs || "",
      price: item.price,
      active: item.active !== false,
      inventory: availableInventory(site,item),
      requiresAppointment: Boolean(item.requiresAppointment),
      duration: Number(item.duration || 0),
      imageUrl: item.imageAssetKey
        ? `/.netlify/functions/client-asset?siteId=${encodeURIComponent(site.siteId)}&key=${encodeURIComponent(item.imageAssetKey)}`
        : "",
    })),
    employees: publicTeamMembers(site).map((member) => ({
      id: member.id,
      name: member.name,
      photoUrl: teamPhotoUrl(site.siteId,member.photoAssetKey),
      role: member.role,
      roleEn: member.roleEn || member.role || "",
      roleEs: member.roleEs || "",
      serviceIds: member.serviceIds || [],
      locationIds: member.locationIds || [],
    })),
    hours: site.hours || {},
    settings: {...(Object.values(storefrontFulfillmentSettings(site)).some(Boolean)?{fulfillment:storefrontFulfillmentSettings(site)}:{}),...(tableCount(site)?{tables:{enabled:true,count:tableCount(site)}}:{}),locale: site.settings?.locale==='es'?'es':'en',timezone: site.settings?.timezone, teamBookingEnabled: site.settings?.teamBookingEnabled === true, waitlistEnabled: !basic && site.settings?.waitlistEnabled === true},
    paymentRules: {
      bookingWithoutPayment: basic,
      methods: basic ? {} : site.paymentRules?.methods || {},
      productPayment: site.paymentRules?.productPayment || "online",
      bookingPayment: basic ? "in_person" : site.paymentRules?.bookingPayment || "full",
      bookingDepositPercent: Number(site.paymentRules?.bookingDepositPercent || 25),
      allowTips: Boolean(site.paymentRules?.allowTips),
      stripeReady: site.paymentRules?.stripeCapabilityStatus === "active",
      stripeAvailable: !basic && Boolean(site.paymentRules?.methods?.stripe && site.paymentRules?.stripeConnectedAccountId),
      athPublicPath: site.paymentRules?.ath?.publicPath || "",
      athReady: !basic && Boolean(site.paymentRules?.methods?.ath && site.paymentRules?.ath?.credentialsConfigured && site.paymentRules?.ath?.credentialVersion),
      inPersonInstructions: site.paymentRules?.inPerson?.instructions || "",
    },
  };
}

export function commerceKey(siteId, kind, id) {
  return `${cleanText(siteId, 120)}/${kind}/${cleanText(id, 160)}.json`;
}

