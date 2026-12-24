import { describe, expect, it } from "vitest";
import { calculateCurrentPracticeStreak, filterTypingSessions, summarizeDailyPractice, summarizeTypingSessions } from "./typingAnalytics";
import type { TypingSessionRecord } from "../typing/history/typingHistory";

function session(id: string, completedAt: string, language: "english" | "hindi", netWpm: number): TypingSessionRecord {
  return {
    id,
    completedAt,
    language,
    difficulty: "beginner",
    passageId: id,
    passageTitle: id,
    durationSeconds: 60,
    elapsedSeconds: 60,
    netWpm,
    grossWpm: netWpm + 2,
    accuracy: 90,
    correctCharacters: 200,
    incorrectCharacters: 10,
    totalTypedCharacters: 210,
  };
}

describe("typing analytics", () => {
  const now = Date.parse("2026-12-24T12:00:00.000Z");
  const sessions = [
    session("old", "2026-10-01T12:00:00.000Z", "english", 20),
    session("recent", "2026-12-20T12:00:00.000Z", "english", 30),
    session("latest", "2026-12-23T12:00:00.000Z", "hindi", 25),
  ];

  it("filters by date range and sorts sessions chronologically", () => {
    expect(filterTypingSessions(sessions, "7", now).map((item) => item.id)).toEqual(["recent", "latest"]);
    expect(filterTypingSessions(sessions, "all", now).map((item) => item.id)).toEqual(["old", "recent", "latest"]);
  });

  it("summarizes actual session, accuracy, duration, and language data", () => {
    expect(summarizeTypingSessions(sessions)).toMatchObject({
      sessions: 3,
      currentWpm: 25,
      averageWpm: 25,
      bestWpm: 30,
      averageAccuracy: 90,
      totalSeconds: 180,
      english: { sessions: 2, averageWpm: 25, averageAccuracy: 90 },
      hindi: { sessions: 1, averageWpm: 25, averageAccuracy: 90 },
    });
  });

  it("groups daily practice duration without inventing empty-day records", () => {
    expect(summarizeDailyPractice(sessions, 2)).toEqual([
      { date: "2026-12-20", sessions: 1, seconds: 60 },
      { date: "2026-12-23", sessions: 1, seconds: 60 },
    ]);
  });

  it("counts consecutive local calendar days and allows a streak through yesterday", () => {
    const practiced = [
      session("day-one", "2026-12-21T12:00:00.000Z", "english", 20),
      session("day-two", "2026-12-22T12:00:00.000Z", "english", 20),
      session("yesterday", "2026-12-23T12:00:00.000Z", "english", 20),
    ];
    expect(calculateCurrentPracticeStreak(practiced, now)).toBe(3);
    expect(calculateCurrentPracticeStreak(sessions, now)).toBe(1);
  });
});
