// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import {
  acknowledgeSyncOperations,
  clearPendingSyncOperationsOfKind,
  deferSyncOperations,
  enqueueSyncOperation,
  listPendingSyncOperations,
} from "./offlineSyncQueue";

beforeEach(() => {
  localStorage.clear();
});

function operation(id: string, ownerId: string) {
  return enqueueSyncOperation({
    id,
    ownerId,
    kind: "lesson-completion",
    payload: { lessonId: id },
    createdAt: new Date(0).toISOString(),
  });
}

function typedOperation(id: string, ownerId: string) {
  return enqueueSyncOperation({
    id,
    ownerId,
    kind: "typing-session",
    payload: { sessionId: id },
    createdAt: new Date(0).toISOString(),
  });
}

describe("offline sync outbox", () => {
  it("deduplicates stable IDs and keeps account queues isolated", async () => {
    await operation("lesson:one", "account-one");
    await operation("lesson:one", "account-one");
    await operation("lesson:two", "account-two");

    expect(await listPendingSyncOperations("account-one")).toHaveLength(1);
    expect(await listPendingSyncOperations("account-two")).toHaveLength(1);
  });

  it("removes only the acknowledged IDs for the matching account", async () => {
    await operation("lesson:one", "account-one");
    await operation("lesson:two", "account-one");
    await acknowledgeSyncOperations("account-two", ["lesson:one"]);
    await acknowledgeSyncOperations("account-one", ["lesson:one"]);

    expect((await listPendingSyncOperations("account-one")).map((item) => item.id)).toEqual(["lesson:two"]);
  });

  it("retains unacknowledged operations and retries with backoff", async () => {
    await operation("lesson:retry", "account-one");
    await deferSyncOperations("account-one", ["lesson:retry"], 1000);

    expect(await listPendingSyncOperations("account-one", 4999)).toHaveLength(0);
    expect(await listPendingSyncOperations("account-one", 5000)).toMatchObject([
      { id: "lesson:retry", retryCount: 1, nextAttemptAt: 5000 },
    ]);
  });

  it("clears only one operation kind for the requested account", async () => {
    await typedOperation("typing:one", "account-one");
    await operation("lesson:one", "account-one");
    await typedOperation("typing:two", "account-two");
    await clearPendingSyncOperationsOfKind("account-one", "typing-session");

    expect((await listPendingSyncOperations("account-one")).map((item) => item.id)).toEqual(["lesson:one"]);
    expect((await listPendingSyncOperations("account-two")).map((item) => item.id)).toEqual(["typing:two"]);
  });
});
