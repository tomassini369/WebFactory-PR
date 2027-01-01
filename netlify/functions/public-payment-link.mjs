import { getClientSiteBySlug } from "../lib/client-store.mjs";
import { publicBusinessDesign } from "../lib/public-business-design.mjs";
import { cleanText } from "../lib/platform-utils.mjs";
import { siteEntitlement } from "../lib/subscription-billing.mjs";
import { publicQuote } from "../lib/quotes.mjs";
import { paymentLinkTax } from "../lib/webfactory-v3-domain.mjs";
import { findPaymentLink } from "../lib/webfactory-v3-store.mjs";

export default async (req) => {
  try {
    if (req.method !== "GET") return Response.json({ ok: false, message: "Method not allowed." }, { status: 405 });
    const url = new URL(req.url);
    const slug = cleanText(url.searchParams.get("slug"), 80);
    const token = cleanText(url.searchParams.get("token"), 200);
    const site = await getClientSiteBySlug(slug);
    if (!site || !siteEntitlement(site).public) throw Object.assign(new Error("Payment link is unavailable."), { status: 404 });
    const link = await findPaymentLink(site.siteId,token);
    if (!link || link.active===false) throw Object.assign(new Error("Payment link is unavailable."), { status: 404 });
    if (link.expiresAt && Date.parse(link.expiresAt) <= Date.now()) throw Object.assign(new Error("Payment link has expired."), { status: 410 });
    return Response.json({
      ok: true,
      business: { name: site.business?.name || site.business?.nameEn || site.business?.nameEs || "", logo: site.business?.logoAssetKey ? `/.netlify/functions/client-asset?siteId=${encodeURIComponent(site.siteId)}&key=${encodeURIComponent(site.business.logoAssetKey)}` : "", design: publicBusinessDesign(site) },
      locale: site.settings?.locale === "es" ? "es" : "en",
      paymentMethods: { stripe: Boolean(site.paymentRules?.methods?.stripe && site.paymentRules?.stripeConnectedAccountId), ath_movil: Boolean(site.paymentRules?.methods?.ath && site.paymentRules?.ath?.credentialsConfigured && site.paymentRules?.ath?.credentialVersion) },
      link: { title: link.title, description: link.description, amount: Number(link.amount || 0), currency: link.currency || "usd", allowQuantity: Boolean(link.allowQuantity), tax: { rate: paymentLinkTax(site, link).rate, included: Boolean(site.taxConfig?.pricesIncludeTax) } },
      ...(link.quote ? { quote: await publicQuote(site, link) } : {}),
    }, { headers: { "Cache-Control": link.quote ? "private, no-store" : "public, max-age=30" } });
  } catch (error) {
    return Response.json({ ok: false, message: error?.message || "Payment link is unavailable." }, { status: Number(error?.status || 500), headers: { "Cache-Control": "no-store" } });
  }
};
export const config={rateLimit:{windowLimit:60,windowSize:60,aggregateBy:['ip']}};
