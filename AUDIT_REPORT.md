# Project audit status

## Completed in this review

- Confirmed the existing app is static HTML/ES modules backed by Firebase, with Vercel serverless endpoints in `/api` and Firestore rules at the repository root.
- The public order tracking page and endpoint were removed after the user clarified they do not want customer order tracking.
- Removed the empty `syncPublicOrder` stub.
- Documented Vercel deployment and required Firebase configuration in `BACKEND_SETUP.md`.
- Fixed reduced-motion overrides that had reintroduced transitions and animation for controls and loaders; order, product, staff-edit, quick-order, and confirmation dialogs now animate on close.
- Added modal panel scale/fade entrance and notification dropdown enter/exit motion.
- Added light-theme overrides for dark-only command/route components and the mobile header, drawer, bottom navigation, and dashboard cards.
- Tightened mobile layout spacing at 390px and 360px and bumped the theme stylesheet cache key.
- Invoice and Sales Sheet summaries now treat delivered, non-refunded orders as paid in the displayed/exported totals without rewriting stored payment fields.
- Added current-month and all-month Sales Sheet PDF print layouts; Excel exports remain available and use the navy/champagne palette.
- At the user's request, removed the unused product inventory screen, product catalogue order builder, and order-save stock adjustment. Freeform product details on orders remain available. Existing Firestore product records and legacy order product data were left untouched; the product collection remains in backups for data preservation.

## Verification checklist

| Area | Result | Evidence / limitation |
| --- | --- | --- |
| JavaScript syntax | Passed | `node --check` passed for app modules, Vercel API modules, Firebase Admin helper, and Firebase Functions source. |
| Payment summary calculation | Passed | Five checks covered delivered, unpaid, partial, delivered-partial, and refunded orders. These checks exercised display calculations only. |
| Build | Not available | Root `package.json` has no build script or frontend bundler; `npm run build` reports a missing script. Vercel serves the static files directly. |
| Lint | Not available | No lint script or lint configuration is present; `npm run lint` reports a missing script. |
| Automated tests | Not available | No test script or test suite is present; `npm test` reports a missing script. |
| Firebase live operations | Not run | No service-account credentials or `.env` files are present in this workspace. |
| Authentication / recovery | Code-reviewed only | Requires a deployed authorized domain and live Firebase Auth account to exercise. |
| Firestore rules / order CRUD | Code-reviewed only | Publishing rules or modifying live records was not performed. |
| Public order tracking | Excluded by user | No public order tracking page or endpoint is included. |
| Staff API | Code-reviewed only | Requires Vercel deployment and the private service-account environment variable. |
| Responsive / theme browser checks | Code updated; visual checks not run | CSS rules cover light-theme mobile surfaces and 390/360px widths, but no browser automation or live browser session is available here. |
| Deployment | Not verified | GitHub was updated by the user, but the resulting Vercel deployment and production behavior have not been checked here. |

## Remaining concerns

- The app uses `/orders` for current private records and still reads `/publicOrders` for legacy records. Existing Firestore rules deny anonymous reads, which is retained. This review did not migrate or bulk-copy existing data.
- The current backup is a browser download. It does not provide automated cloud backups or a restore workflow.
- Staff-account updates span Firebase Auth and multiple Firestore writes; failures partway through can leave those systems temporarily inconsistent.
- Firestore rules were reviewed as source only; production rules were not published or exercised against live users and records.

## Production deployment

Vercel serves the repository root as static HTML/CSS/JS and deploys `/api/*.js` as serverless functions; no frontend build command is required. Confirm the latest GitHub commit has a successful Vercel deployment, `FIREBASE_SERVICE_ACCOUNT` is configured privately, and the production Vercel domain is authorized in Firebase Authentication. Publish Firestore rules separately only after reviewing them, then smoke-test staff sign-in and the staff API.
