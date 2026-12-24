# Marketplace exploration and directions

Owner-approved reference: branded header, visible search filters, Explore list/map switch, Bright/Fiord, compact cards, gold sponsored distinction, and three navigation providers. Design read: consumer discovery (energy 2, rhythm 2, motion 2); antislop After audit. Existing logo, native typography, satin CTA palette and Factory AI radio/press animation are reused. No Uber asset/style code copied; the existing OpenFreeMap styles remain. Generic navigation icons are used until official provider brand assets are approved/available.

The list and map share the same filtered public directory/promotions; the data-only promotion stream avoids a second fetch or hidden media rail. Map initialization is opt-in, with cluster grouping, published points only, resilient address links and provider-specific URL construction from one coordinate. External sponsors may explicitly provide a public commercial address and Google Maps URL with coordinates, without altering ad publication/payment eligibility.

Checkout retains structured PR addresses, payment and scheduling. GPS is explicit and scoped to eligible storefront documents, the point/instructions are optional private transaction metadata, and public tracking omits the destination. Employee projection remains unchanged (owner view only); no new authorization. Shipping remains postal-only, pickup remains the selected merchant branch. OpenFreeMap is contacted only on map opening.

Modern Web Guidance: native dialog, forms, accessibility; reduced motion and native radios. Impeccable detector is advisory: existing unrelated layout transition/font patterns remain intentionally unchanged. Validate actual browser behavior (Chromium/WebKit/phone, theme, filters, clusters and GPS), all CI suites and Netlify preview before production.


### Full-screen map and mobile layout

- Select Map in Explore; the animated List/Map control is part of the sticky header, never hidden underneath it.
- Expand the map with the top-left control. The native modal occupies the usable viewport, including mobile safe-area insets, and uses the original MapLibre canvas.
- Pan, zoom, rotate the device, and select a business marker. A cluster zooms without closing; a business marker closes the modal and focuses the selected listing below the inline map. Escape or Minimize restores the same canvas without changing the selection.
- Confirm one attribution control, a separate legend, visible zoom controls, and no English cooperative-gesture overlay. Test both Bright and Fiord, ES/EN and 390px desktop/mobile viewport sizes.
- Address-only listings do not acquire guessed coordinates: Google Maps can use the published address/link; Waze and Apple Maps stay unavailable until an exact point is published.
- Faro Norte is explicitly fictional and preview-only. Its QA point is synthetic, clearly labeled not to visit; no real business coordinates or tenant data are altered.

- On mobile Explore uses the dynamic viewport, including safe area; the header and animated List/Map control remain visible. A long list scrolls only inside the results area. Map, legend and selected card fit the usable screen without document scroll at normal text size.
- Filters are an anchored overlay, dismissible by Escape or outside press. Opening the panel must not change the header or map geometry; long filter content scrolls inside the panel.
- Active query/category/municipality remain in their controls; mobile omits duplicate filter chips. Clear within the filter overlay resets the exploration filters.
- Confirm Location adapts the map to remaining space, keeps the action visible and puts GPS on the map. Small landscape, large accessibility text, keyboard or expanded manual coordinates can use internal scrolling rather than clipping controls.

### Nearby discovery and authenticated parity
- Design read: consumer discovery, approved blue satin, ENERGY 2 / RHYTHM 2 / MOTION 1. Reuse the branded header, native municipality selector, radio motion and map/list results; reserve blue for actions and selected controls. Feeds stay feeds. Account settings, review and messaging actions retain their semantics.
- The GPS entry is an explicit choice in the location selector. Request one browser position, retain it only in React memory, use 5 miles by default, allow 1/5/10/25 miles, and clear on manual municipality selection, sign-out or public Home. Distances are straight-line miles, not driving distances.
- Apply the radius to published Puerto Rico location coordinates only. Rank eligible listings by nearest branch, include eligible sponsored locations, and exclude address-only/unpublished points while active. No GPS coordinates are written to URL, storage, logs, API requests, advertising events or map tile URLs. With GPS active, the map frames the visitor’s selected radius even if there are no matching pins. Tile requests reflect the displayed map area; the raw GPS point is not passed to the tile provider or WebFactory APIs.
- Netlify's existing global geolocation denial stays in place; only the public Marketplace root and account path opt in for same-origin permission. Verify actual preview response headers and browser geolocation behavior before release. No camera/microphone or tenant authorization changes.
- Verification: test permission grant, denial, timeout, manual selection, clearing, filter radius boundaries, multiple branches, sponsored/organic listings, no-coordinate exclusions, EN/ES, light/dark, small screens, and return from account feed links. Do not publish until CI, preview and actual authenticated/device journeys pass.


### Follow-up: map GPS control and CI regressions
- Map toolbar exposes the same opt-in nearby search as the municipality selector. Its enabled / pending / active states are keyboard-accessible; an active control clears the radius. Full-screen exposes the same radius selector and permission error without a second location request. Selecting GPS from either entry point replaces a manual municipality, but does not persist or transmit the visitor's coordinates.
- Anchor the filter overlay to the bottom of the complete discovery header rather than to the filter row; the Explore/Offers/Businesses tabs remain reachable even while filters are open. No document expansion.
- Regression: verify control hit-testing in both themes, selecting GPS from a manual municipality, changing radio/radius while expanded, returning to inline map, denial and manual fallback. Keep the existing paid/free demo booking assertion against the actual universal payment choices instead of the retired presentation selector. Preserve inert loading/ready login geometry and the compact desktop card.
- Merchant pin audit: the current branch directory projects explicit coordinates from published Google Maps URLs only. Existing Business Control Center / Sucursales edits address and mapsUrl, not a visual pin editor. No new merchant publishing or permissions were added for this follow-up.

### Follow-up: camera, photo markers and public branch hours
- Reuse one map canvas and clustered source while filtering, changing radius or moving between inline and fullscreen. GPS places a private blue dot and fits the requested radius even with zero results; disabling it removes the dot and frames listings again. The visitor point is kept only in ephemeral browser state.
- Use existing published hero/gallery/logo or sponsored media as the marker photo, with the existing icon fallback, blue/gold distinction, grouped counts and a one-time CSS bounce on the inner face (not MapLibre’s positioning transform). Respect reduced motion. Selecting a marker returns to the existing inline card, showing its published address and today’s Puerto Rico business/branch hours. Unknown hours are labeled, not guessed.
- The directory exposes only validated public business/branch opening windows, never employee schedules or private calendar data. A branch’s effective schedule respects both the general and branch limits. Full-width canvas keeps native attribution inside its bounds at narrow widths. Modern Web Guidance: motion, layout, privacy and accessible fallbacks.
- Regression checks cover empty-radius centering, unchanged canvas, one GPS request, photo marker, time/address, full-width attribution, reduced motion and existing navigation.
