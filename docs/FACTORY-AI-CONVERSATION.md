# Factory AI conversation (preview only)

Owner-approved scope: full conversational public Builder, WebFactory navy/blue,
the approved Factory AI logo, English/Spanish replies, real template preview,
temporary session, no manual public wizard, final consent, and portal-side external
connections. Existing editing and isolated training workspaces are preserved.

## This implementation
- Reuses the Anthropic /api/builder-ai provider and existing proposal sanitizer/
  application path. The conversational mode returns bounded partial patches,
  recent user/assistant history, questions and a reply in the latest language.
- Uses the real StorefrontPreview and existing FinalStep/invitation/onboarding API.
  The owner must approve the same publication review; no automatic publication,
  subscription, or third-party connection is performed by the assistant.
- Stores public Builder state and local attachment originals only in memory.
  No conversation/draft resurrection on refresh. On final confirmation, stage
  referenced images through the existing image API, then copy into the business.
  Successfully finalized assets are removed from staging; orphaned staging assets
  with known timestamps expire after 24 hours (hourly production maintenance).
- Vuesax owner-provided native composer adaptation retains the textarea, file
  tray, paste/drop, accessible send and the beam; vendor/effort selectors and
  their slider dependency are intentionally omitted. Uses the approved JPEG logo
  as a cropped CSS icon, not a replacement for the WebFactory logo.
- Bounded image thumbnails for up to two compatible files per turn can be sent
  to the existing AI provider; originals stay local until final confirmation.
  Image placement is restricted to logo, cover, gallery, catalog and employee IDs, or track covers. MP3 uploads reuse the platform frame/metadata cleaner and are restricted to Artist/DJ sites. TXT/CSV files are extracted locally as bounded text; they are not stored with the site. Collective business-hours controls and optional autoplay use the draft configuration. The AI and final Builder sanitizer share the same template registry.

## Validation and follow-up
- Local: the three existing AI sanitizer tests and seven new isolated tests pass.
  New browser smoke is wired into the existing Chromium/WebKit CI job. No live
  account, billing, provider or production mutation was executed.
- Local checkout is a targeted mirror from the GitHub connector (direct clone and
  registry access unavailable). The first two commits passed Netlify build/deploy and the anti-slop audit.
  Browser inspection identified the obsolete outer Builder header and a missing
  custom-element registration; the third commit explicitly imports the composer
  and replaces the public outer layout with a full-height workspace. Full CI,
  actual provider availability, and post-correction browser checks remain pending.
- Modern Web Guidance and Impeccable pinned packages unavailable offline; no
  completed automated design scan is claimed.
- Video and PDF/DOCX extraction are not part of the verified existing Builder asset pathway. The composer does not claim to support these; evaluate the provider, site component capabilities and safe file processing before extending. Remaining: policy prompt/coherence regression cases, comprehensive capability mapping, actual streaming/provider validation, media end-to-end tests and training migration if replacing its manual practice interface is desired. Do not merge until the remaining scope and verification are complete.


## Follow-up implementation — real streaming and media QA
- The conversational client requests SSE responses. The existing Anthropic
  Messages API is called with streaming enabled; only the user-facing reply
  string is shown provisionally, not raw JSON, reasoning, or configuration.
  The draft is applied once only after a terminal, successfully sanitized
  proposal. Cancel, refusal, truncated transport and invalid output fail
  closed. The existing JSON consumer remains compatible.
- Unassigned attachments stay in session and are included in following
  messages. Two browser-decoded JPEG previews per request and bounded text
  extracts are the only file content sent to the provider. The user can
  assign supported images and MP3. Original files are only staged after
  owner review. Repeated final-submit attempts reuse successfully staged
  assets for that session. Image MIME/signature and real MPEG Layer III frame
  validation are enforced both on staging and copying. MP3 ID3 metadata is
  stripped. Staged copying enforces the current draft scope and site path.
- The provider receives deterministic missing-publication field codes and
  separate optional booking recommendations derived from the current
  configuration; these do not introduce new platform requirements.
- 20 targeted Node tests passed locally, including real SSE parsing with
  split UTF-8, incomplete transport, cancellation, provider sanitization,
  policy readiness, image/MP3 validation and isolated staged asset copying.
  The browser smoke now covers streaming fixtures, media follow-up, owner
  consent, staging payload and retry without committing a real account.
- Modern Web Guidance 1.0.5 retrieved JS, forms and accessibility guidance;
  used native streaming UTF-8 decoder, composite abort, and no live-region
  announcements for provisional tokens. Impeccable 4.1.0 is still unavailable
  in the local package cache. Full repository build and both browser engines
  remain CI checks. The last verified live preview correctly showed a 503
  unavailable error from the actual provider. No Anthropic key or base URL was
  present in the site-level Netlify variable metadata. Owner selected Anthropic
  and authorized a dedicated Deploy Preview credential, not a production key
  or a provider change. The owner must add a test key securely in Netlify;
  do not paste or log the secret.

