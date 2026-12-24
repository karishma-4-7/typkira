ALTER TABLE exam_attempts ADD COLUMN mode TEXT NOT NULL DEFAULT 'test' CHECK (mode IN ('practice', 'test'));
ALTER TABLE exam_attempts ADD COLUMN rule_snapshot_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE exam_attempts ADD COLUMN passage_snapshot_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE exam_attempts ADD COLUMN passage_sha256 TEXT;
ALTER TABLE exam_attempts ADD COLUMN result_payload_hash TEXT;

CREATE INDEX IF NOT EXISTS exam_attempts_expiry ON exam_attempts(status, expires_at);
