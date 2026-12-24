
import { describe, expect, it } from "vitest";
import {
  analyzeTyping,
  calculateAccuracy,
  calculateGrossWpm,
  calculateProgress,
  calculateWpm,
  countCorrectCharacters,
  countIncorrectCharacters,
  countRemainingCharacters,
  splitCharacters,
} from "./typingEngine";

describe("splitCharacters", () => {
  it("splits English text into characters", () => {
    expect(splitCharacters("hello")).toEqual([
      "h",
      "e",
      "l",
      "l",
      "o",
    ]);
  });

  it("handles empty text", () => {
    expect(splitCharacters("")).toEqual([]);
  });
});

describe("countCorrectCharacters", () => {
  it("counts characters matching at the same position", () => {
    expect(countCorrectCharacters("hello", "hezlo")).toBe(4);
  });

  it("returns zero when no characters match", () => {
    expect(countCorrectCharacters("abc", "xyz")).toBe(0);
  });
});

describe("countIncorrectCharacters", () => {
  it("counts incorrect typed characters", () => {
    expect(countIncorrectCharacters("cat", "cut!")).toBe(2);
  });
});

describe("calculateAccuracy", () => {
  it("calculates positional character accuracy", () => {
    expect(calculateAccuracy("hello", "hezlo")).toBe(80);
  });

  it("returns 100 for empty typed text", () => {
    expect(calculateAccuracy("hello", "")).toBe(100);
  });
});

describe("calculateWpm", () => {
  it("calculates net WPM from correct characters", () => {
    expect(calculateWpm(50, 60)).toBe(10);
  });

  it("returns zero when elapsed time is zero", () => {
    expect(calculateWpm(50, 0)).toBe(0);
  });
});

describe("calculateGrossWpm", () => {
  it("calculates gross WPM from typed characters", () => {
    expect(calculateGrossWpm(100, 60)).toBe(20);
  });

  it("returns zero when elapsed time is zero", () => {
    expect(calculateGrossWpm(100, 0)).toBe(0);
  });
});


describe("calculateProgress", () => {
  it("calculates typing progress as a percentage", () => {
    expect(calculateProgress("hello", "he")).toBe(40);
  });

  it("returns 100 when the complete passage is typed", () => {
    expect(calculateProgress("hello", "hello")).toBe(100);
  });

  it("returns 100 when the passage is empty", () => {
    expect(calculateProgress("", "abc")).toBe(100);
  });

  it("returns zero when no characters have been typed", () => {
    expect(calculateProgress("hello", "")).toBe(0);
  });
});


describe("countRemainingCharacters", () => {
  it("counts characters remaining in the passage", () => {
    expect(countRemainingCharacters("hello", "he")).toBe(3);
  });

  it("returns zero when all characters are typed", () => {
    expect(countRemainingCharacters("hello", "hello")).toBe(0);
  });
});

describe("analyzeTyping", () => {
  it("analyzes correct, incorrect, and extra characters", () => {
    const result = analyzeTyping("cat", "cut!");

    expect(result.correctCharacters).toBe(2);
    expect(result.incorrectCharacters).toBe(2);
    expect(result.extraCharacters).toBe(1);
  });
});
