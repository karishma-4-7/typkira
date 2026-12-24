
const STORAGE_KEY = "typing-platform-lesson-progress-v1";
import { getLocalDataOwner, scopedLocalStorageKey } from "../../../app/localDataScope";

export interface TypingLessonProgress {
  completedLessonIds: string[];
  updatedAt: string;
}

function isBrowser(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.localStorage !== "undefined"
    );
  } catch {
    return false;
  }
}

function normalizeLessonIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) {
    return [];
  }

  return [
    ...new Set(
      ids.filter(
        (id): id is string =>
          typeof id === "string" && id.trim().length > 0,
      ).map((id) => id.trim()),
    ),
  ];
}

function isValidProgress(
  value: unknown,
): value is TypingLessonProgress {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;

  return (
    Array.isArray(record.completedLessonIds) &&
    record.completedLessonIds.every(
      (id) => typeof id === "string" && id.trim().length > 0,
    ) &&
    typeof record.updatedAt === "string" &&
    !Number.isNaN(Date.parse(record.updatedAt))
  );
}

function createEmptyProgress(): TypingLessonProgress {
  return {
    completedLessonIds: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Reads the saved lesson progress.
 * Returns an empty record if no valid data is available.
 */
export function getLessonProgress(ownerId?: string): TypingLessonProgress {
  if (!isBrowser()) {
    return createEmptyProgress();
  }

  try {
    const owner = ownerId || getLocalDataOwner();
    const saved = window.localStorage.getItem(scopedLocalStorageKey(STORAGE_KEY, owner)) ??
      (owner === "guest" ? window.localStorage.getItem(STORAGE_KEY) : null);

    if (!saved) {
      return createEmptyProgress();
    }

    const parsed: unknown = JSON.parse(saved);

    if (!isValidProgress(parsed)) {
      return createEmptyProgress();
    }

    return {
      completedLessonIds: normalizeLessonIds(
        parsed.completedLessonIds,
      ),
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return createEmptyProgress();
  }
}

/**
 * Saves the completed lesson IDs.
 */
export function saveLessonProgress(
  completedLessonIds: string[],
  ownerId?: string,
): TypingLessonProgress {
  const progress: TypingLessonProgress = {
    completedLessonIds: normalizeLessonIds(completedLessonIds),
    updatedAt: new Date().toISOString(),
  };

  if (!isBrowser()) {
    return progress;
  }

  try {
    window.localStorage.setItem(
      scopedLocalStorageKey(STORAGE_KEY, ownerId || getLocalDataOwner()),
      JSON.stringify(progress),
    );
  } catch {
    // Return the result even if browser storage is unavailable.
  }

  return progress;
}

/**
 * Adds a lesson to completed lessons or removes it if already completed.
 */
export function toggleLessonCompleted(
  lessonId: string,
): TypingLessonProgress {
  const normalizedId = lessonId.trim();

  if (!normalizedId) {
    return getLessonProgress();
  }

  const current = getLessonProgress();

  const updatedIds = current.completedLessonIds.includes(normalizedId)
    ? current.completedLessonIds.filter(
        (id) => id !== normalizedId,
      )
    : [...current.completedLessonIds, normalizedId];

  return saveLessonProgress(updatedIds);
}

/**
 * Checks whether a lesson has been completed.
 */
export function isLessonCompleted(lessonId: string): boolean {
  const normalizedId = lessonId.trim();

  if (!normalizedId) {
    return false;
  }

  return getLessonProgress().completedLessonIds.includes(normalizedId);
}

/**
 * Clears lesson progress when the user requests a reset.
 */
export function clearLessonProgress(): void {
  if (!isBrowser()) {
    return;
  }

  try {
    const owner = getLocalDataOwner();
    window.localStorage.removeItem(scopedLocalStorageKey(STORAGE_KEY, owner));
    if (owner === "guest") window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage may be unavailable.
  }
}
