// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import App from "./App";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("application navigation and exams", () => {
  it("opens the full leaderboard route cleanly without noisy online status labels", async () => {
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

    expect(await screen.findByRole("heading", { name: "Leaderboard" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Leaderboards" })).toBeTruthy();
    expect(screen.queryByText(/practice saved locally/i)).toBeNull();
  });

  it("shows searchable typing exams with all Indian states and direct start links", async () => {
    window.history.replaceState({}, "", "/exams");
    vi.stubGlobal("fetch", vi.fn(async (request: RequestInfo | URL) => {
      const url = typeof request === "string" ? request : request instanceof URL ? request.href : request.url;
      const payload = url.endsWith("/api/auth/me")
        ? { user: null }
        : url.endsWith("/api/public/config")
          ? { announcements: [] }
          : url.startsWith("/api/exams?")
            ? { items: [], page: 1, limit: 12, total: 0, totalPages: 0, filters: { states: [], organizations: [], categories: [], languages: [], testTypes: [] } }
            : url.endsWith("/api/health")
              ? { ok: true, paymentsConfigured: false }
              : {};
      return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
    }));

    render(<App />);

    expect(screen.getByText("Typkira")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Typing Exams" })).toBeTruthy();
    const stateSelect = screen.getByLabelText("Filter by state") as HTMLSelectElement;
    expect(stateSelect.options.length).toBeGreaterThan(25);
    const startLinks = screen.getAllByRole("link", { name: /Start practice/i });
    expect(startLinks.length).toBeGreaterThan(5);
    expect(startLinks[0].getAttribute("href")).toContain("autostart=1");
  });
});