- Follow-up: existing catalog IDs hydrate partial edits from the real draft, unknown IDs cannot delete or create records, same-name employees retain their distinct IDs, explicit service-assignment replacement and media/contact removal are supported in the temporary draft. Undo restores released pending media. Browser image decode has a native image fallback; the user-facing applied-state line is derived from real configuration diffs. 21 targeted tests pass. Netlify ANTHROPIC_BASE_URL was set and verified for deploy-preview Functions only after the owner selected Anthropic; no secret or production context was changed.

## Netlify AI Gateway (owner-selected provider)
- Factory AI uses the official pinned Anthropic SDK on the existing Netlify
  Function, with runtime-injected credentials and provider base URL. No
  client-side keys, direct Anthropic fallback, additional tenant sites, or
  model selectors. The live Netlify provider catalog was checked: the existing
  `claude-sonnet-5` model remains available and unchanged. Gateway entitlement
  is team-level: a credit-based plan with AI Features enabled is required.
- Only a valid HTTPS provider URL on the injected Gateway origin is used.
  The generic Gateway variables serve as presence/destination checks, never
  as explicit SDK credentials. Missing or conflicting configuration fails
  closed. The SDK has no automatic retries; request cancellation, the 55s
  deadline, sanitized JSON and validated terminal SSE patches are preserved.
  SDK diagnostics/tracing are disabled to avoid collecting conversation data.
  The existing per-IP rate limit remains; consumption is measured by Netlify.
- The manually configured preview-only ANTHROPIC_BASE_URL was removed so the
  Gateway can inject its values. No team plan, billing, auto-recharge, API key,
  or production setting was changed. No provider credentials were disclosed.
- 23 targeted tests passed locally, including the actual installed SDK with
  mocked Gateway transport, streaming, non-stream legacy editor, blocked direct
  endpoint/missing credentials and no auto retry on a provider 429.
  npm ci succeeded against the updated lockfile. Full CI and a real preview
  conversation are required before release. The user's redesign reuses platform
  templates and configuration; it does not generate standalone sites/code.
- Live Gateway smoke on Netlify preview commit `0cb03c9`: two isolated,
  fictional conversational requests returned HTTP 200 and valid terminal SSE
  proposals using `claude-sonnet-5`. Spanish initial café identity and English
  follow-up selected the registered `brisa-cocina` restaurant template and
  approved primary color. Gateway worked without a separate provider key or
  plan migration. No merchant was created, no payment was made, and no portal
  connections or production data were touched. The follow-up exposed a missing
  in-person payment-method toggle when the model returned only the payment
  flow; corrected proposal-only reconciliation and clarified instructions for
  in-person-only preferences and non-authoritative reply language. 24 targeted
  tests pass, including missing/contradictory method toggles and preserving
  unconfirmed default payment choices. Recheck the corrected preview.

## CI migration and compact workspace follow-up
- Baseline `1fd80db`: Netlify deploy ready and real Gateway retest returned HTTP 200, valid terminal SSE, registered template and consistent in-person payment flags. Anti-slop passed. GitHub run 50815810946 failed at the old public manual-wizard selectors in workspace, onboarding, auth locale and template tests. The core suite and both kiosk-bookings engines passed. Architecture reliability was cancelled and not considered passed.
- The outer WebFactory PR creation header reuses the existing Marketplace disclosure-menu component for Marketplace, login, language, and appearance at every viewport width. The Factory AI workspace keeps the Chat, Preview and Reset actions directly visible, plus explicit combined view on tablet/desktop where both panes fit. The owner-supplied dark-background JPEG is used byte-for-byte in the welcome; the redundant workspace identity (small icon and Factory AI title) and preview mark are removed. Marketplace is a text-only link aligned with login, and labeled language/appearance controls are aligned in the compact top menu. The welcome content can scroll independently above the visible composer. Group hours have Mon–Fri, Mon–Sat and all-days presets.
- Browser tests now drive the native `vs-prompt` through a deterministic terminal SSE fixture. They verify invitation email lock, onboarding payload/consent, localized trial duration, collective hours, real template capabilities and renderer parity, preserved preview/cart state, removal of links, in-session catalog/employee preservation, expired local draft rejection, and menu keyboard/focus/44px targets. Existing protected edit and training tests are unchanged; no manual public wizard or QA-only production route is restored. No metered provider calls or real merchant writes are required for these browser fixtures.
- Full CI and exact-commit Deploy Preview QA are required before release. Do not merge while any required check is failed, cancelled or unverified.


## Owner-approved segmented view controls
- The visual concepts inspired by the Marketplace were not incorporated. The existing Factory AI navy/blue and Light/Dark palette is preserved. The outer menu trigger has no decorative border or fill, retaining its 44px target and keyboard focus.
- The view selector adapts 00Kubi’s MIT-licensed Uiverse smooth-termite-31 radio component with scoped styles, native radio semantics, the original select and particle animations, 44px targets and reduced-motion support. Chat and Preview are mutually exclusive; combined view remains available on tablet/desktop. Reset is styled as a segment but remains a momentary button with the existing discard confirmation.
- The viewport matrix now checks keyboard selection, one checked radio, theme accent, borderless menu, animation/reduced motion and cancel/confirm reset. A smaller welcome image on 768–1023px split view addresses the previously observed clipped privacy notice without altering original artwork or other viewport layouts.
