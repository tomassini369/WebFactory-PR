# Commercial landing — Un día en tu negocio

Source: owner-provided `webfactory-landing.zip` (28 December 2026). The
exported HTML is the supplied site's compiled semantic markup and inline icons;
the editable film, motion, translations, and device rendering sources are
adapted from the ZIP's `codigo/src`. Supplied photographs, sample screens, videos
and licensed Google Sans Flex font are local assets. The official two header
logo PNGs are unchanged and used by AdaptiveLogo.

The component at `src/HomePage.tsx` owns the only commercial landing at
`/crear`. The original `PublicHeaderMenu`, ThemeProvider, portal-language,
portal-auth, MembershipPlans and FeedbackPreferences are reused. Marketplace
retains `/`. All commercial links are same-origin; demo data is illustrative,
not connected to business operations. A dedicated Vite entry loads only the landing and shared control styles, preventing
generic workspace selectors such as .hero and .devices from overriding the ZIP.
The isolated full-page route prevents
film/3D listeners and resources from surviving navigation to other surfaces.
The supplied automatic story timing, manual scroll, and reduced-motion
fallbacks are retained; the shared dropdown provides its play/pause control. The supplied ZIP's duplicate header, themes, language
storage and pricing controls are not installed.
Two supplied silent clips (opening and serving) were re-encoded at the same
dimensions, frame rate and duration for the repository upload size limit.
