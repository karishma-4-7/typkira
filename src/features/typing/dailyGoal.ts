export const DAILY_GOAL_EVENT = "typeforge-daily-goal-updated";
export const DAILY_GOAL_KEY = "typing-platform-daily-goal-v1";
export const DAILY_SECONDS_KEY = "typing-platform-daily-seconds-v1";
export const DAILY_DATE_KEY = "typing-platform-daily-date-v1";

export interface DailyGoalSnapshot {
  goalMinutes: number;
  practiceSeconds: number;
}

function todayKey(): string {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function storedNumber(key: string, fallback: number): number {
  try {
    const value = localStorage.getItem(key);
    if (value === null) return fallback;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function readDailyGoalSnapshot(): DailyGoalSnapshot {
  const goalMinutes = Math.min(300, Math.max(1, storedNumber(DAILY_GOAL_KEY, 20)));
  const practiceSeconds = (() => {
    try {
      return localStorage.getItem(DAILY_DATE_KEY) === todayKey()
        ? storedNumber(DAILY_SECONDS_KEY, 0)
        : 0;
    } catch {
      return 0;
    }
  })();
  return { goalMinutes, practiceSeconds };
}

export function publishDailyGoalSnapshot(snapshot: DailyGoalSnapshot): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<DailyGoalSnapshot>(DAILY_GOAL_EVENT, { detail: snapshot }));
  }
}

export function saveDailyGoalMinutes(value: number): DailyGoalSnapshot {
  const snapshot = { ...readDailyGoalSnapshot(), goalMinutes: Math.min(300, Math.max(1, Math.floor(value))) };
  try {
    localStorage.setItem(DAILY_GOAL_KEY, String(snapshot.goalMinutes));
  } catch {
    // Keep the selected goal in the current UI if storage is unavailable.
  }
  publishDailyGoalSnapshot(snapshot);
  return snapshot;
}
