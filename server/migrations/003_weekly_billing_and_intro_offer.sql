ALTER TABLE plans ADD COLUMN billing_period TEXT NOT NULL DEFAULT 'monthly'
  CHECK (billing_period IN ('weekly', 'monthly', 'yearly'));

UPDATE plans SET billing_period = period;

CREATE TABLE IF NOT EXISTS first_week_promo_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  gateway_order_id TEXT NOT NULL UNIQUE,
  payment_id TEXT UNIQUE,
  amount_paise INTEGER NOT NULL CHECK (amount_paise = 100),
  currency TEXT NOT NULL CHECK (currency = 'INR'),
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed')),
  checkout_expires_at INTEGER NOT NULL,
  starts_at INTEGER,
  expires_at INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS first_week_promo_user ON first_week_promo_orders(user_id, status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS first_week_one_open_order_per_user ON first_week_promo_orders(user_id) WHERE status = 'created';

INSERT OR IGNORE INTO plans
  (id, name, description, amount_paise, currency, period, billing_period, interval_count, total_cycles, feature_flags, is_active, created_at, updated_at)
VALUES
  ('weekly-standard', 'Weekly', 'Full access billed at ₹5 per week. Cancel from your account before the next renewal.', 500, 'INR', 'monthly', 'weekly', 1, 120, '["games","exams","advancedAnalytics","customPassages","cloudSync"]', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('first-week-intro', 'First week offer', 'One-time ₹1 payment for 7 days of access. This does not auto-renew; choose the ₹5 weekly plan separately afterward.', 100, 'INR', 'monthly', 'weekly', 1, 1, '["games","exams","advancedAnalytics","customPassages","cloudSync","firstWeeklyPromo"]', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
