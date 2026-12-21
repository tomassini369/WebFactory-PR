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
  Image placement is restricted to logo, cover, gallery, and catalog IDs.

## Validation and follow-up
- Local: the three existing AI sanitizer tests and five new isolated tests pass.
  New browser smoke is wired into the existing Chromium/WebKit CI job. No live
  account, billing, provider or production mutation was executed.
- Local checkout is a targeted mirror from the GitHub connector (direct clone and
  registry access unavailable). Full TypeScript build, design detector, actual
  provider availability and Netlify preview/browser checks remain pending CI.
- Modern Web Guidance and Impeccable pinned packages unavailable offline; no
  completed automated design scan is claimed.
- Initial Builder server flow currently supports image assets, not MP3/video/document
  ingestion or employee image assignment. These are not represented as working
  in this initial patch; verify and extend existing merchant media transport for
  creation before release if required. Remaining work: complete music/document
  ingestion, structured in-chat controls for schedule and policies, comprehensive
  capability registry, actual streaming/provider validation, and training migration
  if replacing its manual practice interface is desired. Do not merge this draft
  until the remaining scope and verification are complete.
