# VAYU community and map update

## Included changes
- Replaced the Google Maps JavaScript integration with a small interactive OpenStreetMap tile map. It supports pan, zoom, report markers, marker details and click-to-place report coordinates; no Google Maps API key is needed.
- Added visible OpenStreetMap attribution and a fallback link if map tiles fail to load.
- Added invisible Firebase anonymous guest sessions for shared community publishing and corroboration; no registration form or visible sign-in screen is introduced.
- Added Firestore create validation and atomic one-per-guest corroboration rules.
- Public report reads use a simple `isPublic == true` query and client-side sorting, avoiding a composite-index requirement.
- Community Firestore subscriptions start only while the Community tab is open.
- Firebase setup failures are presented as actionable messages rather than silently storing new reports locally or claiming that they were shared.
- Removed the unused Google Maps React SDK dependency and Google Maps key configuration.
- Retained same-origin Netlify API routing, no API base URL, the VAYU logo, Gemini single-request configuration and deterministic fallback.

## Checks run in this build environment
- 7 Node test cases passed, including AIRSHIFT/Home Guard decision tests and map coordinate projection tests.
- 22 TypeScript/TSX files transpiled with zero syntax diagnostics.
- Relative source imports were checked; no missing relative imports were found.
- Source audit confirmed there are no `VITE_API_BASE_URL` or Google Maps SDK references in the app source.
- ZIP integrity checked after packaging.

## Not claimed
- A fresh `vite build`/full dependency type-check was not run because npm registry access timed out in this environment.
- The live Netlify deployment and the user's Firebase Console settings cannot be changed from this archive. Shared Community writes require Anonymous Authentication to be enabled and the included Firestore rules to be published. See `FIREBASE_COMMUNITY_SETUP.md`.
- OpenStreetMap's standard public tile service is best-effort, not an SLA-backed production tile provider. For sustained/high-volume usage, configure a hosted tile provider with a suitable usage plan.
