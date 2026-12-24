// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import { getScopedGameItem, setScopedGameItem } from "./gameStorage";
import { migrateLocalRecords } from "./localDataScope";

const OWNER_KEY = "typing-platform-progress-owner";

beforeEach(() => localStorage.clear());

describe("account-scoped game storage", () => {
  it("migrates existing guest saves to the first account and isolates the next account", () => {
    localStorage.setItem(OWNER_KEY, "guest");
    localStorage.setItem("lexileap_progress_v1", "legacy-save");
    migrateLocalRecords("guest", "account-one");
    localStorage.setItem(OWNER_KEY, "account-one");

    expect(getScopedGameItem("lexileap_progress_v1")).toBe("legacy-save");
    setScopedGameItem("lexileap_progress_v1", "account-one-save");
    localStorage.setItem(OWNER_KEY, "account-two");

    expect(getScopedGameItem("lexileap_progress_v1")).toBeNull();
  });
});
