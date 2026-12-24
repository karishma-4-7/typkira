const OWNER_KEY = "typing-platform-progress-owner";

export function getLocalDataOwner(): string {
  try {
    return localStorage.getItem(OWNER_KEY) || "guest";
  } catch {
    return "guest";
  }
}

export function scopedLocalStorageKey(baseKey: string, owner = getLocalDataOwner()): string {
  return `${baseKey}:${owner}`;
}

export function scopedGameStorageKey(key: string, owner = getLocalDataOwner()): string {
  return `typeforge-game:${owner}:${key}`;
}

export function migrateLocalRecords(fromOwner: string, toOwner: string): void {
  if (typeof localStorage === "undefined" || fromOwner === toOwner) return;
  const keys = ["typing-platform-session-history-v1", "typing-platform-lesson-progress-v1"];
  try {
    for (const baseKey of keys) {
      const sourceKey = scopedLocalStorageKey(baseKey, fromOwner);
      const targetKey = scopedLocalStorageKey(baseKey, toOwner);
      if (localStorage.getItem(targetKey) !== null) continue;
      const sourceValue = localStorage.getItem(sourceKey) ??
        (fromOwner === "guest" ? localStorage.getItem(baseKey) : null);
      if (sourceValue !== null) localStorage.setItem(targetKey, sourceValue);
    }
    if (fromOwner === "guest") {
      const gameKeys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
        .filter((key): key is string => Boolean(key && !key.startsWith("typeforge-game:") && /^(lexileap_|outpost_protocol_|velocity_keys_gp_|aegis_orbit_)/.test(key)));
      for (const key of gameKeys) {
        const guestKey = scopedGameStorageKey(key, "guest");
        if (localStorage.getItem(guestKey) === null) localStorage.setItem(guestKey, localStorage.getItem(key) ?? "");
        const userKey = scopedGameStorageKey(key, toOwner);
        if (localStorage.getItem(userKey) === null) localStorage.setItem(userKey, localStorage.getItem(guestKey) ?? "");
      }
    }
  } catch {
    // The app remains usable if local storage is full or disabled.
  }
}
