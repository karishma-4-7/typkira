import { describe, expect, it } from "vitest";
import { recommendNextGameChallenge } from "./adaptiveGameChallenge";

describe("adaptive game challenge", () => {
  it("starts at the next saved level and asks for a run before personalising", () => {
    expect(recommendNextGameChallenge({ sessions: 0, averageWpm: 0, averageAccuracy: 0, bestWpm: 0 }, {
      currentLevel: 4, highestLevel: 3, totalXP: 0, bestScore: 0, completedLevels: [], processedEventIds: [], updatedAt: "2026-12-22T00:00:00Z",
    })).toMatchObject({ level: 4, tier: "Starter" });
  });

  it("prioritises accuracy and raises the tier after stable, fast runs", () => {
    expect(recommendNextGameChallenge({ sessions: 3, averageWpm: 52, averageAccuracy: 88, bestWpm: 60 }).tier).toBe("Precision");
    expect(recommendNextGameChallenge({ sessions: 5, averageWpm: 72, averageAccuracy: 99, bestWpm: 85 }).tier).toBe("Expert");
  });
});
