import type { TypingSessionRecord } from "../typing/history/typingHistory";

export type AnalyticsRange = "7" | "30" | "90" | "all";

export interface DailyPracticeSummary {
  date: string;
  sessions: number;
  seconds: number;
}

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function summarizeDailyPractice(sessions: TypingSessionRecord[], limit = 30): DailyPracticeSummary[] {
  const grouped = new Map<string, DailyPracticeSummary>();
  for (const session of sessions) {
    const completedAt = new Date(session.completedAt);
    if (!Number.isFinite(completedAt.getTime())) continue;
    const date = localDateKey(completedAt);
    const summary = grouped.get(date) ?? { date, sessions: 0, seconds: 0 };
    summary.sessions++;
    summary.seconds += Math.max(0, session.elapsedSeconds);
    grouped.set(date, summary);
  }
  return [...grouped.values()].sort((left, right) => left.date.localeCompare(right.date)).slice(-Math.max(1, limit));
}

export function calculateCurrentPracticeStreak(sessions: TypingSessionRecord[], now = Date.now()) {
  const activeDates = new Set(summarizeDailyPractice(sessions, Number.MAX_SAFE_INTEGER).map((item) => item.date));
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);
  if (!activeDates.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (activeDates.has(localDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function filterTypingSessions(
  sessions: TypingSessionRecord[],
  range: AnalyticsRange,
  now = Date.now(),
): TypingSessionRecord[] {
  const start = range === "all" ? Number.NEGATIVE_INFINITY : now - Number(range) * 24 * 60 * 60 * 1000;
  return sessions
    .filter((session) => {
      const completedAt = Date.parse(session.completedAt);
      return Number.isFinite(completedAt) && completedAt >= start && completedAt <= now;
    })
    .sort((left, right) => Date.parse(left.completedAt) - Date.parse(right.completedAt));
}

export function summarizeTypingSessions(sessions: TypingSessionRecord[]) {
  const count = sessions.length;
  const totalSeconds = sessions.reduce((sum, session) => sum + session.elapsedSeconds, 0);
  const language = (value: "english" | "hindi") => {
    const items = sessions.filter((session) => session.language === value);
    return {
      sessions: items.length,
      averageWpm: items.length ? Math.round(items.reduce((sum, item) => sum + item.netWpm, 0) / items.length) : 0,
      averageAccuracy: items.length ? Math.round(items.reduce((sum, item) => sum + item.accuracy, 0) / items.length) : 0,
    };
  };
  return {
    sessions: count,
    currentWpm: count ? sessions[count - 1].netWpm : 0,
    averageWpm: count ? Math.round(sessions.reduce((sum, session) => sum + session.netWpm, 0) / count) : 0,
    bestWpm: count ? Math.max(...sessions.map((session) => session.netWpm)) : 0,
    averageAccuracy: count ? Math.round(sessions.reduce((sum, session) => sum + session.accuracy, 0) / count) : 0,
    totalSeconds,
    correctCharacters: sessions.reduce((sum, session) => sum + session.correctCharacters, 0),
    incorrectCharacters: sessions.reduce((sum, session) => sum + session.incorrectCharacters, 0),
    english: language("english"),
    hindi: language("hindi"),
  };
}
