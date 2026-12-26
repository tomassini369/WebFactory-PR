# Shared liquid upload and expanded template intake

The user-supplied CodeXr UI Upload Button v2 source (© 2026 CodeXr UI)
was adapted to the existing React/TypeScript application, not redrawn.
The original spring geometry, SVG layers, file card, progress ride, green
finish, tick, bubbles and error states are retained. Names and styles are
scoped; native input names, accepted types, multiple-selection, labels,
and existing storage/authorization flows remain. The original ZIP and its
bundled dependencies are not committed. The supplied README did not state
a license. The library collects no license declarations or evidence of ownership.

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
- The initial local inspection of the supplied project yielded
  26,245,690 input bytes and 9,915 entries. The separate review copy had
  12 retained files and 20,660
  compressed output bytes, including HTML, CSS, JS/JSX, README,
  package manifest and SVG. The existing independent server inspector
  accepted that archive under the project profile.
- Browser admin QA checks the scoped component, light/dark icon contrast,
  native picker, selected and successful states, binary transport,
  no overflow and template configuration and activation in Chromium and WebKit.
- In an isolated deploy preview, sign in as platform administrator,
  import the original ZIP (not production), confirm its retained file counts
  and quarantine status, inspect its inventory, cancel an incomplete transfer,
  retry and verify deduplication and the inventory. Check the actual animation
  with normal/reduced motion and portrait/desktop. Confirm real uploads for
  a small image, a larger media file and a failed request; validate the
  existing destinations and no payment, publishing or permission changes.
- Deployment must remain preview-only until QA and explicit approval.

### Administrative ZIP workflow

1. Save a ZIP. Check that the original remains byte-for-byte intact and that
   its inventory opens without a licensing prompt or review checklist.
2. In the isolated browser test, select a native category, style and section.
   Save the configuration and create a preview. Verify the catalog stays empty.
3. Activate the preview in one request. Verify the catalog offers only the
   selected native mapping and deactivation removes it from new selections.
   Repeat with a prior record to check that private references remain hidden.
4. Verify missing sections, stale revisions, corrupt archives, unauthorized
   requests and foreign origins still fail. Check the original again.
5. The design audit reported the same 38 findings across the existing app,
   with none in the four template import components. The existing layout,
   theme controls and motion settings remain in place.

### Follow-up regression repair (PR #175)

The first full CI detected four underlying integration issues (five browser jobs
and the aggregate gate): Builder navigation cancelled an in-flight image upload,
the native File was cleared before WebKit's request fixture could inspect its
bytes, decorative upload text polluted implicit file-input labels, and the
administrative fixture matched the animated filename instead of the stored row.
The Builder now owns and cancels transfers at the Builder lifetime boundary,
keeps its publish/new-upload guard active between steps, and the file input
retains native selection until transfer settlement. Explicit localized names
match the existing visible field labels; the admin check targets the stored
list row without weakening the binary transport, review, or release checks.
The Builder's held-request browser regression also returns to the prior step
while the transfer is in flight. Production, auth, payments, storage destinations
and the supplied motion engine are unchanged.

The pinned Modern Web Guidance forms/accessibility guidance was retrieved for
stable native file labels and actual transfer state. Impeccable's existing
source audit reported 38 recommendations across the application; no unrelated
visual redesign was attempted. Local Playwright browser binaries were absent
and their download was unavailable in this environment, so the unchanged
Chromium/WebKit suites are required on the new GitHub CI revision.


### Original floating paper restoration (PR #175)

The owner requested the missing illustration and original drag interaction.
Restore the source paper, idle floating geometry, pointer capture, reachable
pill and spring return, plus the original real-file drop entrance and
post-success return. The illustration is never a synthetic File. Tapping,
keyboard activation or releasing it over the pill opens the single native
file picker; selection/cancellation cannot initiate a simulated upload. The
existing real file handlers and verified-transfer progress/finish remain.
The responsive wrapper reserves the original paper's full height; idle
motion stops off-screen and the reduced-motion preference remains supported.
Modern Web Guidance (drag, natural interactions, accessibility) informed the
pointer capture and alternative activation. Browser fixtures now check the
visible, uncut paper and the native drag-to-chooser flow before quarantining
the exact real fixture bytes.

