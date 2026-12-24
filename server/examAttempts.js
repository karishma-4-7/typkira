import { createHash, randomBytes, randomInt } from "node:crypto";
import { hashToken, randomId } from "./security.js";

export class AttemptError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "AttemptError";
    this.status = status;
  }
}

function graphemes(value) {
  const normalized = String(value ?? "").normalize("NFC");
  if (typeof Intl.Segmenter === "function") {
    return Array.from(new Intl.Segmenter("und", { granularity: "grapheme" }).segment(normalized), (part) => part.segment);
  }
  return Array.from(normalized);
}

function indiaCalendarDate(date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function activeProfile(db, profileId, now) {
  return db.prepare(`
    SELECT rp.id AS profileId, rp.exam_id AS examId, rp.post_id AS postId, rp.cycle_id AS cycleId,
      rp.stage_name AS stageName, rp.language, rp.typing_mode AS typingMode,
      rp.active_version AS activeVersion, rv.id AS ruleVersionId, rv.version AS ruleVersion,
      rv.rule_config_json AS ruleConfigJson, rv.effective_at AS effectiveAt, rv.expires_at AS expiresAt,
      e.name AS examName, e.publication_status AS examPublicationStatus,
      ep.name AS postName, ec.cycle_label AS cycleLabel, ec.status AS cycleStatus
    FROM exam_rule_profiles rp
    JOIN exams e ON e.id = rp.exam_id
    JOIN exam_posts ep ON ep.id = rp.post_id
    JOIN exam_cycles ec ON ec.id = rp.cycle_id
    JOIN exam_rule_versions rv ON rv.profile_id = rp.id AND rv.version = rp.active_version
    WHERE rp.id = ? AND rp.is_active = 1 AND rp.verification_status = 'verified'
      AND e.publication_status = 'published'
      AND rv.verification_status = 'verified' AND rv.publication_status = 'published'
      AND ec.status IN ('active', 'under-verification')
      AND (rv.effective_at IS NULL OR rv.effective_at <= ?)
      AND (rv.expires_at IS NULL OR rv.expires_at > ?)
  `).get(profileId, now, now);
}

function readRules(row) {
  try {
    const config = JSON.parse(row.ruleConfigJson);
    if (!config || typeof config !== "object" || Array.isArray(config)) return null;
    return config;
  } catch { return null; }
}

function modeConfiguration(profile, config) {
  const durationSeconds = Number(config.durationSeconds ?? config.testDurationSeconds);
  if (!Number.isInteger(durationSeconds) || durationSeconds < 30 || durationSeconds > 3600) {
    throw new AttemptError(409, "This verified profile does not have a supported fixed test duration.");
  }
  const rawMeasure = String(config.speedUnit ?? config.speedMeasure ?? profile.typingMode).toLowerCase();
  const speedMeasure = ["kdph", "keystrokes-per-hour", "keystrokes per hour"].includes(rawMeasure) ? "kdph"
    : ["wpm", "words-per-minute", "words per minute"].includes(rawMeasure) ? "wpm" : "";
  if (!speedMeasure) throw new AttemptError(409, "This profile uses a speed measure that the current result engine cannot calculate safely.");
  return { durationSeconds, speedMeasure };
}

function getAvailablePassages(db, profile, userId, dailyTestId) {
  const dailyJoin = dailyTestId
    ? `JOIN daily_test_passages dtp ON dtp.passage_id = p.id AND dtp.daily_test_id = ?`
    : "";
  const profileMap = dailyTestId ? "" : "JOIN passage_exam_mappings pem ON pem.passage_id = p.id AND pem.rule_profile_id = ?";
  const values = dailyTestId ? [dailyTestId, profile.language] : [profile.profileId, profile.language];
  const rows = db.prepare(`
    SELECT DISTINCT p.id, p.title, p.content, p.language, p.difficulty, p.format,
      p.word_count AS wordCount, p.character_count AS characterCount,
      p.grapheme_count AS graphemeCount, p.font_family AS fontFamily,
      p.keyboard_layout AS keyboardLayout, p.source_type AS sourceType
    FROM passages p
    ${dailyJoin}
    ${profileMap}
    WHERE p.publication_status = 'published' AND p.review_status = 'approved'
      AND p.language = ?
      AND NOT EXISTS (
        SELECT 1 FROM passage_exposure_history h
        WHERE h.user_id = ? AND h.passage_id = p.id AND h.rule_profile_id = ?
          AND h.exposed_at >= ?
      )
    ORDER BY p.id
  `);
  const recentSince = new Date(Date.now() - 14 * 86400000).toISOString();
  let eligible = rows.all(...values, userId, profile.profileId, recentSince);
  if (!eligible.length) {
    const allValues = dailyTestId ? [dailyTestId, profile.language] : [profile.profileId, profile.language];
    eligible = db.prepare(`
      SELECT DISTINCT p.id, p.title, p.content, p.language, p.difficulty, p.format,
        p.word_count AS wordCount, p.character_count AS characterCount,
        p.grapheme_count AS graphemeCount, p.font_family AS fontFamily,
        p.keyboard_layout AS keyboardLayout, p.source_type AS sourceType
      FROM passages p ${dailyJoin} ${profileMap}
      WHERE p.publication_status = 'published' AND p.review_status = 'approved' AND p.language = ?
      ORDER BY p.id
    `).all(...allValues);
  }
  return eligible;
}

export function startExamAttempt(db, { userId, profileId, mode = "test", dailyTestId = null, passageId = null }) {
  if (!userId) throw new AttemptError(401, "Sign in to start an exam attempt.");
  if (!["practice", "test"].includes(mode)) throw new AttemptError(400, "Choose practice or test mode.");
  const now = new Date();
  const nowIso = now.toISOString();
  const profile = activeProfile(db, profileId, nowIso);
  if (!profile) throw new AttemptError(404, "This profile has no active verified rule version.");
  const ruleConfiguration = readRules(profile);
  if (!ruleConfiguration) throw new AttemptError(409, "The active rule configuration is invalid.");
  const { durationSeconds, speedMeasure } = modeConfiguration(profile, ruleConfiguration);

  if (dailyTestId) {
    const daily = db.prepare(`SELECT * FROM daily_tests WHERE id = ? AND publication_status = 'published'
      AND test_date = ? AND rule_profile_id = ? AND language = ?`).get(dailyTestId, indiaCalendarDate(now), profileId, profile.language);
    if (!daily) throw new AttemptError(404, "This daily test is not available for the selected profile today.");
  }
  let passage;
  if (passageId) {
    const dailyJoin = dailyTestId ? "JOIN daily_test_passages dtp ON dtp.passage_id = p.id AND dtp.daily_test_id = ?" : "";
    const values = dailyTestId ? [dailyTestId, profile.profileId, passageId, profile.language] : [profile.profileId, passageId, profile.language];
    passage = db.prepare(`SELECT p.id, p.title, p.content, p.language, p.difficulty, p.format,
        p.word_count AS wordCount, p.character_count AS characterCount,
        p.grapheme_count AS graphemeCount, p.font_family AS fontFamily,
        p.keyboard_layout AS keyboardLayout, p.source_type AS sourceType
      FROM passages p ${dailyJoin}
      JOIN passage_exam_mappings m ON m.passage_id = p.id AND m.rule_profile_id = ?
      WHERE p.id = ? AND p.language = ? AND p.publication_status = 'published' AND p.review_status = 'approved'`)
      .get(...values);
    if (!passage) throw new AttemptError(400, "Choose a reviewed passage assigned to this exam profile.");
  } else {
    const passages = getAvailablePassages(db, profile, userId, dailyTestId);
    if (!passages.length) throw new AttemptError(409, "No reviewed passage is published for this exam profile yet.");
    passage = passages[randomInt(passages.length)];
  }
  const attemptId = randomId();
  const attemptToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + durationSeconds * 1000).toISOString();
  const contentHash = createHash("sha256").update(passage.content.normalize("NFC")).digest("hex");
  const ruleSnapshot = JSON.stringify({
    versionId: profile.ruleVersionId,
    version: profile.ruleVersion,
    profileId: profile.profileId,
    language: profile.language,
    speedMeasure,
    durationSeconds,
    configuration: ruleConfiguration,
  });
  const passageSnapshot = JSON.stringify({ ...passage, contentSha256: contentHash });
  const transaction = db.transaction(() => {
    db.prepare(`INSERT INTO exam_attempts (id, user_id, rule_profile_id, rule_version_id, passage_id, daily_test_id,
      attempt_token_hash, started_at, expires_at, status, created_at, mode, rule_snapshot_json, passage_snapshot_json, passage_sha256)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'in-progress', ?, ?, ?, ?, ?)`)
      .run(attemptId, userId, profileId, profile.ruleVersionId, passage.id, dailyTestId,
        hashToken(attemptToken), nowIso, expiresAt, nowIso, mode, ruleSnapshot, passageSnapshot, contentHash);
    db.prepare(`INSERT INTO passage_exposure_history (id, user_id, passage_id, rule_profile_id, attempt_id, exposure_kind, exposed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(randomId(), userId, passage.id, profileId, attemptId, mode === "test" ? "exam-test" : "exam-practice", nowIso);
  });
  transaction();
  return {
    attempt: { id: attemptId, token: attemptToken, mode, startedAt: nowIso, expiresAt, durationSeconds },
    profile: { id: profile.profileId, examName: profile.examName, postName: profile.postName, cycle: profile.cycleLabel, stage: profile.stageName, language: profile.language },
    rules: JSON.parse(ruleSnapshot),
    passage: JSON.parse(passageSnapshot),
  };
}

function scoreAttempt(ruleSnapshot, passageSnapshot, typedText, elapsedSeconds, mode, expired) {
  const config = ruleSnapshot.configuration;
  const target = graphemes(passageSnapshot.content);
  const typed = graphemes(typedText);
  const compared = Math.min(target.length, typed.length);
  let correct = 0;
  for (let index = 0; index < compared; index += 1) if (target[index] === typed[index]) correct += 1;
  const incorrect = compared - correct;
  const missing = Math.max(0, target.length - typed.length);
  const extra = Math.max(0, typed.length - target.length);
  const accuracy = typed.length ? Math.round((correct / typed.length) * 10000) / 100 : 0;
  const elapsedMinutes = Math.max(elapsedSeconds, 0.1) / 60;
  const grossSpeed = ruleSnapshot.speedMeasure === "kdph"
    ? Math.round((typed.length / Math.max(elapsedSeconds, 0.1)) * 3600 * 100) / 100
    : Math.round((typed.length / 5 / elapsedMinutes) * 100) / 100;
  const netSpeed = ruleSnapshot.speedMeasure === "kdph"
    ? Math.round((correct / Math.max(elapsedSeconds, 0.1)) * 3600 * 100) / 100
    : Math.round((correct / 5 / elapsedMinutes) * 100) / 100;
  const errorCalculation = String(config.errorCalculation || "").toLowerCase();
  const scoringSupported = ["standard", "character", "none", "character-based"].includes(errorCalculation);
  const threshold = Number(config.qualificationThreshold ?? config.targetSpeed ?? config.requiredSpeed ?? config.minimumSpeed);
  const metric = String(config.qualificationMetric || (config.speedUnit || "")).toLowerCase();
  const qualifyingMetric = metric === "kdph" && ruleSnapshot.speedMeasure === "kdph" ? "kdph"
    : ["wpm", "netwpm", "net-speed"].includes(metric) && ruleSnapshot.speedMeasure === "wpm" ? "net" : "";
  const maximumErrorPercentage = Number(config.maximumErrorPercentage);
  const accuracyRequirement = Number(config.accuracyRequirement);
  const canQualify = scoringSupported && qualifyingMetric && Number.isFinite(threshold) && threshold > 0;
  const requirementsMet = (!Number.isFinite(maximumErrorPercentage) || maximumErrorPercentage < 0 || accuracy >= 100 - maximumErrorPercentage)
    && (!Number.isFinite(accuracyRequirement) || accuracyRequirement < 0 || accuracy >= accuracyRequirement);
  let qualificationStatus = "unverified";
  if (expired || (mode === "test" && typed.length < target.length)) qualificationStatus = "incomplete";
  else if (mode === "test" && canQualify) qualificationStatus = netSpeed >= threshold && requirementsMet ? "qualified" : "not-qualified";
  const suspicious = elapsedSeconds < 1 || grossSpeed > (ruleSnapshot.speedMeasure === "kdph" ? 20000 : 300);
  const validationStatus = suspicious ? "pending" : "valid";
  if (suspicious && qualificationStatus !== "incomplete") qualificationStatus = "unverified";
  return {
    speedMeasure: ruleSnapshot.speedMeasure,
    grossSpeed,
    netSpeed,
    accuracy,
    correctCount: correct,
    incorrectCount: incorrect,
    missingCount: missing,
    extraCount: extra,
    correctionCount: null,
    elapsedSeconds: Math.round(elapsedSeconds * 100) / 100,
    targetGraphemeCount: target.length,
    typedGraphemeCount: typed.length,
    qualificationStatus,
    validationStatus,
    qualificationMetric: qualifyingMetric || null,
    qualificationThreshold: Number.isFinite(threshold) && threshold > 0 ? threshold : null,
    scoringSupported,
    scoringNote: scoringSupported ? null : "This profile uses an error calculation that this result engine does not yet reproduce; qualification is not asserted.",
    suspicious,
  };
}

export function submitExamAttempt(db, { userId, attemptId, attemptToken, typedText }) {
  if (!userId) throw new AttemptError(401, "Sign in to submit this attempt.");
  if (typeof typedText !== "string" || typedText.length > 100000) throw new AttemptError(400, "Submit the typed passage as text (up to 100,000 characters).");
  const attempt = db.prepare("SELECT * FROM exam_attempts WHERE id = ? AND user_id = ?").get(attemptId, userId);
  if (!attempt) throw new AttemptError(404, "Exam attempt was not found.");
  if (attempt.status !== "in-progress") throw new AttemptError(409, "This exam attempt has already been submitted or expired.");
  if (typeof attemptToken !== "string" || hashToken(attemptToken) !== attempt.attempt_token_hash) throw new AttemptError(403, "This attempt token is invalid.");

  let ruleSnapshot;
  let passageSnapshot;
  try {
    ruleSnapshot = JSON.parse(attempt.rule_snapshot_json);
    passageSnapshot = JSON.parse(attempt.passage_snapshot_json);
  } catch { throw new AttemptError(409, "The pinned exam attempt data is invalid."); }
  const now = new Date();
  const started = Date.parse(attempt.started_at);
  const deadline = Date.parse(attempt.expires_at);
  const elapsedSeconds = Math.max(0, Math.min((now.getTime() - started) / 1000, ruleSnapshot.durationSeconds));
  const expired = now.getTime() > deadline;
  const score = scoreAttempt(ruleSnapshot, passageSnapshot, typedText.normalize("NFC"), elapsedSeconds, attempt.mode, expired);
  const resultId = randomId();
  const payloadHash = createHash("sha256").update(typedText.normalize("NFC")).digest("hex");
  const nowIso = now.toISOString();
  const completedStatus = expired ? "expired" : "submitted";
  const metrics = { ...score, contentSha256: attempt.passage_sha256, ruleVersionId: ruleSnapshot.versionId };
  const transaction = db.transaction(() => {
    db.prepare("UPDATE exam_attempts SET status = ?, submitted_at = ?, result_payload_hash = ? WHERE id = ? AND status = 'in-progress'")
      .run(completedStatus, nowIso, payloadHash, attemptId);
    db.prepare(`INSERT INTO typing_results (id, user_id, attempt_id, speed_measure, gross_speed, net_speed,
      accuracy, correct_count, incorrect_count, missing_count, extra_count, correction_count, elapsed_seconds,
      qualification_status, validation_status, metrics_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`)
      .run(resultId, userId, attemptId, score.speedMeasure, score.grossSpeed, score.netSpeed, score.accuracy,
        score.correctCount, score.incorrectCount, score.missingCount, score.extraCount, score.elapsedSeconds,
        score.qualificationStatus, score.validationStatus, JSON.stringify(metrics), nowIso);
  });
  try { transaction(); } catch (cause) {
    if (String(cause?.code).includes("CONSTRAINT")) throw new AttemptError(409, "This attempt already has a result.");
    throw cause;
  }
  return { attemptId, resultId, status: completedStatus, ...score, submittedAt: nowIso };
}

export function getOwnedAttemptResult(db, userId, attemptId) {
  const row = db.prepare(`SELECT a.id AS attemptId, a.mode, a.status AS attemptStatus, a.started_at AS startedAt,
    a.submitted_at AS submittedAt, a.rule_version_id AS ruleVersionId, a.passage_id AS passageId,
    r.speed_measure AS speedMeasure, r.gross_speed AS grossSpeed, r.net_speed AS netSpeed,
    r.accuracy, r.correct_count AS correctCount, r.incorrect_count AS incorrectCount,
    r.missing_count AS missingCount, r.extra_count AS extraCount, r.elapsed_seconds AS elapsedSeconds,
    r.qualification_status AS qualificationStatus, r.validation_status AS validationStatus, r.metrics_json AS metricsJson
    FROM exam_attempts a LEFT JOIN typing_results r ON r.attempt_id = a.id
    WHERE a.id = ? AND a.user_id = ?`).get(attemptId, userId);
  if (!row) return null;
  let metrics = {};
  try { metrics = JSON.parse(row.metricsJson || "{}"); } catch { metrics = {}; }
  delete row.metricsJson;
  return { ...row, metrics };
}

export function listOwnedExamAttempts(db, userId, profileId, limit = 50) {
  return db.prepare(`SELECT a.id AS attemptId, a.mode, a.status AS attemptStatus, a.started_at AS startedAt,
      a.submitted_at AS submittedAt, rv.version AS ruleVersion, p.title AS passageTitle,
      r.speed_measure AS speedMeasure, r.net_speed AS netSpeed, r.accuracy,
      r.qualification_status AS qualificationStatus, r.validation_status AS validationStatus
    FROM exam_attempts a
    JOIN exam_rule_versions rv ON rv.id = a.rule_version_id
    JOIN passages p ON p.id = a.passage_id
    LEFT JOIN typing_results r ON r.attempt_id = a.id
    WHERE a.user_id = ? AND a.rule_profile_id = ?
    ORDER BY a.started_at DESC LIMIT ?`).all(userId, profileId, Math.max(1, Math.min(100, Number(limit) || 50)));
}
