import {meter} from '../lib/factory-meter.mjs'
import { withBookingLock } from "../lib/booking-lock.mjs";
import { publicationReview } from "../lib/publication-review.mjs";
import crypto from "node:crypto";
import { admin } from "@netlify/identity";
import { assertSameOrigin, errorResponse } from "../lib/client-auth.mjs";
import {
  clientAssetStore,
  clientSiteStore,
  getClientSiteBySlug,
  normalizeEmail,
  saveClientSite,
  sitesForEmail,
  slugify,
} from "../lib/client-store.mjs";
import { builderDraftAssetStore, safeFileName } from "../lib/builder-assets.mjs";
import { cleanText } from "../lib/platform-utils.mjs";
import { sanitizeBuilderRequest } from "../lib/builder-request.mjs";
import {copyBuilderDraftAsset} from "../lib/builder-media.mjs";
import { createComplimentaryServicePlan } from "../lib/subscription-billing.mjs";

async function findIdentityUser(email) {
  for (let page = 1; page <= 20; page += 1) {
    const users = await admin.listUsers({ page, perPage: 500 });
    const match = users.find((candidate) => normalizeEmail(candidate.email) === email);
    if (match) return match;
    if (users.length < 500) break;
  }
  return null;
}


function pendingSubscriptionPlan() {
  return {
    code: "webfactory-saas",
    name: "WebFactory Commerce Platform",
    billingModel: "subscription",
    billingStatus: "pending_activation",
    subscriptionStatus: "not_started",
    migrationEligible: false,
    trialStartedAt: "",
    trialEndsAt: "",
    currentPeriodEnd: "",
    cancelAtPeriodEnd: false,
    stripeCustomerId: "",
    stripeSubscriptionId: "",
  };
}

const inviteHash = (token) => crypto.createHash("sha256").update(String(token || "")).digest("hex");

