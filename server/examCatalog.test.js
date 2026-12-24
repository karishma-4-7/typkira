import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getExamFilterOptions,
  getExamLeaderboard,
  getExamPassage,
  getExamProfile,
  listExamPassages,
  getPublishedExamRules,
  listExamProfiles,
} from "./examCatalog.js";
import { AttemptError, getOwnedAttemptResult, startExamAttempt, submitExamAttempt } from "./examAttempts.js";

const migration = ["001_exam_learning_platform.sql", "002_exam_attempt_snapshots.sql"]
  .map((file) => readFileSync(new URL(`./migrations/${file}`, import.meta.url), "utf8")).join("\n");
let db;

function addCatalogFixture() {
  const now = "2026-12-01T00:00:00.000Z";
  db.prepare("INSERT INTO users (id, display_name, leaderboard_public, status) VALUES (?, ?, ?, ?)").run("u1", "Public Typist", 1, "active");
  db.prepare("INSERT INTO users (id, display_name, leaderboard_public, status) VALUES (?, ?, ?, ?)").run("u2", "Private Typist", 0, "active");
  db.prepare(`INSERT INTO exam_organizations (id, slug, name, homepage_url, created_at, updated_at)
    VALUES ('org1', 'central-board', 'Central Board', 'https://example.gov.in', ?, ?)`).run(now, now);
  db.prepare("INSERT INTO exam_categories (id, slug, name, created_at) VALUES ('cat1', 'central', 'Central Government', ?)").run(now);
  db.prepare(`INSERT INTO exams (id, organization_id, category_id, slug, name, state, description, publication_status, created_at, updated_at)
    VALUES ('exam1', 'org1', 'cat1', 'ssc-chsl', 'SSC CHSL', 'all-india', 'Sample catalogue record', 'published', ?, ?)`).run(now, now);
  db.prepare(`INSERT INTO exam_posts (id, exam_id, slug, name, created_at, updated_at)
    VALUES ('post1', 'exam1', 'ldc-jsa', 'LDC / JSA', ?, ?)`).run(now, now);
  db.prepare(`INSERT INTO exam_cycles (id, post_id, cycle_label, notification_date, status, created_at, updated_at)
    VALUES ('cycle1', 'post1', '2026', '2026-04-01', 'active', ?, ?)`).run(now, now);
  db.prepare(`INSERT INTO exam_rule_profiles (id, exam_id, post_id, cycle_id, stage_name, language, typing_mode, verification_status, active_version, created_at, updated_at)
    VALUES ('profile1', 'exam1', 'post1', 'cycle1', 'Typing Test', 'english', 'wpm', 'verified', 1, ?, ?)`).run(now, now);
  db.prepare(`INSERT INTO exam_rule_versions (id, profile_id, version, rule_config_json, source_url, verification_status, publication_status, approved_at, created_at)
    VALUES ('rule1', 'profile1', 1, ?, 'https://example.gov.in/notice.pdf', 'verified', 'published', ?, ?)`)
    .run(JSON.stringify({ targetSpeed: 35, speedUnit: "wpm", durationSeconds: 600, backspaceAllowed: false, errorCalculation: "standard", qualificationMetric: "wpm" }), now, now);
  db.prepare(`INSERT INTO passages (id, title, content, language, difficulty, format, word_count, character_count, grapheme_count, keystroke_count, source_type, usage_rights, review_status, publication_status, created_at, updated_at)
    VALUES ('passage1', 'Practice sample', 'Sample passage text.', 'english', 'intermediate', 'paragraph', 3, 21, 21, NULL, 'editorial', 'original', 'approved', 'published', ?, ?)`)
    .run(now, now);
  db.prepare("INSERT INTO passage_exam_mappings (passage_id, rule_profile_id, mapping_type, created_at) VALUES ('passage1', 'profile1', 'pattern-practice', ?)").run(now);
  const addAttempt = db.prepare(`INSERT INTO exam_attempts (id, user_id, rule_profile_id, rule_version_id, passage_id, attempt_token_hash, started_at, expires_at, submitted_at, status, created_at)
    VALUES (?, ?, 'profile1', 'rule1', 'passage1', ?, ?, ?, ?, 'submitted', ?)`);
  addAttempt.run("attempt1", "u1", "hash1", now, "2026-12-01T00:10:00.000Z", "2026-12-01T00:10:00.000Z", now);
  addAttempt.run("attempt2", "u1", "hash2", now, "2026-12-01T00:10:00.000Z", "2026-12-01T00:10:00.000Z", now);
  addAttempt.run("attempt3", "u2", "hash3", now, "2026-12-01T00:10:00.000Z", "2026-12-01T00:10:00.000Z", now);
  const addResult = db.prepare(`INSERT INTO typing_results (id, user_id, attempt_id, speed_measure, gross_speed, net_speed, accuracy, qualification_status, validation_status, created_at)
    VALUES (?, ?, ?, 'wpm', ?, ?, ?, 'qualified', 'valid', ?)`);
  addResult.run("result1", "u1", "attempt1", 42, 40, 98, now);
  addResult.run("result2", "u1", "attempt2", 46, 44, 99, now);
  addResult.run("result3", "u2", "attempt3", 60, 58, 100, now);
}

