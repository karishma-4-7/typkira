import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildGmailRawMessage,
  classifyGmailApiError,
  clearGmailTokenCache,
  getGmailApiConfig,
  sendGmailApiEmail,
} from "./gmailApi.js";

function decodeRaw(raw) {
  return Buffer.from(raw, "base64url").toString("utf8");
}

describe("gmailApi", () => {
  beforeEach(() => {
    clearGmailTokenCache();
  });

  it("reads GMAIL_* credentials and falls back to GOOGLE_* credentials", () => {
    expect(getGmailApiConfig({}).ready).toBe(false);

    const primary = getGmailApiConfig({
      GMAIL_CLIENT_ID: "cid",
      GMAIL_CLIENT_SECRET: "csecret",
      GMAIL_REFRESH_TOKEN: "rtoken",
      GMAIL_USER: "sender@example.com",
    });
    expect(primary.ready).toBe(true);
    expect(primary.from).toBe("sender@example.com");

    const fallback = getGmailApiConfig({
      GOOGLE_CLIENT_ID: "gcid",
      GOOGLE_CLIENT_SECRET: "gcsecret",
      GOOGLE_REFRESH_TOKEN: "grtoken",
    });
    expect(fallback.ready).toBe(true);
    expect(fallback.clientId).toBe("gcid");
    expect(fallback.from).toBe("");
  });

  it("builds a valid base64url MIME message and strips header CRLF", () => {
    const raw = buildGmailRawMessage({
      from: "Typkira <owner@example.com>",
      to: "user@example.com",
      subject: "Verify\r\nBcc: evil@example.com",
      text: "Your 6-digit code is 123456.",
    });
    const decoded = decodeRaw(raw);
    expect(decoded).toContain('From: "Typkira" <owner@example.com>');
    expect(decoded).toContain("To: user@example.com");
    expect(decoded).not.toContain("\r\nBcc:");
    expect(decoded).toContain("Content-Transfer-Encoding: base64");
    expect(Buffer.from(decoded.split("\r\n\r\n")[1].replace(/\r\n/g, ""), "base64").toString("utf8"))
      .toBe("Your 6-digit code is 123456.");
  });

  it("exchanges refresh token once, caches access token, and retries on 401", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: "tok-1", expires_in: 3600 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "msg-1" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: { message: "Invalid Credentials" } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: "tok-2", expires_in: 3600 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "msg-2" }),
      });

    const config = getGmailApiConfig({
      GMAIL_CLIENT_ID: "cid",
      GMAIL_CLIENT_SECRET: "csecret",
      GMAIL_REFRESH_TOKEN: "rtoken",
    });

    await sendGmailApiEmail(config, "user@example.com", "Code", "Code is 111111", fetchMock);
    await sendGmailApiEmail(config, "user@example.com", "Code", "Code is 222222", fetchMock);

    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe("Bearer tok-1");
    expect(fetchMock.mock.calls[4][1].headers.Authorization).toBe("Bearer tok-2");
  });

  it("classifies common Google OAuth and Gmail API errors clearly without leaking secrets", () => {
    expect(classifyGmailApiError(400, { error: "invalid_grant" }, "token")).toContain("expired or revoked");
    expect(classifyGmailApiError(401, { error: "invalid_client" }, "token")).toContain("client ID or secret");
    expect(classifyGmailApiError(403, { error: { message: "Gmail API has not been used in project" } }, "send"))
      .toContain("not enabled");
    expect(classifyGmailApiError(403, { error: { status: "PERMISSION_DENIED" } }, "send"))
      .toContain("gmail.send");
  });
});
