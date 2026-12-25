function compareScores(left, right) {
  return right.bestWpm - left.bestWpm
    || right.averageAccuracy - left.averageAccuracy
    || right.sessions - left.sessions
    || left.displayName.localeCompare(right.displayName);
}

export function buildPracticeLeaderboard(rows, currentUserId = "", limit = 10) {
  const ranked = [...rows].sort(compareScores);
  const publicRows = ranked.filter((row) => row.leaderboardPublic);
  const entries = publicRows.slice(0, limit).map((row, index) => ({
    rank: index + 1,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl ?? null,
    englishLevel: row.englishLevel ?? null,
    hindiLevel: row.hindiLevel ?? null,
    sessions: row.sessions,
    averageWpm: row.averageWpm,
    bestWpm: row.bestWpm,
    averageAccuracy: row.averageAccuracy,
  }));
  const own = currentUserId ? ranked.find((row) => row.userId === currentUserId) : null;
  if (!own) return { entries, currentUserRank: null };

  const rank = own.leaderboardPublic
    ? publicRows.findIndex((row) => row.userId === currentUserId) + 1
    : publicRows.filter((row) => compareScores(row, own) < 0).length + 1;
  const nextUser = rank > 1 ? publicRows[rank - 2] : null;
  return {
    entries,
    currentUserRank: {
      rank,
      displayName: own.displayName,
      avatarUrl: own.avatarUrl ?? null,
      englishLevel: own.englishLevel ?? null,
      hindiLevel: own.hindiLevel ?? null,
      sessions: own.sessions,
      averageWpm: own.averageWpm,
      bestWpm: own.bestWpm,
      averageAccuracy: own.averageAccuracy,
      distanceToNextWpm: nextUser ? Math.max(0, nextUser.bestWpm - own.bestWpm) : null,
      leaderboardPublic: own.leaderboardPublic,
    },
  };
}
