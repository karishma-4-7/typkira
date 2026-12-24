# TypingPro project audit

Audit date: 11 December 2026

## Architecture

- Frontend: React 19, TypeScript, Vite, React Router, Zustand, Tailwind CSS and project CSS.
- Backend: Express 5 in `server/index.js`.
- Storage: SQLite through `better-sqlite3`; the current database also stores authentication, subscriptions, redeem codes, progress, game state and sync operations.
- Offline: PWA service worker, IndexedDB account-scoped state and a retryable sync outbox.
- Games: four existing lazy-loaded integrations mounted through the shared game registry.
- Existing verification: `npm run lint`, Vitest and `npm run build`.

## Existing functionality before this upgrade

- Email/password registration and login, protected sessions, account settings, user roles and an admin bootstrap command.
- Free plan foundation, admin-configurable paid plans, Razorpay subscription checkout and verification hooks, redeem campaigns, feedback and audit records.
- Typing practice, a shared English/Hindi-aware typing engine, lesson library and an interactive home-row guide.
- A local exam simulator, progress page, opt-in global leaderboard and four games.
- Account-scoped offline progress and idempotent server sync.

## Audit findings before this upgrade

- The original exam screen was a single configurable simulator. Its rules and passages were frontend data, it let users change setup during a live attempt, and results were local. It did not pin an official rule version or passage on the server.
- The global leaderboard accepts synced client-submitted WPM. It is not an authoritative validated exam ranking.
- The lesson library has a beginner guide but no placement assessment or performance-driven adaptive path.
- The app had no daily test service, backend passage catalogue, reviewed content pipeline or exam-specific detail pages.
- The admin panel handles users, plans, redeem codes, feedback and audit events. It previously could not manage exams, rules, passages or daily tests.
- Payment checkout is disabled until merchant credentials and webhook configuration are supplied. Plan feature flags are not consistently enforced across app features. Account recovery and verified-email flows are absent.
- The service worker caches the app shell and same-origin GET responses, but it does not provide a curated first-use offline passage pack or a complete update workflow.
- The four games run in-app and sync summary progress. Aegis Orbit session analytics are stored per account and can queue locally while offline; they are not competitive results. The games do not share a public competitive leaderboard.
- The audit specification mentioned a design screenshot, but no screenshot was present in the supplied attachment.

## Data and security notes

- Existing user, subscription, redeem, feedback, game and sync tables are retained. New exam-related data is added through a versioned SQL migration.
- Passwords use scrypt; sessions use hashed tokens in HttpOnly cookies; admin routes check roles; mutating API requests check origin and JSON content type.
- Official rule publication must stay server controlled. The existing simulator and local typing result should not be treated as proof that a user will pass a real recruitment examination.
- Live Razorpay payments require credentials, merchant setup, webhook delivery and provider-side end-to-end verification. Those external requirements cannot be completed by source changes alone.
- Official notices can change. Exam entries must retain their source URL, cycle and review date. No unverified sample counts or rule values belong in public cards.

## Implementation status after this upgrade

1. **Audit and source research:** complete for the current implementation, AR Typing's public feature categories, SSC CGL 2026 DEST and CPCT. See `OFFICIAL_EXAM_RESEARCH.md`; this is not a complete catalogue of every recruitment exam.
2. **Exam platform:** additive database migrations, source-linked profiles and rule versions, server-backed directory/detail pages, reviewed passage library, secure server-started attempts, snapshotted rules/passages, result records, daily tests, community passage review and protected admin publication tools are connected. Only source-reviewed profiles with complete supported rules should be marked verified.
3. **Typing and games:** the existing lessons and English/Hindi typing engine remain. The four games mount through the shared app shell, with stable source discovery, an immersive route plus native fullscreen control, and per-game progress summaries. Adaptive next-challenge suggestions use local performance data. Aegis Orbit session analytics sync to private account storage and keep a local queue during connection loss. The legacy local exam simulator remains at `/exams/simulator`.
4. **Exam practice:** the exam detail page leads directly to a passage choice and practice/test mode. Reviewed passage content is cached after an online visit, so practice can run offline. Offline results remain practice estimates and queue typing metrics for account sync; timed test attempts and exam leaderboards remain server-scored. Each exam leaderboard is limited to the top ten qualified test attempts and shows the signed-in user's own rank below it.
5. **Accounts and billing:** the existing auth, admin, feedback, redeem and audit functions remain. Weekly recurring billing and the one-time offer are represented separately; the first-week offer is account-limited and activates only after a verified captured Razorpay payment. The weekly plan renews; the offer does not.

## Remaining work and production limits

- Razorpay keys, webhook secret, merchant activation/KYC, deployed HTTPS origin, and production webhook delivery are owner-supplied requirements. Until those are configured and tested, payment checkout is correctly disabled.
- The ₹1 provider minimum must be confirmed in the owner's Test Mode account; Razorpay's published material describes the ₹1 minimum while also including validation text that says currency subunits must be greater than 100.
- CPCT combines MCQ, English typing, Hindi typing, mocks and section-specific qualification; the current server attempt model is one typing passage. The new research document explicitly prevents presenting this as a full CPCT simulator.
- The app has no realtime multiplayer/matchmaking backend, adaptive lesson recommender, preloaded first-use offline exam pack, account recovery or verified-email flow. Feature flags also need a complete product-wide entitlement audit. Offline exam practice is available after the user opens an exam online once and its reviewed passages are cached.
- SSC/CPCT are only the researched sources listed in the research document. Administrators must review each current notice, post, category, cycle, source text licence, keyboard layout and scoring requirement before publishing any verified profile. No complete catalogue of all AR Typing exam entries is asserted.
- Browser-based typing tests cannot prove physical keypresses or reproduce every examination-centre input utility. Scores are practice estimates, not guarantees of real exam qualification.

## Verification history

- The current implementation passes ESLint, 51 Vitest tests, TypeScript production compilation, and `node --check server/index.js`.
- The production build emits lazy chunks for all four embedded games. Vite reports one 537.54 kB main JavaScript chunk; further bundle splitting can reduce initial download size.
- Merchant checkout/webhook behavior still requires owner-provided Test Mode credentials and a deployed HTTPS origin.
