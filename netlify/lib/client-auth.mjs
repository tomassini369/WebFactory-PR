import {noteFailure} from './error-alerts.mjs';
import {membershipAllowsCapability} from "../../shared/membership-plans.mjs";
import {activeMembership, commercialCapabilities, COMMERCIAL_ROLES} from "./commercial-access.mjs";
import { admin as identityAdmin, getUser } from "@netlify/identity";
import { getClientSite, normalizeEmail, sitesForEmail } from "./client-store.mjs";
import { assertSecondFactor, assertBusinessEnrollment } from "./mfa-security.mjs";
import { authorizedAction } from "./internal-action-auth.mjs";
import { assertStaffFactor, staffMember } from "./platform-staff.mjs";

export function assertSameOrigin(req) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin");
  const expected = new URL(req.url).origin;
  if (!origin || origin !== expected) {
    const error = new Error("Invalid request origin.");
    error.status = 403;
    throw error;
  }
}

export async function requireClientUser() {
  // OAuth consent already required portal authentication/MFA. Internal handlers
  // reuse that validated identity; ordinary portal requests retain session/MFA checks.
  const action = authorizedAction();
  if (action) return action.user;
  const user = await getUser();
  if (!user?.email) {
    const error = new Error("Authentication required.");
    error.status = 401;
    throw error;
  }
  await assertSecondFactor(user);
  return user;
}

// Identity can return session claims without the email confirmation timestamp.
export async function requireMarketplaceUser() {
  const user = await requireClientUser();
  if (user.confirmedAt) return user;
  const record = await identityAdmin.getUser(user.id);
  if (record.id !== user.id || !record.email || normalizeEmail(record.email) !== normalizeEmail(user.email)) {
    throw Object.assign(new Error("Unable to verify this account."), { status: 403 });
  }
  return { ...user, confirmedAt: record.confirmedAt };
}

function env(name) {
  return globalThis.Netlify?.env?.get(name) || "";
}

export function isPlatformAdmin(user, ownerEmail = env("WEBFACTORY_ADMIN_EMAIL") || env("WEBFACTORY_ORDER_EMAIL")) {
  const roles = new Set([
    ...(Array.isArray(user?.roles) ? user.roles : []),
    ...(Array.isArray(user?.app_metadata?.roles) ? user.app_metadata.roles : []),
    user?.role,
  ].filter(Boolean));
  return roles.has("admin") || roles.has("webfactory_owner") || Boolean(
    normalizeEmail(ownerEmail) && normalizeEmail(user?.email) === normalizeEmail(ownerEmail)
  );
}

// Membership is resolved from the authenticated identity, never from request fields.
export function authorizeSiteUser(user, site, roles = COMMERCIAL_ROLES) {
  const email = normalizeEmail(user?.email);
  const membership = (site?.members || []).find(member => normalizeEmail(member.email) === email && activeMembership(member));
  if (!site || site.deletedAt || site.status === "deleted") throw Object.assign(new Error("Business unavailable."), {status:403});
  if (!isPlatformAdmin(user) && membership?.pendingOwnerRegistration) throw Object.assign(new Error("Confirm your email to complete business registration."), {status:403});
  if (!isPlatformAdmin(user) && membership?.userId && membership.userId !== user.id) throw Object.assign(new Error("Portal identity does not match this membership."), {status:403});
  if (!email || (!isPlatformAdmin(user) && (!membership || !COMMERCIAL_ROLES.includes(membership.role) || !roles.includes(membership.role)))) {
    throw Object.assign(new Error("You do not have access to this business. Legacy roles require owner review / Los accesos heredados requieren revisión del Dueño."), { status: 403 });
  }
  return { user, site, membership: isPlatformAdmin(user) ? { email, role: "admin", platform: true } : membership };
}

export async function requirePlatformAdmin() {
  if (authorizedAction() && !authorizedAction().platform) {
    throw Object.assign(new Error("Platform access required."), { status: 403 });
  }
  const user = await requireClientUser();
  const authorized = isPlatformAdmin(user);
  if (!authorized) {
    const error = new Error("This account is not authorized for the WebFactory Control Center.");
    error.status = 403;
    throw error;
  }
  return user;
}

/** The platform owner, or a member of the WebFactory team who was given this area.
 *  Without an area, anyone on the team. It never opens a business: isPlatformAdmin does. */
export async function requirePlatformStaff(area, {identify = requireClientUser, member = staffMember, factor = assertStaffFactor} = {}) {
  // Connected assistants act only for the owner.
  if (authorizedAction()) return requirePlatformAdmin();
  const user = await identify();
  if (isPlatformAdmin(user)) return user;
  const staff = await member(user);
  if (!staff || (area && !staff.areas.includes(area))) {
    throw Object.assign(new Error("This account is not authorized for the WebFactory Control Center."), { status: 403 });
  }
  await factor(user);
  return { ...user, staffAreas: staff.areas };
}

export async function authorizedSites() {
  const user = await requireClientUser();
  const sites = await sitesForEmail(user.email);
  return { user, sites:sites.filter(site=>{try{authorizeSiteUser(user,site);return true}catch{return false}}) };
}

export async function requireSiteAccess(siteId, roles = COMMERCIAL_ROLES) {
  if (authorizedAction() && authorizedAction().siteId !== siteId) {
    throw Object.assign(new Error("Cross-business access denied."), { status: 403 });
  }
  const user = await requireClientUser();
  const site = await getClientSite(siteId);
  if (!site) {
    const error = new Error("Site not found.");
    error.status = 404;
    throw error;
  }
  return authorizeSiteUser(user, site, roles);
}


export const SITE_ROLE_CAPABILITIES = Object.freeze({owner:commercialCapabilities({role:'owner'}),employee:commercialCapabilities({role:'employee'})});
export function siteRoleCapabilities(role = '') { return commercialCapabilities({role}); }
export function membershipHasCapability(membership, capability) { return commercialCapabilities(membership).includes(capability); }

export async function requireSiteCapability(siteId, capability) {
  const result = await requireSiteAccess(siteId, COMMERCIAL_ROLES);
  if (!membershipHasCapability(result.membership, capability) || !membershipAllowsCapability(result.site,capability)) {
    const error = new Error("This role does not have permission for this action.");
    error.status = 403;
    throw error;
  }
  if(!authorizedAction()&&['billing','payments','integrations','refunds','employees'].includes(capability))await assertBusinessEnrollment(result.user);
  return result;
}

export function errorResponse(error) {
  const requested = Number(error?.status);
  const status = Number.isInteger(requested) && requested >= 400 && requested <= 599 ? requested : 500;
  if (status >= 500) { console.error("client-api", {status}); noteFailure(status); }
  return Response.json(
    { ok: false, message: status >= 500 ? "The request could not be completed. Please try again later." : (error?.message || "Request rejected.") },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
