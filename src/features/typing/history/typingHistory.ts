
import type {
  PassageDifficulty,
  TypingLanguage,
} from "../data/passages";
import { getLocalDataOwner, scopedLocalStorageKey } from "../../../app/localDataScope";
import { recordDailyPracticeSeconds, syncDailyGoalFromHistory } from "../dailyGoal";

const STORAGE_KEY = "typing-platform-session-history-v1";
const MAX_HISTORY_ITEMS = 500;

export interface TypingSessionRecord {
  id: string;
  completedAt: string;
  language: TypingLanguage;
  difficulty: PassageDifficulty;
  passageId: string;
  passageTitle: string;
  durationSeconds: number;
  elapsedSeconds: number;
  netWpm: number;
  grossWpm: number;
  accuracy: number;
  correctCharacters: number;
  incorrectCharacters: number;
  totalTypedCharacters: number;
  mode?: "practice" | "exam";
  examProfileId?: string;
  targetWpm?: number;
  backspaceCount?: number;
}

export type NewTypingSession = Omit<
  TypingSessionRecord,
  "id" | "completedAt"
>;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function isValidRecord(
  value: unknown
): value is TypingSessionRecord {
  if (!value || typeof value !== "object") {
    return false;
  }

  const record = value as Partial<TypingSessionRecord>;

  return (
    typeof record.id === "string" &&
    typeof record.completedAt === "string" &&
    (record.language === "english" ||
      record.language === "hindi") &&
    (record.difficulty === "beginner" ||
      record.difficulty === "intermediate" ||
      record.difficulty === "advanced") &&
    typeof record.passageId === "string" &&
    typeof record.passageTitle === "string" &&
    typeof record.durationSeconds === "number" &&
    typeof record.elapsedSeconds === "number" &&
    typeof record.netWpm === "number" &&
    typeof record.grossWpm === "number" &&
    typeof record.accuracy === "number" &&
    typeof record.correctCharacters === "number" &&
    typeof record.incorrectCharacters === "number" &&
    typeof record.totalTypedCharacters === "number" &&
    (record.mode === undefined ||
      record.mode === "practice" ||
      record.mode === "exam") &&
    (record.examProfileId === undefined ||
      typeof record.examProfileId === "string") &&
    (record.targetWpm === undefined ||
      (typeof record.targetWpm === "number" && record.targetWpm >= 0)) &&
    (record.backspaceCount === undefined ||
      (typeof record.backspaceCount === "number" && record.backspaceCount >= 0))
  );
}

function isValidNewSession(
  session: NewTypingSession
): boolean {
  const numbers = [
    session.durationSeconds,
    session.elapsedSeconds,
    session.netWpm,
    session.grossWpm,
    session.accuracy,
    session.correctCharacters,
    session.incorrectCharacters,
    session.totalTypedCharacters,
  ];

  return (
    typeof session.passageId === "string" &&
    typeof session.passageTitle === "string" &&
    session.passageId.trim().length > 0 &&
    session.passageTitle.trim().length > 0 &&
    numbers.every(
      (value) => Number.isFinite(value) && value >= 0
    ) &&
    session.durationSeconds > 0 &&
    session.accuracy <= 100 &&
    session.elapsedSeconds <= session.durationSeconds &&
    session.correctCharacters <= session.totalTypedCharacters &&
    session.incorrectCharacters <= session.totalTypedCharacters &&
    (session.targetWpm === undefined ||
      (Number.isFinite(session.targetWpm) && session.targetWpm > 0)) &&
    (session.backspaceCount === undefined ||
      (Number.isFinite(session.backspaceCount) && session.backspaceCount >= 0))
  );
}

