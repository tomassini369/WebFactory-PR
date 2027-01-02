import { getClientSiteBySlug, publicClientSite } from "../lib/client-store.mjs";
import { siteEntitlement } from "../lib/subscription-billing.mjs";

export default async (req) => {
  if (req.method !== "GET") return Response.json({ ok: false, message: "Method not allowed." }, { status: 405 });
  const slug = new URL(req.url).searchParams.get("slug") || "";
  const site = await getClientSiteBySlug(slug);
  const entitlement = siteEntitlement(site);
  if (!site || !["active", "preview", "setup_pending", "trial"].includes(site.status) || !entitlement.public) {
    return Response.json({ ok: false, message: "Business site not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  // Preview stores start at revision 1 on every deploy behind the same PR URL.
  if (site.previewFixture && site.servicePlan?.fixtureOnly && globalThis.Netlify?.context?.deploy?.context !== "production") {
    return Response.json({ ok: true, site: publicClientSite(site) }, {
      headers: { "Cache-Control": "no-store", "Netlify-CDN-Cache-Control": "no-store" },
    });
  }
  const etag = `W/"${site.siteId}-${Number(site.revision || 0)}"`;
  const headers = {
    ETag: etag,
    "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
    "Netlify-CDN-Cache-Control": "public, durable, s-maxage=30, stale-while-revalidate=300",
    "Cache-Tag": `client-site-${site.siteId}`,
  };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return Response.json({ ok: true, site: publicClientSite(site) }, { headers });
};
export const config={rateLimit:{windowLimit:240,windowSize:60,aggregateBy:['ip']}};
