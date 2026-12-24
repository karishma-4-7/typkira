import { describe, expect, it } from "vitest";
import { mergeAegisSessions, sanitizeAegisSession } from "./gameAnalytics.js";

function session(overrides = {}) {
  return {
    id: "session-0001",
    startedAt: "2026-12-20T10:00:00.000Z",
    updatedAt: "2026-12-20T10:05:00.000Z",
    languageMode: "bilingual",
    stageReached: 3,
    roundReached: 2,
    score: 240,
    bestCombo: 12,
    durationSec: 300,
    overallWpm: 42,
    overallAccuracy: 96,
    wordsDestroyed: 80,
    english: { correctChars: 450, totalKeystrokes: 470, wordsCompleted: 80, activeSeconds: 200, wpm: 27, accuracy: 96, difficultyCounts: { easy: 8 }, weakChars: { a: 2 } },
    hindi: { correctChars: 360, totalKeystrokes: 380, wordsCompleted: 60, activeSeconds: 100, wpm: 43, accuracy: 95, difficultyCounts: { medium: 3 }, weakChars: { क: 1 } },
    ...overrides,
  };
}

describe("Aegis Orbit account analytics records", () => {
  it("keeps only bounded, supported session fields", () => {
    const clean = sanitizeAegisSession(session({ score: 2_000_000_000, stageReached: -1 }));
    expect(clean).toMatchObject({ score: 1_000_000_000, stageReached: 1, languageMode: "bilingual" });
    expect(clean.english.difficultyCounts).toMatchObject({ easy: 8, hard: 0 });
    expect(clean.hindi.weakChars).toMatchObject({ "क": 1 });
    expect(sanitizeAegisSession({ ...session(), id: "bad/id" })).toBeNull();
  });

  it("merges repeated sessions and retains the latest 200 in time order", () => {
    const earlier = sanitizeAegisSession(session({ score: 200 }));
    const improved = sanitizeAegisSession(session({ score: 250, updatedAt: "2026-12-20T10:06:00.000Z" }));
    const other = Array.from({ length: 205 }, (_, index) => sanitizeAegisSession(session({
      id: `session-${String(index + 2).padStart(4, "0")}`,
      startedAt: new Date(Date.parse("2026-12-20T10:00:00.000Z") + (index + 1) * 1000).toISOString(),
      updatedAt: new Date(Date.parse("2026-12-20T10:05:00.000Z") + (index + 1) * 1000).toISOString(),
    })));
    const merged = mergeAegisSessions([earlier], [improved, ...other]);
    expect(merged).toHaveLength(200);
    expect(merged[0].id).toBe("session-0007");
    expect(merged.at(-1).id).toBe("session-0206");
  });
});
