# WebFactory PR V3

Official WebFactory PR business platform.

## Current product

Repository audit: current source and production model use WebFactory V3 only — 14-day trial, subscription billing, complimentary access, Templates, current portals and V3 commerce/operations. Pre-V3 order, package and demo compatibility code has been removed.

**WebFactory Business Platform — subscription SaaS**

- 14-day free trial with no card.
- Multi-tenant business website plus private administration portal.
- Products and services, bookings, employees, CRM, receipts, inventory, analytics, payment links, QR payments and browser/PWA POS.
- Stripe Billing for WebFactory subscriptions.
- Stripe Connect for client-business card payments.
- ATH Móvil architecture for supported business payment flows.
- Google Calendar integration by employee/calendar.
- Factory AI inside the Builder.
- No WebFactory percentage commission on client commerce sales.
- Complimentary access can be granted and revoked by the platform administrator.

Only the current subscription and complimentary-access models are supported.

## Trial and publishing

The Builder can create and preview a business before payment. A new business remains private until the owner starts the 14-day free trial or receives complimentary access.

After the trial, continued public availability requires an active WebFactory subscription.

## Pricing

Basic, Standard and Premium are available monthly or annually. See [WebFactory memberships](docs/membership-billing.md) for pricing and billing configuration.

The browser never supplies an authoritative subscription price. The server selects the configured Stripe Price ID.

## Main routes

- `/` — consumer Marketplace, Phase 1 with honest empty states and presentation filters.
- `/crear` — complete existing WebFactory business landing, original Hero video, demos, plans and Factory AI.
- `/templates` — Templates library.
- `/templates/:templateSlug` — Template preview.
- `/builder` — WebFactory Builder + Factory AI.
- `/client-admin` — authenticated client portal.
- `/webfactory-admin` — platform administrator Control Center.
- `/sites/:slug` — public client website.
- `/pay/:siteSlug/:paymentLinkToken` — public payment link.
- `/password` — password recovery.

## Production stack

- React + TypeScript + Vite.
- Netlify + Netlify Functions.
- Netlify Identity.
- Netlify Blobs for current tenant/runtime records and assets.
- Stripe Billing.
- Stripe Connect.
- Google Calendar OAuth.
- Factory AI through Netlify AI Gateway.
- Web/PWA POS.

## Subscription environment variables

- `STRIPE_SECRET_KEY`
- [Six membership Stripe Price IDs](docs/membership-billing.md)
- `WEBFACTORY_TIERED_PLANS_ENABLED=true` after checkout verification
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_CONNECT_WEBHOOK_SECRET`
- `WEBFACTORY_SUBSCRIPTION_ENABLED=true`

## Google Calendar

- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `WEBFACTORY_TOKEN_ENCRYPTION_KEY`
- optional `GOOGLE_OAUTH_REDIRECT_URI`

## Transactional email

Email is intentionally split into two delivery layers. WebFactory platform mail (account/security, platform invitations, billing and administrative notices) stays on the central backend transport; production uses Resend SMTP (`WEBFACTORY_EMAIL_PROVIDER=resend`, `RESEND_API_KEY`). Business operational mail never falls back to that transport: each tenant connects its own Gmail or Google Workspace account through OAuth, and booking confirmations/reminders, order/receipt messages, website contacts and review requests are sent with that business account through the Gmail API. If a business has not connected email, those operational messages remain paused rather than consuming WebFactory's Resend quota. ImprovMX continues receiving WebFactory corporate mail.

Corporate sender identities:

- `team@webfactorypr.com`
- `support@webfactorypr.com`
- `billing@webfactorypr.com`
- `info@webfactorypr.com`

Never commit credentials or secret values.

## Security rules

- Server-authoritative prices, taxes and entitlement.
- Signed Stripe webhooks are authoritative for payment state. While a buyer or cashier waits, the server also asks Stripe directly and settles the sale with the same checks, so a late or missing webhook does not leave it pending.
- Tenant authorization is validated server-side.
- Connected-account ownership is checked on privileged payment operations.
- Google OAuth tokens are encrypted at rest.
- Payment credentials, banking data and secret keys are never exposed to client-side code.

## Booking

Availability is based on **Service + Employee + Time** and can include duration, buffers, business/employee schedules, breaks, time off, daily limits, stored bookings, temporary holds and Google Calendar conflicts.

## Current V3 scope

V3 includes the Web/PWA business platform and POS. A dedicated native iOS app and Tap to Pay NFC UI are deferred to a separate future phase.

Marketplace Phase 1 scope, route matrix, original logo hashes and future work: [docs/MARKETPLACE-PHASE-1.md](docs/MARKETPLACE-PHASE-1.md).
