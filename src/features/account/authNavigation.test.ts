import { describe, expect, it } from "vitest";
import { postAuthDestination } from "./authNavigation";

describe("post-auth navigation", () => {
  it("opens the admin panel after administrator sign-in", () => {
    expect(postAuthDestination("super_admin", null, "https://typeforge.example")).toBe("/admin");
    expect(postAuthDestination("admin", null, "https://typeforge.example")).toBe("/admin");
  });

  it("keeps the regular account landing page unchanged", () => {
    expect(postAuthDestination("user", null, "https://typeforge.example")).toBeNull();
  });

  it("preserves only same-origin return paths", () => {
    expect(postAuthDestination("admin", "/exams?tab=leaderboard", "https://typeforge.example")).toBe("/exams?tab=leaderboard");
    expect(postAuthDestination("admin", "https://other.example/admin", "https://typeforge.example")).toBe("/admin");
  });
});
