# Project audit status

## Completed in this review

- Confirmed the existing app is static HTML/ES modules backed by Firebase, with Vercel serverless endpoints in `/api` and Firestore rules at the repository root.
- The public order tracking page and endpoint were removed after the user clarified they do not want customer order tracking.
- Removed the empty `syncPublicOrder` stub.
- Removed the invalid Netlify functions directory setting and documented Netlify as static-preview-only until equivalent functions are implemented.
- Documented Vercel deployment and required Firebase configuration in `BACKEND_SETUP.md`.
- Fixed reduced-motion overrides that had reintroduced transitions and animation for controls and loaders; order, product, staff-edit, quick-order, and confirmation dialogs now animate on close.
- Added modal panel scale/fade entrance and notification dropdown enter/exit motion.
- Added light-theme overrides for dark-only command/route components and the mobile header, drawer, bottom navigation, and dashboard cards.
- Tightened mobile layout spacing at 390px and 360px and bumped the theme stylesheet cache key.

## Verification checklist

| Area | Result | Evidence / limitation |
| --- | --- | --- |
| JavaScript syntax | Passed | `node --check` passed for app modules, Vercel API modules, Firebase Admin helper, and Firebase Functions source. |
| Build | Not available | Root `package.json` has no build script or frontend bundler; `npm run build` reports a missing script. Vercel serves the static files directly. |
| Lint | Not available | No lint script or lint configuration is present; `npm run lint` reports a missing script. |
| Automated tests | Not available | No test script or test suite is present; `npm test` reports a missing script. |
| Firebase live operations | Not run | No service-account credentials or `.env` files are present in this workspace. |
| Authentication / recovery | Code-reviewed only | Requires a deployed authorized domain and live Firebase Auth account to exercise. |
| Firestore rules / order CRUD | Code-reviewed only | Publishing rules or modifying live records was not performed. |
| Public order tracking | Excluded by user | No public order tracking page or endpoint is included. |
| Staff API | Code-reviewed only | Requires Vercel deployment and the private service-account environment variable. |
| Responsive / theme browser checks | Code updated; visual checks not run | CSS rules cover light-theme mobile surfaces and 390/360px widths, but no browser automation or live browser session is available here. |
| Deployment | Not performed | No deployment was requested or tested; do not treat this change as a production deployment. |

## Remaining concerns

- The app uses `/orders` for current private records and still reads `/publicOrders` for legacy records. Existing Firestore rules deny anonymous reads, which is retained. This review did not migrate or bulk-copy existing data.
- Inventory updates are best-effort client operations and are not transactionally coupled to order creation or edits. Fixing this safely needs a server-side order write path or a carefully designed inventory ledger and migration strategy; do not infer stock consistency from an order save.
- The current backup is a browser download. It does not provide automated cloud backups or a restore workflow.
- Staff-account updates span Firebase Auth and multiple Firestore writes; failures partway through can leave those systems temporarily inconsistent.
- Netlify is not a production option until the APIs are ported to Netlify Functions and deployed with equivalent private credentials.

## Production deployment

Deploy the repository root to Vercel with no frontend build command. Configure `FIREBASE_SERVICE_ACCOUNT` as a private Vercel environment variable for the environments that need APIs. Add the production Vercel domain to Firebase Authentication authorized domains and enable Email/Password sign-in. Publish reviewed Firestore rules separately with `firebase.cmd deploy --only firestore:rules`. Then verify staff sign-in, the staff API, and a real order tracking lookup on the deployed domain.
