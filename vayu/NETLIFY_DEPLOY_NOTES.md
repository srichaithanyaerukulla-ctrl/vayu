# VAYU deployment notes (Netlify)

## Build settings
- Build command: `npm run build`
- Publish directory: `dist`
- Functions directory: `netlify/functions`
- Node: 22
- API requests use same-origin `/api/...` paths. Do not set `VITE_API_BASE_URL`.

## Netlify environment variables
Set Firebase `VITE_` web-app variables with **Builds** scope (Vite embeds them during the build):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_STORAGE_BUCKET` (if provided by Firebase)
- `VITE_FIREBASE_MESSAGING_SENDER_ID` (if provided by Firebase)
- `VITE_FIRESTORE_DATABASE_ID` (only for a named database; otherwise omit)
- `GEMINI_API_KEY` (server-side **Functions** scope only)

The Community map now uses OpenStreetMap raster tiles and does not require a Google Maps API key or billing setup. Attribution is shown on the map. Map tiles require internet access and are subject to the public tile provider's usage policy.

See `FIREBASE_COMMUNITY_SETUP.md` for the complete one-time Firebase setup and verification steps.

## One-time Firebase setup for public guest contributions
1. Open Firebase Console → Authentication → Sign-in method.
2. Enable **Anonymous** sign-in. This is invisible to the user; no account form is shown.
3. Open Authentication → Settings → Authorized domains and ensure `darling-monstera-6c5da7.netlify.app` is listed (add your actual Netlify domain if different).
4. Publish the included Firestore rules: `firebase deploy --only firestore:rules` from this project after selecting the correct Firebase project, or paste `firestore.rules` into Firestore Database → Rules and Publish.
5. Ensure the default Firestore database exists in the same Firebase project and the app's `VITE_FIREBASE_PROJECT_ID` points to it.

The rules allow public read of reports marked `isPublic`, create only for authenticated anonymous users with validated fields, and one corroboration per guest UID. Do not loosen rules to unrestricted public writes. Anonymous IDs are per browser installation; clearing browser storage may create a new identity.

## Deploy
Commit and push the complete project (including `netlify/functions`, `src`, `firestore.rules`, and `netlify.toml`) to the connected Git repository. In Netlify choose **Deploys → Trigger deploy → Clear cache and deploy site**.

## Smoke tests after deploy
- `https://YOUR-SITE.netlify.app/api/health` returns JSON with `ok: true`.
- Open Community: map tiles render without a Google API key.
- Submit a test report: it appears in the shared feed and map. Open the site in a second browser/device to verify shared visibility.
- Corroborate from the second guest session: count increments once. Repeating from the same guest should be rejected.