Local Node suite: 1,259 passing; build successful. The Impeccable detector
reported the same 38 existing recommendations (including the two original
elastic curves, deliberately retained per owner request). Playwright's browser
binary download failed locally, so the strengthened Chrome/WebKit Preview
checks must finish in GitHub CI before sign-off.

### Original paced ride restoration

The supplied reference video shows an absorbed paper moving through several
visible progress stages before turning green. Comparing the original ZIP
confirmed that the six progress legs, quadratic easing, PACE/PAUSES constants
and jitter were in its `lib/upload.js`. The previous adaptation fed full
rapid transfer completion straight into the spring, shortening its ride to
roughly 0.6 seconds. `src/liquid-upload/upload.mjs` now adapts those original
visual timing constants with a confirmed-progress ceiling. Fast confirmed
uploads play the original nominal two-second sequence; slow transfers extend
pauses instead of inventing bytes; unknown processing has no fabricated
percentage; only a verified result can release the final green animation.
Reduced motion skips spatial pacing. The real upload remains immediate so
Builder navigation guards, security, native file retention, and authorization
remain unchanged. Early acknowledgements survive the glide/absorption, and
selecting a real file after the illustrated drag resumes the drop entrance.
A cancelled Factory AI attachment chooser now leaves the composer collapsed,
fixing the clipped welcome privacy notice in the previous CI. The admin
browser fixture captures normal-motion phase timings and intermediate
progress as well as existing reduced-motion and raw byte checks. The focused
unit regressions check all six original legs, fast, slow, unknown, error,
reduced-motion and actual picker behavior. Modern Web Guidance (progress,
motion) informed the confirmed/indeterminate distinction and reduced motion.

Local suite: 1,263 passed and production build succeeded. Impeccable reported
38 recommendations, unchanged; the original elastic motion remains deliberate.
The browser smoke scripts could not launch locally because Chromium/WebKit
binaries are unavailable. The matching preview CI must finish before release.


### Full originals and the reference animation

The portal sends the selected ZIP unchanged. The browser and the background
worker compare the source SHA-256. A committed import includes a private
source and an independently inspected review copy. The server verifies the
stored bytes, including on a duplicate upload. A source that differs only
in its lockfile gets its own import ID. Staging cleanup leaves the retained
original in quarantine. Historical imports that only received a filtered ZIP
cannot recover discarded bytes without a fresh upload.

The preview at `/design-preview/upload/index.html` runs the supplied demo's
eight source files from reviewed, fixed build inputs. A test checks each file
against the original archive. The preview is available from the matching
import and runs in a sandbox with no network transfers. Production builds
omit this demo. The shared portal control uses the original document, spring
motion, six progress legs and finish with native file selection and actual
transfer results. Only the demo uses simulated progress.

Local QA used Upload button v2(1).zip with SHA-256
`7a19d64c1d2e8dad20c9d29c12c4d66e4aaa271bae8a4f7eb50c9fe7ce6d6f09`.
Chromium and WebKit sent all 26,245,690 bytes in nine requests at 390 and
1440 px. The in-memory quarantine returned an exact byte match for all 9,915
entries. The review copy retained 12 files and measured 20,660 bytes.
The local suite passed 1,269 tests. Modern Web Guidance on forms and
progress informed validation and accessible status reporting. The detector
reported 38 existing recommendations. The two original elastic motion
curves are intentional.

Run `npm run build` in a non-production environment and then
`npm run qa:template-project` for a generated multi-chunk ZIP. Set
`QA_ENGINE=webkit` to run WebKit and `WF_QA_ZIP` to test a local project
archive. The script runs against loopback and an in-memory administrator
fixture. It checks both the recovered archive and the separate simulation.
The administrative smoke test also checks the pointer drag and native picker.

An authenticated upload to the isolated deployment and testing on a physical
iPhone remain separate release checks. Never move quarantine data or
credentials between the preview and production.
