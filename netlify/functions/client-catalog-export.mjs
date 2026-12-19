import {requireSiteAccess, membershipHasCapability, errorResponse} from '../lib/client-auth.mjs';
import {membershipAllowsCapability} from '../../shared/membership-plans.mjs';
import {catalogRows, catalogItem, catalogCsv} from '../lib/catalog-export.mjs';

const fail = (status,message) => Object.assign(new Error(message),{status});
const allowed = new Set(['siteId','revision','type','lowStockOnly']);

export default async function downloadCatalog(request) {
  try {
    if (request.method !== 'GET') throw fail(405,'Method not allowed.');
    const params = new URL(request.url).searchParams;
    const siteId = params.get('siteId'), revision = params.get('revision');
    const type = params.get('type'), stock = params.get('lowStockOnly');
    if ([...params.keys()].some(key => !allowed.has(key) || params.getAll(key).length !== 1) ||
        !siteId || siteId.length > 120 || !/^(0|[1-9]\d{0,15})$/.test(revision ?? '') ||
        ![null,'service','product'].includes(type) || ![null,'true','false'].includes(stock))
      throw fail(400,'Invalid catalog export parameters.');

    const {site,membership} = await requireSiteAccess(siteId,['owner']);
    if (site.siteId !== siteId || !membershipHasCapability(membership,'catalog') ||
        !membershipAllowsCapability(site,'catalog')) throw fail(403,'Catalog unavailable.');
    if (String(site.revision) !== revision)
      throw fail(409,'Catalog changed. Request a new link. / El catálogo cambió. Solicita otro enlace.');

    const rows = catalogRows(site,{type,lowStockOnly:stock === 'true'});
    const content = '\uFEFF' + catalogCsv(rows.map(catalogItem),true);
    if (Buffer.byteLength(content) > 4000000) throw fail(413,'Use a filter or export in pages.');
    return new Response(content,{headers:{
      'Content-Type':'text/csv; charset=utf-8',
      'Content-Disposition':'attachment; filename="catalog.csv"',
      'Cache-Control':'private, no-store',
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer',
    }});
  } catch (error) {
    return errorResponse(error);
  }
}

export const config = {rateLimit:{windowLimit:60,windowSize:60,aggregateBy:['ip']}};
