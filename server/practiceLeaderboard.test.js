import { describe, expect, it } from "vitest";
import { buildPracticeLeaderboard } from "./practiceLeaderboard.js";

function row(userId, bestWpm, leaderboardPublic = true) {
  return {
    userId,
    displayName: userId,
    leaderboardPublic,
    sessions: 5,
    averageWpm: bestWpm - 2,
    bestWpm,
    averageAccuracy: 95,
  };
}

describe("practice leaderboard rank", () => {
  it("keeps private users out of public entries while returning their own rank", () => {
    const result = buildPracticeLeaderboard([
      row("top", 60),
      row("middle", 50),
      row("private-user", 45, false),
      row("lower", 40),
    ], "private-user", 2);

    expect(result.entries.map((entry) => entry.displayName)).toEqual(["top", "middle"]);
    expect(result.currentUserRank).toMatchObject({ rank: 3, displayName: "private-user", distanceToNextWpm: 5, leaderboardPublic: false });
  });

  it("returns no personal rank without an eligible record", () => {
    expect(buildPracticeLeaderboard([row("public", 42)], "missing").currentUserRank).toBeNull();
  });
});
