# Typkira

Typkira is a desktop-first English and Hindi typing practice platform built with React, TypeScript, and Vite. It contains timed practice modes, lessons, an exam simulator, four integrated games, local-first progress, account login, an administrator workspace, opt-in leaderboards, redeem campaigns, and a server-backed Razorpay subscription flow.

## Copyright and protection

Copyright © 2026 Typkira. All rights reserved. The Typkira name, logo, interface, original practice material, and application source are not licensed for copying, modification, redistribution, or reuse without written permission. Third-party packages and content remain subject to their own licenses. Browser-delivered code and assets can still be inspected or copied; this notice states the reuse terms but cannot technically prevent that.

The server enables Helmet security headers and a content security policy, validates request origins for state-changing API calls, limits sensitive endpoints, bounds JSON request size, and uses secure session cookies in production. Keep `.env`, database files, and private backups out of Git.

## Requirements

- Node.js 22.16 or later
- npm
- A persistent writable directory for the SQLite database when deployed
- Razorpay account keys and a webhook secret to accept payments

## Run locally

```sh
npm install
npm run dev
```

The development command starts the API on port 3001 and Vite on port 5173. Vite proxies `/api` requests to the API. The first server run creates `data/typeforge.sqlite`.

Create the first administrator from a terminal. The command creates a random one-time password and prints it once; sign in with it and change the password from Account Settings.

```sh
npm run admin:create -- admin@example.com "Site Administrator"
```

If an administrator password is lost, the local operator can generate a new one-time password and revoke old sessions with `npm run admin:reset-password -- admin@example.com`. This command works for an active administrator and for an existing account whose email is configured as `PRIMARY_ADMIN_EMAIL` or `SECONDARY_ADMIN_EMAIL`. Resetting the configured primary account restores its super-admin role and signs out the previous primary. Administrator sign-in still requires the email security code.

Build and serve the production app:

```sh
npm run build
npm start
```

The production server serves the Vite build and the API from one origin. Set `PORT` and `DATA_DIR` for the host. Configure the reverse proxy to forward HTTPS traffic to Node; set `TRUST_PROXY=1` when the proxy supplies the client protocol and IP headers.

## Payment setup

Copy `.env.example` to `.env` and enter Razorpay **Test Mode** credentials first. Never put the key secret or webhook secret in Vite variables, source control, or the browser build.

```dotenv
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
SUBSCRIPTIONS_ENABLED=true
APP_ORIGIN=https://your-domain.example
```

Subscriptions stay disabled by default. Set `SUBSCRIPTIONS_ENABLED=true` on the server only for a configured Test Mode run. Configure a Razorpay webhook at `https://your-domain.example/api/webhooks/razorpay` with a matching webhook secret. Subscribe to `payment.captured`, `subscription.authenticated`, `subscription.activated`, `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.paused`, `subscription.resumed`, `subscription.cancelled`, and `subscription.completed`. The webhook secret is separate from the API key secret. The app verifies the raw webhook body, deduplicates event IDs, and grants access only after it verifies a captured first-week payment or an active subscription state. Keep test keys enabled until both checkout paths and webhook delivery succeed.

Administrators manage weekly, monthly, and yearly plans in the Admin Panel. The seeded paid plans are ₹5 per week (recurring) and a one-time ₹1 first-week offer (7 days, no auto-renew). The offer is limited to one successful checkout per account; after those seven days the learner can choose the recurring plan separately. Razorpay billing plans are provisioned at first checkout for recurring plans. Plan price and billing frequency become immutable after provisioning; create a new plan for new terms.

## Account and admin features

