
 // @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearTypingHistory,
  getPersonalBest,
  getTypingHistory,
  getTypingStatistics,
  saveTypingSession,
  type NewTypingSession,
} from "./typingHistory";

const sampleSession: NewTypingSession = {
  language: "english",
  difficulty: "beginner",
  passageId: "en-beginner-001",
  passageTitle: "My First Practice",
  durationSeconds: 60,
  elapsedSeconds: 60,
  netWpm: 25,
  grossWpm: 30,
  accuracy: 90,
  correctCharacters: 125,
  incorrectCharacters: 14,
  totalTypedCharacters: 139,
};

beforeEach(() => {
  localStorage.clear();

  vi.stubGlobal("crypto", {
    randomUUID: vi.fn(() => "test-session-id"),
  });
});

describe("Typing history", () => {
  it("returns an empty history initially", () => {
    expect(getTypingHistory()).toEqual([]);
  });

  it("saves a valid typing session", () => {
    const saved = saveTypingSession(sampleSession);

    expect(saved).not.toBeNull();
    expect(saved?.id).toBe("test-session-id");
    expect(saved?.netWpm).toBe(25);

    expect(getTypingHistory()).toHaveLength(1);
  });

  it("returns null for invalid session data", () => {
    const invalidSession = {
      ...sampleSession,
      netWpm: -10,
    } as NewTypingSession;

    expect(saveTypingSession(invalidSession)).toBeNull();
    expect(getTypingHistory()).toHaveLength(0);
  });

  it("finds the highest net WPM as personal best", () => {
    saveTypingSession(sampleSession);

    saveTypingSession({
      ...sampleSession,
      passageId: "en-intermediate-001",
      passageTitle: "Technology and Learning",
      netWpm: 40,
      grossWpm: 45,
      accuracy: 95,
    });

    expect(getPersonalBest()?.netWpm).toBe(40);
  });

  it("filters personal best by language", () => {
    saveTypingSession(sampleSession);

    saveTypingSession({
      ...sampleSession,
      language: "hindi",
      passageId: "hi-beginner-001",
      passageTitle: "मेरा पहला अभ्यास",
      netWpm: 20,
    });

    expect(getPersonalBest("hindi")?.netWpm).toBe(20);
    expect(getPersonalBest("english")?.netWpm).toBe(25);
  });

  it("calculates session statistics", () => {
    saveTypingSession(sampleSession);

    saveTypingSession({
      ...sampleSession,
      passageId: "en-intermediate-001",
      passageTitle: "Technology and Learning",
      netWpm: 35,
      accuracy: 100,
    });

    expect(getTypingStatistics("english")).toEqual({
      totalSessions: 2,
      averageNetWpm: 30,
      averageAccuracy: 95,
      bestNetWpm: 35,
    });
  });

  it("returns zero statistics when history is empty", () => {
    expect(getTypingStatistics()).toEqual({
      totalSessions: 0,
      averageNetWpm: 0,
      averageAccuracy: 0,
      bestNetWpm: 0,
    });
  });

  it("clears saved typing history", () => {
    saveTypingSession(sampleSession);

    expect(clearTypingHistory()).toBe(true);
    expect(getTypingHistory()).toEqual([]);
  });
});
