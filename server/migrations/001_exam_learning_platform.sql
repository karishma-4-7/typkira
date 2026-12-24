CREATE TABLE IF NOT EXISTS exam_organizations (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  homepage_url TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exams (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES exam_organizations(id),
  category_id TEXT REFERENCES exam_categories(id),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'all-india',
  description TEXT NOT NULL DEFAULT '',
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'published', 'archived')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS exams_org_status ON exams(organization_id, publication_status, name);
CREATE INDEX IF NOT EXISTS exams_state_status ON exams(state, publication_status, name);

CREATE TABLE IF NOT EXISTS exam_posts (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(exam_id, slug)
);
CREATE INDEX IF NOT EXISTS exam_posts_exam ON exam_posts(exam_id, name);

CREATE TABLE IF NOT EXISTS exam_cycles (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES exam_posts(id) ON DELETE CASCADE,
  cycle_label TEXT NOT NULL,
  notification_date TEXT,
  notification_id TEXT REFERENCES exam_notifications(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'under-verification' CHECK (status IN ('under-verification', 'active', 'closed', 'archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(post_id, cycle_label)
);
CREATE INDEX IF NOT EXISTS exam_cycles_status ON exam_cycles(status, cycle_label);

CREATE TABLE IF NOT EXISTS exam_notifications (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES exam_organizations(id),
  title TEXT NOT NULL,
  official_url TEXT NOT NULL,
  notification_date TEXT,
  document_path TEXT,
  document_sha256 TEXT,
  extracted_text TEXT,
  extraction_status TEXT NOT NULL DEFAULT 'not-started' CHECK (extraction_status IN ('not-started', 'pending', 'complete', 'failed')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS exam_notifications_org_date ON exam_notifications(organization_id, notification_date DESC);

CREATE TABLE IF NOT EXISTS exam_sources (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  notification_id TEXT NOT NULL REFERENCES exam_notifications(id) ON DELETE CASCADE,
  source_role TEXT NOT NULL DEFAULT 'notification',
  created_at TEXT NOT NULL,
  UNIQUE(exam_id, notification_id, source_role)
);

CREATE TABLE IF NOT EXISTS exam_rule_profiles (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES exam_posts(id) ON DELETE CASCADE,
  cycle_id TEXT NOT NULL REFERENCES exam_cycles(id) ON DELETE CASCADE,
  stage_name TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('english', 'hindi') OR length(language) BETWEEN 2 AND 32),
  typing_mode TEXT NOT NULL DEFAULT 'wpm',
  verification_status TEXT NOT NULL DEFAULT 'under-verification' CHECK (verification_status IN ('unverified', 'under-verification', 'verified', 'expired')),
  active_version INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(post_id, cycle_id, stage_name, language)
);
CREATE INDEX IF NOT EXISTS exam_rule_profiles_exam ON exam_rule_profiles(exam_id, is_active, language);
CREATE INDEX IF NOT EXISTS exam_rule_profiles_cycle ON exam_rule_profiles(cycle_id, verification_status);

CREATE TABLE IF NOT EXISTS exam_rule_versions (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES exam_rule_profiles(id) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version > 0),
  effective_at TEXT,
  expires_at TEXT,
  rule_config_json TEXT NOT NULL,
  source_url TEXT,
  source_document_id TEXT REFERENCES exam_notifications(id) ON DELETE SET NULL,
  verification_status TEXT NOT NULL DEFAULT 'under-verification' CHECK (verification_status IN ('unverified', 'under-verification', 'verified', 'expired')),
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'pending-review', 'approved', 'published', 'rejected', 'rolled-back')),
  confidence REAL CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
  reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewer_note TEXT NOT NULL DEFAULT '',
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_at TEXT,
  published_at TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  UNIQUE(profile_id, version)
);
CREATE INDEX IF NOT EXISTS exam_rule_versions_publication ON exam_rule_versions(profile_id, publication_status, version DESC);

CREATE TABLE IF NOT EXISTS passages (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('english', 'hindi') OR length(language) BETWEEN 2 AND 32),
  difficulty TEXT NOT NULL DEFAULT 'intermediate' CHECK (difficulty IN ('beginner', 'intermediate', 'advanced', 'expert')),
  format TEXT NOT NULL DEFAULT 'paragraph',
  word_count INTEGER NOT NULL DEFAULT 0 CHECK (word_count >= 0),
  character_count INTEGER NOT NULL DEFAULT 0 CHECK (character_count >= 0),
  grapheme_count INTEGER NOT NULL DEFAULT 0 CHECK (grapheme_count >= 0),
  keystroke_count INTEGER CHECK (keystroke_count IS NULL OR keystroke_count >= 0),
  font_family TEXT,
  keyboard_layout TEXT,
  source_type TEXT NOT NULL CHECK (source_type IN ('official-previous-year', 'official-sample', 'editorial', 'learning', 'admin-created', 'community')),
  source_url TEXT,
  usage_rights TEXT NOT NULL DEFAULT 'unknown',
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'in-review', 'approved', 'rejected', 'needs-correction')),
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'published', 'archived')),
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  published_at TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS passages_catalog ON passages(language, publication_status, review_status, difficulty, format);
CREATE INDEX IF NOT EXISTS passages_source_type ON passages(source_type, review_status, publication_status);

