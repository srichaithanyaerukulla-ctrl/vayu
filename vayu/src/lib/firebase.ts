import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Firebase provides public Community reads and an invisible anonymous guest identity for writes.
// No manual sign-in screen, email, or password is used.
const env = import.meta.env;
export const firebaseConfigured = Boolean(
  env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID
);

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'firebase-not-configured',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'localhost',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'vayu-not-configured',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: env.VITE_FIREBASE_APP_ID || '1:000000000000:web:not-configured',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = env.VITE_FIRESTORE_DATABASE_ID
  ? getFirestore(app, env.VITE_FIRESTORE_DATABASE_ID)
  : getFirestore(app);
export const auth = getAuth(app);

// Create an invisible Firebase anonymous session so guest users can safely
// publish and corroborate community reports without a registration flow.
let guestSessionPromise: Promise<string> | null = null;
export function ensureGuestSession(): Promise<string> {
  if (!firebaseConfigured) {
    return Promise.reject(new Error('Community sharing is not configured. Add the Firebase web app settings in Netlify and redeploy.'));
  }
  if (auth.currentUser) return Promise.resolve(auth.currentUser.uid);
  if (!guestSessionPromise) {
    guestSessionPromise = signInAnonymously(auth)
      .then((credential) => credential.user.uid)
      .catch((error: unknown) => {
        guestSessionPromise = null;
        const code = (error as { code?: string })?.code;
        if (code === 'auth/operation-not-allowed') {
          throw new Error('Enable Anonymous sign-in in Firebase Console → Authentication → Sign-in method to publish community reports.');
        }
        if (code === 'auth/unauthorized-domain') {
          throw new Error('Add this Netlify site domain to Firebase Authentication → Settings → Authorized domains.');
        }
        throw new Error(error instanceof Error ? error.message : 'Could not start the secure guest session.');
      });
  }
  return guestSessionPromise;
}

