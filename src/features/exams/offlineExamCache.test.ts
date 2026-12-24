import { afterEach, describe, expect, it, vi } from "vitest";
import { readOfflineExamPack, saveOfflineExamPack, type OfflineExamPack } from "./offlineExamCache";

const pack: OfflineExamPack = {
  profile: {
    id: "profile-ssc",
    examName: "SSC CHSL",
    postName: "LDC / JSA",
    recruitmentCycle: "2026",
    stageName: "Typing test",
    language: "English",
    verified: true,
    ruleVersion: 2,
    ruleConfiguration: { durationSeconds: 600, targetSpeed: 35, speedUnit: "wpm" },
  },
  passages: [{ id: "passage-1", title: "Office records", language: "English", difficulty: "intermediate", wordCount: 5 }],
  passageContent: {
    "passage-1": { id: "passage-1", title: "Office records", language: "English", difficulty: "intermediate", wordCount: 5, content: "A short saved exam practice passage." },
  },
  savedAt: "2026-12-22T00:00:00.000Z",
};

describe("offline exam practice cache", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps verified rules and passage text available for offline practice", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    saveOfflineExamPack(pack);
    expect(readOfflineExamPack("profile-ssc")).toMatchObject({
      profile: { verified: true, ruleVersion: 2 },
      passageContent: { "passage-1": { content: "A short saved exam practice passage." } },
    });
  });

  it("rejects another profile's cache and malformed storage", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    saveOfflineExamPack(pack);
    expect(readOfflineExamPack("different-profile")).toBeNull();
    values.set("typeforge-offline-exam-pack-v1:broken", "not-json");
    expect(readOfflineExamPack("broken")).toBeNull();
  });
});
