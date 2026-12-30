# Design System: WebFactory PR / Factory AI

## 1. Visual Theme & Atmosphere
Evolve the approved interface instead of rebuilding it. Balanced software density (5), controlled asymmetry (5), restrained interactive motion (4). Preserve the original hero video behind its copy and the native scroll-driven tour. Never overlay another dashboard on the hero. Client template designs and all business behavior remain intact.

## 2. Color Palette & Roles
- Deep Navy (#070D1A): dark canvas, retaining the WebFactory identity.
- Raised Navy (#0E1829): dark functional surfaces.
- Soft White (#F6F9FE): light canvas; White (#FFFFFF): raised light surface.
- Pale Ink (#EEF4FF) and Navy Ink (#0F1F36): theme-specific primary text.
- Steel (#9FB1CA) and Slate (#52647C): theme-specific secondary text.
- Calibrated Blue (#78A7E4 dark, #285FA6 light): one brand accent, adapted for contrast; flat CTA fill #285FA6 with white text.
- Borders (#22324A dark, #D9E3F0 light): structural separation. Avoid neon glows. Status colors remain reserved for functional success and error feedback.

## 3. Typography Rules
Use the existing native sans-serif stack to avoid additional font downloads. This continuity and performance choice overrides the skill's new-font preference. Headings use controlled clamp scales, 1.08–1.2 line-height and tight tracking; body uses 1rem with 1.65–1.7 line-height and a maximum 65ch. No serif software interface typography. Tabular figures for accounting. Preserve branded client template typography.

## 4. Component Stylings
Buttons: minimum 44px touch targets, 48px primary actions, flat accent, visible keyboard focus, restrained active feedback. Cards: 14–18px corners, elevation only where hierarchy requires it. Forms: labels above fields, inline errors, legible 16px input text. Loading and empty states must describe actual system state; never invent metrics, clients or transactions.

## 5. Layout Principles
Grid-first, minmax(0,1fr) containment, maximum 1240px public content. Below 768px use one content column. At narrow phone widths place language and theme controls on a second navigation row rather than shrinking touch targets. Keep hero copy left-aligned, with one primary action and the existing template navigation. No extra hero imagery or inline photos over the approved video. Remove desktop minimum heights from every mobile tour step. Native page scrolling remains unblocked.

## 6. Motion & Interaction
Keep the existing scroll tour and passive requestAnimationFrame scheduling. Select its active step by proximity to the viewport midpoint. Use only transform and opacity for visual motion, with the existing cubic-bezier(.22,.8,.24,1). Avoid continuous loops that consume mobile power. Respect reduced motion, reduced transparency, Save-Data, autoplay refusal and video pause off-screen. These accessibility and user-approved behaviors override decorative animation recommendations.

## 7. Anti-Patterns (Banned)
No dashboard covering the hero video; no replacement of operational architecture; no neon glows or oversized gradient headlines; no equal three-column feature rows; no decorative fake numbers; no overlapping controls; no horizontal page overflow; no tiny touch targets; no changes to tenant isolation, payments, booking rules, auth or API contracts for visual reasons.

## Validation
Verify 320/375/390/430px mobile and 768/1024/1440px desktop/tablet; ES/EN, Light/Dark, menu, FAQ, demo tabs/cart/booking simulation, tour state, keyboard focus and reduced motion. Check Builder, Templates and both portal login layouts for regressions. Deploy only to a PR preview until the owner explicitly authorizes production.

## Related surfaces

Template and storefront composition follows [DESIGN-TEMPLATES.md](docs/design/DESIGN-TEMPLATES.md). Portal surfaces follow [DESIGN-PORTALS.md](docs/design/DESIGN-PORTALS.md). The approved storefront photographic overlay is distinct from the homepage video hero.

## Public entry points: Marketplace Phase 1

The owner-approved consumer Marketplace occupies `/`. The complete original
business landing occupies `/crear`; its video Hero, native scroll tour, demos,
pricing and Factory AI retain the contract above. The Marketplace is a separate
public surface using the same native typography, navy/blue tokens, Light/Dark
and ES/EN controls. Its discovery filters are local presentation state until a
public directory exists. Keep honest empty featured/feed/promotion sections.
Do not invent listings, ratings, offers, maps, favorites or following.

Both routes use `AdaptiveLogo` and the two original PNGs without recoloring,
filters, clipping or replacement. Verify and report SHA-256 before/after.
An eventual real Puerto Rico photograph is a local asset with documented source
and license, and never replaces the original video on `/crear`.

## Marketplace reference revision (October 23, 2026)

The owner explicitly requests the supplied desktop/mobile Marketplace reference.
For this surface, replace the first-phase presentation with a panoramic Puerto
Rico photograph, white integrated search, category capsules, compact business
cards, a business-creation banner, consumer account and mobile bottom navigation.
The public directory now reads eligible active/trial storefronts with public
entitlement. The previous presentation-only filter rule is superseded. Never
publish preview/setup/hidden/expired tenants, invented ratings, verification
badges or promotions. Consumer access is explicitly authorized functional work;
it reuses Identity/MFA without granting commercial roles or membership.

Design Read: consumer discovery for Puerto Rico, navy photographic reference;
ENERGY 2 / RHYTHM 2 / MOTION 1. Density 6, variance 4, motion 2.

- Color: deep ocean navy (#061624) connects discovery to the reference and brand;
  raised navy (#0C2233), pale text (#F2F6FC), muted steel (#B7C5D5), and blue
  action (#215FC5) create hierarchy. Light surfaces remain #F6F9FE / #FFFFFF,
  navy text #102237, secondary #4D6076. Blue focus #A9CDFF / #235CA8.
- Typography: retain the native sans-serif stack and original PNG logo for brand
  continuity and loading performance. Display uses clamp, tight tracking, 1.04
  leading; body 1rem, secondary 14px, max 65ch. No new font downloads.
- Layout: left discovery copy with a small local-support aside mirrors the
  supplied composition. On phones, one column, two-row search, horizontal
  category/business rails contained inside the page, and a safe-area bottom nav.
- Cards distinguish individual published businesses; public business detail
  uses its real images/catalog and routes commerce into the existing storefront.
  No parallel booking, payment, reviews, promotion or follow subsystem is added.
- White search is the discovery focal point. Capsule categories identify filter
  choices, not decorative badges. One blurred support aside separates text from
  the photo; other surfaces remain solid. The blue banner routes business owners
  into `/crear`. Store icons identify this destination and Marketplace return.
- Motion is limited to tap feedback and native scrolling, with reduced-motion
  support. No continuous effects. Controls have 44px minimum targets and visible
  keyboard focus, loading/error/empty states, Escape-close menus and native dialog.
- Banned: fabricated listings/reviews/metrics, decorative badge claims, clipped
  logos, changes to tenant branding, dead account buttons, consent by default,
  AI neon effects, duplicated business systems or ambient animations.

The original Hero video and scroll on `/crear` remain intact. Both `/crear` and
`/builder` expose a dedicated, labeled Marketplace return icon in their headers.

### Consumer access appearance · October 23, 2026

The owner requests the existing portal login's visual treatment for `/cuenta`,
while explicitly preserving the Marketplace account layout. Keep its header,
form order, copy, spacing, language/theme controls and account behavior. Scope
the portal slate/navy canvas, translucent card, inset pill fields and blue pill
action to signed-out consumer access and confirmation only. Do not move the
controls into the card, add a desktop welcome column or change authentication.


### Neutral Liquid Glass reading surfaces · November 8, 2026

Approved for PR #125: retain the existing Liquid/Fluid Glass renderer, photo,
logo, layouts and tenant accents. Reading panels use smoke-white (#f6f6f6)
with graphite ink in Light, and charcoal (#202020) with soft-white ink in Dark.
This is a scoped reading-surface revision, not a replacement of brand colors.

Keep optical refraction below an actual, decorative DOM reading layer. The
existing opacity control has an 82% minimum only for Liquid Glass. Render old
lower values safely without silently rewriting their saved records. Keep the
existing blur control connected to the optical renderer; do not add duplicate
opacity or blur controls. Explicit kiosk zone colors retain their hue and
matching ink, with enough fill to protect contrast over the backdrop. Classic
glass retains its previous range. Honor reduced transparency, forced colors,
print and reduced motion; preserve the photo outside the panels.

## Marketplace discovery — approved light/dark exception
The Marketplace hero uses self-hosted Manrope (Latin/Spanish WOFF2, SIL OFL) in bold, left-aligned copy with a WebFactory blue gradient on the last line only. The owner approved replacing the landing's CSS Calle Boricua with the 3D street (`src/calle-boricua/CalleViva.tsx`, December 29, 2026). Its two LED screens hold the real "Have a business?" and external advertising links as HTML text, never as pixels. The still image loads first; a muted loop follows only while the scene is visible, the visitor is not typing in the search, and reduced motion and data saver are off. Portrait phones use the vertical framing; 700px and wider use the horizontal one. The existing ExpandSearch and native filters keep their fields, options and destination and read as a third LED panel: dark frame, solid blue face, white query field and one orange action shared by Search and Apply. The first-visit loader (`src/loader/`) belongs to the same scene: the owner chose a 3D WebFactory guagua that drives along the street and reveals the landing behind it; it keeps the 1.5s minimum and 4s limit, and reduced motion gets a still image and a fade. `CalleBoricuaBackdrop` remains the scene of the authenticated Marketplace home and profile covers. This exception is limited to Marketplace discovery; maintain black/white authentication controls and the existing global design system.

## Marketplace exploration — approved navigation update
Keep the animated branded landing and its satin search; stage query, category, municipality and all additional filters on the landing. Apply filters collapses the panel without navigating. Only submitting the search action enters the separate discovery view with the complete selection; filters in the feed update the active results. The shared search becomes a compact sticky header with back, category, municipality and Explore/Offers/Businesses navigation. Use a solid light/dark feed canvas, the existing sponsored rail and real business cards, with a responsive two-column directory on phones. In the consumer profile use the same header and retain promotion interactions and business actions. In discovery feeds only, hide the lower navigation (including profile tabs) and use the top Explore/Offers/Businesses tabs plus back; restore the original lower navigation on returning home. Keep category, municipality, and price controls inside a compact native disclosure with flat, borderless selections and underlined price inputs. Preserve the landing search styling. The Filters disclosure is borderless in every discovery context. The landing filter panel shares the search shell’s satin surface, blue outline, radius and bounded glow; the feed keeps its flatter expanded panel. Apply filters shares the search action’s blue gradient, white ink and radius in both modes. Preserve direct feed and legacy discovery links, URL filters and browser history. No new font, icon library, animation or backend dependency.

The authenticated Marketplace home (`/cuenta#inicio`) reuses one full-width Calle Boricua backdrop, bounded by the existing header and floating profile navigation. Keep the theme animation and reduced-motion behavior, searchable controls, and existing profile sidebar. Do not render a second cover scene on that view. The exploration feed and other profile views retain their own established surfaces.
