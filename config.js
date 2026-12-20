// ─────────────────────────────────────────────────────────────
//  Overlap configuration
//
//  FIREBASE holds the public Firebase web config used by the hosted app.
//  Replace it with your own project's config, or set FIREBASE to null to
//  run in DEMO MODE: everything works, but events are saved only in this
//  browser and accounts are disabled.
//
//  These values are designed to be public — it's safe to commit them.
//  Security comes from firestore.rules, not from hiding this config.
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  APP_NAME: 'Overlap',
  FIREBASE: {
    apiKey: "AIzaSyA6T-NpLzGMrXDN9OpkwHkdahE4DrzHuGQ",
    authDomain: "overlap-32824.firebaseapp.com",
    projectId: "overlap-32824",
    storageBucket: "overlap-32824.firebasestorage.app",
    messagingSenderId: "993754723315",
    appId: "1:993754723315:web:2f1ce868268efd3314d886",
    measurementId: "G-K6HFED3VZG"
  },
};
