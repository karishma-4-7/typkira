import { describe, expect, it } from "vitest";
import { isPracticeInputAllowed, shouldBlockDeletionInputType, shouldBlockDeletionKey } from "./practiceRules";

describe("manual typing practice rules", () => {
  it("blocks Backspace and Delete independently", () => {
    expect(shouldBlockDeletionKey("Backspace", { allowBackspace: false, allowDelete: true })).toBe(true);
    expect(shouldBlockDeletionKey("Delete", { allowBackspace: false, allowDelete: true })).toBe(false);
    expect(shouldBlockDeletionKey("Backspace", { allowBackspace: true, allowDelete: false })).toBe(false);
    expect(shouldBlockDeletionKey("Delete", { allowBackspace: true, allowDelete: false })).toBe(true);
    expect(shouldBlockDeletionInputType("deleteContentBackward", { allowBackspace: false, allowDelete: true })).toBe(true);
    expect(shouldBlockDeletionInputType("deleteContentForward", { allowBackspace: false, allowDelete: true })).toBe(false);
    expect(shouldBlockDeletionInputType("insertText", { allowBackspace: false, allowDelete: false })).toBe(false);
  });

  it("allows mistakes in balanced and speed focus and prevents them in accuracy focus", () => {
    expect(isPracticeInputAllowed("ax", "ab", "balanced")).toBe(true);
    expect(isPracticeInputAllowed("ax", "ab", "speed")).toBe(true);
    expect(isPracticeInputAllowed("a", "ab", "accuracy")).toBe(true);
    expect(isPracticeInputAllowed("ax", "ab", "accuracy")).toBe(false);
  });

  it("checks Hindi grapheme clusters in accuracy focus", () => {
    expect(isPracticeInputAllowed("कि", "कि", "accuracy")).toBe(true);
    expect(isPracticeInputAllowed("कु", "कि", "accuracy")).toBe(false);
  });
});
