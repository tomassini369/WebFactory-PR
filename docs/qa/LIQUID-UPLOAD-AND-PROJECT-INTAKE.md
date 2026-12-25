# Shared liquid upload and expanded template intake

The user-supplied CodeXr UI Upload Button v2 source (© 2026 CodeXr UI)
was adapted to the existing React/TypeScript application, not redrawn.
The original spring geometry, SVG layers, file card, progress ride, green
finish, tick, bubbles and error states are retained. Names and styles are
scoped; native input names, accepted types, multiple-selection, labels,
and existing storage/authorization flows remain. The original ZIP and its
bundled dependencies are not committed. Confirm distribution/usage rights
before production release; the supplied README did not state a license.

The same component covers the administrative library, business builder,
visual editor, catalog/employee/media uploads, profile and wallpaper,
kiosk backgrounds, marketplace promotions, Factory AI attachments,
CSV and backup file selection. A selected local file is not falsely
reported as transferred. Native XHR byte counts, project chunk acknowledgement,
and existing Uppy/Tus upload percentages drive determinate progress.
Preprocessing and server inspection may be indeterminate. No demo
timer declares success; a verified application result does.

## QA

- Node tests: verify project ZIP filtering and source retention, chunk
  integrity/offsets, expiry/cancellation, permissions, isolated storage,
  immutable deduplication and the liquid motion state machine.
- The actual supplied project was prepared locally, without running it:
  26,245,690 input bytes, 9,915 entries; 12 retained files and 20,660
  compressed output bytes, including HTML, CSS, JS/JSX, README,
  package manifest and SVG. The existing independent server inspector
  accepted that archive under the project profile.
- Browser admin QA checks the scoped component, light/dark icon contrast,
  native picker, selected and successful states, binary transport,
  no overflow and existing template review/release in Chromium and WebKit.
- In an isolated deploy preview, sign in as platform administrator,
  import the original ZIP (not production), confirm its retained file counts
  and quarantine status, inspect its inventory, cancel an incomplete transfer,
  retry, verify deduplication and review. Check the actual animation
  with normal/reduced motion and portrait/desktop. Confirm real uploads for
  a small image, a larger media file and a failed request; validate the
  existing destinations and no payment, publishing or permission changes.
- Deployment must remain preview-only until QA and explicit approval.