- Email/password login, email-verified account registration, Google sign-in, one-time administrator sign-in codes, password recovery, server-side scrypt password hashes, httpOnly session cookies, logout, and password change.
- The initial super administrator is provisioned using `npm run admin:create`. Super administrators can grant or remove administrator access for existing accounts.
- The Admin Panel manages paid plans, one-time redeem codes, campaign duration and expiry, user suspension, learner feedback status, live arena rooms, site announcements, and an audit log.
- Redeem codes are high-entropy random values. The full code is displayed only at creation time; only its SHA-256 hash is stored. Admins can download a newly generated batch once.
- Leaderboard profiles are private by default. Only a display name and aggregate practice metrics appear after a user opts in.
- Signed-in typing sessions, game progress, and lesson completions enter an owner-scoped IndexedDB outbox. Operations use stable IDs, server-side deduplication, retry backoff, and per-operation acknowledgement; only acknowledged records are removed. Aegis Orbit detailed session analytics use an account-owned SQLite table with a local retry queue. Guest practice remains local, and typing/lesson history is separated by account on shared browsers.
- The uploaded exam catalog is available as 148 searchable exam profiles with account bookmarks. Its seven built-in English and Hindi passages are available in typing practice and the exam simulator; a daily English practice passage refreshes when Gemini is configured. Admins can run rolling Google Search checks on five uploaded exam profiles at a time; dated notes and cited sources appear on their public cards. Checks do not silently rewrite the catalog rules.
- Live Arena supports public practice rooms, private invite rooms for accounts with Games access, and live room progress. Room state is held in the running server process, so rooms end when that process restarts.
- The daily English practice passage refreshes once per India calendar day when Gemini is configured. On-demand generation is available to signed-in users whose plan includes Custom passages. Set `GEMINI_API_KEY` and optionally `GEMINI_MODEL` on the server; the key is never sent to the browser. Generated text is labelled as practice material, not an official exam paper.

## Account providers and AI passages

Registration, password recovery, and administrator sign-in codes can use Gmail SMTP or Resend. The server loads `.env` on startup. For Gmail, set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER` to your Gmail address, and `SMTP_PASS` to a Google App Password. `SMTP_FROM` is optional; if left blank, the Gmail address is used as the sender. Gmail App Passwords require 2-Step Verification; enter the 16-character password without spaces and keep it private. Restart the server after editing `.env`. For Resend, set `RESEND_API_KEY` and `EMAIL_FROM` to a verified sender instead. The one-time code is sent only by email and is never returned to the browser. Set a persistent random `AUTH_CHALLENGE_SECRET` on every production instance so a restart does not invalidate pending email codes.

Set `PRIMARY_ADMIN_EMAIL` and `SECONDARY_ADMIN_EMAIL` in the server environment. New accounts receive their configured role after email verification and password setup. Existing accounts receive the configured role after a successful email-code login or password reset. The primary address receives the super-admin role; once its role is granted, the previous super-admin is demoted and signed out. The secondary address receives the limited administrator role. Both administrator roles use email-code verification on each password or Google sign-in. The limited administrator can manage exam profiles, rule versions, and passages. Only the primary administrator can manage other accounts, billing, redeem codes, feedback, announcements, daily tests, arena administration, and the audit log.

Google sign-in uses the uploaded app's client ID by default. Set `GOOGLE_CLIENT_ID` to your own OAuth client when deploying to a different domain, and add that domain to the client's authorized JavaScript origins.

AI passage generation is optional. Set `GEMINI_API_KEY` on the server (and optionally `GEMINI_MODEL`, which defaults to `gemini-4-hydrogen`). Signed-in users need a plan with the Custom passages feature; administrators can use it without a paid plan. The key stays server-side.

## Storage and hosting

SQLite is suitable for a single Node service with a persistent disk. Do not deploy this database on an ephemeral filesystem or run multiple independent server instances against separate local files. For a multi-instance deployment, move the database layer to a shared PostgreSQL service before scaling horizontally. Back up the `DATA_DIR` regularly and restrict access to it.

The app does not require a payment provider for normal practice. If Razorpay is not configured, plan browsing, local accounts, free progress, admin plan management, and redeem campaigns still work; checkout stays disabled and does not pretend to succeed.

## Current product notes

- Practice passages are not represented as official exam papers. Exam rules and passages must be reviewed against each current exam cycle before publishing a verified profile.
- SSC CHSL 2026 LDC/JSA and DEO timing/speed profiles are sourced from the current official notice. The other exam groups are editable, unverified templates until each cycle's notice and scoring rules have been reviewed. A practice score is not an official qualification result.
- Game progress sent by the browser is user-reported. The leaderboard is for opt-in practice comparison and is not suitable for prizes or cash awards without server-authoritative test sessions and anti-cheat validation.
- The installable web shell caches resources after they are first loaded online. Offline practice saves locally; signed-in outbox items upload after reconnect and remain queued until the API acknowledges them.
- The existing game projects preserve their own local save formats. The platform mirrors level, score, and XP summaries to the signed-in account.

See [the platform gap analysis](docs/platform-gap-analysis.md) for the project scope, [exam research](docs/OFFICIAL_EXAM_RESEARCH.md) for official sources and catalogue limits, [product rebuild notes](docs/PRODUCT_REBUILD_RESEARCH.md) for interaction and source-review decisions, and [the project audit](docs/PROJECT_AUDIT.md) for current implementation status.