export function getTypingHistory(): TypingSessionRecord[] {
  if (!isBrowser()) {
    return [];
  }

  try {
    const owner = getLocalDataOwner();
    const raw = window.localStorage.getItem(scopedLocalStorageKey(STORAGE_KEY, owner)) ??
      (owner === "guest" ? window.localStorage.getItem(STORAGE_KEY) : null);

    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter(isValidRecord)
      .sort(
        (a, b) =>
          new Date(b.completedAt).getTime() -
          new Date(a.completedAt).getTime()
      )
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function mergeTypingHistory(records: unknown[], ownerId = getLocalDataOwner()): void {
  if (!isBrowser()) return;
  try {
    const key = scopedLocalStorageKey(STORAGE_KEY, ownerId);
    const raw = window.localStorage.getItem(key) ?? (ownerId === "guest" ? window.localStorage.getItem(STORAGE_KEY) : null);
    let existing: TypingSessionRecord[] = [];
    try {
      const value: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(value)) existing = value.filter(isValidRecord);
    } catch { /* Ignore a malformed cache and preserve valid incoming sessions. */ }
    const byId = new Map<string, TypingSessionRecord>();
    for (const item of [...existing, ...records.filter(isValidRecord)]) byId.set(item.id, item);
    const merged = [...byId.values()].sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt)).slice(0, MAX_HISTORY_ITEMS);
    window.localStorage.setItem(key, JSON.stringify(merged));
    if (ownerId === getLocalDataOwner()) {
      syncDailyGoalFromHistory(merged.map((item) => ({ date: item.completedAt, duration: item.elapsedSeconds })));
      window.dispatchEvent(new CustomEvent("typing-platform-history-updated", { detail: { saved: true } }));
    }
  } catch {
    // Local history remains available if the browser has no remaining storage.
  }
}

export function saveTypingSession(
  session: NewTypingSession
): TypingSessionRecord | null {
  if (!isBrowser() || !isValidNewSession(session)) {
    return null;
  }

  const existingHistory = getTypingHistory();
  const generatedId = crypto.randomUUID();
  const record: TypingSessionRecord = {
    ...session,
    id: existingHistory.some((item) => item.id === generatedId)
      ? `${generatedId}-${Date.now()}-${existingHistory.length}`
      : generatedId,
    completedAt: new Date().toISOString(),
  };

  try {
    const history = existingHistory;

    const updatedHistory = [
      record,
      ...history.filter((item) => item.id !== record.id),
    ].slice(0, MAX_HISTORY_ITEMS);

    window.localStorage.setItem(
      scopedLocalStorageKey(STORAGE_KEY),
      JSON.stringify(updatedHistory)
    );
    recordDailyPracticeSeconds(record.elapsedSeconds);
    window.dispatchEvent(
      new CustomEvent("typing-platform-history-updated", {
        detail: { passageId: record.passageId },
      })
    );

    return record;
  } catch {
    return null;
  }
}

export function getPersonalBest(
  language?: TypingLanguage
): TypingSessionRecord | null {
  const history = getTypingHistory().filter(
    (record) =>
      language === undefined || record.language === language
  );

  if (history.length === 0) {
    return null;
  }

  return history.reduce((best, current) => {
    if (current.netWpm > best.netWpm) {
      return current;
    }

    if (
      current.netWpm === best.netWpm &&
      current.accuracy > best.accuracy
    ) {
      return current;
    }

    return best;
  });
}

export function getTypingStatistics(language?: TypingLanguage) {
  const history = getTypingHistory().filter(
    (record) =>
      language === undefined || record.language === language
  );

  if (history.length === 0) {
    return {
      totalSessions: 0,
      averageNetWpm: 0,
      averageAccuracy: 0,
      bestNetWpm: 0,
    };
  }

  const totalNetWpm = history.reduce(
    (sum, record) => sum + record.netWpm,
    0
  );

  const totalAccuracy = history.reduce(
    (sum, record) => sum + record.accuracy,
    0
  );

  return {
    totalSessions: history.length,
    averageNetWpm: Math.round(
      totalNetWpm / history.length
    ),
    averageAccuracy: Math.round(
      totalAccuracy / history.length
    ),
    bestNetWpm: Math.max(
      ...history.map((record) => record.netWpm)
    ),
  };
}

export function clearTypingHistory(): boolean {
  if (!isBrowser()) {
    return false;
  }

  try {
    const owner = getLocalDataOwner();
    window.localStorage.removeItem(scopedLocalStorageKey(STORAGE_KEY, owner));
    if (owner === "guest") window.localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
