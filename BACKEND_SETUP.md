# Firebase backend setup

The Vercel site remains static. Firebase Cloud Functions now handles creating, editing, disabling, and removing staff accounts. The callable functions verify the signed-in Firebase user and read the caller's current `users/{uid}` profile on the server; a role sent by the browser is never trusted.

## Deploy once

1. Install Node.js 22 and the Firebase CLI (`npm install -g firebase-tools`).
2. In the project folder, sign into the Firebase CLI: `firebase login`.
3. Link this folder to the existing Firebase project: `firebase use --add` and select `comfort-furniture-4a5cc`.
4. From the project folder, deploy the backend and Firestore rules: `firebase deploy --only functions,firestore:rules`.
5. Confirm the Functions deployment completed in the Firebase console. The Firebase project needs the Blaze plan to deploy Cloud Functions; review billing and set a budget alert before deployment.
6. Push the repository changes to GitHub and let Vercel redeploy the static files. Vercel does not host these Firebase functions.

The `firebase.json` file deploys the existing `firestore.rules` from this repository. If you have newer rules already published in the Firebase console, review/merge them before deploying this file.

## Security notes

- Keep `functions/` in GitHub; never commit a service-account key. Firebase supplies the Admin SDK credentials to deployed Functions.
- The current administrator must already have a `users/{uid}` document with `role: "admin"` (or an existing supported admin alias) and must not have `active: false`.
- Creating a staff account now requires a password of at least 8 characters.
- `admin.html` is still a static file, so its HTML source can be downloaded by visitors. The page stays hidden until Firebase Auth and the Firestore account profile finish loading. Firestore Rules and server-side functions enforce access to business data and privileged account changes.
- App Check is not enforced by these functions yet because the site's reCAPTCHA/App Check site key has not been configured in the browser app. Add and verify an App Check provider in Firebase before enabling `enforceAppCheck` on the functions.
