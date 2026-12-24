import { describe, expect, it } from "vitest";
import { getPasswordStrength } from "./passwordStrength";

describe("password strength feedback", () => {
  it("asks for the server-required minimum length", () => {
    expect(getPasswordStrength("Short7!")).toMatchObject({ label: "Weak", hint: "Use at least 10 characters." });
  });

  it("rewards length and character variety", () => {
    expect(getPasswordStrength("Longer-password-2026!").label).toBe("Strong");
  });

  it("does not mark a minimum-length single-case password as strong", () => {
    expect(getPasswordStrength("abcdefghijkl").label).toBe("Weak");
  });
});
