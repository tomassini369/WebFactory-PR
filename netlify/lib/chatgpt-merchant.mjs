import { patchProduct, productKey } from '../../shared/variants.mjs';
import { timing, stock } from './chatgpt-catalog.mjs';
import { siteCanPublishMusic, normalizeSiteMusic } from '../../shared/site-music.mjs';
import { z } from 'zod';
import { oauthError, hash } from './chatgpt-oauth.mjs';
import { normalizeClientSection } from '../functions/client-admin.mjs';

const id = z.string().min(1).max(120);
const revision = z.number().int().nonnegative();
export const destination = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('catalog'), itemId: id }).strict(),
  z.object({ kind: z.literal('employee'), employeeId: id }).strict(),
  z
    .object({
      kind: z.literal('track'),
      title: z.string().trim().min(1).max(120),
      replaceTrackId: id.optional(),
    })
    .strict(),
  z.object({ kind: z.literal('trackCover'), trackId: id }).strict(),
  z.object({ kind: z.literal('logo') }).strict(),
  z.object({ kind: z.literal('cover') }).strict(),
  z.object({ kind: z.literal('gallery'), index: z.number().int().min(0).max(99).optional() }).strict(),
]);
export const imageFields = z.object({ target: destination, uploadId: z.string().uuid(), revision }).strict();
export const mediaCapability = (kind) =>
  kind === 'employee' ? 'employees' : kind === 'catalog' ? 'catalog' : 'website';
export const mediaKey = (siteId, uploadId, kind) =>
  kind === 'track'
    ? 'sites/' + siteId + '/music/' + uploadId + '.mp3'
    : 'sites/' + siteId + '/' + (kind === 'employee' ? 'team/' : 'mcp-') + uploadId + '.webp';

function checkRevision(site, input) {
  if (site.revision !== input.revision) throw oauthError('Refresh business revision before editing.', 409);
}
function unique(rows, id) {
  const matches = rows.filter((x) => x.id === id);
  if (matches.length !== 1) throw oauthError('Unavailable or ambiguous record.', 409);
  return matches[0];
}
export function imagePatch(site, input) {
  checkRevision(site, input);
  const { target: t, uploadId } = input;
  const key = mediaKey(site.siteId, uploadId, t.kind);
  if (t.kind === 'catalog' || t.kind === 'employee') {
    const catalog = t.kind === 'catalog',
      field = catalog ? 'catalog' : 'employees';
    const rows = site[field] || [],
      row = unique(rows, catalog ? t.itemId : t.employeeId);
    if (rows.length > 500) throw oauthError('Image change exceeds verified snapshot limit.', 413);
    return {
      [field]: rows.map((x) =>
        x === row ? { ...x, [catalog ? 'imageAssetKey' : 'photoAssetKey']: key } : x,
      ),
    };
  }
  if (t.kind === 'track') {
    if (!siteCanPublishMusic(site)) throw oauthError('Music unavailable.', 403);
    const tracks = site.music?.tracks || [];
    const old = t.replaceTrackId ? unique(tracks, t.replaceTrackId) : null;
    const track = { id: old?.id || uploadId, title: t.title, audioKey: key, coverKey: old?.coverKey || '' };
    const next = old ? tracks.map((x) => (x === old ? track : x)) : [...tracks, track];
    const music = normalizeSiteMusic({ ...site.music, tracks: next }, site.siteId);
    if (music.tracks.length !== next.length) throw oauthError('Invalid or full playlist.', 409);
    return { music };
  }
  if (t.kind === 'trackCover') {
    if (!siteCanPublishMusic(site)) throw oauthError('Music unavailable.', 403);
    const tracks = site.music?.tracks || [],
      row = unique(tracks, t.trackId);
    return { music: { ...site.music, tracks: tracks.map((x) => (x === row ? { ...x, coverKey: key } : x)) } };
  }
  const business = { ...site.business };
  if (t.kind === 'gallery') {
    const keys = [...(business.galleryAssetKeys || [])];
    if (t.index === undefined && keys.length < 100) keys.push(key);
    else if (t.index !== undefined && t.index < keys.length) keys[t.index] = key;
    else throw oauthError('Invalid gallery position or full gallery.', 409);
    business.galleryAssetKeys = keys;
  } else business[t.kind === 'logo' ? 'logoAssetKey' : 'heroAssetKey'] = key;
  return { business };
}