CREATE TABLE IF NOT EXISTS passage_sources (
  id TEXT PRIMARY KEY,
  passage_id TEXT NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  notification_id TEXT REFERENCES exam_notifications(id) ON DELETE SET NULL,
  source_url TEXT,
  source_label TEXT NOT NULL DEFAULT '',
  rights_status TEXT NOT NULL DEFAULT 'unknown',
  source_date TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS passage_sources_passage ON passage_sources(passage_id);

CREATE TABLE IF NOT EXISTS passage_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS passage_category_assignments (
  passage_id TEXT NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES passage_categories(id) ON DELETE CASCADE,
  PRIMARY KEY(passage_id, category_id)
);

CREATE TABLE IF NOT EXISTS passage_exam_mappings (
  passage_id TEXT NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  rule_profile_id TEXT NOT NULL REFERENCES exam_rule_profiles(id) ON DELETE CASCADE,
  mapping_type TEXT NOT NULL DEFAULT 'pattern-practice',
  created_at TEXT NOT NULL,
  PRIMARY KEY(passage_id, rule_profile_id)
);
CREATE INDEX IF NOT EXISTS passage_exam_mappings_profile ON passage_exam_mappings(rule_profile_id, passage_id);

CREATE TABLE IF NOT EXISTS passage_reviews (
  id TEXT PRIMARY KEY,
  passage_id TEXT NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected', 'needs-correction')),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS passage_reviews_passage ON passage_reviews(passage_id, created_at DESC);

CREATE TABLE IF NOT EXISTS passage_exposure_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  passage_id TEXT NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  rule_profile_id TEXT REFERENCES exam_rule_profiles(id) ON DELETE SET NULL,
  attempt_id TEXT REFERENCES exam_attempts(id) ON DELETE SET NULL,
  exposure_kind TEXT NOT NULL DEFAULT 'practice',
  exposed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS passage_exposure_rotation ON passage_exposure_history(user_id, rule_profile_id, exposed_at DESC);
CREATE INDEX IF NOT EXISTS passage_exposure_user_passage ON passage_exposure_history(user_id, passage_id, exposed_at DESC);

CREATE TABLE IF NOT EXISTS daily_tests (
  id TEXT PRIMARY KEY,
  test_date TEXT NOT NULL,
  test_type TEXT NOT NULL CHECK (test_type IN ('general', 'exam', 'language')),
  rule_profile_id TEXT REFERENCES exam_rule_profiles(id) ON DELETE SET NULL,
  language TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'intermediate' CHECK (difficulty IN ('beginner', 'intermediate', 'advanced', 'expert')),
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'scheduled', 'published', 'cancelled', 'archived')),
  publish_at TEXT,
  published_at TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(test_date, test_type, rule_profile_id, language)
);
CREATE INDEX IF NOT EXISTS daily_tests_calendar ON daily_tests(publication_status, publish_at, test_date DESC);

CREATE TABLE IF NOT EXISTS daily_test_passages (
  daily_test_id TEXT NOT NULL REFERENCES daily_tests(id) ON DELETE CASCADE,
  passage_id TEXT NOT NULL REFERENCES passages(id) ON DELETE RESTRICT,
  order_index INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(daily_test_id, passage_id),
  UNIQUE(daily_test_id, order_index)
);

