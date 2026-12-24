# Typing platform status and remaining work

Audit updated: 11 December 2026

## Current scope

This repository has a desktop-first React/TypeScript typing app, a Node API, SQLite persistence, account authentication, administrator tools, redeem campaigns, subscription checkout, four integrated games, a reviewed exam catalogue, offline-first progress and account sync. It is a substantial base, but the full requested vision is not 100% complete. The remaining requirements are listed below so the site does not imply functionality it cannot guarantee.

## Feature status

| Area | Implemented | Remaining |
| --- | --- | --- |
| Typing practice | English/Hindi timed practice; mixed, paragraph, sentence, word, number/data-entry, code and custom modes; beginner finger guide; lessons; local history; WPM and accuracy feedback | Grow and review the lesson/passage library; improve accessibility and device-specific behavior |
| Exam preparation | Server-backed exam directory/detail pages; source-linked, versioned rules; reviewed passages; test/practice attempt snapshots; daily tests; admin review/publish flow; legacy simulator | Populate current exam/post/cycle profiles only after official source review. CPCT's MCQ plus two-language multi-section test is not simulated as one attempt. Browser results are practice estimates, not official qualification decisions |
| Games | Four lazy-loaded integrations, common launch/library UI, level/difficulty selection, local progress and account sync | No realtime multiplayer or matchmaking service; no server-authoritative game results or cross-game competitive analytics |
| Accounts | Email/password auth, password hashing, expiring HttpOnly sessions, account separation, password change, super-admin bootstrap and local password reset | Email verification and account recovery need a configured mail provider; deployment monitoring and abuse controls remain |
| Offline and sync | App shell/PWA; local practice; account-scoped IndexedDB outbox; retry, idempotency and acknowledgement; lesson/game/practice records sync after reconnect | Curated first-use offline exam pack and real browser restart/storage-quota/account-switch acceptance checks; existing games retain internal save formats |
| Billing | Admin-configurable weekly/monthly/yearly recurring plans, one-time seven-day ₹1 first-week order, server-side signature/payment checks, captured-payment and subscription webhooks, redeem grants and account history | Owner must configure merchant keys, Test Mode/live webhooks and complete end-to-end provider tests. Feature flags are not yet a complete product-wide free/paid access policy |
| Redeem | Admin creates high-entropy campaign codes with plan, duration, use limit and expiry; only hashes are stored; admin can disable codes | Set business terms and support/monitoring procedures; verify campaign policies before launch |
| Admin | Protected admin/super-admin login; dashboard; users/roles; exam rules; passage review; daily tests; plans; redeem batches; feedback; audit | Production backup/restore runbook, access monitoring and admin alerts |
| Community | Opt-in practice leaderboard and feedback; community passage review queue | Competitive scores are not anti-cheat hardened for prizes; add user reporting and moderation controls |
| Desktop | Desktop-oriented web experience and installable PWA | Signed desktop package, updates and OS-specific offline validation |

## Billing notes

Recurring access is server-backed and activates only after provider-confirmed subscription state. The ₹1 introductory offer is a separate one-time order for seven days; it does not renew. The ₹5 weekly subscription must be selected separately and is recurring. The first-week offer is limited to one successful checkout per account.

Razorpay key ID, API key secret and webhook secret are not stored in this repository. Follow [Razorpay setup](RAZORPAY_SETUP.md), enter the values in the server `.env`, use `payment.captured` and subscription webhook events, and complete Test Mode end-to-end checks before collecting live payments. Razorpay's published material describes the ₹1 minimum and also includes validation text referring to currency subunits greater than 100; confirm ₹1 with the merchant's enabled payment methods in Test Mode.

Plan features are recorded and displayed, but there is not yet a consistent policy that makes selected features exclusive to paid plans. Do not promise paid-only feature access until the policy is defined and enforced in both UI and API.

## Exam research and accuracy

See [official exam research](OFFICIAL_EXAM_RESEARCH.md) for source links to SSC CGL 2026 DEST, CPCT and AR Typing's public practice categories. Researching these sources does not create a verified profile automatically. Each profile needs a named cycle, direct source, supported scoring fields, correct input/layout rules, passage rights, reviewer and review date. Exam notices can change; no public feed was found that would safely keep all profiles updated automatically.

The current attempt model runs one typing passage. It cannot reproduce CPCT's 75-MCQ section plus English and Hindi typing sections, separate mocks and skill-suitability qualification in one session. Do not publish it as a complete CPCT test simulator. Likewise, a browser cannot prove physical keypresses or duplicate every exam-centre input utility, so results must remain estimates.

Practice passages are not presented as official past papers. Only use original/editorial material, licensed text, or content with documented reuse rights.

## Storage and scaling

SQLite is configured for a single Node service with persistent storage. Keep `DATA_DIR` on a backed-up disk; do not deploy on ephemeral storage or run independent instances against separate SQLite files. Move to shared PostgreSQL before horizontal scaling and rehearse backup restoration.

## Release steps

1. Sign in to the active super-admin account, change the generated password, and review access to the admin panel.
2. Set persistent `DATA_DIR`, HTTPS, exact `APP_ORIGIN`, and reverse-proxy settings. Back up SQLite and test a restore.
3. Follow [Razorpay setup](RAZORPAY_SETUP.md): add Test Mode keys locally, configure the webhook, test the one-time offer and weekly recurring payment, then test cancellation. Replace with Live Mode only after merchant activation and successful test delivery.
4. Decide the free/paid feature matrix and enforce it consistently in the UI and API before selling feature-specific access.
5. Review each exam profile and passage against its current official notice, rights and scoring rules before marking it verified.
6. Validate offline recovery in supported browsers, including browser restart, account switching and reconnect.
7. Treat realtime multiplayer and signed desktop distribution as separate implementation/release milestones; neither is currently in this repository.

## Verification history

- Earlier audit runs passed lint, the existing test suite, build, and manual sync/admin API smoke flows.
- Current exam/billing/number-mode changes pass `npm run lint`, `npm run build`, and Node server syntax checks.
- Database migrations 1–3 are applied to the existing local database. Razorpay checkout itself remains unverified until owner-supplied Test Mode credentials and webhook delivery are available.
