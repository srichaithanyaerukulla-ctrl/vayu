# One-time Firebase setup for VAYU Community Air Network

VAYU keeps its no-registration guest experience. The app silently creates a Firebase **anonymous** session so Firestore security rules can identify each guest when publishing or corroborating an observation. No email, password, or sign-in screen is shown.

## 1. Enable anonymous authentication

1. Open the Firebase Console for the project used by VAYU.
2. Go to **Authentication → Sign-in method**.
3. Enable **Anonymous** and save.
4. Go to **Authentication → Settings → Authorized domains**.
5. Add `darling-monstera-6c5da7.netlify.app` if it is not already listed. Add any custom domain used by the site too.

Firebase's official guide: https://firebase.google.com/docs/auth/web/anonymous-auth

## 2. Publish Firestore rules

1. Open **Firestore Database → Rules** in the same Firebase project.
2. Replace the current rules with the contents of this project's `firestore.rules`.
3. Click **Publish**.

The included rules allow:
- Public reads only for community reports marked `isPublic: true`.
- Report creation only by an authenticated Firebase identity, including an anonymous guest identity, with bounded text, valid coordinates and an allowed category/severity.
- A guest to corroborate another guest's report once, using an atomic counter update and a matching corroboration record.
- No unrestricted write access to the database.

Do not replace these rules with `allow read, write: if true`.

## 3. Check Netlify environment variables

Set these as **Builds** environment variables because Vite embeds them into the browser bundle:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_STORAGE_BUCKET` (if provided)
- `VITE_FIREBASE_MESSAGING_SENDER_ID` (if provided)
- `VITE_FIRESTORE_DATABASE_ID` only if you use a named Firestore database; otherwise leave it unset.

Set `GEMINI_API_KEY` as a **Functions** environment variable only. Never prefix it with `VITE_`.

No `VITE_API_BASE_URL` or `VITE_GOOGLE_MAPS_API_KEY` is required. The API is same-origin Netlify Functions; the Community map uses OpenStreetMap tiles.

## 4. Deploy and verify

1. Commit and push the complete project files to the Git repository connected to Netlify.
2. In Netlify choose **Deploys → Trigger deploy → Clear cache and deploy site**.
3. Open `/api/health`; it should return JSON with `ok: true`.
4. Open Community; map tiles should load if the browser has internet access.
5. Submit a test report. It should appear in the shared feed.
6. Open the site on a second browser/device and verify the report is visible there.
7. Corroborate it from the second guest session. The count should increment once; another attempt from that same guest should be rejected.

## Notes and limits

- The map uses the public OpenStreetMap raster tile service, requires internet access, and displays attribution. It is intended for modest demonstration use, not heavy commercial traffic. For sustained high traffic, use a hosted tile provider with an appropriate service plan.
- Anonymous identities are browser/device scoped. Clearing site data can create a new anonymous identity.
- Citizen observations remain unverified reports. A corroboration is not official regulatory verification.
- Firebase anonymous sign-in and Firestore writes cannot be confirmed until the console steps above are completed in the actual Firebase project.
