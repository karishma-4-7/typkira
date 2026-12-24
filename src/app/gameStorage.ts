import { getLocalDataOwner, scopedGameStorageKey } from "./localDataScope";

export function getScopedGameItem(key: string): string | null {
  try {
    const owner = getLocalDataOwner();
    return localStorage.getItem(scopedGameStorageKey(key, owner)) ??
      (owner === "guest" ? localStorage.getItem(key) : null);
  } catch {
    return null;
  }
}

export function setScopedGameItem(key: string, value: string): void {
  try {
    localStorage.setItem(scopedGameStorageKey(key), value);
  } catch {
    // A full browser store must not stop the game from running.
  }
}

export function removeScopedGameItem(key: string): void {
  try {
    const owner = getLocalDataOwner();
    localStorage.removeItem(scopedGameStorageKey(key, owner));
    if (owner === "guest") localStorage.removeItem(key);
  } catch {
    // A local cleanup failure does not block the game.
  }
}
