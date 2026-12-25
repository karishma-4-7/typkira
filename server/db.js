import Database from "better-sqlite3";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import "./env.js";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataPath = resolve(process.env.DATA_DIR || resolve(projectRoot, "data"));
mkdirSync(dataPath, { recursive: true });

export const db = new Database(resolve(dataPath, "typeforge.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin', 'super_admin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    leaderboard_public INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_active_at TEXT
  );

  CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS auth_sessions_user ON auth_sessions(user_id);
  CREATE INDEX IF NOT EXISTS auth_sessions_expiry ON auth_sessions(expires_at);

  CREATE TABLE IF NOT EXISTS auth_email_codes (
    email TEXT NOT NULL COLLATE NOCASE,
    purpose TEXT NOT NULL CHECK (purpose IN ('register', 'reset', 'admin-login')),
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    resend_after INTEGER NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    PRIMARY KEY (email, purpose)
  );

  CREATE TABLE IF NOT EXISTS auth_action_tokens (
    token_hash TEXT PRIMARY KEY,
    email TEXT NOT NULL COLLATE NOCASE,
    purpose TEXT NOT NULL CHECK (purpose IN ('register')),
    payload_json TEXT NOT NULL DEFAULT '{}',
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS auth_action_tokens_expiry ON auth_action_tokens(expires_at);

  CREATE TABLE IF NOT EXISTS exam_preset_bookmarks (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    preset_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, preset_id)
  );

  CREATE TABLE IF NOT EXISTS site_announcements (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    level TEXT NOT NULL CHECK (level IN ('info', 'warning', 'success')),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS site_announcements_active ON site_announcements(active, created_at DESC);

  CREATE TABLE IF NOT EXISTS daily_practice_passages (
    passage_date TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    language TEXT NOT NULL CHECK (language IN ('english', 'hindi')),
    category TEXT NOT NULL,
    word_count INTEGER NOT NULL CHECK (word_count > 0),
    content TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS uploaded_exam_rule_checks (
    id TEXT PRIMARY KEY,
    preset_id TEXT NOT NULL,
    exam_name TEXT NOT NULL,
    category TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('checked', 'unavailable')),
    summary TEXT NOT NULL,
    sources_json TEXT NOT NULL DEFAULT '[]',
    checked_at TEXT NOT NULL,
    checked_by TEXT NOT NULL REFERENCES users(id)
  );
  CREATE INDEX IF NOT EXISTS uploaded_exam_rule_checks_preset ON uploaded_exam_rule_checks(preset_id, checked_at DESC);

  CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    period TEXT NOT NULL CHECK (period IN ('monthly', 'yearly')),
    interval_count INTEGER NOT NULL DEFAULT 1 CHECK (interval_count >= 1),
    total_cycles INTEGER NOT NULL DEFAULT 120 CHECK (total_cycles BETWEEN 1 AND 120),
    feature_flags TEXT NOT NULL DEFAULT '[]',
    is_active INTEGER NOT NULL DEFAULT 1,
    gateway_plan_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id TEXT NOT NULL REFERENCES plans(id),
    gateway_subscription_id TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'created',
    current_start INTEGER,
    current_end INTEGER,
    cancel_at_cycle_end INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS subscriptions_user ON subscriptions(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS entitlements (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id TEXT NOT NULL REFERENCES plans(id),
    source TEXT NOT NULL CHECK (source IN ('subscription', 'redeem', 'admin')),
    source_id TEXT NOT NULL,
    starts_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(source, source_id)
  );
  CREATE INDEX IF NOT EXISTS entitlements_user ON entitlements(user_id, expires_at);

  CREATE TABLE IF NOT EXISTS redeem_codes (
    id TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL UNIQUE,
    code_prefix TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    plan_id TEXT NOT NULL REFERENCES plans(id),
    duration_days INTEGER NOT NULL CHECK (duration_days BETWEEN 1 AND 3650),
    max_uses INTEGER NOT NULL CHECK (max_uses BETWEEN 1 AND 100000),
    used_count INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS redeem_codes_prefix ON redeem_codes(code_prefix);

  CREATE TABLE IF NOT EXISTS redemptions (
    id TEXT PRIMARY KEY,
    code_id TEXT NOT NULL REFERENCES redeem_codes(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    entitlement_id TEXT NOT NULL REFERENCES entitlements(id),
    redeemed_at TEXT NOT NULL,
    UNIQUE(code_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS feedback (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS feedback_status ON feedback(status, created_at DESC);

  CREATE TABLE IF NOT EXISTS typing_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL,
    wpm REAL NOT NULL,
    accuracy REAL NOT NULL,
    duration INTEGER NOT NULL,
    completed_at TEXT NOT NULL,
    UNIQUE(user_id, client_id)
  );
  CREATE INDEX IF NOT EXISTS typing_sessions_leaderboard ON typing_sessions(completed_at, wpm DESC);

  CREATE TABLE IF NOT EXISTS game_progress (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    current_level INTEGER NOT NULL DEFAULT 1,
    highest_level INTEGER NOT NULL DEFAULT 0,
    total_xp INTEGER NOT NULL DEFAULT 0,
    best_score INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY(user_id, game_id)
  );

  CREATE TABLE IF NOT EXISTS sync_operations (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    operation_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('typing-session', 'game-progress', 'lesson-completion')),
    payload_json TEXT NOT NULL,
    received_at TEXT NOT NULL,
    PRIMARY KEY(user_id, operation_id)
  );
  CREATE INDEX IF NOT EXISTS sync_operations_owner_kind ON sync_operations(user_id, kind, received_at);

  CREATE TABLE IF NOT EXISTS lesson_completions (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id TEXT NOT NULL,
    completed_at TEXT NOT NULL,
    PRIMARY KEY(user_id, lesson_id)
  );

  CREATE TABLE IF NOT EXISTS webhook_events (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    received_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_log (
    id TEXT PRIMARY KEY,
    actor_id TEXT NOT NULL REFERENCES users(id),
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );
`);

function ensureColumn(table, column, declaration) {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all().some((item) => item.name === column);
  if (!existing) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${declaration}`);
}

ensureColumn("game_progress", "completed_levels_json", "TEXT NOT NULL DEFAULT '[]'");
ensureColumn("game_progress", "processed_event_ids_json", "TEXT NOT NULL DEFAULT '[]'");
ensureColumn("users", "avatar_url", "TEXT");
ensureColumn("users", "phone", "TEXT");
ensureColumn("users", "onboarding_completed", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("users", "preferred_languages_json", "TEXT NOT NULL DEFAULT '[\"english\"]'");
ensureColumn("users", "english_level", "TEXT");
ensureColumn("users", "hindi_level", "TEXT");
ensureColumn("users", "english_baseline_wpm", "INTEGER");
ensureColumn("users", "hindi_baseline_wpm", "INTEGER");
ensureColumn("users", "reminder_enabled", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("users", "reminder_time", "TEXT NOT NULL DEFAULT '20:00'");

db.exec(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );
`);

const migrations = [
  { version: 1, name: "exam-learning-platform-foundation", file: "001_exam_learning_platform.sql" },
  { version: 2, name: "exam-attempt-snapshots", file: "002_exam_attempt_snapshots.sql" },
  { version: 3, name: "weekly-billing-and-intro-offer", file: "003_weekly_billing_and_intro_offer.sql" },
  { version: 4, name: "exam-wise-passage-library", file: "004_exam_passage_library.sql" },
  { version: 5, name: "account-scoped-game-analytics", file: "005_game_analytics.sql" },
];
for (const migration of migrations) {
  if (db.prepare("SELECT 1 FROM schema_migrations WHERE version = ?").get(migration.version)) continue;
  const migrationPath = fileURLToPath(new URL(`./migrations/${migration.file}`, import.meta.url));
  const migrationSql = readFileSync(migrationPath, "utf8");
  const applyMigration = db.transaction(() => {
    db.exec(migrationSql);
    db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)")
      .run(migration.version, migration.name, new Date().toISOString());
  });
  applyMigration();
}

db.prepare(`
  INSERT OR IGNORE INTO plans
    (id, name, description, amount_paise, currency, period, interval_count, total_cycles, feature_flags, is_active, created_at, updated_at)
  VALUES ('free', 'Free', 'Core typing practice, lessons, exams, games, and device-local progress.', 0, 'INR', 'monthly', 1, 120, '[]', 1, @now, @now)
`).run({ now: new Date().toISOString() });

const passageSeeds = JSON.parse(readFileSync(resolve(projectRoot, "src/features/exams/passageBank.json"), "utf8"));
const passageCategoryIds = new Map();
const insertCategory = db.prepare("INSERT OR IGNORE INTO passage_categories (id, slug, name, created_at) VALUES (?, ?, ?, ?)");
for (const category of ["SSC & Central", "High Courts", "Railways & State", "Police & Defense", "Teaching & Boards"]) {
  const slug = category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const id = `exam-passage-${slug}`;
  insertCategory.run(id, slug, category, new Date().toISOString());
  passageCategoryIds.set(category, id);
}

const insertSeed = db.prepare(`INSERT OR IGNORE INTO passages
  (id, title, content, language, difficulty, exam_difficulty, format, word_count, character_count,
    grapheme_count, source_type, source_url, usage_rights, review_status, publication_status, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, 'paragraph', ?, ?, ?, 'editorial', NULL, 'original', 'approved', 'published', ?, ?)`);
const insertSeedSource = db.prepare(`INSERT OR IGNORE INTO passage_sources
  (id, passage_id, source_label, rights_status, created_at) VALUES (?, ?, ?, 'original', ?)`);
const assignSeedCategory = db.prepare("INSERT OR IGNORE INTO passage_category_assignments (passage_id, category_id) VALUES (?, ?)");
for (const passage of passageSeeds) {
  const normalized = String(passage.content).normalize("NFC");
  const legacyDifficulty = passage.difficulty === "Moderate" ? "intermediate" : passage.difficulty === "Hard" ? "expert" : "advanced";
  const graphemeCount = Array.from(new Intl.Segmenter("und", { granularity: "grapheme" }).segment(normalized)).length;
  const createdAt = new Date().toISOString();
  insertSeed.run(passage.id, passage.title, normalized, passage.language, legacyDifficulty, passage.difficulty,
    passage.wordCount, Array.from(normalized).length, graphemeCount, createdAt, createdAt);
  insertSeedSource.run(`source-${passage.id}`, passage.id, passage.source, createdAt);
  const categoryId = passageCategoryIds.get(passage.examCategory);
  if (categoryId) assignSeedCategory.run(passage.id, categoryId);
}

export function closeDatabase() {
  db.close();
}
