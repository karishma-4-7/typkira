# Typkira Deployment Guide

## Requirements

- Node.js 22.16 or later.
- npm and a persistent writable disk for SQLite.
- One Node server instance for the current SQLite and in-memory arena implementation.
- HTTPS at the public reverse proxy for production accounts and external providers.

## Build and start

From the project root:

```sh
npm ci
npm run build
npm start
```

`npm start` serves both the built frontend from `dist/` and the Express API. `npm run dev` starts the API, waits for `/api/health`, then starts Vite on port 5173. Use this command for local development so frontend API calls do not start before the backend is ready. `npm run dev:web` starts Vite by itself and requires an API server to already be running.

The local `/api` proxy targets `http://127.0.0.1:<PORT>` by default. Set `PORT` to change the API port; set `TYPEFORGE_API_PROXY_TARGET` only when the API is hosted elsewhere during development.

## Server environment

Copy `.env.example` to `.env` for a local deployment, or configure the same values in the host's secret/environment manager. Do not put server credentials in `VITE_*` variables.

Set these for production:

```dotenv
NODE_ENV=production
PORT=3001
DATA_DIR=/persistent/typeforge-data
APP_ORIGIN=https://your-domain.example
TRUST_PROXY=1
AUTH_CHALLENGE_SECRET=<stable-long-random-secret>
```

`DATA_DIR` is a directory. The server stores `typeforge.sqlite` there and creates it if needed. Mount a persistent volume at that path; an ephemeral deployment filesystem will lose accounts and progress. `TRUST_PROXY=1` is for a reverse proxy that forwards the public protocol and client address. Set `APP_ORIGIN` to the exact public origin when requests may cross origins. Development accepts HTTP localhost/loopback origins across local dev-server ports; production accepts same-origin requests and the normalized configured `APP_ORIGIN`.

The database applies versioned migrations at server startup. Back up before deploying a release that changes schema. The current application is designed for a single Node instance using SQLite; do not start multiple instances with independent local disks.

## Email, Google, and optional content generation

Email verification, password recovery, and administrator codes require one of:

- Gmail API over HTTPS (recommended on Railway and hosts that block outbound SMTP): `GMAIL_CLIENT_ID` (or `GOOGLE_CLIENT_ID`), `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and optionally `GMAIL_USER`;
- Resend API over HTTPS: `RESEND_API_KEY` and a verified `EMAIL_FROM` sender; or
- Gmail SMTP values: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and optionally `SMTP_FROM`.

Keep a stable `AUTH_CHALLENGE_SECRET` across restarts so pending verification challenges remain valid. Never log or expose delivery codes.

Google sign-in can use the configured client or an owner-provided `GOOGLE_CLIENT_ID`. Add the deployed origin to the OAuth client's authorized origins. AI-generated practice passages are optional; configure `GEMINI_API_KEY` and optionally `GEMINI_MODEL` on the server.

## Razorpay

Subscriptions are disabled by default. To run a controlled Test Mode deployment, configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` on the server, then explicitly set:

```dotenv
SUBSCRIPTIONS_ENABLED=true
```

Set `APP_ORIGIN` to the exact HTTPS site origin, configure the Razorpay webhook at `/api/webhooks/razorpay`, and use the same webhook secret. Check `/api/health`: both `subscriptionsEnabled` and `paymentsConfigured` must be true before checkout is available. Follow [RAZORPAY_SETUP.md](RAZORPAY_SETUP.md) for event names and Test Mode steps. Do not enable live collections until merchant activation, KYC, both checkout paths, webhook delivery, expiry/failure behavior, and cancellation have been tested with the owner’s Razorpay account.

## SQLite backup and restore

The database uses WAL mode. For a consistent online backup, use SQLite's backup API rather than copying only the `.sqlite` file while the server is writing. Example, after creating a private backup directory:

```sh
node --input-type=module -e "import Database from 'better-sqlite3'; const db = new Database('./data/typeforge.sqlite', { readonly: true }); await db.backup('./backups/typeforge.sqlite'); db.close();"
```

Schedule backups outside the web root, limit access, and retain multiple dated copies. Validate a backup by opening a copy in a staging `DATA_DIR` and checking expected user/exam/progress data.

For restore, stop the server, preserve the current database and WAL files, place the verified backup as `typeforge.sqlite` in a separate candidate data directory, and start the app against that candidate first. Confirm health and representative records before changing the production `DATA_DIR`. Do not overwrite the only copy of the current database.

## Service worker updates

The service worker uses a manually versioned cache (`typeforge-shell-v3`). When a release changes cached shell behavior or offline assets, increment `CACHE_NAME` in `public/sw.js`, rebuild, and deploy the new `dist/` with `sw.js`. Installed clients check for updates and show an “Update ready” control; the user can apply it to activate the waiting worker and reload. Test a fresh install, an already-installed client, update approval, offline launch, and reconnection. API responses are excluded from the cache.

## Rollback

Keep the previous application release artifact and a verified pre-deploy database backup. Roll back the application artifact and confirm health first. Do not roll back or replace SQLite data automatically: migrations may have changed its schema or data. Restore a database backup only after verifying it in a separate data directory and confirming compatibility with the application release being restored.

## Current production limits

- SQLite and arena rooms are single-instance features. A process restart ends active in-memory arena rooms.
- The subscription feature gate defaults to off. Payment credentials alone do not enable checkout.
- External email, Google, Razorpay, and Gemini behavior depends on provider-side configuration and was not verified as part of this source change.
- The latest client build has a 550.39 kB main JavaScript chunk. Integrated game artwork is emitted as optimized WebP assets (about 0.84 MB combined including the small Aegis PNG); review the build output before setting strict mobile transfer budgets.

## Practice passage sources

Regular practice can request a fresh English or Hindi passage from Wikipedia by topic or topic collection. It remains separate from official exam material and shows the source article and CC BY-SA license links. Built-in passages remain available offline. This endpoint depends on outbound access from the API host to the Wikimedia API; no provider key is required. Users should treat encyclopedia text as general practice reading, not current exam guidance.
