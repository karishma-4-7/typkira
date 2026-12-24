# Typkira Testing Report

Date: 24 December 2026

## Results

| Check | Result | Notes |
|---|---|---|
| `npm run lint` | Passed | ESLint completed without errors or warnings. |
| `npm run build` | Passed | TypeScript project build and Vite production build completed. Vite reports a 551.79 kB main JS chunk; all updated WebP paths resolve. |
| `npx vitest run` | Passed | 17 test files; 80 tests passed, including origin policy coverage. |
| `node --check server/index.js` | Passed | Server entry point parsed successfully. |
| `node --check server/db.js` | Passed | Database initialization parsed successfully. |
| `node --check server/examAttempts.js` | Passed | Exam attempt module parsed successfully. |
| `node --check server/examCatalog.js` | Passed | Exam catalogue module parsed successfully. |
| `node --check server/billingConfig.js` | Passed | Subscription gate module parsed successfully. |
| `node --check public/sw.js` | Passed | Service worker parsed successfully. Browser install/update behavior remains unverified. |

The first in-sandbox Vitest attempt failed before executing tests because Windows denied worker creation (`spawn EPERM`). Running the same suite outside the sandbox succeeded.

## Tests added or extended

- Password feedback: minimum length, variety scoring, and strength labels.
- Timed passage generation: duration/WPM sizing, passage rotation, and custom-text continuation.
- Subscription feature gate: disabled by default and enabled only by explicit setting.
- App shell: direct `/leaderboard` navigation and API-health-backed online status.
- Analytics: date-window filtering, chronological ordering, language averages, and aggregate accuracy/duration/character summaries.
- Analytics dates: active-day duration summaries and local-calendar streak calculation, including a streak that ended yesterday.
- Practice leaderboard: public opt-in entries, private users' own rank, score gap, and missing-record behavior.
- Typing practice rules: Backspace/Delete behavior, accuracy focus, Hindi grapheme validation, and exam-style passage filtering.
- Offline queue: clearing typing-session operations is limited to one account and leaves other operation kinds/accounts intact.
- Production asset manifest: seven optimized WebP images were emitted, and duplicate public copies were removed from `dist`.
- Request origin guard: same-origin, local development ports, production allowlist normalization, malformed origins, unrelated origins, and missing Origin headers.

## Not run

- No real browser tests at mobile/tablet/desktop sizes or screenshot comparisons in both themes.
- A headless Chrome smoke render showed the shell but stayed on the route-loading fallback; it was not counted as a successful browser test.
- No real service-worker install/update approval, offline launch, or stale-client migration test in a browser.
- No live SMTP/Resend delivery, Google OAuth sign-in, Razorpay checkout/webhook, or Gemini request.
- No end-to-end registration, password recovery, administrator permission, exam attempt, arena reconnection, offline account-switch, or production migration/restore journey.

These need runtime infrastructure, external test credentials, or browser automation that is not installed in the current project. Build and unit-test success does not establish these integrations.

## Latest follow-up verification

| Check | Result | Notes |
|---|---|---|
| `npm run lint` | Passed | ESLint completed without diagnostics. |
| `npm run build` | Passed | TypeScript and Vite build completed; the main JavaScript chunk is 550.39 kB and remains above Vite's 500 kB advisory threshold. |
| `npx vitest run` | Passed | 18 files and 82 tests passed. The first sandbox run could not start worker processes (`spawn EPERM`); the rerun with process permission passed. |
| Development startup and proxy | Passed | `npm run dev` on a temporary SQLite directory waited for API health, then Vite returned `/api/health` and `/api/public/config` through the proxy. |
| Topic endpoint validation | Passed | A request with an unsupported collection returned HTTP 400 through Vite and was rejected before any external fetch. |
| Browser screenshot | Not completed | Headless Chrome terminated with Windows access denied while starting Mojo/Crashpad. The dashboard and practice UI were not visually verified in this pass. |
| Live Wikimedia passage | Passed | A live English request returned a 143-word passage for “Renewable energy” with its article URL and CC BY-SA 4.0 license URL. |

The clean-start check used a temporary database outside the project data directory. It did not migrate or write to the existing application database.

## Typkira follow-up

| Check | Result | Notes |
|---|---|---|
| `npm test` | Passed | 18 test files; 88 tests passed. |
| `npm run lint` | Passed | ESLint completed without diagnostics. |
| `npm run build` | Passed | TypeScript and production build completed. The 550.40 kB main JavaScript bundle still triggers Vite's 500 kB advisory. |
| Server and PWA syntax | Passed | `server/index.js`, `server/passageLibrary.js`, and `public/sw.js` passed `node --check`; the web manifest points to the Typkira SVG. |
| Exam directory regression | Passed | App test checks that all 3 verified SSC links and the first 12 of 148 presets render in one grid. |
| Passage coverage | Passed | Tests cover every built-in language/difficulty/mode combination, no-source fallback, and bounded Wikipedia URL exclusions. |

Real browser screenshots, live external passage requests, and account/payment provider journeys remain untested in this environment.
