const GUEST_SCOPE = "guest";
const STORAGE_PREFIX = "typeforge-attempted-passages-v1";

function storageKey(userId?: string | null): string {
  return `${STORAGE_PREFIX}:${userId || GUEST_SCOPE}`;
}

export function readAttemptedPassageIds(userId?: string | null): Set<string> {
  try {
    const value = localStorage.getItem(storageKey(userId));
    const ids: unknown = value ? JSON.parse(value) : [];
    return new Set(Array.isArray(ids) ? ids.filter((item): item is string => typeof item === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveAttemptedPassageIds(ids: Iterable<string>, userId?: string | null): void {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify([...new Set(ids)]));
  } catch {
    // The current page still tracks attempts in memory when storage is unavailable.
  }
}
