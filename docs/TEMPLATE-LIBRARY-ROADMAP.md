# Template Library, Factory AI and MCP Engineering Suite

Workstream within PR #175, against its current integrated Marketplace/checkout/map
candidate. Production remains untouched until explicit release approval; preserve
the candidate's existing workflows, tests and unrelated changes.

## Baseline audit

- 23 code-owned templates are present. The public library is `src/TemplatesPage.tsx`;
  `src/templateData.ts` provides the demo data and `src/TemplateLayout.tsx` is
  the shared renderer used by previews and live storefronts.
- `shared/builder-capabilities.mjs` was a second list of the same template IDs.
  `netlify/functions/builder-ai.mjs` and `netlify/lib/builder-request.mjs` consume
  that list. Factory AI proposes structured configuration, not arbitrary code.
- Existing native design controls: four styles, four Custom layouts, five
  reorderable sections, palette overrides and existing commercial feature flags.
- The current template visual behavior is code-owned and distinct from setting
  a business feature; not every animation or section is an independently
  reusable renderer. Keep honest capability flags.
- Graphify, UI/UX Pro Max, Impeccable and Playwright already exist. Reuse their
  installed scope, versions and checks rather than duplicating them.

## Delivery checklist
- [x] Inventory current templates, runtime, Builder sanitization and Factory AI.
- [x] Introduce a unified backend-native resource registry and parity regression.
- [x] Use registry guidance in Factory AI and safe exact-ID lookup at onboarding.
- [x] Migrate public presentation to independently classified category/style and
  real supported capabilities. Preserve routes, original assets, locale/theme,
  live design contract, mobile viewport and functional previews. The catalog now
  consumes the native registry for independent base-style filtering and default
  commercial feature descriptions; browser verification is required for release.
- [x] Define a versioned, data-only composition schema whose IDs resolve to
  explicitly implemented code-owned renderers; validate semantic compatibility,
  deduplicate sections, enforce permissions independently and pin revisions
  for existing tenants. No arbitrary executable payloads.
  Internal candidate contract: `shared/template-composition.mjs` validates the
  exact version/base, unique compatible section slots, pinned resource IDs and
  source provenance; the initial three candidates reuse the existing luxury or
  minimal story section and luxury gallery. This is a validated contract, not
  an activated Factory AI feature. Creation and redesign now validate and
  persist exact manifests through existing authorized publication paths.
  Legacy pages remain unchanged.
- [ ] Extend shared renderer, editor, preview, Builder, publication and Factory AI
  to resolve approved components/animations and preserve independent business
  features. Demonstrate real multi-template composition in a fixture and
  unchanged legacy templates. Never advertise composition before end-to-end proof.
  Preview renderer phase: the native story and gallery now resolve approved
  candidate manifests inside the shared TemplateLayout using scoped existing
  CSS declarations. Invalid manifests deliberately render the native base.
  The Builder passes the private draft manifest; live storefronts use only
  the server-derived public projection of the canonical saved manifest.
  A mock-provider cross-browser regression exercises the actual preview, compares
  business content, branding and commercial actions, checks minimal/luxury
  isolation against two base styles, and checks invalid and public fallback.
  Server integrity checks cover initial requests, owner redesign, canonical
  saves, public projection, base changes, and bounded portal theme history.
  AI selection and public advertising await successful end-to-end CI;
  no imported components or animations are yet enabled.
