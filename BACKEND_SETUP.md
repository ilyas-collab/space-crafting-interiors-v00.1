# Deployment and Firebase backend

Vercel is the supported production host. The staff account API runs as Vercel serverless functions under `/api`. Firebase Admin SDK credentials are read only from Vercel's private `FIREBASE_SERVICE_ACCOUNT` environment variable. Staff API requests require a valid Firebase ID token, and the server checks the caller's current active Administrator profile in Firestore.

The root `netlify.toml` is retained for static previews only. It deliberately does not point to the missing `netlify/functions` directory. Netlify cannot host the complete application as configured: its staff API needs equivalent Netlify Functions before it can be used for production.

## Files in the GitHub repository

- Replace `admin.html` and `js/admin.js` with the updated local files.
- Add `api/staff/create.js`, `api/staff/update.js`, and `api/staff/remove.js`.
- Add `lib/firebaseAdmin.js`.
- Replace the root `package.json` and `firebase.json` with the updated versions.
- Keep `firestore.rules` at the repository root.
- The Firebase `functions/` folder is not used by this deployment. Do not run `firebase deploy --only functions`.

Vercel Hobby includes serverless functions within its included usage limits: https://vercel.com/docs/plans/hobby

## Configure the private Firebase credential in Vercel

1. In Firebase Console, open Project settings → Service accounts → Generate new private key. Save the downloaded JSON securely on your computer.
2. In Vercel, open this project → Settings → Environment Variables.
3. Add an environment variable named `FIREBASE_SERVICE_ACCOUNT`.
4. Paste the complete contents of the service-account JSON file as its value. Select Production (and Preview if needed), then save.
5. Never upload this JSON file to GitHub, Vercel source files, or chat. If it is accidentally exposed, delete/revoke that service-account key in Google Cloud IAM and create a replacement.
6. Redeploy the latest Vercel deployment so the function receives the variable.

The Firebase Admin SDK uses this private credential to verify Firebase ID tokens and make privileged Firebase changes from the backend. Keep the credential private: https://firebase.google.com/docs/admin/setup and https://firebase.google.com/docs/auth/admin/verify-id-tokens

## Deploy on Vercel

1. Import this repository into Vercel and use the repository root as the project root. No frontend build command is required; the application is served as static HTML/CSS/JS and `/api/*.js` is deployed as serverless functions.
2. Add `FIREBASE_SERVICE_ACCOUNT` as described above for Production and any Preview environments that need staff APIs or order tracking.
3. In Firebase Authentication, add the production Vercel domain to Authorized domains and enable Email/Password sign-in.
4. Deploy the site. Confirm `/login.html`, `/admin.html` (after sign-in), and a staff API request are served correctly.
5. Deploy Firestore rules separately with the command below, after reviewing the current production data model and rules.

There is no npm build script or frontend bundler in this static project. Production readiness depends on Vercel's static file and serverless-function deployment, Firebase configuration, and published Firestore rules.

## Publish Firestore rules on Spark

Firebase rules are separate from the Vercel API and can be deployed without deploying Cloud Functions. From the project folder run:

```powershell
firebase.cmd deploy --only firestore:rules
```

Review the local `firestore.rules` before deployment because this command publishes that file to the Firebase project.
