import { createHash } from "node:crypto";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const REQUEST_TIMEOUT_MS = 12_000;
const TOKEN_EXPIRY_BUFFER_MS = 60_000;
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

let tokenCache = null;

function stripCrlf(value) {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim();
}

function extractSenderAddress(from) {
  const cleaned = stripCrlf(from);
  if (!cleaned) return "";
  const match = /<([^<>]+)>/.exec(cleaned);
  return (match ? match[1] : cleaned).trim();
}

function isValidEmailAddress(value) {
  return typeof value === "string" && value.length <= 254 && EMAIL_RE.test(value);
}

function isValidFromHeader(value) {
  if (!value) return true;
  if (/[\r\n]/.test(value)) return false;
  return isValidEmailAddress(extractSenderAddress(value));
}

function encodeSubjectHeader(subject) {
  const cleaned = stripCrlf(subject);
  if (!cleaned) return "";
  if (/^[\x20-\x7E]*$/.test(cleaned)) return cleaned;
  return `=?UTF-8?B?${Buffer.from(cleaned, "utf8").toString("base64")}?=`;
}

function encodeFromHeader(from) {
  const cleaned = stripCrlf(from);
  if (!cleaned) return "";
  const match = /^(.*)<([^<>]+)>$/.exec(cleaned);
  if (!match) return cleaned;
  const displayName = match[1].trim().replace(/^"|"$/g, "");
  const address = match[2].trim();
  if (!displayName) return `<${address}>`;
  if (/^[\x20-\x7E]*$/.test(displayName)) {
    const escaped = displayName.replace(/([\\"])/g, "\\$1");
    return `"${escaped}" <${address}>`;
  }
  return `=?UTF-8?B?${Buffer.from(displayName, "utf8").toString("base64")}?= <${address}>`;
}

function wrapBase64(base64) {
  return base64.match(/.{1,76}/g)?.join("\r\n") || "";
}

function configCacheKey(config) {
  return createHash("sha256")
    .update(`${config.clientId}\0${config.clientSecret}\0${config.refreshToken}`)
    .digest("hex");
}

export function clearGmailTokenCache() {
  tokenCache = null;
}

export function getGmailApiConfig(env = process.env) {
  const clientId = (env.GMAIL_CLIENT_ID || env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (env.GMAIL_CLIENT_SECRET || env.GOOGLE_CLIENT_SECRET || "").trim();
  const refreshToken = (env.GMAIL_REFRESH_TOKEN || env.GOOGLE_REFRESH_TOKEN || "").trim();
  const rawFrom = (env.GMAIL_USER || env.EMAIL_FROM || env.SMTP_FROM || "").trim();
  const from = rawFrom && isValidFromHeader(rawFrom) ? stripCrlf(rawFrom) : "";
  const ready = Boolean(clientId && clientSecret && refreshToken);
  return { clientId, clientSecret, refreshToken, from, ready };
}

export function buildGmailRawMessage({ from = "", to, subject, text }) {
  const recipient = stripCrlf(to);
  if (!isValidEmailAddress(recipient)) {
    throw new Error("Recipient email address is invalid.");
  }

  const headers = [];
  if (from) {
    if (!isValidFromHeader(from)) {
      throw new Error("Gmail sender address is invalid.");
    }
    const senderAddress = extractSenderAddress(from);
    headers.push(`From: ${encodeFromHeader(from)}`);
    headers.push(`Reply-To: ${senderAddress}`);
  }

  headers.push(`To: ${recipient}`);
  headers.push(`Subject: ${encodeSubjectHeader(subject)}`);
  headers.push(`Date: ${new Date().toUTCString()}`);
  headers.push("MIME-Version: 1.0");
  headers.push('Content-Type: text/plain; charset="UTF-8"');
  headers.push("Content-Transfer-Encoding: base64");

  const normalizedBody = String(text ?? "").replace(/\r\n|\r|\n/g, "\r\n");
  const bodyBase64 = wrapBase64(Buffer.from(normalizedBody, "utf8").toString("base64"));
  const mime = [...headers, "", bodyBase64].join("\r\n");
  return Buffer.from(mime, "utf8").toString("base64url");
}

export function classifyGmailApiError(status, payload, stage = "send") {
  const oauthError = String(payload?.error || "").toLowerCase();
  const apiMessage = String(payload?.error?.message || payload?.error_description || "").toLowerCase();
  const apiStatus = String(payload?.error?.status || "").toLowerCase();

  if (stage === "token") {
    if (oauthError === "invalid_grant") {
      return "Gmail refresh token is expired or revoked. Generate a new refresh token with the gmail.send scope and update GMAIL_REFRESH_TOKEN.";
    }
    if (oauthError === "invalid_client" || oauthError === "unauthorized_client") {
      return "Gmail OAuth client ID or secret was rejected. Check GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET.";
    }
    return "Could not obtain a Gmail API access token. Check GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, and GMAIL_REFRESH_TOKEN.";
  }

  if (status === 401) {
    return "Gmail API rejected the access token. Verify GMAIL_REFRESH_TOKEN and OAuth credentials.";
  }
  if (status === 403 || apiStatus === "permission_denied") {
    if (apiMessage.includes("has not been used") || apiMessage.includes("disabled")) {
      return "Gmail API is not enabled in your Google Cloud project. Enable Gmail API in Google Cloud Console and try again.";
    }
    return "Gmail API permission denied. Ensure the refresh token includes the https://www.googleapis.com/auth/gmail.send scope.";
  }
  if (status === 400) {
    return "Gmail API rejected the message format. Verify GMAIL_USER and the recipient email address.";
  }
  return "Gmail API could not send the verification code right now. Try again in a moment.";
}

async function fetchAccessToken(config, fetchImpl, forceRefresh = false) {
  const key = configCacheKey(config);
  const now = Date.now();
  if (!forceRefresh && tokenCache && tokenCache.key === key && tokenCache.expiresAt > now) {
    return tokenCache.accessToken;
  }

  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: config.refreshToken,
    grant_type: "refresh_token",
  });

  let response;
  try {
    response = await fetchImpl(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new Error("Could not reach Google OAuth to refresh the Gmail API token. Try again in a moment.");
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || typeof payload?.access_token !== "string" || !payload.access_token) {
    throw new Error(classifyGmailApiError(response.status, payload, "token"));
  }

  const expiresInMs = Math.max(120, Number(payload.expires_in) || 3600) * 1000;
  tokenCache = {
    key,
    accessToken: payload.access_token,
    expiresAt: now + expiresInMs - TOKEN_EXPIRY_BUFFER_MS,
  };
  return payload.access_token;
}

export async function sendGmailApiEmail(config, to, subject, text, fetchImpl = fetch) {
  if (!config?.ready) {
    throw new Error("Gmail API email delivery is not configured.");
  }

  const raw = buildGmailRawMessage({
    from: config.from,
    to,
    subject,
    text,
  });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const accessToken = await fetchAccessToken(config, fetchImpl, attempt > 0);
    let response;
    try {
      response = await fetchImpl(GMAIL_SEND_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ raw }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new Error("Could not reach Gmail API right now. Try again in a moment.");
    }

    if (response.ok) return true;

    const payload = await response.json().catch(() => ({}));
    if (response.status === 401 && attempt === 0) {
      clearGmailTokenCache();
      continue;
    }
    throw new Error(classifyGmailApiError(response.status, payload, "send"));
  }

  throw new Error("Gmail API could not send the verification code right now. Try again in a moment.");
}
