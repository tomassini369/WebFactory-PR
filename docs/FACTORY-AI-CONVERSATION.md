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