- [ ] Add administrative Template Manager using canonical platform authorization.
  Import source/code archives in private quarantine only. Bound bytes, file count,
  expansion ratio and processing time; reject traversal, symlinks, executable
  configuration, untrusted network requests and secret files. No auto execution,
  dependency installation, server-side evaluation or public serving of raw source.
  Review licenses, compile/convert in isolated authorized worker with no tenant
  credentials; only approved versioned data/component outputs reach the runtime.
  Show status, reports, preview, approval, activation, rollback and deactivation.
  **Intake implemented:** Control Center → Resources → Template library.
  A platform administrator can upload a conventional static-site ZIP to a
  private, deploy-scoped (preview) or site-scoped (production) quarantine.
  The original bytes and bounded metadata are saved atomically under a SHA-256
  reference; duplicate content is idempotent. The UI lists inspected counts,
  entry point, size, timestamp and pending-review state; it never loads source.
  Initial limits: 3 MiB ZIP, 12 MiB expanded, 4 MiB per file, 150 entries,
  100:1 expansion ratio and bounded inspection time. Only a root index.html
  or one enclosing folder is supported. Known external URL/network-call and
  secret patterns, unsafe paths, links, executable configuration and unsupported
  extensions or ZIP constructs are rejected before storage. Inspection is not
  a security proof; no source may execute or become a candidate until a separate
  isolated conversion, license and runtime approval gate is implemented.
  **Expanded project intake** accepts React, Vite or static projects with an
  index.html file. ZIPs above the static limit use the project route. The
  browser checks the directory, hashes the entire ZIP and sends its original
  bytes in authenticated 3 MiB chunks. The background worker verifies the
  transfer and independently derives a review copy. The private quarantine
  preserves dependency directories, build configuration, lockfiles and OS
  metadata in the original. The review copy excludes these items. Original
  limits are 250 MiB and 25,000 entries. The review copy allows 64 MiB
  compressed, 128 MiB expanded, 32 MiB per file and 2,000 files.
  The source SHA-256 identifies each import. Review integrity is checked
  against a separate SHA-256. When both copies are identical they share one
  immutable blob. Previously filtered imports need the original uploaded
  again to recover excluded files. Staging cleanup targets only the temporary
  session. Administrators must remove credentials before submitting a ZIP.
  The inspector checks file names and supported review contents. Skipped
  dependencies are opaque and must be treated as untrusted.
  Project review supports JSX/TSX and inert package manifests. The server
  never installs or executes the uploaded project. Factory AI and MCP may
  use only a reviewed, approved and active native adaptation.
  **Review implemented:** Select Review archive in the same console. The
  server verifies the ZIP digest and returns file paths, sizes, kinds and
  heuristic animation/interaction hints only, without sending executable
  content. Record a name, native category, visual style, candidate sections,
  ownership/license reference, notes and a decision. Ready for conversion
  requires explicitly documented rights and completed review; it is not
  runtime approval. Separate quarantine review records enforce revision CAS,
  retain ten prior decisions and never modify the immutable archive or native
  registry. The source remains quarantined for every decision.
  **Native adaptation implemented:** A reviewed, rights-cleared archive can
  be mapped manually to a native base and supported, classified section
  variants. A data-only candidate is versioned by SHA-256 of its exact recipe
  (including registry and review revisions) in the private quarantine store.
  Duplicates return the same version. The console lists versions and can
  look up any exact reference; a new/rejected review makes prior versions
  stale. The shared storefront iframe preview uses native demo content,
  never imported code, assets, commerce configuration or behavior. It
  supports mobile/tablet/desktop and reports independently mapped and unmapped
  sections. **Administrative activation implemented:** for each quarantine
  archive, an administrator can explicitly approve a reviewed native recipe,
  designate one approved version as privately active, roll back to the
  previous approved version, deactivate or revoke an approval. A single
  CAS-protected release record retains the last 20 decisions with actor hashes;
  only exact validated candidate references are accepted. Renewing or
  withdrawing rights invalidates all approvals from the prior review.
  Activation does not modify a raw source or public renderer registry. The
  administrative record is not runtime authority (runtimeEligible=false).
  **Approved native selection implemented in isolated Deploy Previews:**
  the server validates the current rights review, immutable recipe and active
  release pointer before listing or resolving a reference. The model receives
  only code-owned base names, classifications, section descriptors and exact
  opaque references, not administrator notes, content, rights records, or
  assets. Discovery is bounded (up to 8 release checks and 24 keys per page);
  MCP exposes category filtering and continuation even for an empty page.
  The Factory AI stream and JSON editor validate the offered reference again
  after inference. Approved selection is design-only; the Builder keeps all
  other state unchanged and renders the native snapshot. Process separately
  supplied content in normal conversational turns. Existing reviewed native
  publication flow still applies; no automatic publication or payment. A
  withdrawal disables subsequent selections, rather than retroactively
  changing existing native design snapshots or published business sites.
  Production is OFF until explicit future rollout with
  WEBFACTORY_APPROVED_TEMPLATE_RECIPES=true (false also disables preview).
  **MCP discovery/preview implemented:** wf_template_resources lists native
  resources and active approved recipes with existing website authorization;
  wf_preview_redesign accepts exactly one recipeRef or its existing edit
  input. Both are read-only and the preview returns configuration, not a
  rendered website. The existing wf_redesign accepts the exact recipeRef,
  preview revision and empty design object. It requires owner Execute scope
  and explicit CONFIRM SENSITIVE ACTION via wf_confirm_action; the recipe is
  resolved at preparation, confirmation, execution and immediately before
  the revision-checked write. Only design changes are written and verified
  by an existing receipt. No portal/propose-only bypass is supported.
  **Native motion pilot:** the administrator can map the reviewed About and
  Gallery sections to new immutable luxury resource IDs with native editorial
  image or gallery entry reveals. These add only fixed motion identifiers to
  the resource registry and approved model-facing descriptors, without
  changing earlier resource IDs or the recipe schema. The renderer opts in
  only for supported browsers, outside inline editing, and with no reduced
  motion preference. The same approved recipe release gate controls Factory
  AI/MCP selection of the new variants; original sourceBehavior remains
  not_imported. No new animation engine or third-party assets.
  Actual source-code/animation conversion in an isolated worker, arbitrary
  behavior mapping, additional slots and executable framework conversion remain pending.
