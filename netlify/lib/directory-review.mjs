import {isPlatformAdmin} from './client-auth.mjs';
import {oauthError} from './chatgpt-oauth.mjs';

export function reviewSiteFor(user, env = globalThis.Netlify?.env) {
  const id = env?.get('WEBFACTORY_REVIEW_USER_ID');
  const site = env?.get('WEBFACTORY_REVIEW_DEMO_SITE_ID');
  if (!id || !site || user?.id !== id) return null;
  if (!user.email || isPlatformAdmin(user) || Date.parse(user.banned_until) > Date.now()) {
    throw oauthError('Demo identity unavailable.',403);
  }
  return site;
}

export function requireReviewRead(grant, configuredSite, siteId, capability, owner, platform) {
  if (!configuredSite || configuredSite !== siteId || grant.siteId !== siteId ||
      !grant.reviewOnly || grant.platform || platform || owner ||
      grant.scopes.length !== 1 || grant.scopes[0] !== 'webfactory.read' ||
      !['overview','orders','bookings','analytics','catalog'].includes(capability)) {
    throw oauthError('Read-only demo access required.',403);
  }
}
