import { describe, expect, it } from "vitest";
import { requestOriginAllowed } from "./requestOrigin.js";

function request(origin, host = "localhost:3001", protocol = "http") {
  return {
    protocol,
    get(name) {
      if (name === "origin") return origin;
      if (name === "host") return host;
      return undefined;
    },
  };
}

describe("requestOriginAllowed", () => {
  it("accepts same-origin requests", () => {
    expect(requestOriginAllowed(request("http://localhost:3001"), { isProduction: true })).toBe(true);
  });

  it("accepts local Vite and preview ports during development", () => {
    expect(requestOriginAllowed(request("http://localhost:5174"), { isProduction: false })).toBe(true);
    expect(requestOriginAllowed(request("http://127.0.0.1:4173"), { isProduction: false })).toBe(true);
  });

  it("rejects alternate local ports in production", () => {
    expect(requestOriginAllowed(request("http://localhost:5174"), { isProduction: true })).toBe(false);
  });

  it("matches the configured site origin after URL normalization", () => {
    expect(requestOriginAllowed(request("https://typing.example.com"), {
      isProduction: true,
      appOrigin: "https://typing.example.com/",
    })).toBe(true);
  });

  it("rejects malformed and unrelated origins", () => {
    expect(requestOriginAllowed(request("not-an-origin"), { isProduction: false })).toBe(false);
    expect(requestOriginAllowed(request("http://localhost:5174/path"), { isProduction: false })).toBe(false);
    expect(requestOriginAllowed(request("https://other.example"), {
      isProduction: true,
      appOrigin: "https://typing.example.com",
    })).toBe(false);
  });

  it("allows requests without an Origin header", () => {
    expect(requestOriginAllowed(request(undefined), { isProduction: true })).toBe(true);
  });
});
