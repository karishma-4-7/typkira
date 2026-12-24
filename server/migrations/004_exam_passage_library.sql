ALTER TABLE passages
  ADD COLUMN exam_difficulty TEXT NOT NULL DEFAULT 'Exam Standard'
  CHECK (exam_difficulty IN ('Moderate', 'Exam Standard', 'Hard'));

CREATE INDEX IF NOT EXISTS passages_exam_difficulty
  ON passages(language, exam_difficulty, publication_status, review_status);