- [ ] Validate the end-to-end Factory AI approved recipe selection and publish
  the native snapshot through existing confirmed owner workflow in isolated QA.
  Preserve session and owner confirmation requirements; keep demo data out of
  live drafts. Expand catalog matching beyond the bounded initial page as the
  approved library grows.
- [x] Implement approved recipe write integration with scoped MCP redesign tools.
  Reuses current OAuth, tenant permissions, request IDs, confirmations and
  receipts. Keep engineering execution separate from public MCP and tenant tools.
  Local native recipe gate tests pass; complete the full MCP integration and
  browser suite in CI before production enablement. Cross-template section
  restoration via MCP design history now uses the existing verified, tenant-
  and connection-bound receipt, including explicit null composition and the
  exact appearance overrides. Prior native snapshots may be restored without
  re-importing source archives, if their native descriptor remains valid.
  Restore uses the same owner confirmation and write/read verification; no
  arbitrary composition fields are accepted by the generic MCP design tool.
  New dashboard theme snapshots also retain the appearance overrides. Historic
  dashboard snapshots created before this change cannot recover missing overrides.
- [ ] Engineering: evaluate/pin RTK OSS (not restricted commercial edition),
  Taste Skill, Emil Kowalski skills, Scrapling for authorized public references,
  permitted MotionSites instructions; consolidate rules with current Anti-Slop,
  Impeccable, UI/UX Pro Max, Graphify and Playwright. Recheck licenses and
  dependencies. Do not bundle restricted examples/media. GetLayers, Figma,
  OpenCode and Nemotron remain optional evaluations, not automatic paid services.
- [ ] Verify native/new templates across locales, themes, screens, accessibility
  and reduced motion; verify auth, tenant isolation, bookings, catalog, inventory,
  checkout, Stripe/ATH, POS, kiosk, marketplace, notifications and regression
  tests with test fixtures, never production transactions.
- [ ] Run full V3 CI, visual audit, build, matching Netlify Deploy Preview and
  isolated browser QA; obtain owner release approval. Preserve rollback path.

## Gate for imported executable code
The browser-uploaded source is untrusted, even when submitted by a platform
administrator. A source archive is not a published template. The runtime
must select approved compiled code-owned resources or a constrained
configuration manifest; no eval, raw HTML insertion, unrestricted script,
shell command or arbitrary URL supplied by a customer may become executable.
Code requiring adaptation or a new renderer must pass review and CI before
registration. This requirement also applies to downloaded third-party designs.

No paid subscription, new infrastructure, publishing or provider credential
is authorized by this roadmap itself.

### Internal v1 composition fixture (preview enabled, production gated)
A Northline Barber base can be validated with the Balance Wellness minimal
story section and the Isla Living luxury gallery:

```json
{
  "schemaVersion": 1,
  "revision": "native-sections-v1",
  "baseTemplateSlug": "northline-barber",
  "selections": [
    {"slot":"about","resourceId":"about-minimal-v1","sourceTemplateSlug":"balance-wellness"},
    {"slot":"gallery","resourceId":"gallery-luxury-v1","sourceTemplateSlug":"isla-living"}
  ]
}
```

The resolver returns only the fixed story/gallery renderer keys and native
style identifiers. It does not import the source template's text, images,
catalog, employees, credentials, palette, payment choices or reservation rules.
The section-scoped renderer and validated draft-to-publication and redesign
paths are implemented. The browser suite includes checks for CSS isolation and
published projection on the actual shared renderer, including the motion
presets and reduced-motion path. Production approved-recipe selection remains
off until the current CI/browser proof and release approval pass. Resource IDs/revisions must remain stable after activation.