const localized = {
  nameEn: z.string().trim().min(1).max(220).optional(),
  nameEs: z.string().max(220).optional(),
  descriptionEn: z.string().max(6000).optional(),
  descriptionEs: z.string().max(6000).optional(),
};
export const batchFields = z
  .object({
    revision,
    changes: z
      .array(
        z
          .object({
            itemId: id,
            fields: z
              .object({
                ...localized, ...timing, ...stock, sku: z.string().trim().max(120).optional(),
                active: z.boolean().optional(),
                price: z.number().nonnegative().max(1000000).multipleOf(0.01).optional(),
              })
              .strict(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();
export function catalogPatch(site, input, user, membership) {
  checkRevision(site, input);
  const catalog = site.catalog || [],
    changes = new Map();
  if (catalog.length > 500) throw oauthError('Catalog exceeds verified snapshot limit.', 413);
  for (const { itemId, fields } of input.changes) {
    if (changes.has(itemId) || !Object.keys(fields).length) throw oauthError('Duplicate or empty edit.');
    const item = unique(catalog, itemId);
    const incompatible = item.type === 'product' ? timing : stock;
    if (Object.keys(fields).some(k=>Object.hasOwn(incompatible,k))) throw oauthError('Incompatible catalog fields.');
    const normalized = normalizeClientSection(site, 'catalog', [{ ...item, ...fields }], user, membership)[0];
    if (!normalized || normalized.id !== itemId) throw oauthError('Invalid catalog edit.');
    const next = { ...item };
    for (const key of Object.keys(fields)) next[key] = normalized[key];
    if (fields.nameEn !== undefined) next.name = normalized.name;
    if (fields.descriptionEn !== undefined) next.description = normalized.description;
    changes.set(itemId, next);
  }
  let result = catalog.map(x => changes.get(x.id) || x);
  // Sizes and colors share one product name, so renaming one renames the product.
  for (const {itemId,fields} of input.changes) {
    const item = result.find(row => row.id === itemId);
    if (item.variant && (fields.nameEn !== undefined || fields.nameEs !== undefined))
      result = patchProduct(result, productKey(item), {...(fields.nameEn !== undefined ? {nameEn:fields.nameEn} : {}), ...(fields.nameEs !== undefined ? {nameEs:fields.nameEs} : {})});
  }
  for (const {itemId,fields} of input.changes) {
    if (fields.sku && result.some(x=>x.id!==itemId && String(x.sku||'').trim().toLowerCase()===fields.sku.toLowerCase()))
      throw oauthError('Duplicate SKU.',409);
  }
  return { catalog: result };
}

export function reportPage(report, { offset = 0, limit = 50, snapshot }) {
  const fingerprint = hash(JSON.stringify(report));
  if (offset && snapshot !== fingerprint)
    throw oauthError('Report changed. Restart from the first page.', 409);
  const counts = {},
    page = {};
  let more = false;
  for (const [key, value] of Object.entries(report)) {
    if (!Array.isArray(value)) {
      page[key] = value;
      continue;
    }
    counts[key] = value.length;
    page[key] = value.slice(offset, offset + limit);
    if (value.length > offset + limit) more = true;
  }
  return {
    report: page,
    counts,
    snapshot: fingerprint,
    nextOffset: more ? offset + limit : null,
    rowLimit: limit,
  };
}

export const playlistFields = z
  .object({
    revision,
    order: z.array(id).max(20),
    autoplay: z.boolean().optional(),
    welcomeId: id.optional(),
    titles: z
      .array(z.object({ id, title: z.string().trim().min(1).max(120) }).strict())
      .max(20)
      .optional(),
  })
  .strict();
export function playlistPatch(site, input) {
  checkRevision(site, input);
  if (!siteCanPublishMusic(site)) throw oauthError('Music unavailable.', 403);
  const tracks = site.music?.tracks || [];
  if (new Set(input.order).size !== input.order.length || input.order.length > tracks.length)
    throw oauthError('Invalid playlist.');
  const selected = input.order.map((id) => ({ ...unique(tracks, id) }));
  for (const edit of input.titles || []) unique(selected, edit.id).title = edit.title;
  if (input.welcomeId) unique(selected, input.welcomeId);
  const music = normalizeSiteMusic(
    {
      ...site.music,
      tracks: selected,
      welcomeId: input.welcomeId ?? site.music?.welcomeId,
      autoplay: input.autoplay ?? site.music?.autoplay,
    },
    site.siteId,
  );
  if (music.tracks.length !== selected.length) throw oauthError('Invalid music library.');
  return { music };
}
export const galleryFields = z
  .object({ revision, order: z.array(z.number().int().min(0).max(99)).max(100) })
  .strict();
export function galleryPatch(site, input) {
  checkRevision(site, input);
  const keys = site.business.galleryAssetKeys || [];
  if (new Set(input.order).size !== input.order.length || input.order.some((i) => i >= keys.length))
    throw oauthError('Invalid gallery order.');
  return { business: { ...site.business, galleryAssetKeys: input.order.map((i) => keys[i]) } };
}

export const professionalFields = z
  .object({
    revision,
    employeeId: id,
    fields: z
      .object({
        name: z.string().trim().min(1).max(180).optional(),
        roleEn: z.string().max(180).optional(),
        roleEs: z.string().max(180).optional(),
        active: z.boolean().optional(),
        serviceIds: z.array(id).max(100).optional(),
        locationIds: z.array(id).max(30).optional(),
        dailyLimit: z.number().int().min(1).max(100).optional(),
        timeOff: z
          .array(
            z
              .object({
                start: z.string().max(40),
                end: z.string().max(40),
                note: z.string().max(300).optional(),
              })
              .strict(),
          )
          .max(365)
          .optional(),
      })
      .strict(),
  })
  .strict();
export function professionalPatch(site, input, user, membership) {
  checkRevision(site, input);
  const rows = site.employees || [],
    employee = unique(rows, input.employeeId),
    fields = input.fields;
  if (!Object.keys(fields).length) throw oauthError('No employee fields supplied.');
  const normalized = normalizeClientSection(
    site,
    'employees',
    rows.map((e) => (e === employee ? { ...employee, ...fields } : e)),
    user,
    membership,
  );
  const result = unique(normalized, employee.id);
  const next = { ...employee };
  for (const key of Object.keys(fields)) {
    if (
      ['serviceIds', 'locationIds'].includes(key) &&
      JSON.stringify(fields[key]) !== JSON.stringify(result[key])
    )
      throw oauthError('Unknown or duplicate assignment.');
    next[key] = result[key];
  }
  if (fields.roleEn !== undefined) next.role = result.role;
  return { employees: rows.map((e) => (e === employee ? next : e)) };
}

// Aggregate one bounded page only. Never serialize asset names, grant IDs or user data.
export async function adminResourcePage(db,siteId,resource,offset,now=Date.now()){
  const assets=resource==='assets';
  const prefix=assets?'sites/'+siteId+'/':'chatgpt/grants/';
  const counts=assets?{files:0,knownBytes:0,unknownSizes:0}:{unexpired:0,expired:0,revoked:0};
  let index=0;
  const batch=[];
  async function flush(){
    await Promise.all(batch.splice(0).map(async key=>{
      if(assets){
        const size=(await db.getMetadata(key))?.metadata?.size;
        counts.files++;
        if(Number.isSafeInteger(size)&&size>=0)counts.knownBytes+=size;
        else counts.unknownSizes++;
      }else{
        const grant=await db.get(key,{type:'json'});
        if(grant?.siteId!==siteId||grant.platform||!grant.id||key!==prefix+hash(grant.id)+'.json')return;
        if(grant.revoked)counts.revoked++;
        else if(grant.expiresAt>now)counts.unexpired++;
        else counts.expired++;
      }
    }));
  }
  for await(const page of db.list({prefix,paginate:true})){
    for(const {key} of page.blobs||[]){
      if(!key.startsWith(prefix))continue;
      if(index>=offset+50)return {counts,nextOffset:index};
      if(index++<offset)continue;
      batch.push(key);
      if(batch.length===5)await flush();
    }
  }
  await flush();
  return {counts,nextOffset:null};
}
