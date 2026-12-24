# Razorpay setup

The application has server-side checkout and verification routes. Merchant credentials are deliberately not committed, and must be entered in the local server `.env` file by the account owner.

## Configure Test Mode

1. In the Razorpay Dashboard, create or copy the **Test Mode** key ID and key secret.
2. In the project root, copy `.env.example` to `.env` if `.env` does not exist. Fill these values on the server only:

   ```dotenv
   RAZORPAY_KEY_ID=rzp_test_...
   RAZORPAY_KEY_SECRET=...
   RAZORPAY_WEBHOOK_SECRET=...
   SUBSCRIPTIONS_ENABLED=true
   APP_ORIGIN=http://localhost:5173
   ```

   Make a new webhook secret in the dashboard; it is different from the API key secret. Do not put either secret in a `VITE_*` variable, source code, a browser form, or a chat message.

3. Subscriptions are disabled by default. Set `SUBSCRIPTIONS_ENABLED=true` only for the Test Mode run, restart with `npm run dev`, then confirm `/api/health` returns both `subscriptionsEnabled: true` and `paymentsConfigured: true`. `paymentsConfigured` remains false when any required credential is missing.
4. In the Razorpay Dashboard, add a webhook pointing to `http://localhost:3001/api/webhooks/razorpay` only if the local server is reachable by Razorpay. For local-only development, use a trusted HTTPS tunnel and point the webhook to its `/api/webhooks/razorpay` URL.
5. Subscribe the webhook to `payment.captured` and these subscription events: `subscription.authenticated`, `subscription.activated`, `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.paused`, `subscription.resumed`, `subscription.cancelled`, and `subscription.completed`. Enter the exact same webhook secret in `.env`.
6. Sign in as an administrator, open `/admin` → **Plans**, and confirm the ₹5 weekly and ₹1 first-week offer are published. Use Razorpay Test Mode to complete a first-week order and a weekly subscription. Confirm the account page shows the expected access and that captured payment webhook events reach the server.
7. Keep the first-week plan as a one-time order: it grants seven days and does not auto-renew. The ₹5 weekly plan is a separate recurring subscription. Test account eligibility, checkout expiry, failure/retry, and cancellation before accepting real payments.
8. Check Razorpay's current minimum amount rules in Test Mode for the account and payment methods. Provider documentation describes a ₹1 minimum and also includes validation text referring to subunits greater than 100; the exact ₹1 offer must be confirmed with the merchant's enabled setup before launch.

## Before live collections

- Complete Razorpay's merchant account activation and required KYC/business review.
- Create **Live Mode** API keys and a separate live webhook secret. Replace the test values in the server environment; never send them to the frontend.
- Set `APP_ORIGIN` to the exact deployed HTTPS origin and configure the webhook to the deployed `/api/webhooks/razorpay` URL.
- Re-run both checkout flows and verify webhook delivery against the production database before announcing payments.
- Keep a persistent, backed-up `DATA_DIR`; payment/order records and entitlements are stored there.
