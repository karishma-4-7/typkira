// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import App from "./App";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("application navigation and connection status", () => {
  it("opens the full leaderboard route and reports API health", async () => {
    window.history.replaceState({}, "", "/leaderboard");
    vi.stubGlobal("fetch", vi.fn(async (request: RequestInfo | URL) => {
      const url = typeof request === "string" ? request : request instanceof URL ? request.href : request.url;
      const payload = url.endsWith("/api/auth/me")
        ? { user: null }
        : url.endsWith("/api/public/config")
          ? { announcements: [] }
          : url.endsWith("/api/health")
            ? { ok: true, paymentsConfigured: false }
            : url.startsWith("/api/leaderboard")
              ? { entries: [] }
              : {};
      return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
    }));

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Typing leaderboard" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Leaderboards" })).toBeTruthy();
    expect(await screen.findByRole("status", { name: "Online · practice saved locally" })).toBeTruthy();
  });

  it("shows the verified SSC patterns and exam presets together without opening a disclosure", async () => {
    window.history.replaceState({}, "", "/exams");
    vi.stubGlobal("fetch", vi.fn(async (request: RequestInfo | URL) => {
      const url = typeof request === "string" ? request : request instanceof URL ? request.href : request.url;
      const payload = url.endsWith("/api/auth/me")
        ? { user: null }
        : url.endsWith("/api/public/config")
          ? { announcements: [] }
          : url.includes("/api/exams/catalog-checks")
            ? { checks: [] }
            : url.startsWith("/api/exams?")
              ? { items: [], page: 1, limit: 12, total: 0, totalPages: 0, filters: { states: [], organizations: [], categories: [], languages: [], testTypes: [] } }
              : url.endsWith("/api/health")
                ? { ok: true, paymentsConfigured: false }
                : {};
      return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
    }));

    render(<App />);

    expect(screen.getByText("Typkira")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "All exam practice" })).toBeTruthy();
    expect(screen.getByText(/3 verified SSC patterns and 148 searchable presets/u)).toBeTruthy();
    const verifiedLinks = screen.getAllByRole("link", { name: "Start practice" });
    const presetLinks = screen.getAllByRole("link", { name: "Use this preset" });
    expect(verifiedLinks).toHaveLength(3);
    expect(presetLinks).toHaveLength(12);
    expect(verifiedLinks[0].closest(".practice-preset-grid")).toBe(presetLinks[0].closest(".practice-preset-grid"));
    expect(verifiedLinks[0].closest(".practice-preset-grid")?.querySelectorAll("article")).toHaveLength(15);
    expect(screen.getByLabelText("Search practice presets")).toBeTruthy();
  });
});