export default async (req) => {
  if (req.method !== "POST") {
    return Response.json({ ok: false, message: "Method not allowed." }, { status: 405 });
  }
  try {
    assertSameOrigin(req);
    const payload = await req.json().catch(() => {
      throw Object.assign(new Error("Invalid request payload."), { status: 400 });
    });
    let order;
    try {
      order = sanitizeBuilderRequest(payload);
    } catch (error) {
      throw Object.assign(error, { status: 400 });
    }
    const review = publicationReview(payload, order);
    const copyDraftAsset=(assetKey,siteId,label,audio=false)=>!assetKey?Promise.resolve(""):copyBuilderDraftAsset({
      draftStore:builderDraftAssetStore(),assetStore:clientAssetStore(),assetKey,draftId:order.draftId,siteId,label:safeFileName(label,"asset"),audio,
    });
    const ownerEmail = normalizeEmail(order.client.email);
    return await withBookingLock(clientSiteStore(), `builder-creation-locks/${inviteHash(ownerEmail)}.json`, async()=>{
    const complimentaryInviteToken = cleanText(payload.complimentaryInviteToken, 200);
    const trialInviteToken = cleanText(payload.trialInviteToken, 200);
    let complimentaryInvite = null;
    let trialInvite = null;
    if (complimentaryInviteToken && trialInviteToken) {
      throw Object.assign(new Error("Use one invitation link at a time."), { status: 400 });
    }
    if (complimentaryInviteToken) {
      complimentaryInvite = await clientSiteStore().get(`complimentary-invites/${inviteHash(complimentaryInviteToken)}.json`, { type: "json" });
      const expired = !complimentaryInvite?.expiresAt || new Date(complimentaryInvite.expiresAt).getTime() <= Date.now();
      if (!complimentaryInvite || !["pending","redeemed"].includes(complimentaryInvite.status) || (complimentaryInvite.status==="pending"&&expired)) {
        throw Object.assign(new Error("This complimentary invitation is invalid or expired."), { status: 403 });
      }
      if (normalizeEmail(complimentaryInvite.email) !== ownerEmail) {
        throw Object.assign(new Error("Use the email address that received the complimentary invitation."), { status: 403 });
      }
    }
    if (trialInviteToken) {
      trialInvite = await clientSiteStore().get(`trial-invites/${inviteHash(trialInviteToken)}.json`, { type: "json" });
      const expired = !trialInvite?.expiresAt || new Date(trialInvite.expiresAt).getTime() <= Date.now();
      if (!trialInvite || !["pending","redeemed"].includes(trialInvite.status) || (trialInvite.status==="pending"&&expired)) {
        throw Object.assign(new Error("This trial invitation is invalid or expired."), { status: 403 });
      }
      if (normalizeEmail(trialInvite.email) !== ownerEmail) {
        throw Object.assign(new Error("Use the email address that received the trial invitation."), { status: 403 });
      }
    }
    const requestedSlug = slugify(payload.slug || order.business.name);
    const existingForEmail = (await sitesForEmail(ownerEmail)).filter(site=>site.members?.some(member=>member.role==="owner"&&normalizeEmail(member.email)===ownerEmail&&!member.revokedAt&&!member.suspendedAt&&!["revoked","suspended"].includes(member.status)));
    const reusable = existingForEmail.find((site) =>
      site.sourceDraftId === order.draftId || site.slug === requestedSlug
    );
    const slugOwner = await getClientSiteBySlug(requestedSlug);

    if (slugOwner && normalizeEmail(slugOwner.members?.find((member) => member.role === "owner")?.email) !== ownerEmail) {
      throw Object.assign(new Error("That website link is already in use."), { status: 409 });
    }
    if (existingForEmail.length >= 3 && !reusable) {
      throw Object.assign(new Error("This account already has the maximum number of setup requests. Contact WebFactory to add another business."), { status: 409 });
    }

    let site = reusable || slugOwner;
    if(site&&site.sourceDraftId!==order.draftId&&order.business.motionAssetKeys)
      throw Object.assign(Error('This address already belongs to another draft. Edit the existing site in the dashboard or choose another address.'),{status:409});
    const redeemed=complimentaryInvite?.status==="redeemed"?complimentaryInvite:trialInvite?.status==="redeemed"?trialInvite:null;
    if(redeemed&&(!site||redeemed.siteId!==site.siteId||site.sourceDraftId!==order.draftId)){
      throw Object.assign(new Error("This invitation has already been used."), {status:403});
    }
    const identityUser = await findIdentityUser(ownerEmail);
    const confirmedIdentity=identityUser?.id&&(identityUser.confirmedAt||identityUser.confirmed_at);
    if (!site) {
      const now = new Date().toISOString();
      const siteId = `site-${crypto.randomUUID()}`;
      const logoAssetKey = await copyDraftAsset(order.business.logoAssetKey, siteId, "logo");
      const heroAssetKey = await copyDraftAsset(order.business.heroAssetKey, siteId, "hero");
      const motionAssetKeys=order.business.motionAssetKeys?{}:null;
      for(const [slot,key] of Object.entries(order.business.motionAssetKeys||{})){
        motionAssetKeys[slot]=await copyDraftAsset(key,siteId,'motion-'+slot);
        if(!motionAssetKeys[slot])throw Object.assign(Error('Cover upload incomplete.'),{status:400});
      }
      const galleryAssetKeys = [];
      for (const [index, asset] of (order.business.galleryAssets || []).slice(0,100).entries()) {
        const key = await copyDraftAsset(asset.assetKey, siteId, `gallery-${index + 1}`);
        if (key) galleryAssetKeys.push(key);
      }
      const catalog = [];
      for (const item of order.catalog) {
        catalog.push({
          ...item,
          active: true,
          inventory: item.type === "product" ? null : undefined,
          bufferMinutes: 0,
          imageAssetKey: await copyDraftAsset(item.imageAssetKey, siteId, `catalog-${item.id}`),
        });
      }
      const employees = await Promise.all(order.team.map(async(member) => ({
        ...member,
        active: true,
        photoAssetKey:await copyDraftAsset(member.photoAssetKey,siteId,"employee-"+member.id),
        calendarId: "",
        dailyLimit: 8,
        schedule: member.schedule || order.hours,
        timeOff: [],
      })));
      const music={...order.music,tracks:await Promise.all(order.music.tracks.map(async track=>({id:track.id,title:track.title,audioKey:await copyDraftAsset(track.audioAssetKey,siteId,"track",true),coverKey:await copyDraftAsset(track.coverAssetKey,siteId,"track-cover")})))};
      site = await saveClientSite({
        siteId,
        publicationReview: review,
        sourceDraftId: order.draftId,
        slug: requestedSlug,
        status: complimentaryInvite ? "active" : "setup_pending",
        createdAt: now,
        updatedAt: now,
        revision: 1,
        members: [{ email: ownerEmail, role: "owner", ...(confirmedIdentity?{userId:identityUser.id}:{pendingOwnerRegistration:true}) }],
        business: { ...order.business, logoAssetKey, heroAssetKey, motionAssetKeys, galleryAssetKeys, galleryAssets:galleryAssetKeys.map(assetKey=>({assetKey})) },
        design: { ...order.design },
        features: { ...order.features },
        catalog,
        employees,
        music,
        hours: order.hours,
        paymentRules: {
          ...order.payments,
          stripeConnectedAccountId: "",
          stripeCapabilityStatus: "not_started",
        },
        googleCalendar: { connected: false, calendarEmail: "", connectedAt: "", employeeCalendars: {} },
        businessEmail: { provider: "", connected: false, connectedEmail: "", connectedAt: "", disconnectedAt: "" },
        settings: { locale: payload.locale === "es" ? "es" : "en", timezone: "America/Puerto_Rico", currency: "usd" },
        servicePlan: complimentaryInvite ? createComplimentaryServicePlan({ grantedBy: complimentaryInvite.grantedBy || "webfactory-admin", note: "Email-only complimentary invitation" }) : pendingSubscriptionPlan(),
      });
      await meter.created()
    }

    if (complimentaryInvite?.status==="pending") {
      if (site.servicePlan?.billingModel !== "complimentary") {
        site = await saveClientSite({
          ...site,
          status: "active",
          updatedAt: new Date().toISOString(),
          revision: Number(site.revision || 0) + 1,
          servicePlan: createComplimentaryServicePlan({
            grantedBy: complimentaryInvite.grantedBy || "webfactory-admin",
            note: "Email-only complimentary invitation",
          }),
        });
      }
      await clientSiteStore().setJSON(`complimentary-invites/${inviteHash(complimentaryInviteToken)}.json`, {
        ...complimentaryInvite,
        status: "redeemed",
        redeemedAt: new Date().toISOString(),
        siteId: site.siteId,
      });
    }

    if (trialInvite?.status==="pending") {
      await clientSiteStore().setJSON(`trial-invites/${inviteHash(trialInviteToken)}.json`, {
        ...trialInvite,
        status: "redeemed",
        redeemedAt: new Date().toISOString(),
        siteId: site.siteId,
      });
    }
    // Only remove staged assets after the site and any invitation redemption are committed.
    const stagedKeys=[...Object.values(order.business.motionAssetKeys||{}),order.business.logoAssetKey,order.business.heroAssetKey,...order.business.galleryAssets.map(row=>row.assetKey),...order.catalog.map(row=>row.imageAssetKey),...order.team.map(row=>row.photoAssetKey),...order.music.tracks.flatMap(row=>[row.audioAssetKey,row.coverAssetKey])].filter(Boolean);
    await Promise.allSettled([...new Set(stagedKeys)].map(key=>builderDraftAssetStore().delete(key)));
    const origin = new URL(req.url).origin;
    return Response.json({
      ok: true,
      siteId: site.siteId,
      slug: site.slug,
      status: site.status,
      publicUrl: `${origin}/sites/${site.slug}`,
      portalUrl: `${origin}/client-admin?onboarding=1`,
      registrationRequired: true,
      accessEmailSent: false,
      accessType: complimentaryInvite ? "complimentary" : "trial",
    }, { headers: { "Cache-Control": "no-store" } });
    });
  } catch (error) {
    return errorResponse(error);
  }
};

export const config = {
  rateLimit: {
    windowLimit: 5,
    windowSize: 180,
    aggregateBy: ["ip"],
  },
};