CREATE TABLE IF NOT EXISTS exam_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rule_profile_id TEXT NOT NULL REFERENCES exam_rule_profiles(id),
  rule_version_id TEXT NOT NULL REFERENCES exam_rule_versions(id),
  passage_id TEXT NOT NULL REFERENCES passages(id),
  daily_test_id TEXT REFERENCES daily_tests(id) ON DELETE SET NULL,
  attempt_token_hash TEXT NOT NULL UNIQUE,
  started_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  submitted_at TEXT,
  status TEXT NOT NULL DEFAULT 'in-progress' CHECK (status IN ('in-progress', 'submitted', 'expired', 'invalidated')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS exam_attempts_user ON exam_attempts(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS exam_attempts_profile ON exam_attempts(rule_profile_id, status, submitted_at DESC);

CREATE TABLE IF NOT EXISTS typing_results (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempt_id TEXT UNIQUE REFERENCES exam_attempts(id) ON DELETE CASCADE,
  typing_session_id TEXT REFERENCES typing_sessions(id) ON DELETE SET NULL,
  speed_measure TEXT NOT NULL CHECK (speed_measure IN ('wpm', 'kdph')),
  gross_speed REAL NOT NULL DEFAULT 0 CHECK (gross_speed >= 0),
  net_speed REAL NOT NULL DEFAULT 0 CHECK (net_speed >= 0),
  accuracy REAL NOT NULL DEFAULT 0 CHECK (accuracy BETWEEN 0 AND 100),
  correct_count INTEGER NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
  incorrect_count INTEGER NOT NULL DEFAULT 0 CHECK (incorrect_count >= 0),
  missing_count INTEGER NOT NULL DEFAULT 0 CHECK (missing_count >= 0),
  extra_count INTEGER NOT NULL DEFAULT 0 CHECK (extra_count >= 0),
  correction_count INTEGER NOT NULL DEFAULT 0 CHECK (correction_count >= 0),
  elapsed_seconds REAL NOT NULL DEFAULT 0 CHECK (elapsed_seconds >= 0),
  qualification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (qualification_status IN ('unverified', 'qualified', 'not-qualified', 'incomplete')),
  validation_status TEXT NOT NULL DEFAULT 'unverified' CHECK (validation_status IN ('unverified', 'pending', 'valid', 'rejected')),
  metrics_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS typing_results_user ON typing_results(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS typing_results_exam_ranking ON typing_results(attempt_id, validation_status, qualification_status, net_speed DESC);

CREATE TABLE IF NOT EXISTS user_skill_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  profile_json TEXT NOT NULL DEFAULT '{}',
  assessed_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_language_skills (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'beginner' CHECK (level IN ('beginner', 'intermediate', 'advanced', 'expert')),
  average_wpm REAL NOT NULL DEFAULT 0,
  average_net_wpm REAL NOT NULL DEFAULT 0,
  average_gross_wpm REAL NOT NULL DEFAULT 0,
  average_accuracy REAL NOT NULL DEFAULT 0,
  consistency_score REAL NOT NULL DEFAULT 0,
  sample_count INTEGER NOT NULL DEFAULT 0,
  weak_keys_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL,
  PRIMARY KEY(user_id, language)
);

CREATE TABLE IF NOT EXISTS user_key_error_statistics (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  key_sequence TEXT NOT NULL,
  error_count INTEGER NOT NULL DEFAULT 0 CHECK (error_count >= 0),
  correction_count INTEGER NOT NULL DEFAULT 0 CHECK (correction_count >= 0),
  last_seen_at TEXT NOT NULL,
  PRIMARY KEY(user_id, language, key_sequence)
);

CREATE TABLE IF NOT EXISTS adaptive_recommendations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  passage_id TEXT REFERENCES passages(id) ON DELETE SET NULL,
  recommendation_type TEXT NOT NULL,
  rationale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'started', 'completed', 'dismissed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS adaptive_recommendations_user ON adaptive_recommendations(user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS community_passage_submissions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  language TEXT NOT NULL,
  source_url TEXT,
  rights_confirmation INTEGER NOT NULL DEFAULT 0 CHECK (rights_confirmation IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in-review', 'approved', 'rejected', 'needs-correction', 'withdrawn')),
  moderation_note TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  published_passage_id TEXT REFERENCES passages(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS community_submissions_queue ON community_passage_submissions(status, created_at);
