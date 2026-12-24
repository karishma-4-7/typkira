export type SyncOperationKind = "typing-session" | "game-progress" | "lesson-completion";

export interface PendingSyncOperation {
  id: string;
  ownerId: string;
  kind: SyncOperationKind;
  payload: Record<string, unknown>;
  createdAt: string;
  retryCount: number;
  nextAttemptAt: number;
}

const DATABASE_NAME = "typeforge-offline-data";
const DATABASE_VERSION = 1;
const STORE_NAME = "pending-sync-operations";
const FALLBACK_PREFIX = "typeforge-sync-outbox-v1:";

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable."));
      return;
    }
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("ownerId", "ownerId", { unique: false });
        store.createIndex("nextAttemptAt", "nextAttemptAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open offline storage."));
    request.onblocked = () => reject(new Error("Offline storage is blocked by another tab."));
  }).catch((cause): never => {
    databasePromise = null;
    throw cause;
  });
  return databasePromise!;
}

function fallbackKey(ownerId: string) {
  return `${FALLBACK_PREFIX}${ownerId}`;
}

function readFallback(ownerId: string): PendingSyncOperation[] {
  try {
    const raw = localStorage.getItem(fallbackKey(ownerId));
    const value = raw ? JSON.parse(raw) as unknown : [];
    return Array.isArray(value) ? value.filter((item): item is PendingSyncOperation =>
      Boolean(item && typeof item === "object" && (item as PendingSyncOperation).ownerId === ownerId),
    ) : [];
  } catch {
    return [];
  }
}

function writeFallback(ownerId: string, operations: PendingSyncOperation[]) {
  try {
    localStorage.setItem(fallbackKey(ownerId), JSON.stringify(operations));
  } catch {
    // Local practice remains usable even if the browser has exhausted storage.
  }
}

function notifyQueueChanged(ownerId: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("typeforge-sync-queue-changed", { detail: { ownerId } }));
  }
}

export async function enqueueSyncOperation(operation: Omit<PendingSyncOperation, "retryCount" | "nextAttemptAt">): Promise<void> {
  const pending: PendingSyncOperation = { ...operation, retryCount: 0, nextAttemptAt: 0 };
  try {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      const existing = store.get(pending.id);
      existing.onsuccess = () => {
        if (!existing.result) store.add(pending);
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not queue offline progress."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Offline queue transaction was aborted."));
    });
  } catch {
    const existing = readFallback(operation.ownerId);
    if (!existing.some((item) => item.id === operation.id)) writeFallback(operation.ownerId, [...existing, pending]);
  }
  notifyQueueChanged(operation.ownerId);
}

export function enqueueAccountSyncOperation(
  ownerId: string,
  kind: SyncOperationKind,
  payload: Record<string, unknown>,
  stableId: string,
): Promise<void> {
  const id = `${kind}:${stableId}`;
  return enqueueSyncOperation({ id, ownerId, kind, payload, createdAt: new Date().toISOString() });
}

export async function listPendingSyncOperations(ownerId: string, now = Date.now(), limit = 100): Promise<PendingSyncOperation[]> {
  let indexed: PendingSyncOperation[] = [];
  try {
    const database = await openDatabase();
    indexed = await new Promise<PendingSyncOperation[]>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).index("ownerId").getAll(ownerId);
      request.onsuccess = () => resolve(request.result as PendingSyncOperation[]);
      request.onerror = () => reject(request.error ?? new Error("Could not read offline progress."));
    });
  } catch { /* Use the localStorage fallback below. */ }
  const merged = new Map([...indexed, ...readFallback(ownerId)].map((item) => [item.id, item]));
  return [...merged.values()].filter((item) => item.ownerId === ownerId && item.nextAttemptAt <= now)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, limit);
}

export async function acknowledgeSyncOperations(ownerId: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const acknowledged = new Set(ids);
  try {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      for (const id of acknowledged) {
        const request = store.get(id);
        request.onsuccess = () => {
          if ((request.result as PendingSyncOperation | undefined)?.ownerId === ownerId) store.delete(id);
        };
      }
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not acknowledge synced progress."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Sync acknowledgement was aborted."));
    });
  } catch { /* Remove acknowledged records from the fallback below. */ }
  writeFallback(ownerId, readFallback(ownerId).filter((item) => !acknowledged.has(item.id)));
}

export async function deferSyncOperations(ownerId: string, ids: string[], now = Date.now()): Promise<void> {
  if (!ids.length) return;
  const deferred = new Set(ids);
  const delayFor = (count: number) => Math.min(5 * 60_000, 2_000 * (2 ** Math.min(count, 7)));
  try {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      for (const id of deferred) {
        const request = store.get(id);
        request.onsuccess = () => {
          const item = request.result as PendingSyncOperation | undefined;
          if (!item || item.ownerId !== ownerId) return;
          const retryCount = item.retryCount + 1;
          store.put({ ...item, retryCount, nextAttemptAt: now + delayFor(retryCount) });
        };
      }
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not schedule a sync retry."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Retry update was aborted."));
    });
  } catch { /* Update the fallback below. */ }
  writeFallback(ownerId, readFallback(ownerId).map((item) => {
    if (!deferred.has(item.id)) return item;
    const retryCount = item.retryCount + 1;
    return { ...item, retryCount, nextAttemptAt: now + delayFor(retryCount) };
  }));
}

export async function clearPendingSyncOperations(ownerId: string): Promise<void> {
  try {
    const database = await openDatabase();
    const operations = await new Promise<PendingSyncOperation[]>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).index("ownerId").getAll(ownerId);
      request.onsuccess = () => resolve(request.result as PendingSyncOperation[]);
      request.onerror = () => reject(request.error ?? new Error("Could not read offline progress."));
    });
    await acknowledgeSyncOperations(ownerId, operations.map((item) => item.id));
  } catch {
    writeFallback(ownerId, []);
  }
}

export async function clearPendingSyncOperationsOfKind(ownerId: string, kind: SyncOperationKind): Promise<void> {
  let indexed: PendingSyncOperation[] = [];
  try {
    const database = await openDatabase();
    indexed = await new Promise<PendingSyncOperation[]>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).index("ownerId").getAll(ownerId);
      request.onsuccess = () => resolve(request.result as PendingSyncOperation[]);
      request.onerror = () => reject(request.error ?? new Error("Could not read offline progress."));
    });
  } catch { /* Use the localStorage fallback below. */ }
  const operations = new Map([...indexed, ...readFallback(ownerId)].map((item) => [item.id, item]));
  const ids = [...operations.values()].filter((item) => item.ownerId === ownerId && item.kind === kind).map((item) => item.id);
  await acknowledgeSyncOperations(ownerId, ids);
  notifyQueueChanged(ownerId);
}
