import { operationReport, reportCapabilities } from './chatgpt-reporting.mjs';
import { admin } from '@netlify/identity';
import { clientOAuthStore } from './client-store.mjs';
import { getGrant, hash, oauthError } from './chatgpt-oauth.mjs';
import { accountingForSite, authorizeGrant } from './chatgpt-operations.mjs';
import { localDay } from './business-accounting.mjs';
import { siteEntitlement } from './subscription-billing.mjs';

const prefix = 'chatgpt/schedules/';
const capability = { ...reportCapabilities, summary: 'analytics', inventory: 'catalog', integrations: 'integrations' };
const jobKey = (grant, kind, frequency) =>
  prefix + hash(JSON.stringify([grant.id, grant.siteId, kind, frequency])) + '.json';
const day = (date) => date.toISOString().slice(0, 10);
export function closedPeriod(now, timezone, frequency) {
  const today = new Date(localDay(new Date(now).toISOString(), timezone) + 'T00:00:00Z');
  if (frequency === 'weekly') today.setUTCDate(today.getUTCDate() - today.getUTCDay());
  if (frequency === 'monthly') today.setUTCDate(1);
  const to = day(new Date(+today - 86400000));
  if (frequency === 'monthly') today.setUTCMonth(today.getUTCMonth() - 1);
  else today.setUTCDate(today.getUTCDate() - (frequency === 'weekly' ? 7 : 1));
  return { from: day(today), to };
}
export async function listSchedules(grant, user) {
  if (grant.platform) throw oauthError('Merchant grant required.', 403);
  const db = clientOAuthStore(),
    jobs = [];
  const {site}=await authorizeGrant(grant,user,grant.siteId,'overview');
  const {membershipAllowsCapability}=await import('../../shared/membership-plans.mjs');
  for(const kind of Object.keys(capability)){
    if(!membershipAllowsCapability(site,capability[kind]))continue;
    const rows=await Promise.all(['daily','weekly','monthly'].map(frequency=>
      db.get(jobKey(grant,kind,frequency),{type:'json'})));
    if(!rows.some(Boolean))continue;
    await authorizeGrant(grant,user,grant.siteId,capability[kind]);
    for(const row of rows){
      if(!row||row.grantId!==grant.id||row.siteId!==grant.siteId||row.kind!==kind)continue;
      const {frequency,revision,paused,threshold,lastRun,latest}=row;
      jobs.push(row.removed?{kind,frequency,revision,removed:true}:{kind,frequency,revision,paused,threshold,lastRun,latest});
    }
  }
  return { jobs };
}
export async function changeSchedule(grant, user, input, remove) {
  if (
    grant.platform ||
    !grant.scopes.includes('webfactory.execute') ||
    !grant.scopes.includes('webfactory.read')
  )
    throw oauthError('Merchant execute permission required.', 403);
  const { kind, frequency, revision } = input,
    db = clientOAuthStore(),
    key = jobKey(grant, kind, frequency);
  await authorizeGrant(grant, user, grant.siteId, capability[kind]);
  const saved = await db.getWithMetadata(key, { type: 'json' });
  if (
    (saved?.data?.revision ?? 0) !== revision ||
    (saved && (!saved.etag || saved.data.grantId !== grant.id || saved.data.siteId !== grant.siteId))
  )
    throw oauthError('Schedule changed.', 409);
  if (remove && (!saved || saved.data.removed)) throw oauthError('Schedule not found.', 404);
  // Keep a versioned tombstone to prevent a stale request resurrecting a deleted job.
  const next = {
    siteId: grant.siteId,
    grantId: grant.id,
    kind,
    frequency,
    revision: revision + 1,
    paused: remove || input.paused,
    removed: remove,
  };
  if (!remove)
    Object.assign(next, {
      threshold: input.threshold ?? saved?.data?.threshold ?? 5,
      latest: input.threshold!==undefined&&input.threshold!==saved?.data?.threshold ? null : saved?.data?.latest ?? null,
      lastRun: saved?.data?.lastRun ?? null,
    });
  const result = await db.setJSON(key, next, saved ? { onlyIfMatch: saved.etag } : { onlyIfNew: true });
  const check = await db.get(key, { type: 'json' });
  if (!result.modified || check?.revision !== next.revision || check.removed !== remove)
    throw oauthError('Schedule write requires review.', 409);
  return { verified: true, revision: next.revision };
}
async function scope(db, row, lookup) {
  const grant = await getGrant(db, row.grantId);
  if (
    grant.platform ||
    grant.siteId !== row.siteId ||
    !grant.scopes.includes('webfactory.read') ||
    !grant.scopes.includes('webfactory.execute')
  )
    throw oauthError('Connection unavailable.', 403);
  const { site } = await authorizeGrant(grant, await lookup(grant.userId), row.siteId, capability[row.kind]);
  if (!siteEntitlement(site).public) throw oauthError('Inactive subscription.', 403);
  return site;
}
export async function runJob(key, now = Date.now(), lookup = (id) => admin.getUser(id)) {
  const db = clientOAuthStore(),
    saved = await db.getWithMetadata(key, { type: 'json' }),
    row = saved?.data;
  if (
    !saved?.etag ||
    !row ||
    row.paused ||
    row.removed ||
    !Object.hasOwn(capability, row.kind) ||
    key !== jobKey({ id: row.grantId, siteId: row.siteId }, row.kind, row.frequency)
  )
    return 'skipped';
  const next = { ...row };
  try {
    const site = await scope(db, row, lookup);
    const period = closedPeriod(now, site.settings?.timezone || 'America/Puerto_Rico', row.frequency);
    if (row.latest?.to === period.to && row.lastRun?.status === 'completed') return 'skipped';
    let summary;
    if (row.kind === 'summary') summary = (await accountingForSite(site, period)).summary;
    else if(Object.hasOwn(reportCapabilities,row.kind)) {
      summary=await operationReport(site,row.kind,period,now);
    }
    else if (row.kind === 'inventory') {
      const low = (site.catalog || []).filter(
        (x) =>
          x.type === 'product' &&
          x.trackInventory &&
          Number.isFinite(x.inventory) &&
          x.inventory <= row.threshold,
      );
      summary = {
        count: low.length,
        itemIds: low.slice(0, 100).map((x) => x.id),
        truncated: low.length > 100,
      };
    } else
      summary = {
        calendar: !!site.googleCalendar?.connected,
        email: !!site.businessEmail?.connected,
        stripe: !!site.paymentRules?.stripeConnectedAccountId,
      };
    await scope(db, row, lookup);
    next.latest = { ...period, summary };
    next.lastRun = { at: now, status: 'completed' };
  } catch (error) {
    next.lastRun = { at: now, status: 'failed' };
    if ([401, 403, 404].includes(error.status)) {
      next.paused = true;
      next.revision++;
      delete next.latest;
    }
  }
  return (await db.setJSON(key, next, { onlyIfMatch: saved.etag })).modified
    ? next.lastRun.status
    : 'changed';
}
export async function runSchedules() {
  const db = clientOAuthStore(),
    deadline = Date.now() + 20000;
  const cursorKey = 'chatgpt/job-position.json';
  const cursor = await db.get(cursorKey, { type: 'json' });
  let last = null;
  for await (const page of db.list({ prefix, paginate: true })) {
    for (const { key } of page.blobs) {
      if (cursor?.last && key <= cursor.last) continue;
      await runJob(key);
      last = key;
      if (Date.now() >= deadline) {
        await db.setJSON(cursorKey, { last });
        return;
      }
    }
  }
  if (cursor?.last) await db.setJSON(cursorKey, { last: null });
}
