CREATE TABLE IF NOT EXISTS game_analytics_sessions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  PRIMARY KEY (user_id, game_id, session_id)
);

CREATE INDEX IF NOT EXISTS game_analytics_owner_recent
  ON game_analytics_sessions(user_id, game_id, started_at DESC);