describe("exam catalogue services", () => {
  beforeEach(() => {
    db = new Database(":memory:");
    db.pragma("foreign_keys = ON");
    db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, display_name TEXT, leaderboard_public INTEGER DEFAULT 0, status TEXT DEFAULT 'active');
      CREATE TABLE typing_sessions (id TEXT PRIMARY KEY);`);
    db.exec(migration);
    addCatalogFixture();
  });

  afterEach(() => db.close());

  it("filters, sorts, and paginates only published exam profiles with real participant counts", () => {
    const result = listExamProfiles(db, { q: "SSC", state: "all-india", language: "english", sort: "participants", page: 1, limit: 1 });
    expect(result.total).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ id: "profile1", participants: 2, attempts: 3, verificationStatus: "verified" });
    expect(result.items[0].rules).toMatchObject({ targetSpeed: 35, speedUnit: "wpm" });
  });

  it("returns exact profile details and only exposes verified published rules", () => {
    expect(getExamProfile(db, "profile1")).toMatchObject({ examName: "SSC CHSL", postName: "LDC / JSA", recruitmentCycle: "2026", verified: true });
    expect(getPublishedExamRules(db, "profile1").rules.backspaceAllowed).toBe(false);

    db.prepare("UPDATE exam_rule_versions SET verification_status = 'under-verification' WHERE id = 'rule1'").run();
    expect(getExamProfile(db, "profile1")).toMatchObject({ verified: false, ruleConfiguration: null });
    expect(getPublishedExamRules(db, "profile1").rules).toBeNull();
  });

  it("serves reviewed mapped passages and opted-in validated leaderboard results", () => {
    db.prepare("UPDATE exam_attempts SET mode = 'practice' WHERE id = 'attempt1'").run();
    expect(listExamPassages(db, "profile1").items.map((item) => item.id)).toEqual(["passage1"]);
    expect(getExamPassage(db, "profile1", "passage1")).toMatchObject({ id: "passage1", content: "Sample passage text." });
    expect(getExamPassage(db, "profile1", "unmapped-passage")).toBeNull();
    expect(getExamLeaderboard(db, "profile1")).toHaveLength(1);
    expect(getExamLeaderboard(db, "profile1")[0]).toMatchObject({ displayName: "Public Typist", bestSpeed: 44, attempts: 1 });
  });

  it("builds filter values from actual published catalogue records", () => {
    expect(getExamFilterOptions(db)).toMatchObject({
      states: [{ value: "all-india" }],
      organizations: [{ value: "central-board", label: "Central Board" }],
      languages: [{ value: "english" }],
    });
  });

  it("pins the published rule version and passage, then calculates the result on the server", async () => {
    const started = startExamAttempt(db, { userId: "u1", profileId: "profile1", mode: "test" });
    expect(started.rules).toMatchObject({ version: 1, speedMeasure: "wpm", durationSeconds: 600 });
    expect(started.passage).toMatchObject({ id: "passage1", content: "Sample passage text." });
    expect(started.attempt.token).toBeTruthy();

    await new Promise((resolve) => setTimeout(resolve, 1100));
    const result = submitExamAttempt(db, {
      userId: "u1",
      attemptId: started.attempt.id,
      attemptToken: started.attempt.token,
      typedText: started.passage.content,
    });
    expect(result).toMatchObject({ qualificationStatus: "qualified", validationStatus: "valid", accuracy: 100, correctCount: 20 });
    expect(getOwnedAttemptResult(db, "u1", started.attempt.id)).toMatchObject({ attemptStatus: "submitted", metrics: { ruleVersionId: "rule1" } });
    expect(() => submitExamAttempt(db, { userId: "u1", attemptId: started.attempt.id, attemptToken: started.attempt.token, typedText: "" }))
      .toThrow(AttemptError);
  });

  it("refuses to start against an unverified active profile", () => {
    db.prepare("UPDATE exam_rule_profiles SET verification_status = 'under-verification' WHERE id = 'profile1'").run();
    expect(() => startExamAttempt(db, { userId: "u1", profileId: "profile1", mode: "test" })).toThrow(AttemptError);
  });

  it("starts a daily exam test from the daily test's reviewed passage assignment", () => {
    const dateParts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date()).map((part) => [part.type, part.value]));
    const today = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
    db.prepare(`INSERT INTO daily_tests (id, test_date, test_type, rule_profile_id, language, difficulty, publication_status, created_at, updated_at)
      VALUES ('daily1', ?, 'exam', 'profile1', 'english', 'intermediate', 'published', ?, ?)`).run(today, today, today);
    db.prepare("INSERT INTO daily_test_passages (daily_test_id, passage_id, order_index) VALUES ('daily1', 'passage1', 0)").run();
    const started = startExamAttempt(db, { userId: "u1", profileId: "profile1", mode: "test", dailyTestId: "daily1" });
    expect(started).toMatchObject({ attempt: { mode: "test" }, passage: { id: "passage1" } });
  });
});
