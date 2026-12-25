import express from "express";
import helmet from "helmet";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { isIP } from "node:net";
import { resolve } from "node:path";
import { connect as connectTls } from "node:tls";
import { fileURLToPath } from "node:url";
import { db } from "./db.js";
import { getExamFilterOptions, getExamLeaderboard, getExamLeaderboardDetails, getExamPassage, getExamProfile, listExamPassages, listExamProfiles, getPublishedExamRules } from "./examCatalog.js";
import { AttemptError, getOwnedAttemptResult, listOwnedExamAttempts, startExamAttempt, submitExamAttempt } from "./examAttempts.js";
import { fetchWikipediaPassage, normalizeExcludedWikipediaUrls } from "./passageLibrary.js";
import { mergeAegisSessions, sanitizeAegisSession } from "./gameAnalytics.js";
import { isSubscriptionsEnabled } from "./billingConfig.js";
import { buildPracticeLeaderboard } from "./practiceLeaderboard.js";
import { requestOriginAllowed } from "./requestOrigin.js";
import {
  createHmacHex,
  hashPassword,
  hashToken,
  newSessionToken,
  parseCookies,
  randomId,
  safeEqualHex,
  verifyPassword,
} from "./security.js";
import { isAiVerificationConfigured, verifyExamRulesWithAi } from "./aiRuleVerifier.js";
import { getGmailApiConfig, sendGmailApiEmail } from "./gmailApi.js";

const app = express();
const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const port = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const authChallengeSecret = process.env.AUTH_CHALLENGE_SECRET || randomBytes(32).toString("hex");
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-helium";
const SUBSCRIPTIONS_ENABLED = isSubscriptionsEnabled();
const allowedFeatureFlags = new Set(["games", "exams", "advancedAnalytics", "customPassages", "cloudSync", "firstWeeklyPromo"]);
const PRIMARY_ADMIN_EMAIL = process.env.PRIMARY_ADMIN_EMAIL?.trim().toLowerCase() || "";
const SECONDARY_ADMIN_EMAIL = process.env.SECONDARY_ADMIN_EMAIL?.trim().toLowerCase() || "";

function resolveTrustProxy(raw) {
  const value = String(raw ?? "").trim().toLowerCase();
  if (value === "0" || value === "false") return false;
  const hops = Number(value);
  if (Number.isInteger(hops) && hops > 0) return hops;
  return 1;
}

const trustProxySetting = resolveTrustProxy(process.env.TRUST_PROXY);
app.disable("x-powered-by");
app.set("trust proxy", trustProxySetting);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://checkout.razorpay.com", "https://accounts.google.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "https://api.razorpay.com", "https://accounts.google.com", "https://oauth2.googleapis.com"],
      frameSrc: ["'self'", "https://api.razorpay.com", "https://checkout.razorpay.com", "https://accounts.google.com"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: isProduction ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
}));

function extractForwardedForIp(headerValue, hops) {
  if (typeof headerValue !== "string" || !headerValue.trim() || !hops) return "";
  const entries = headerValue.split(",").map((entry) => entry.trim()).filter(Boolean);
  if (!entries.length) return "";
  const index = Math.max(0, entries.length - hops);
  const forMatch = /(?:^|;)\s*for\s*=\s*(?:"([^"]+)"|([^;,\s]+))/i.exec(entries[index]);
  let candidate = (forMatch?.[1] || forMatch?.[2] || "").trim();
  if (!candidate) return "";
  if (candidate.startsWith("[")) {
    const bracketEnd = candidate.indexOf("]");
    if (bracketEnd > 1) candidate = candidate.slice(1, bracketEnd);
  } else if (candidate.includes(".") && candidate.includes(":")) {
    candidate = candidate.slice(0, candidate.lastIndexOf(":"));
  }
  return isIP(candidate) ? candidate : "";
}

function rateLimitKeyGenerator(req) {
  const hops = typeof trustProxySetting === "number" ? trustProxySetting : 0;
  const hasXff = Boolean(req.get?.("x-forwarded-for"));
  const ip = (!hasXff && hops > 0 ? extractForwardedForIp(req.get?.("forwarded"), hops) : "")
    || req.ip
    || req.socket?.remoteAddress
    || "unknown";
  return ipKeyGenerator(ip);
}

function createRateLimiter(options) {
  return rateLimit({
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: rateLimitKeyGenerator,
    ...options,
  });
}

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  message: { error: "Too many login attempts. Wait a few minutes and try again." },
});
const authCodeLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  message: { error: "Too many verification code requests. Wait a few minutes and try again." },
});
const authCodeVerifyLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: { error: "Too many verification attempts. Request a new code and try again." },
});
const freePassageLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: { error: "Too many free passage fetches. Try again in a few minutes." },
});
const examRuleCheckLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: { error: "Too many exam rule checks. Wait a few minutes and try again." },
});
const redeemLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  message: { error: "Too many code attempts. Wait a few minutes and try again." },
});
const attemptStartLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  message: { error: "Too many exam attempts were started. Wait before trying again." },
});
const attemptSubmitLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: { error: "Too many exam results were submitted. Wait before trying again." },
});

function nowIso() { return new Date().toISOString(); }
function nowSeconds() { return Math.floor(Date.now() / 1000); }
function indiaCalendarDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
function passageMetrics(content) {
  const normalized = content.normalize("NFC");
  const graphemeCount = Array.from(new Intl.Segmenter("und", { granularity: "grapheme" }).segment(normalized)).length;
  const wordCount = normalized.trim() ? normalized.trim().split(/\s+/u).length : 0;
  return { content: normalized, wordCount, characterCount: Array.from(normalized).length, graphemeCount };
}
function activateDueDailyTests() {
  const now = nowIso();
  db.prepare(`UPDATE daily_tests SET publication_status = 'published', published_at = COALESCE(published_at, ?), updated_at = ?
    WHERE publication_status = 'scheduled' AND publish_at <= ? AND test_date >= ?
      AND (test_type != 'exam' OR EXISTS (
        SELECT 1 FROM exam_rule_profiles rp JOIN exams e ON e.id = rp.exam_id
        JOIN exam_rule_versions rv ON rv.profile_id = rp.id AND rv.version = rp.active_version
        WHERE rp.id = daily_tests.rule_profile_id AND rp.is_active = 1 AND rp.verification_status = 'verified'
          AND e.publication_status = 'published' AND rv.verification_status = 'verified' AND rv.publication_status = 'published'
          AND (rv.effective_at IS NULL OR rv.effective_at <= ?) AND (rv.expires_at IS NULL OR rv.expires_at > ?)
      ))`).run(now, now, now, indiaCalendarDate(), now, now);
}
function cleanText(value, max = 500) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function validEmail(value) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254; }
function error(res, status, message) { return res.status(status).json({ error: message }); }
function safeSlug(value) { const slug = cleanText(value, 90).toLowerCase(); return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : ""; }
const examPassageCategories = ["SSC & Central", "High Courts", "Railways & State", "Police & Defense", "Teaching & Boards"];
const examPassageDifficulties = ["Moderate", "Exam Standard", "Hard"];
function legacyPassageDifficulty(value) { return value === "Moderate" ? "intermediate" : value === "Hard" ? "expert" : "advanced"; }
function publicPracticePassageQuery() {
  return `SELECT p.id, p.title, p.content, p.language, p.exam_difficulty AS difficulty,
      COALESCE((SELECT pc.name FROM passage_category_assignments pca JOIN passage_categories pc ON pc.id = pca.category_id WHERE pca.passage_id = p.id ORDER BY pc.name LIMIT 1), 'Other Categories') AS examCategory,
      p.word_count AS wordCount,
      COALESCE((SELECT ps.source_label FROM passage_sources ps WHERE ps.passage_id = p.id ORDER BY ps.created_at DESC LIMIT 1), p.source_type) AS source,
      p.source_url AS sourceUrl
    FROM passages p WHERE p.publication_status = 'published' AND p.review_status = 'approved'`;
}
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID?.trim() || "";

db.exec(`
  CREATE TABLE IF NOT EXISTS exam_rule_overrides (
    preset_id TEXT PRIMARY KEY,
    exam_name TEXT NOT NULL,
    conducting_body TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT 'english',
    target_speed_wpm REAL NOT NULL,
    hindi_target_wpm REAL,
    duration_minutes REAL NOT NULL,
    target_keystrokes INTEGER,
    min_accuracy_percent REAL,
    backspace_policy TEXT NOT NULL DEFAULT 'Allowed',
    word_highlight_allowed INTEGER NOT NULL DEFAULT 0,
    error_rule_label TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    verification_status TEXT NOT NULL DEFAULT 'under-verification',
    ai_verdict TEXT,
    ai_confidence INTEGER,
    ai_summary TEXT,
    ai_checked_at TEXT,
    updated_by TEXT,
    updated_at TEXT NOT NULL
  );
`);

function mapExamRuleOverride(row) {
  return {
    presetId: row.preset_id,
    examName: row.exam_name,
    conductingBody: row.conducting_body,
    category: row.category,
    state: row.state,
    language: row.language,
    targetSpeedWpm: Number(row.target_speed_wpm),
    hindiTargetWpm: row.hindi_target_wpm === null ? null : Number(row.hindi_target_wpm),
    durationMinutes: Number(row.duration_minutes),
    targetKeystrokes: row.target_keystrokes === null ? null : Number(row.target_keystrokes),
    minAccuracyPercent: row.min_accuracy_percent === null ? null : Number(row.min_accuracy_percent),
    backspacePolicy: row.backspace_policy,
    wordHighlightAllowed: Boolean(row.word_highlight_allowed),
    errorRuleLabel: row.error_rule_label,
    sourceUrl: row.source_url,
    notes: row.notes,
    verificationStatus: row.verification_status,
    aiVerdict: row.ai_verdict || null,
    aiConfidence: row.ai_confidence === null ? null : Number(row.ai_confidence),
    aiSummary: row.ai_summary || null,
    aiCheckedAt: row.ai_checked_at || null,
    updatedAt: row.updated_at,
  };
}
let dailyPracticePassagePromise = null;
let dailyPracticePassageAttemptDate = "";

function latestDailyPracticePassage() {
  const row = db.prepare("SELECT passage_date, title, language, category, word_count, content, created_at FROM daily_practice_passages ORDER BY passage_date DESC LIMIT 1").get();
  return row ? { id: row.passage_date, title: row.title, language: row.language, category: row.category, wordCount: row.word_count, content: row.content, createdAt: row.created_at } : null;
}

async function refreshDailyPracticePassage() {
  const passageDate = indiaCalendarDate();
  const existing = db.prepare("SELECT passage_date, title, language, category, word_count, content, created_at FROM daily_practice_passages WHERE passage_date = ?").get(passageDate);
  if (existing) return { id: existing.passage_date, title: existing.title, language: existing.language, category: existing.category, wordCount: existing.word_count, content: existing.content, createdAt: existing.created_at };
  if (dailyPracticePassageAttemptDate === passageDate) return latestDailyPracticePassage();
  dailyPracticePassageAttemptDate = passageDate;

  try {
    const fetched = await fetchWikipediaPassage({ language: "english", examCategory: "SSC & Central" });
    const createdAt = nowIso();
    const title = `Daily practice passage · ${passageDate}`;
    db.prepare(`INSERT OR IGNORE INTO daily_practice_passages (passage_date, title, language, category, word_count, content, created_at)
      VALUES (?, ?, 'english', 'Daily update', ?, ?, ?)`)
      .run(passageDate, title, fetched.wordCount, fetched.content, createdAt);
    return latestDailyPracticePassage();
  } catch {
    return latestDailyPracticePassage();
  }
}

async function getDailyPracticePassage() {
  if (!dailyPracticePassagePromise) {
    dailyPracticePassagePromise = refreshDailyPracticePassage();
  }
  try {
    return await dailyPracticePassagePromise;
  } finally {
    dailyPracticePassagePromise = null;
  }
}

function emailCodeHash(email, purpose, code) {
  return createHmac("sha256", authChallengeSecret).update(`${purpose}:${email.toLowerCase()}:${code}`).digest("hex");
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER?.trim();
  let pass = process.env.SMTP_PASS?.trim();
  if (pass && host && host.toLowerCase().includes("gmail.com")) {
    const compact = pass.replace(/\s+/g, "");
    if (compact.length === 16) pass = compact;
  }
  const from = process.env.SMTP_FROM?.trim() || user;
  const ready = Boolean(host && port === 465 && user && pass && from);
  return { host, port, user, pass, from, ready };
}

function smtpResponseReader(socket) {
  let buffer = "";
  let pending = null;
  let queued = [];
  let failure = null;

  function extractResponse() {
    const firstEnd = buffer.indexOf("\r\n");
    if (firstEnd < 0) return null;
    const firstLine = buffer.slice(0, firstEnd);
    const firstMatch = /^(\d{3})([ -])/.exec(firstLine);
    if (!firstMatch) throw new Error("SMTP server returned an invalid response.");
    const [, code, separator] = firstMatch;
    let lineStart = firstEnd + 2;
    if (separator === " ") {
      const response = buffer.slice(0, lineStart);
      buffer = buffer.slice(lineStart);
      return { code: Number(code), text: response.trim() };
    }
    while (true) {
      const lineEnd = buffer.indexOf("\r\n", lineStart);
      if (lineEnd < 0) return null;
      const line = buffer.slice(lineStart, lineEnd);
      lineStart = lineEnd + 2;
      if (line.startsWith(`${code} `)) {
        const response = buffer.slice(0, lineStart);
        buffer = buffer.slice(lineStart);
        return { code: Number(code), text: response.trim() };
      }
    }
  }

  function flush() {
    try {
      while (true) {
        const response = extractResponse();
        if (!response) return;
        if (pending) {
          const current = pending;
          pending = null;
          clearTimeout(current.timer);
          current.resolve(response);
        } else queued.push(response);
      }
    } catch (cause) {
      failure = cause;
      if (pending) {
        const current = pending;
        pending = null;
        clearTimeout(current.timer);
        current.reject(cause);
      }
    }
  }

  function fail(cause) {
    failure = cause instanceof Error ? cause : new Error("SMTP connection closed.");
    if (pending) {
      const current = pending;
      pending = null;
      clearTimeout(current.timer);
      current.reject(failure);
    }
  }

  socket.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    flush();
  });
  socket.on("error", fail);
  socket.on("close", () => fail(new Error("SMTP connection closed.")));

  return function readResponse() {
    if (queued.length) return Promise.resolve(queued.shift());
    if (failure) return Promise.reject(failure);
    return new Promise((resolveResponse, rejectResponse) => {
      const timer = setTimeout(() => {
        pending = null;
        rejectResponse(new Error("SMTP server response timed out."));
      }, 12000);
      pending = { resolve: resolveResponse, reject: rejectResponse, timer };
      flush();
    });
  };
}

function expectSmtpCode(response, expected) {
  if (response.code !== expected) throw new Error(`SMTP server returned ${response.code}.`);
  return response;
}

function classifySmtpError(cause) {
  const code = String(cause?.code || "").toUpperCase();
  const msg = String(cause?.message || "");
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return "SMTP host could not be resolved (DNS error). Check SMTP_HOST (for Gmail use smtp.gmail.com).";
  }
  if (code === "ECONNREFUSED" || code === "ETIMEDOUT" || /timed out/i.test(msg)) {
    return "Could not connect to the SMTP server on port 465. Check SMTP_HOST and SMTP_PORT=465.";
  }
  if (/\b(534|535)\b/.test(msg)) {
    return "SMTP login was rejected. For Gmail, enable 2-Step Verification and use a 16-character App Password in SMTP_PASS.";
  }
  if (/\b(550|551|552|553|554)\b/.test(msg)) {
    return "SMTP rejected the sender or recipient address. Check SMTP_FROM and make sure the email address is valid.";
  }
  return "SMTP could not send the code. Check SMTP_HOST, SMTP_PORT=465, SMTP_USER, and SMTP_PASS (Gmail App Password), then try again.";
}

async function sendSmtpEmail({ host, port, user, pass, from }, email, heading, body) {
  const socket = connectTls({ host, port, servername: host });
  const readResponse = smtpResponseReader(socket);
  try {
    await new Promise((resolveConnection, rejectConnection) => {
      socket.once("secureConnect", resolveConnection);
      socket.once("error", rejectConnection);
    });
    const senderAddress = /<([^<>]+)>/.exec(from)?.[1] || from;
    if (/[\r\n]/.test(from) || !/^\S+@\S+\.\S+$/.test(senderAddress)) throw new Error("SMTP sender address is invalid.");
    const senderDomain = senderAddress.split("@")[1]?.replace(/[^a-zA-Z0-9.-]/g, "") || "localhost";
    const messageId = `<${randomBytes(12).toString("hex")}@${senderDomain}>`;

    expectSmtpCode(await readResponse(), 220);
    socket.write(`EHLO ${senderDomain}\r\n`);
    expectSmtpCode(await readResponse(), 250);
    const authPayload = Buffer.from(`\0${user}\0${pass}`).toString("base64");
    socket.write(`AUTH PLAIN ${authPayload}\r\n`);
    let authResponse = await readResponse();
    if (authResponse.code === 334) {
      socket.write(`${authPayload}\r\n`);
      authResponse = await readResponse();
    }
    expectSmtpCode(authResponse, 235);

    socket.write(`MAIL FROM:<${senderAddress}>\r\n`);
    expectSmtpCode(await readResponse(), 250);
    socket.write(`RCPT TO:<${email}>\r\n`);
    const recipientResponse = await readResponse();
    if (recipientResponse.code !== 250 && recipientResponse.code !== 251) throw new Error(`SMTP server returned ${recipientResponse.code}.`);
    socket.write("DATA\r\n");
    expectSmtpCode(await readResponse(), 354);

    const safeFrom = from.replace(/[\r\n]+/g, " ");
    const safeSubject = heading.replace(/[\r\n]+/g, " ");
    const encodedBody = body.replace(/\r\n|\n|\r/g, "\r\n").replace(/(^|\r\n)\./g, "$1..");
    socket.write([
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: ${messageId}`,
      `From: ${safeFrom}`,
      `To: ${email}`,
      `Reply-To: ${senderAddress}`,
      `Subject: ${safeSubject}`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      encodedBody,
      ".",
      "",
    ].join("\r\n"));
    expectSmtpCode(await readResponse(), 250);
    try {
      socket.write("QUIT\r\n");
      await readResponse();
    } catch {
      // Message was already accepted with 250 OK.
    }
    return true;
  } finally {
    socket.destroy();
  }
}

async function deliverEmailCode(email, code, heading, subtitle) {
  const gmailApi = getGmailApiConfig();
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const resendFrom = process.env.EMAIL_FROM?.trim();
  const smtp = getSmtpConfig();
  const text = `${subtitle}\n\nYour 6-digit code is ${code}. It expires in 10 minutes. If you did not request this code, you can ignore this email.`;

  if (gmailApi.ready) {
    try {
      await sendGmailApiEmail(gmailApi, email, heading, text);
      return { ok: true, message: `A verification code was sent to ${email}. Check Inbox and Spam folders.` };
    } catch (cause) {
      return {
        ok: false,
        status: 502,
        message: cause instanceof Error ? cause.message : "Gmail API could not send the verification code right now.",
      };
    }
  }
  if (apiKey && resendFrom) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: resendFrom, to: [email], subject: heading, text }),
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        return { ok: false, status: 502, message: "The email provider rejected this message. Check that EMAIL_FROM is verified in Resend and that the API key is valid." };
      }
      return { ok: true, message: `A verification code was sent to ${email}.` };
    } catch {
      return { ok: false, status: 502, message: "The email provider could not be reached. Try again in a moment." };
    }
  }
  if (smtp.ready) {
    try {
      await sendSmtpEmail(smtp, email, heading, text);
      return { ok: true, message: `A verification code was sent to ${email}. Check Inbox and Spam folders.` };
    } catch (cause) {
      return { ok: false, status: 502, message: classifySmtpError(cause) };
    }
  }
  return {
    ok: false,
    status: 503,
    message: "Email delivery is not configured. Configure Gmail API (GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN), Resend (RESEND_API_KEY and EMAIL_FROM), or SMTP settings on the server, then restart.",
  };
}

async function createEmailCode(email, purpose, payload, heading, subtitle) {
  const now = nowSeconds();
  const previous = db.prepare("SELECT resend_after FROM auth_email_codes WHERE email = ? AND purpose = ?").get(email, purpose);
  if (previous && previous.resend_after > now) {
    const retryAfterSeconds = Math.max(1, previous.resend_after - now);
    return {
      ok: false,
      status: 429,
      retryAfterSeconds,
      message: `Please wait ${retryAfterSeconds}s before requesting another code.`,
    };
  }

  const code = String(randomInt(100000, 1000000));
  db.prepare(`INSERT INTO auth_email_codes (email, purpose, code_hash, attempts, expires_at, resend_after, payload_json, created_at)
    VALUES (?, ?, ?, 0, ?, ?, ?, ?)
    ON CONFLICT(email, purpose) DO UPDATE SET code_hash = excluded.code_hash, attempts = 0,
      expires_at = excluded.expires_at, resend_after = excluded.resend_after,
      payload_json = excluded.payload_json, created_at = excluded.created_at`)
    .run(email, purpose, emailCodeHash(email, purpose, code), now + 600, now + 60, JSON.stringify(payload ?? {}), nowIso());

  const delivery = await deliverEmailCode(email, code, heading, subtitle);
  if (!delivery.ok) {
    db.prepare("DELETE FROM auth_email_codes WHERE email = ? AND purpose = ?").run(email, purpose);
    return delivery;
  }
  return { ...delivery, resendAfterSeconds: 60 };
}

function consumeEmailCode(email, purpose, code) {
  const row = db.prepare("SELECT * FROM auth_email_codes WHERE email = ? AND purpose = ?").get(email, purpose);
  if (!row || row.expires_at <= nowSeconds()) {
    if (row) db.prepare("DELETE FROM auth_email_codes WHERE email = ? AND purpose = ?").run(email, purpose);
    return { ok: false, status: 410, message: "That code has expired. Request a new one." };
  }
  if (row.attempts >= 5) {
    db.prepare("DELETE FROM auth_email_codes WHERE email = ? AND purpose = ?").run(email, purpose);
    return { ok: false, status: 429, message: "Too many incorrect codes. Request a new one." };
  }
  const expected = emailCodeHash(email, purpose, code);
  if (!safeEqualHex(expected, row.code_hash)) {
    db.prepare("UPDATE auth_email_codes SET attempts = attempts + 1 WHERE email = ? AND purpose = ?").run(email, purpose);
    return { ok: false, status: 401, message: "That verification code is incorrect." };
  }
  db.prepare("DELETE FROM auth_email_codes WHERE email = ? AND purpose = ?").run(email, purpose);
  let payload = {};
  try { payload = JSON.parse(row.payload_json) || {}; } catch { payload = {}; }
  return { ok: true, payload };
}

function createRegistrationToken(email, payload) {
  const token = newSessionToken();
  db.prepare("INSERT INTO auth_action_tokens (token_hash, email, purpose, payload_json, expires_at, created_at) VALUES (?, ?, 'register', ?, ?, ?)")
    .run(hashToken(token), email, JSON.stringify(payload), nowSeconds() + 900, nowIso());
  return token;
}

function createAdminChallengeToken(email, method) {
  db.prepare("DELETE FROM auth_action_tokens WHERE email = ? AND purpose = 'admin-2fa'").run(email);
  const token = newSessionToken();
  db.prepare("INSERT INTO auth_action_tokens (token_hash, email, purpose, payload_json, expires_at, created_at) VALUES (?, ?, 'admin-2fa', ?, ?, ?)")
    .run(hashToken(token), email, JSON.stringify({ method }), nowSeconds() + 600, nowIso());
  return token;
}

function clearAdminChallengeTokens(email) {
  db.prepare("DELETE FROM auth_action_tokens WHERE email = ? AND purpose = 'admin-2fa'").run(email);
}

function safeHttpUrl(value) {
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.toString() : ""; } catch { return ""; }
}
function parseRuleConfiguration(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  let serialized;
  try { serialized = JSON.stringify(value); } catch { return null; }
  if (!serialized || serialized.length > 16000) return null;
  const parsed = JSON.parse(serialized);
  if (!Object.keys(parsed).length) return null;
  const numericKeys = ["targetSpeed", "requiredSpeed", "minimumSpeed", "durationSeconds", "testDurationSeconds", "passageLength", "maximumErrorPercentage", "accuracyRequirement", "qualificationThreshold"];
  if (numericKeys.some((key) => parsed[key] !== undefined && (!Number.isFinite(Number(parsed[key])) || Number(parsed[key]) < 0))) return null;
  const booleanKeys = ["backspaceAllowed", "deleteAllowed", "arrowKeysAllowed", "homeEndAllowed", "selectionAllowed", "copyAllowed", "pasteAllowed", "cutAllowed", "contextMenuAllowed", "enterAllowed", "tabAllowed", "imeAllowed"];
  if (booleanKeys.some((key) => parsed[key] !== undefined && typeof parsed[key] !== "boolean")) return null;
  return serialized;
}
function gatewayReady() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_WEBHOOK_SECRET);
}

function isSecureRequest(req) {
  if (!req) return isProduction;
  const proto = String(req.get?.("x-forwarded-proto") || req.protocol || "").split(",")[0].trim().toLowerCase();
  return proto === "https" || Boolean(req.secure) || isProduction;
}

function cookieOptions(maxAgeSeconds = SESSION_SECONDS, req = undefined) {
  const secure = isSecureRequest(req);
  if (secure) {
    return `Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=${maxAgeSeconds}`;
  }
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function setSessionCookie(res, token, req = undefined) {
  res.setHeader("Set-Cookie", `typeforge_session=${encodeURIComponent(token)}; ${cookieOptions(SESSION_SECONDS, req)}`);
}

function clearSessionCookie(res, req = undefined) {
  res.setHeader("Set-Cookie", `typeforge_session=; ${cookieOptions(0, req)}`);
}

app.use((req, res, next) => {
  if (req.path.startsWith("/api/") && ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && req.path !== "/api/webhooks/razorpay") {
    if (!requestOriginAllowed(req)) return error(res, 403, "Request origin is not allowed.");
    if (!req.is("application/json")) return error(res, 415, "Send this request as JSON.");
  }
  next();
});

// Razorpay signatures are calculated over the original body bytes, so this route
// must be registered before the JSON body parser below.
app.post("/api/webhooks/razorpay", express.raw({ type: "application/json", limit: "1mb" }), handleRazorpayWebhook);
app.use(express.json({ limit: "350kb", strict: true }));

function createUserSession(userId, res, req = undefined) {
  const token = newSessionToken();
  const expiresAt = nowSeconds() + SESSION_SECONDS;
  db.prepare("INSERT INTO auth_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .run(hashToken(token), userId, expiresAt, nowIso());
  db.prepare("DELETE FROM auth_sessions WHERE expires_at <= ?").run(nowSeconds());
  setSessionCookie(res, token, req);
}

function loadUser(req, res, next) {
  const token = parseCookies(req.get("cookie")).get("typeforge_session");
  if (!token || token.length > 128) return error(res, 401, "Sign in to continue.");
  const session = db.prepare(`
    SELECT u.id, u.email, u.display_name, u.role, u.status, u.leaderboard_public
    FROM auth_sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `).get(hashToken(token), nowSeconds());
  if (!session || session.status !== "active") return error(res, 401, "Your session has expired. Sign in again.");
  req.user = session;
  db.prepare("UPDATE users SET last_active_at = ? WHERE id = ?").run(nowIso(), session.id);
  next();
}

function loadOptionalUser(req, _res, next) {
  const token = parseCookies(req.get("cookie")).get("typeforge_session");
  if (token && token.length <= 128) {
    const session = db.prepare(`
      SELECT u.id, u.email, u.display_name, u.role, u.status, u.leaderboard_public
      FROM auth_sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?
    `).get(hashToken(token), nowSeconds());
    if (session?.status === "active") req.user = session;
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || !["admin", "super_admin"].includes(req.user.role)) return error(res, 403, "Administrator access is required.");
  next();
}

function requireSuperAdmin(req, res, next) {
  if (req.user?.role !== "super_admin") return error(res, 403, "Super administrator access is required.");
  next();
}

function entitlementFor(userId) {
  if (!SUBSCRIPTIONS_ENABLED) {
    return {
      planId: "beta-full",
      planName: "Beta full access",
      isPremium: true,
      features: ["games", "exams", "advancedAnalytics", "customPassages", "cloudSync"],
    };
  }
  const row = db.prepare(`
    SELECT e.plan_id, p.name AS plan_name, p.feature_flags, e.expires_at, e.source
    FROM entitlements e JOIN plans p ON p.id = e.plan_id
    WHERE e.user_id = ? AND e.starts_at <= ? AND e.expires_at > ?
    UNION ALL
    SELECT o.plan_id, p.name AS plan_name, p.feature_flags, o.expires_at, 'payment' AS source
    FROM first_week_promo_orders o JOIN plans p ON p.id = o.plan_id
    WHERE o.user_id = ? AND o.status = 'paid' AND o.starts_at <= ? AND o.expires_at > ?
    ORDER BY expires_at DESC
    LIMIT 1
  `).get(userId, nowSeconds(), nowSeconds(), userId, nowSeconds(), nowSeconds());
  if (!row) return { planId: "free", planName: "Free", isPremium: false, features: [] };
  let features = [];
  try { features = JSON.parse(row.feature_flags); } catch { features = []; }
  features = features.filter((feature) => feature !== "firstWeeklyPromo");
  return {
    planId: row.plan_id,
    planName: row.plan_name,
    expiresAt: new Date(row.expires_at * 1000).toISOString(),
    source: row.source,
    isPremium: row.plan_id !== "free",
    features,
  };
}

function parsePreferredLanguages(raw) {
  try {
    const parsed = JSON.parse(raw || '["english"]');
    if (!Array.isArray(parsed)) return ["english"];
    const valid = [...new Set(parsed.filter((item) => item === "english" || item === "hindi"))];
    return valid.length ? valid : ["english"];
  } catch {
    return ["english"];
  }
}

function isValidAvatarValue(value) {
  if (value === null || value === "") return true;
  if (typeof value !== "string") return false;
  if (/^preset:[a-z0-9-]{2,32}$/.test(value)) return true;
  if (value.length <= 240000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return true;
  return false;
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    role: user.role,
    leaderboardPublic: Boolean(user.leaderboard_public),
    avatarUrl: user.avatar_url || null,
    phone: user.phone || "",
    onboardingCompleted: Boolean(user.onboarding_completed),
    preferredLanguages: parsePreferredLanguages(user.preferred_languages_json),
    englishLevel: user.english_level || null,
    hindiLevel: user.hindi_level || null,
    englishBaselineWpm: typeof user.english_baseline_wpm === "number" ? user.english_baseline_wpm : null,
    hindiBaselineWpm: typeof user.hindi_baseline_wpm === "number" ? user.hindi_baseline_wpm : null,
    reminderEnabled: Boolean(user.reminder_enabled),
    reminderTime: typeof user.reminder_time === "string" && /^\d{2}:\d{2}$/.test(user.reminder_time) ? user.reminder_time : "20:00",
    entitlement: entitlementFor(user.id),
  };
}

function audit(actorId, action, entityType, entityId, details = {}) {
  db.prepare(`INSERT INTO audit_log (id, actor_id, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(randomId(), actorId, action, entityType, entityId, JSON.stringify(details), nowIso());
}

function configuredAdminRole(email) {
  if (PRIMARY_ADMIN_EMAIL && email === PRIMARY_ADMIN_EMAIL) return "super_admin";
  if (SECONDARY_ADMIN_EMAIL && email === SECONDARY_ADMIN_EMAIL) return "admin";
  return "user";
}

function transferPrimaryAdminTo(userId) {
  const previousOwners = db.prepare("SELECT id FROM users WHERE role = 'super_admin' AND id <> ?").all(userId);
  if (!previousOwners.length) return;
  db.prepare("UPDATE users SET role = 'user' WHERE role = 'super_admin' AND id <> ?").run(userId);
  const removeSessions = db.prepare("DELETE FROM auth_sessions WHERE user_id = ?");
  for (const owner of previousOwners) {
    removeSessions.run(owner.id);
    audit(userId, "admin.primary_owner_transferred", "user", owner.id, {});
  }
}

function toPlan(row) {
  if (!row) return null;
  let features = [];
  try { features = JSON.parse(row.feature_flags); } catch { features = []; }
  const isFirstWeekPromo = features.includes("firstWeeklyPromo");
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    amountPaise: row.amount_paise,
    currency: row.currency,
    period: row.billing_period || row.period,
    intervalCount: row.interval_count,
    totalCycles: row.total_cycles,
    features: features.filter((feature) => feature !== "firstWeeklyPromo"),
    isFirstWeekPromo,
    isActive: Boolean(row.is_active),
    gatewayReady: Boolean(row.gateway_plan_id),
  };
}

function hasUsedFirstWeekOffer(userId) {
  if (db.prepare("SELECT 1 FROM first_week_promo_orders WHERE user_id = ? AND status = 'paid' LIMIT 1").get(userId)) return true;
  return db.prepare(`SELECT p.feature_flags FROM entitlements e JOIN plans p ON p.id = e.plan_id
    WHERE e.user_id = ? AND e.expires_at > e.starts_at`).all(userId).some((row) => {
    try { return JSON.parse(row.feature_flags).includes("firstWeeklyPromo"); } catch { return false; }
  });
}

async function gatewayRequest(path, method = "GET", body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const credentials = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
    const response = await fetch(`https://api.razorpay.com/v1${path}`, {
      method,
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = cleanText(payload?.error?.description || payload?.error?.reason, 240);
      throw new Error(detail || `Payment provider returned ${response.status}.`);
    }
    return payload;
  } finally {
    clearTimeout(timer);
  }
}

async function ensureGatewayPlan(plan) {
  if (plan.gateway_plan_id) return plan.gateway_plan_id;
  const period = plan.billing_period || plan.period;
  const gatewayPlan = await gatewayRequest("/plans", "POST", {
    period,
    interval: plan.interval_count,
    item: {
      name: plan.name,
      amount: plan.amount_paise,
      currency: plan.currency,
      description: plan.description || plan.name,
    },
    notes: { typeforge_plan_id: plan.id },
  });
  db.prepare("UPDATE plans SET gateway_plan_id = ?, updated_at = ? WHERE id = ?")
    .run(gatewayPlan.id, nowIso(), plan.id);
  return gatewayPlan.id;
}

function calculatePlanExpiry(planId, startSeconds) {
  const plan = db.prepare("SELECT period, billing_period, interval_count FROM plans WHERE id = ?").get(planId);
  const date = new Date(startSeconds * 1000);
  if (!plan) return startSeconds + 30 * 86400;
  const period = plan.billing_period || plan.period;
  if (period === "weekly") date.setUTCDate(date.getUTCDate() + 7 * plan.interval_count);
  else if (period === "yearly") date.setUTCFullYear(date.getUTCFullYear() + plan.interval_count);
  else date.setUTCMonth(date.getUTCMonth() + plan.interval_count);
  return Math.floor(date.getTime() / 1000);
}

function applySubscriptionEntitlement(subscription, gatewayEntity) {
  const start = Number(gatewayEntity.current_start) || nowSeconds();
  const end = Number(gatewayEntity.current_end) || calculatePlanExpiry(subscription.plan_id, start);
  const state = gatewayEntity.status;
  const shouldGrant = state === "active";
  const entitlementId = randomId();
  db.prepare(`
    INSERT INTO entitlements (id, user_id, plan_id, source, source_id, starts_at, expires_at, created_at)
    VALUES (?, ?, ?, 'subscription', ?, ?, ?, ?)
    ON CONFLICT(source, source_id) DO UPDATE SET
      plan_id = excluded.plan_id,
      starts_at = excluded.starts_at,
      expires_at = excluded.expires_at
  `).run(entitlementId, subscription.user_id, subscription.plan_id, subscription.gateway_subscription_id, start, shouldGrant ? end : start, nowIso());
}

function applyFirstWeekPromoPayment(order, payment) {
  if (payment.order_id !== order.gateway_order_id || Number(payment.amount) !== order.amount_paise || payment.currency !== order.currency || payment.status !== "captured") {
    throw new Error("First-week payment details did not match the saved checkout order.");
  }
  if (order.status === "paid") return order.payment_id === payment.id;
  const alreadyUsed = db.prepare("SELECT 1 FROM first_week_promo_orders WHERE user_id = ? AND status = 'paid' AND id != ? LIMIT 1")
    .get(order.user_id, order.id);
  if (alreadyUsed) throw new Error("This account has already received the first-week offer.");
  const startsAt = nowSeconds();
  const expiresAt = startsAt + 7 * 86400;
  const update = db.prepare(`UPDATE first_week_promo_orders SET status = 'paid', payment_id = ?, starts_at = ?, expires_at = ?, updated_at = ?
    WHERE id = ? AND status IN ('created', 'failed')`).run(payment.id, startsAt, expiresAt, nowIso(), order.id);
  return update.changes === 1;
}

async function handleRazorpayWebhook(req, res) {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) return res.status(503).json({ error: "Payment webhook is not configured." });
  if (!Buffer.isBuffer(req.body)) return res.status(415).json({ error: "Expected a raw JSON webhook body." });
  const signature = req.get("x-razorpay-signature") || "";
  const expected = createHmacHex(process.env.RAZORPAY_WEBHOOK_SECRET, req.body);
  if (!safeEqualHex(signature, expected)) return res.status(400).json({ error: "Invalid payment webhook signature." });

  let event;
  try { event = JSON.parse(req.body.toString("utf8")); } catch { return res.status(400).json({ error: "Malformed webhook payload." }); }
  const eventType = cleanText(event?.event, 100);
  const eventId = cleanText(req.get("x-razorpay-event-id"), 180) || createHash("sha256").update(req.body).digest("hex");
  if (eventType === "payment.captured") {
    const payment = event?.payload?.payment?.entity;
    if (!payment?.id) return res.status(400).json({ error: "Captured payment details are missing." });
    const transaction = db.transaction(() => {
      const inserted = db.prepare("INSERT OR IGNORE INTO webhook_events (event_id, event_type, received_at) VALUES (?, ?, ?)")
        .run(eventId, eventType, nowIso());
      if (!inserted.changes) return { duplicate: true };
      if (!payment.order_id) return { unrelated: true };
      const order = db.prepare("SELECT * FROM first_week_promo_orders WHERE gateway_order_id = ?").get(payment.order_id);
      if (!order) {
        if (payment.notes?.typeforge_order_kind === "first_week_offer") throw new Error("First-week checkout has not been recorded yet.");
        return { unrelated: true };
      }
      return { applied: applyFirstWeekPromoPayment(order, payment) };
    });
    try {
      transaction();
      return res.status(200).json({ received: true });
    } catch (cause) {
      console.error("Razorpay first-week payment webhook processing failed:", cause);
      return res.status(500).json({ error: "Captured payment could not be applied." });
    }
  }
  const entity = event?.payload?.subscription?.entity;
  const statusByEvent = {
    "subscription.authenticated": "authenticated",
    "subscription.activated": "active",
    "subscription.charged": "active",
    "subscription.resumed": "active",
    "subscription.pending": "pending",
    "subscription.halted": "halted",
    "subscription.paused": "paused",
    "subscription.cancelled": "cancelled",
    "subscription.completed": "completed",
  };
  if (!statusByEvent[eventType]) return res.status(200).json({ received: true, ignored: true });
  if (!entity?.id) return res.status(400).json({ error: "Subscription details are missing." });

  const transaction = db.transaction(() => {
    const inserted = db.prepare("INSERT OR IGNORE INTO webhook_events (event_id, event_type, received_at) VALUES (?, ?, ?)")
      .run(eventId, eventType, nowIso());
    if (!inserted.changes) return { duplicate: true };
    const subscription = db.prepare("SELECT * FROM subscriptions WHERE gateway_subscription_id = ?").get(entity.id);
    if (!subscription) {
      if (entity?.notes?.typeforge_user_id) throw new Error("Typkira subscription has not been recorded yet.");
      return { unrelated: true };
    }
    const currentStart = Number(entity.current_start) || subscription.current_start;
    const currentEnd = Number(entity.current_end) || subscription.current_end;
    const status = statusByEvent[eventType];
    db.prepare(`UPDATE subscriptions SET status = ?, current_start = ?, current_end = ?, updated_at = ? WHERE id = ?`)
      .run(status, currentStart || null, currentEnd || null, nowIso(), subscription.id);
    const updated = { ...subscription, status, current_start: currentStart, current_end: currentEnd };
    if (["active", "authenticated"].includes(status)) {
      applySubscriptionEntitlement(updated, { ...entity, status });
    } else if (["halted", "cancelled", "completed"].includes(status)) {
      const end = Number(entity.current_end) || subscription.current_end || nowSeconds();
      db.prepare(`UPDATE entitlements SET expires_at = ? WHERE source = 'subscription' AND source_id = ?`)
        .run(end, subscription.gateway_subscription_id);
    } else if (status === "paused") {
      db.prepare(`UPDATE entitlements SET expires_at = ? WHERE source = 'subscription' AND source_id = ?`)
        .run(nowSeconds(), subscription.gateway_subscription_id);
    }
    return { processed: true };
  });
  try {
    transaction();
    return res.status(200).json({ received: true });
  } catch (cause) {
    console.error("Razorpay webhook processing failed:", cause);
    return res.status(500).json({ error: "Webhook could not be stored." });
  }
}

app.get("/api/health", (_req, res) => res.json({ ok: true, subscriptionsEnabled: SUBSCRIPTIONS_ENABLED, paymentsConfigured: SUBSCRIPTIONS_ENABLED && gatewayReady() }));

app.get("/api/public/config", (_req, res) => {
  const announcements = db.prepare("SELECT id, title, message, level, active, created_at AS createdAt FROM site_announcements WHERE active = 1 ORDER BY created_at DESC LIMIT 5").all();
  res.json({ settings: { maintenanceMode: false, maintenanceMessage: "" }, announcements: announcements.map((item) => ({ ...item, active: Boolean(item.active) })) });
});

app.get("/api/admin/announcements", loadUser, requireSuperAdmin, (_req, res) => {
  const announcements = db.prepare("SELECT id, title, message, level, active, created_at FROM site_announcements ORDER BY created_at DESC LIMIT 100").all();
  res.json({ announcements: announcements.map((item) => ({ ...item, active: Boolean(item.active) })) });
});

app.post("/api/admin/announcements", loadUser, requireSuperAdmin, (req, res) => {
  const title = cleanText(req.body?.title, 120);
  const message = cleanText(req.body?.message, 2000);
  const level = req.body?.level;
  if (title.length < 3 || message.length < 4 || !["info", "warning", "success"].includes(level)) return error(res, 400, "Enter a title, message, and announcement type.");
  const id = randomId();
  const createdAt = nowIso();
  db.prepare("INSERT INTO site_announcements (id, title, message, level, active, created_at) VALUES (?, ?, ?, ?, 1, ?)").run(id, title, message, level, createdAt);
  audit(req.user.id, "announcement.created", "announcement", id, { level });
  res.status(201).json({ announcement: { id, title, message, level, active: true, created_at: createdAt } });
});

app.patch("/api/admin/announcements/:id", loadUser, requireSuperAdmin, (req, res) => {
  const id = cleanText(req.params.id, 80);
  const existing = db.prepare("SELECT * FROM site_announcements WHERE id = ?").get(id);
  if (!existing) return error(res, 404, "Announcement was not found.");
  const title = req.body?.title !== undefined ? cleanText(req.body.title, 120) : existing.title;
  const message = req.body?.message !== undefined ? cleanText(req.body.message, 2000) : existing.message;
  const level = req.body?.level !== undefined ? req.body.level : existing.level;
  const active = req.body?.active !== undefined ? (req.body.active === true ? 1 : 0) : existing.active;
  if (title.length < 3 || message.length < 4 || !["info", "warning", "success"].includes(level)) {
    return error(res, 400, "Enter a valid title, message, and notification level.");
  }
  db.prepare("UPDATE site_announcements SET title = ?, message = ?, level = ?, active = ? WHERE id = ?")
    .run(title, message, level, active, id);
  audit(req.user.id, "announcement.updated", "announcement", id, { level, active: Boolean(active) });
  res.json({ ok: true, announcement: { id, title, message, level, active: Boolean(active), created_at: existing.created_at } });
});

app.delete("/api/admin/announcements/:id", loadUser, requireSuperAdmin, (req, res) => {
  const result = db.prepare("DELETE FROM site_announcements WHERE id = ?").run(cleanText(req.params.id, 80));
  if (!result.changes) return error(res, 404, "Announcement was not found.");
  audit(req.user.id, "announcement.deleted", "announcement", req.params.id);
  res.json({ ok: true });
});

app.get("/api/bookmarks", loadUser, (req, res) => {
  const rows = db.prepare("SELECT preset_id FROM exam_preset_bookmarks WHERE user_id = ? ORDER BY created_at DESC").all(req.user.id);
  res.json({ presetIds: rows.map((row) => row.preset_id) });
});

app.post("/api/bookmarks/toggle", loadUser, (req, res) => {
  const presetId = cleanText(req.body?.presetId, 100);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(presetId)) return error(res, 400, "Choose a valid exam preset.");
  const saved = db.prepare("SELECT 1 FROM exam_preset_bookmarks WHERE user_id = ? AND preset_id = ?").get(req.user.id, presetId);
  if (saved) db.prepare("DELETE FROM exam_preset_bookmarks WHERE user_id = ? AND preset_id = ?").run(req.user.id, presetId);
  else db.prepare("INSERT INTO exam_preset_bookmarks (user_id, preset_id, created_at) VALUES (?, ?, ?)").run(req.user.id, presetId, nowIso());
  const rows = db.prepare("SELECT preset_id FROM exam_preset_bookmarks WHERE user_id = ? ORDER BY created_at DESC").all(req.user.id);
  res.json({ presetIds: rows.map((row) => row.preset_id) });
});

app.get("/api/practice/passages", (req, res) => {
  const language = cleanText(req.query.language, 16).toLowerCase();
  const category = cleanText(req.query.examCategory, 80);
  if (language && !["english", "hindi"].includes(language)) return error(res, 400, "Choose English or Hindi.");
  if (category && !examPassageCategories.includes(category)) return error(res, 400, "Choose a supported exam category.");
  const conditions = [];
  const values = [];
  if (language) { conditions.push("p.language = ?"); values.push(language); }
  if (category) {
    conditions.push(`EXISTS (SELECT 1 FROM passage_category_assignments pca JOIN passage_categories pc ON pc.id = pca.category_id WHERE pca.passage_id = p.id AND pc.name = ?)`);
    values.push(category);
  }
  const where = conditions.length ? ` AND ${conditions.join(" AND ")}` : "";
  const passages = db.prepare(`${publicPracticePassageQuery()}${where} ORDER BY p.created_at DESC, p.id LIMIT 500`).all(...values);
  res.set("Cache-Control", "public, max-age=60");
  res.json({ passages, categories: examPassageCategories });
});

app.get("/api/practice/passages/attempted", loadUser, (req, res) => {
  const rows = db.prepare(`SELECT DISTINCT passage_id AS passageId FROM passage_exposure_history
    WHERE user_id = ? AND exposure_kind = 'passage-bank-practice'`).all(req.user.id);
  res.json({ passageIds: rows.map((row) => row.passageId) });
});

app.post("/api/practice/passages/:id/attempted", loadUser, (req, res) => {
  const passageId = cleanText(req.params.id, 120);
  const passage = db.prepare("SELECT id FROM passages WHERE id = ? AND publication_status = 'published' AND review_status = 'approved'").get(passageId);
  if (!passage) return error(res, 404, "This passage is not available in the practice library.");
  const alreadyAttempted = db.prepare(`SELECT 1 FROM passage_exposure_history
    WHERE user_id = ? AND passage_id = ? AND exposure_kind = 'passage-bank-practice' LIMIT 1`).get(req.user.id, passageId);
  if (!alreadyAttempted) db.prepare(`INSERT INTO passage_exposure_history (id, user_id, passage_id, rule_profile_id, exposure_kind, exposed_at)
    VALUES (?, ?, ?, NULL, 'passage-bank-practice', ?)`).run(randomId(), req.user.id, passageId, nowIso());
  res.status(201).json({ ok: true, passageId, attempted: true });
});

app.post("/api/practice/passages/fetch-free", freePassageLimiter, async (req, res) => {
  const language = cleanText(req.body?.language, 16).toLowerCase();
  const examCategory = cleanText(req.body?.examCategory, 80);
  const topic = cleanText(req.body?.topic, 120);
  const excludeIds = Array.isArray(req.body?.excludeIds)
    ? [...new Set(req.body.excludeIds.filter((id) => typeof id === "string").map((id) => cleanText(id, 120)).filter(Boolean))].slice(0, 500)
    : [];
  if (!["english", "hindi"].includes(language) || !examPassageCategories.includes(examCategory)) {
    return error(res, 400, "Choose an exam category and a supported language.");
  }

  const excludedSourceUrls = excludeIds.length
    ? db.prepare(`SELECT source_url AS sourceUrl FROM passages WHERE id IN (${excludeIds.map(() => "?").join(",")}) AND source_url IS NOT NULL`).all(...excludeIds).map((row) => row.sourceUrl)
    : [];
  try {
    const fetched = await fetchWikipediaPassage({ language, examCategory, topic, excludeSourceUrls: excludedSourceUrls });
    const existing = db.prepare("SELECT id FROM passages WHERE source_url = ? AND language = ? AND publication_status = 'published' AND review_status = 'approved' LIMIT 1").get(fetched.sourceUrl, language);
    if (existing && !excludeIds.includes(existing.id)) {
      const categoryId = db.prepare("SELECT id FROM passage_categories WHERE name = ?").get(examCategory)?.id;
      if (categoryId) db.prepare("INSERT OR IGNORE INTO passage_category_assignments (passage_id, category_id) VALUES (?, ?)").run(existing.id, categoryId);
      const passage = db.prepare(`${publicPracticePassageQuery()} AND p.id = ?`).get(existing.id);
      return res.json({ passage: { ...passage, examCategory }, external: true, reused: true });
    }

    const id = randomId();
    const now = nowIso();
    const metrics = passageMetrics(fetched.content);
    const categoryId = db.prepare("SELECT id FROM passage_categories WHERE name = ?").get(examCategory)?.id;
    const save = db.transaction(() => {
      db.prepare(`INSERT INTO passages (id, title, content, language, difficulty, exam_difficulty, format, word_count,
        character_count, grapheme_count, source_type, source_url, usage_rights, review_status, publication_status,
        reviewed_at, published_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'advanced', ?, 'paragraph', ?, ?, ?, 'editorial', ?, 'licensed', 'approved', 'published', ?, ?, ?, ?)`).run(
        id, fetched.title, metrics.content, language, fetched.difficulty, metrics.wordCount, metrics.characterCount,
        metrics.graphemeCount, fetched.sourceUrl, now, now, now, now,
      );
      db.prepare(`INSERT INTO passage_sources (id, passage_id, source_url, source_label, rights_status, created_at)
        VALUES (?, ?, ?, ?, 'licensed', ?)`).run(randomId(), id, fetched.sourceUrl, fetched.source, now);
      if (categoryId) db.prepare("INSERT INTO passage_category_assignments (passage_id, category_id) VALUES (?, ?)").run(id, categoryId);
    });
    save();
    return res.status(201).json({
      passage: db.prepare(`${publicPracticePassageQuery()} AND p.id = ?`).get(id),
      external: true,
      reused: false,
    });
  } catch (cause) {
    const exclusion = excludeIds.length ? ` AND p.id NOT IN (${excludeIds.map(() => "?").join(",")})` : "";
    const fallback = db.prepare(`${publicPracticePassageQuery()} AND p.language = ?
      AND EXISTS (SELECT 1 FROM passage_category_assignments pca JOIN passage_categories pc ON pc.id = pca.category_id WHERE pca.passage_id = p.id AND pc.name = ?)
      ${exclusion} ORDER BY p.created_at DESC, p.id LIMIT 1`).get(language, examCategory, ...excludeIds);
    if (!fallback) return error(res, 503, cause instanceof Error ? `${cause.message} No unseen local passage was left for this category.` : "Wikipedia is unavailable and no unseen local passage was left.");
    return res.json({ passage: fallback, external: false, reused: false, message: "Wikipedia is unavailable; a matching local passage was used." });
  }
});

const freePracticePassageTopics = new Set([
  "General Knowledge",
  "Science & Nature",
  "Technology & Society",
  "History & Culture",
  "Work & Society",
]);

app.post("/api/practice/passages/fetch-topic", freePassageLimiter, async (req, res) => {
  const language = cleanText(req.body?.language, 16).toLowerCase();
  const topic = cleanText(req.body?.topic, 120);
  const collection = cleanText(req.body?.collection, 80) || "General Knowledge";
  const excludeSourceUrls = normalizeExcludedWikipediaUrls(req.body?.excludeSourceUrls, language);
  if (!["english", "hindi"].includes(language) || !freePracticePassageTopics.has(collection)) {
    return error(res, 400, "Choose a supported topic collection and language.");
  }

  try {
    const fetched = await fetchWikipediaPassage({ language, examCategory: collection, topic, excludeSourceUrls });
    res.set("Cache-Control", "no-store");
    return res.json({
      passage: {
        title: fetched.title,
        language: fetched.language,
        difficulty: fetched.difficulty,
        content: fetched.content,
        source: fetched.source,
        sourceUrl: fetched.sourceUrl,
        license: fetched.license,
        licenseUrl: fetched.licenseUrl,
      },
    });
  } catch (cause) {
    return error(res, 503, cause instanceof Error ? cause.message : "The free passage source is unavailable. Try a built-in passage instead.");
  }
});

app.get("/api/practice/daily-passage", async (_req, res) => {
  const passage = await getDailyPracticePassage();
  res.set("Cache-Control", "public, max-age=300");
  res.json({ passage });
});

app.post("/api/passages/generate", freePassageLimiter, loadUser, async (req, res) => {
  const language = req.body?.language === "hindi" ? "hindi" : "english";
  const examCategory = examPassageCategories.includes(req.body?.examCategory) ? req.body.examCategory : examPassageCategories[0];
  const topic = cleanText(req.body?.topic, 120);
  try {
    const passage = await fetchWikipediaPassage({ language, examCategory, topic });
    res.json({ ...passage, passage: passage.content });
  } catch (cause) {
    return error(res, 503, cause instanceof Error ? cause.message : "The free passage source is unavailable. Try a curated passage instead.");
  }
});

app.get("/api/exams", (req, res) => {
  const result = listExamProfiles(db, req.query);
  res.json({ ...result, filters: getExamFilterOptions(db) });
});

function mapUploadedExamCheck(row) {
  let sources = [];
  try { sources = JSON.parse(row.sources_json); } catch { sources = []; }
  return {
    id: row.id,
    presetId: row.preset_id,
    examName: row.exam_name,
    category: row.category,
    status: row.status,
    summary: row.summary,
    sources: Array.isArray(sources) ? sources : [],
    checkedAt: row.checked_at,
  };
}

app.get("/api/exams/catalog-checks", (_req, res) => {
  const rows = db.prepare("SELECT * FROM uploaded_exam_rule_checks ORDER BY checked_at DESC").all();
  const latestByPreset = new Map();
  for (const row of rows) {
    if (!latestByPreset.has(row.preset_id)) latestByPreset.set(row.preset_id, mapUploadedExamCheck(row));
  }
  res.json({ checks: [...latestByPreset.values()] });
});

app.get("/api/exams/rule-overrides", (_req, res) => {
  const rows = db.prepare("SELECT * FROM exam_rule_overrides ORDER BY updated_at DESC").all();
  res.json({ overrides: rows.map(mapExamRuleOverride) });
});

app.post("/api/exams/catalog-verify", loadUser, examRuleCheckLimiter, async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return error(res, 503, "Current exam rule checks need GEMINI_API_KEY configured on the server.");
  const input = req.body?.preset;
  const exam = {
    id: safeSlug(input?.id),
    name: cleanText(input?.name, 140),
    conductingBody: cleanText(input?.conductingBody, 140),
    category: cleanText(input?.category, 80),
    targetSpeedWpm: Number(input?.targetSpeedWpm),
    durationMinutes: Number(input?.durationMinutes),
    backspacePolicy: cleanText(input?.backspacePolicy, 60),
    errorRuleLabel: cleanText(input?.errorRuleLabel, 180),
  };
  if (!exam.id || !exam.name || !exam.conductingBody || !Number.isFinite(exam.targetSpeedWpm) || !Number.isFinite(exam.durationMinutes)) {
    return error(res, 400, "Choose a valid uploaded exam profile to check.");
  }

  const prompt = `Use Google Search to check the latest official typing-test notice for this Indian recruitment profile. Search official government or recruiting-body sources first.\nProfile: ${exam.name}\nRecruiting body: ${exam.conductingBody}\nCategory: ${exam.category}\nValues in uploaded catalog: ${exam.targetSpeedWpm} WPM, ${exam.durationMinutes} minutes, backspace ${exam.backspacePolicy || "not listed"}, scoring note ${exam.errorRuleLabel || "not listed"}.\nReturn a concise 2-4 sentence research note: identify the current notice or cycle if found, compare the listed values with it, and state clearly if no current official source could be confirmed. Do not call the profile officially verified and do not invent missing rules.`;
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json", "Api-Revision": "2026-05-20" },
      body: JSON.stringify({ model: GEMINI_MODEL, input: prompt, tools: [{ type: "google_search" }] }),
      signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) return error(res, 502, "The current notice check did not complete. Try again later.");
    const payload = await response.json();
    const steps = Array.isArray(payload?.steps) ? payload.steps : [];
    const blocks = steps.filter((step) => step?.type === "model_output").flatMap((step) => Array.isArray(step?.content) ? step.content : []);
    const textBlocks = blocks.filter((block) => typeof block?.text === "string");
    const summary = (typeof payload?.output_text === "string" ? payload.output_text : textBlocks.map((block) => block.text).join("\n"))
      .replace(/\s+/g, " ").trim().slice(0, 1200);
    if (!summary) return error(res, 502, "The current notice check returned no summary. Try again later.");
    const sources = textBlocks.flatMap((block) => Array.isArray(block?.annotations) ? block.annotations : [])
      .filter((annotation) => annotation?.type === "url_citation" && typeof annotation.url === "string" && /^https:\/\//i.test(annotation.url))
      .slice(0, 5)
      .map((annotation) => ({ title: cleanText(annotation.title, 120) || "Source", url: annotation.url.slice(0, 500) }));
    const checkedAt = nowIso();
    const check = { id: randomId("catalog-check"), presetId: exam.id, examName: exam.name, category: exam.category, status: "checked", summary, sources, checkedAt };
    db.prepare(`INSERT INTO uploaded_exam_rule_checks
      (id, preset_id, exam_name, category, status, summary, sources_json, checked_at, checked_by)
      VALUES (?, ?, ?, ?, 'checked', ?, ?, ?, ?)`)
      .run(check.id, check.presetId, check.examName, check.category, summary, JSON.stringify(sources), checkedAt, req.user.id);
    audit(req.user.id, "uploaded_exam.rule_checked", "exam_catalog", exam.id, { checkedAt });
    res.json({ check });
  } catch {
    return error(res, 503, "The current notice search is unavailable. Try again in a moment.");
  }
});

app.post("/api/admin/exams/catalog-verify-batch", loadUser, requireAdmin, async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return error(res, 503, "Add GEMINI_API_KEY to the server environment to run current web checks.");
  const category = cleanText(req.body?.category, 80) || "All Exams";
  const supplied = Array.isArray(req.body?.presets) ? req.body.presets.slice(0, 200) : [];
  if (!supplied.length) return error(res, 400, "Select at least one uploaded exam profile to check.");

  const seen = new Set();
  const candidates = [];
  for (const item of supplied) {
    const id = safeSlug(item?.id);
    const name = cleanText(item?.name, 140);
    const conductingBody = cleanText(item?.conductingBody, 140);
    const itemCategory = cleanText(item?.category, 80);
    const targetSpeedWpm = Number(item?.targetSpeedWpm);
    const durationMinutes = Number(item?.durationMinutes);
    const backspacePolicy = cleanText(item?.backspacePolicy, 60);
    const errorRuleLabel = cleanText(item?.errorRuleLabel, 180);
    if (!id || !name || !conductingBody || !itemCategory || !Number.isFinite(targetSpeedWpm) || !Number.isFinite(durationMinutes) || seen.has(id)) continue;
    seen.add(id);
    if (category !== "All Exams" && itemCategory !== category) continue;
    candidates.push({ id, name, conductingBody, category: itemCategory, targetSpeedWpm, durationMinutes, backspacePolicy, errorRuleLabel });
  }
  if (!candidates.length) return error(res, 400, "No valid uploaded exam profiles matched this category.");

  const latestRows = db.prepare("SELECT preset_id, MAX(checked_at) AS checked_at FROM uploaded_exam_rule_checks GROUP BY preset_id").all();
  const lastChecked = new Map(latestRows.map((row) => [row.preset_id, row.checked_at]));
  candidates.sort((a, b) => {
    const checkedA = lastChecked.get(a.id) || "";
    const checkedB = lastChecked.get(b.id) || "";
    return checkedA.localeCompare(checkedB) || a.name.localeCompare(b.name);
  });
  const batch = candidates.slice(0, 5);
  const checks = await Promise.all(batch.map(async (exam) => {
    const prompt = `Use Google Search to check the latest official typing-test notice for this Indian recruitment profile. Search official government or recruiting-body sources first.\nProfile: ${exam.name}\nRecruiting body: ${exam.conductingBody}\nCategory: ${exam.category}\nValues in uploaded catalog: ${exam.targetSpeedWpm} WPM, ${exam.durationMinutes} minutes, backspace ${exam.backspacePolicy || "not listed"}, scoring note ${exam.errorRuleLabel || "not listed"}.\nReturn a concise 2-4 sentence research note: identify the current notice or cycle if found, compare the listed values with it, and state clearly if no current official source could be confirmed. Do not call the profile officially verified and do not invent missing rules.`;
    try {
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json", "Api-Revision": "2026-05-20" },
        body: JSON.stringify({ model: GEMINI_MODEL, input: prompt, tools: [{ type: "google_search" }] }),
        signal: AbortSignal.timeout(45000),
      });
      if (!response.ok) throw new Error("The web check did not complete.");
      const payload = await response.json();
      const steps = Array.isArray(payload?.steps) ? payload.steps : [];
      const blocks = steps.filter((step) => step?.type === "model_output").flatMap((step) => Array.isArray(step?.content) ? step.content : []);
      const textBlocks = blocks.filter((block) => typeof block?.text === "string");
      const summary = (typeof payload?.output_text === "string" ? payload.output_text : textBlocks.map((block) => block.text).join("\n"))
        .replace(/\s+/g, " ").trim().slice(0, 1200);
      if (!summary) throw new Error("The web check returned no summary.");
      const sources = textBlocks.flatMap((block) => Array.isArray(block?.annotations) ? block.annotations : [])
        .filter((annotation) => annotation?.type === "url_citation" && typeof annotation.url === "string" && /^https:\/\//i.test(annotation.url))
        .slice(0, 5)
        .map((annotation) => ({ title: cleanText(annotation.title, 120) || "Source", url: annotation.url.slice(0, 500) }));
      const checkedAt = nowIso();
      const check = { id: randomId("catalog-check"), presetId: exam.id, examName: exam.name, category: exam.category, status: "checked", summary, sources, checkedAt };
      db.prepare(`INSERT INTO uploaded_exam_rule_checks
        (id, preset_id, exam_name, category, status, summary, sources_json, checked_at, checked_by)
        VALUES (?, ?, ?, ?, 'checked', ?, ?, ?, ?)`)
        .run(check.id, check.presetId, check.examName, check.category, summary, JSON.stringify(sources), checkedAt, req.user.id);
      return check;
    } catch {
      return { presetId: exam.id, examName: exam.name, status: "unavailable", summary: "The current web check could not be completed. Try this profile again later.", sources: [], checkedAt: null };
    }
  }));
  audit(req.user.id, "uploaded_exam.catalog_checked", "exam_catalog", category, { checkedCount: checks.filter((item) => item.status === "checked").length });
  res.json({ checks, checkedCount: checks.filter((item) => item.status === "checked").length, batchSize: batch.length });
});

app.get("/api/exams/:id/rules", (req, res) => {
  const profile = getExamProfile(db, cleanText(req.params.id, 100));
  if (!profile) return error(res, 404, "Exam profile was not found.");
  res.json(getPublishedExamRules(db, profile.id));
});

app.get("/api/exams/:id/passages", loadOptionalUser, (req, res) => {
  const profile = getExamProfile(db, cleanText(req.params.id, 100));
  if (!profile) return error(res, 404, "Exam profile was not found.");
  const result = listExamPassages(db, profile.id, req.query);
  const attemptedIds = req.user
    ? db.prepare(`SELECT DISTINCT passage_id AS id FROM passage_exposure_history
        WHERE user_id = ? AND rule_profile_id = ? AND exposed_at >= ?`)
      .all(req.user.id, profile.id, new Date(Date.now() - 14 * 86400000).toISOString()).map((row) => row.id)
    : [];
  res.json({ ...result, attemptedIds });
});

app.get("/api/exams/:id/passages/:passageId", (req, res) => {
  const profile = getExamProfile(db, cleanText(req.params.id, 100));
  if (!profile) return error(res, 404, "Exam profile was not found.");
  const passage = getExamPassage(db, profile.id, cleanText(req.params.passageId, 100));
  if (!passage) return error(res, 404, "This reviewed passage is not assigned to the exam profile.");
  res.json({ passage });
});

app.get("/api/exams/:id/leaderboard", loadOptionalUser, (req, res) => {
  const profile = getExamProfile(db, cleanText(req.params.id, 100));
  if (!profile) return error(res, 404, "Exam profile was not found.");
  const result = getExamLeaderboardDetails(db, profile.id, { ...req.query, limit: 10, currentUserId: req.user?.id });
  res.json({ profileId: profile.id, period: ["day", "week", "month", "all"].includes(req.query.period) ? req.query.period : "all", entries: result.entries, myRank: result.myRank });
});

app.get("/api/exams/:id/attempts", loadUser, (req, res) => {
  const profile = getExamProfile(db, cleanText(req.params.id, 100));
  if (!profile) return error(res, 404, "Exam profile was not found.");
  res.json({ profileId: profile.id, attempts: listOwnedExamAttempts(db, req.user.id, profile.id, req.query.limit) });
});

app.get("/api/exams/:id", (req, res) => {
  const profile = getExamProfile(db, cleanText(req.params.id, 100));
  if (!profile) return error(res, 404, "Exam profile was not found.");
  res.json({ exam: profile });
});

app.post("/api/passages/select", loadUser, (req, res) => {
  const language = cleanText(req.body?.language, 32).toLowerCase();
  const difficulty = cleanText(req.body?.difficulty, 20);
  const profileId = cleanText(req.body?.profileId, 100) || null;
  if (language.length < 2 || (difficulty && !["beginner", "intermediate", "advanced", "expert"].includes(difficulty))) return error(res, 400, "Choose a supported language and difficulty.");
  if (profileId) {
    const profile = getExamProfile(db, profileId);
    if (!profile?.verified || profile.language !== language) return error(res, 400, "Exam passage selection requires a verified profile in the selected language.");
  }
  const assignment = profileId ? "JOIN passage_exam_mappings m ON m.passage_id = p.id AND m.rule_profile_id = ?" : "";
  const baseValues = profileId ? [profileId, language] : [language];
  const difficultySql = difficulty ? "AND p.difficulty = ?" : "";
  const difficultyValues = difficulty ? [difficulty] : [];
  const historySql = `AND NOT EXISTS (SELECT 1 FROM passage_exposure_history h WHERE h.user_id = ?
    AND h.passage_id = p.id AND h.rule_profile_id IS ? AND h.exposed_at >= ?)`;
  const eligible = db.prepare(`SELECT p.id, p.title, p.content, p.language, p.difficulty, p.format,
      p.word_count AS wordCount, p.character_count AS characterCount, p.grapheme_count AS graphemeCount,
      p.keyboard_layout AS keyboardLayout, p.font_family AS fontFamily, p.source_type AS sourceType
    FROM passages p ${assignment} WHERE p.publication_status = 'published' AND p.review_status = 'approved'
      AND p.language = ? ${difficultySql} ${historySql} ORDER BY p.id`)
    .all(...baseValues, ...difficultyValues, req.user.id, profileId, new Date(Date.now() - 14 * 86400000).toISOString());
  const fallback = eligible.length ? eligible : db.prepare(`SELECT p.id, p.title, p.content, p.language, p.difficulty, p.format,
      p.word_count AS wordCount, p.character_count AS characterCount, p.grapheme_count AS graphemeCount,
      p.keyboard_layout AS keyboardLayout, p.font_family AS fontFamily, p.source_type AS sourceType
    FROM passages p ${assignment} WHERE p.publication_status = 'published' AND p.review_status = 'approved'
      AND p.language = ? ${difficultySql} ORDER BY p.id`).all(...baseValues, ...difficultyValues);
  if (!fallback.length) return error(res, 404, "No reviewed passage matches these practice settings.");
  const passage = fallback[randomInt(fallback.length)];
  db.prepare(`INSERT INTO passage_exposure_history (id, user_id, passage_id, rule_profile_id, exposure_kind, exposed_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run(randomId(), req.user.id, passage.id, profileId, profileId ? "exam-practice" : "practice", nowIso());
  res.json({ passage });
});

app.get("/api/passages/history", loadUser, (req, res) => {
  const rows = db.prepare(`SELECT h.id, h.exposure_kind AS exposureKind, h.exposed_at AS exposedAt,
      p.id AS passageId, p.title, p.language, p.difficulty, h.rule_profile_id AS profileId,
      e.name AS examName, ep.name AS postName
    FROM passage_exposure_history h JOIN passages p ON p.id = h.passage_id
    LEFT JOIN exam_rule_profiles rp ON rp.id = h.rule_profile_id
    LEFT JOIN exams e ON e.id = rp.exam_id LEFT JOIN exam_posts ep ON ep.id = rp.post_id
    WHERE h.user_id = ? ORDER BY h.exposed_at DESC LIMIT 200`).all(req.user.id);
  res.json({ history: rows });
});

app.post("/api/passages/submit", loadUser, (req, res) => {
  const title = cleanText(req.body?.title, 160);
  const content = typeof req.body?.content === "string" ? req.body.content.trim().normalize("NFC") : "";
  const language = cleanText(req.body?.language, 32).toLowerCase();
  const sourceUrl = req.body?.sourceUrl ? safeHttpUrl(req.body.sourceUrl) : null;
  const rightsConfirmation = req.body?.rightsConfirmation === true;
  if (title.length < 2 || content.length < 100 || content.length > 12000 || language.length < 2
    || !rightsConfirmation || (req.body?.sourceUrl && !sourceUrl)) return error(res, 400, "Add a title, supported language, 100–12,000 characters and confirm you have the right to submit this passage.");
  const id = randomId();
  const now = nowIso();
  db.prepare(`INSERT INTO community_passage_submissions (id, user_id, title, content, language, source_url,
    rights_confirmation, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, 'pending', ?, ?)`)
    .run(id, req.user.id, title, content, language, sourceUrl, now, now);
  res.status(201).json({ id, status: "pending" });
});

app.post("/api/exam-attempts/start", loadUser, attemptStartLimiter, (req, res) => {
  try {
    const result = startExamAttempt(db, {
      userId: req.user.id,
      profileId: cleanText(req.body?.profileId, 100),
      mode: req.body?.mode,
      passageId: cleanText(req.body?.passageId, 100) || null,
    });
    res.status(201).json(result);
  } catch (cause) {
    if (cause instanceof AttemptError) return error(res, cause.status, cause.message);
    throw cause;
  }
});

app.post("/api/exam-attempts/:id/submit", loadUser, attemptSubmitLimiter, (req, res) => {
  try {
    const result = submitExamAttempt(db, {
      userId: req.user.id,
      attemptId: cleanText(req.params.id, 100),
      attemptToken: req.body?.attemptToken,
      typedText: req.body?.typedText,
    });
    res.json({ result });
  } catch (cause) {
    if (cause instanceof AttemptError) return error(res, cause.status, cause.message);
    throw cause;
  }
});

app.get("/api/exam-attempts/:id/result", loadUser, (req, res) => {
  const result = getOwnedAttemptResult(db, req.user.id, cleanText(req.params.id, 100));
  if (!result) return error(res, 404, "Exam attempt was not found.");
  res.json({ result });
});

app.get("/api/daily-tests", (_req, res) => {
  activateDueDailyTests();
  const today = indiaCalendarDate();
  const tests = db.prepare(`SELECT d.id, d.test_date AS testDate, d.test_type AS testType, d.rule_profile_id AS profileId,
      d.language, d.difficulty, rp.stage_name AS stageName, e.name AS examName,
      ep.name AS postName, (SELECT COUNT(*) FROM daily_test_passages dp WHERE dp.daily_test_id = d.id) AS passageCount
    FROM daily_tests d LEFT JOIN exam_rule_profiles rp ON rp.id = d.rule_profile_id
    LEFT JOIN exams e ON e.id = rp.exam_id LEFT JOIN exam_posts ep ON ep.id = rp.post_id
    WHERE d.publication_status = 'published' AND d.test_date >= ?
    ORDER BY d.test_date, d.test_type, d.language LIMIT 100`).all(today);
  res.json({ tests });
});

app.get("/api/daily-tests/:id", (req, res) => {
  activateDueDailyTests();
  const test = db.prepare(`SELECT d.id, d.test_date AS testDate, d.test_type AS testType, d.rule_profile_id AS profileId,
      d.language, d.difficulty, d.publication_status AS publicationStatus, rp.stage_name AS stageName,
      e.name AS examName, ep.name AS postName
    FROM daily_tests d LEFT JOIN exam_rule_profiles rp ON rp.id = d.rule_profile_id
    LEFT JOIN exams e ON e.id = rp.exam_id LEFT JOIN exam_posts ep ON ep.id = rp.post_id
    WHERE d.id = ? AND d.publication_status = 'published'`).get(cleanText(req.params.id, 100));
  if (!test) return error(res, 404, "Daily test was not found.");
  const passages = db.prepare(`SELECT p.id, p.title, p.language, p.difficulty, p.format,
      p.word_count AS wordCount, p.source_type AS sourceType, dp.order_index AS orderIndex
    FROM daily_test_passages dp JOIN passages p ON p.id = dp.passage_id
    WHERE dp.daily_test_id = ? ORDER BY dp.order_index`).all(test.id);
  res.json({ test, passages });
});

app.post("/api/daily-tests/:id/start", loadUser, attemptStartLimiter, (req, res) => {
  activateDueDailyTests();
  const id = cleanText(req.params.id, 100);
  const test = db.prepare("SELECT id, rule_profile_id FROM daily_tests WHERE id = ? AND publication_status = 'published'").get(id);
  if (!test?.rule_profile_id) return error(res, 404, "Published exam daily test was not found.");
  try {
    const result = startExamAttempt(db, { userId: req.user.id, profileId: test.rule_profile_id, mode: "test", dailyTestId: id });
    res.status(201).json(result);
  } catch (cause) {
    if (cause instanceof AttemptError) return error(res, cause.status, cause.message);
    throw cause;
  }
});

app.post("/api/daily-tests/:id/submit", loadUser, attemptSubmitLimiter, (req, res) => {
  const dailyAttempt = db.prepare("SELECT daily_test_id FROM exam_attempts WHERE id = ? AND user_id = ?")
    .get(cleanText(req.body?.attemptId, 100), req.user.id);
  if (!dailyAttempt || dailyAttempt.daily_test_id !== cleanText(req.params.id, 100)) return error(res, 404, "Daily test attempt was not found.");
  try {
    const result = submitExamAttempt(db, {
      userId: req.user.id,
      attemptId: cleanText(req.body?.attemptId, 100),
      attemptToken: req.body?.attemptToken,
      typedText: req.body?.typedText,
    });
    res.json({ result });
  } catch (cause) {
    if (cause instanceof AttemptError) return error(res, cause.status, cause.message);
    throw cause;
  }
});

function isEmailVerificationConfigured() {
  return (
    getGmailApiConfig().ready
    || Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim())
    || getSmtpConfig().ready
  );
}

app.get("/api/auth/config", (_req, res) => res.json({
  googleClientId: GOOGLE_CLIENT_ID || null,
  emailVerificationEnabled: isEmailVerificationConfigured(),
}));

app.post("/api/auth/register", authLimiter, async (req, res) => {
  if (isEmailVerificationConfigured()) {
    return error(res, 410, "Email verification is required. Start with the Create account form.");
  }
  const email = cleanText(req.body?.email, 254).toLowerCase();
  const displayName = cleanText(req.body?.displayName, 60);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (displayName.length < 2) return error(res, 400, "Name must contain at least 2 characters.");
  if (!validEmail(email)) return error(res, 400, "Enter a valid email address.");
  if (password.length < 8 || password.length > 128) return error(res, 400, "Password must be 8 to 128 characters.");
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
    return res.status(409).json({
      error: "This account is already in use. Please sign in instead.",
      code: "EMAIL_IN_USE",
    });
  }
  const { salt, hash } = await hashPassword(password);
  const userId = randomId();
  const role = configuredAdminRole(email);
  try {
    db.transaction(() => {
      db.prepare(`INSERT INTO users (id, email, display_name, password_salt, password_hash, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(userId, email, displayName, salt, hash, role, nowIso());
      if (role === "super_admin") transferPrimaryAdminTo(userId);
    })();
  } catch (cause) {
    if (String(cause?.code).includes("CONSTRAINT")) {
      return res.status(409).json({
        error: "This account is already in use. Please sign in instead.",
        code: "EMAIL_IN_USE",
      });
    }
    throw cause;
  }
  createUserSession(userId, res, req);
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  return res.status(201).json({ user: publicUser(user) });
});

app.post("/api/auth/register/request-otp", authCodeLimiter, async (req, res) => {
  const email = cleanText(req.body?.email, 254).toLowerCase();
  const displayName = cleanText(req.body?.displayName, 60);
  if (!validEmail(email)) return error(res, 400, "Enter a valid email address.");
  if (displayName.length < 2) return error(res, 400, "Name must contain at least 2 characters.");
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
    return res.status(409).json({
      error: "This account is already in use. Please sign in instead.",
      code: "EMAIL_IN_USE",
    });
  }
  const result = await createEmailCode(email, "register", { displayName }, "Verify your Typkira email", "Enter this code to verify your email and finish creating your Typkira account.");
  if (!result.ok) {
    return res.status(result.status).json({
      error: result.message,
      ...(result.retryAfterSeconds ? { retryAfterSeconds: result.retryAfterSeconds } : {}),
    });
  }
  res.json({ ok: true, message: result.message, resendAfterSeconds: result.resendAfterSeconds ?? 60 });
});

app.post("/api/auth/register/verify-otp", authCodeVerifyLimiter, (req, res) => {
  const email = cleanText(req.body?.email, 254).toLowerCase();
  const code = cleanText(req.body?.code, 6);
  if (!validEmail(email) || !/^\d{6}$/.test(code)) return error(res, 400, "Enter a valid email address and 6-digit verification code.");
  const result = consumeEmailCode(email, "register", code);
  if (!result.ok) return error(res, result.status, result.message);
  const registrationToken = createRegistrationToken(email, result.payload);
  res.json({ ok: true, registrationToken });
});

app.post("/api/auth/register/complete", authLimiter, async (req, res) => {
  const registrationToken = cleanText(req.body?.registrationToken, 128);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (password.length < 8 || password.length > 128) return error(res, 400, "Password must be 8 to 128 characters.");
  if (!registrationToken) return error(res, 400, "Verify your email before creating the account.");
  const tokenHash = hashToken(registrationToken);
  const action = db.prepare("SELECT * FROM auth_action_tokens WHERE token_hash = ? AND purpose = 'register'").get(tokenHash);
  if (!action || action.expires_at <= nowSeconds()) {
    if (action) db.prepare("DELETE FROM auth_action_tokens WHERE token_hash = ?").run(tokenHash);
    return error(res, 410, "Email verification expired. Request a new verification code.");
  }
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(action.email)) {
    return res.status(409).json({
      error: "This account is already in use. Please sign in instead.",
      code: "EMAIL_IN_USE",
    });
  }
  let payload = {};
  try { payload = JSON.parse(action.payload_json) || {}; } catch { payload = {}; }
  const displayName = cleanText(payload.displayName, 60);
  if (displayName.length < 2) return error(res, 400, "Account name is missing. Request a new verification code.");
  const { salt, hash } = await hashPassword(password);
  const userId = randomId();
  const role = configuredAdminRole(action.email);
  try {
    db.transaction(() => {
      const freshAction = db.prepare("SELECT expires_at FROM auth_action_tokens WHERE token_hash = ? AND purpose = 'register'").get(tokenHash);
      if (!freshAction || freshAction.expires_at <= nowSeconds()) throw Object.assign(new Error("Email verification expired. Request a new code."), { status: 410 });
      db.prepare(`INSERT INTO users (id, email, display_name, password_salt, password_hash, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(userId, action.email, displayName, salt, hash, role, nowIso());
      if (role === "super_admin") transferPrimaryAdminTo(userId);
      db.prepare("DELETE FROM auth_action_tokens WHERE token_hash = ?").run(tokenHash);
    })();
  } catch (cause) {
    if (cause?.status) return error(res, cause.status, cause.message);
    if (String(cause?.code).includes("CONSTRAINT")) {
      return res.status(409).json({
        error: "This account is already in use. Please sign in instead.",
        code: "EMAIL_IN_USE",
      });
    }
    throw cause;
  }
  createUserSession(userId, res, req);
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  res.status(201).json({ user: publicUser(user) });
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  const email = cleanText(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!validEmail(email)) return error(res, 400, "Enter a valid email address.");
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user) {
    return res.status(404).json({
      error: "No account found with this email. Please create an account.",
      code: "ACCOUNT_NOT_FOUND",
    });
  }
  if (user.status !== "active") {
    return res.status(403).json({
      error: "This account is currently unavailable.",
      code: "ACCOUNT_DISABLED",
    });
  }
  const valid = await verifyPassword(password, user.password_salt, user.password_hash);
  if (!valid) {
    return res.status(401).json({
      error: "Incorrect password. Please try again.",
      code: "INCORRECT_PASSWORD",
    });
  }
  if (isEmailVerificationConfigured() && (["admin", "super_admin"].includes(user.role) || configuredAdminRole(email) !== "user")) {
    const sent = await createEmailCode(email, "admin-login", {}, "Typkira administrator sign-in code", "Your password was accepted. Enter this code to finish signing in to the administrator account.");
    if (!sent.ok) {
      return res.status(sent.status).json({
        error: sent.message,
        ...(sent.retryAfterSeconds ? { retryAfterSeconds: sent.retryAfterSeconds } : {}),
      });
    }
    const challengeToken = createAdminChallengeToken(email, "password");
    return res.json({
      requiresTwoFactor: true,
      email,
      challengeToken,
      resendAfterSeconds: sent.resendAfterSeconds ?? 60,
      message: sent.message,
    });
  }
  createUserSession(user.id, res, req);
  res.json({ user: publicUser(user) });
});

app.post("/api/auth/admin/resend-2fa", authCodeLimiter, async (req, res) => {
  const email = cleanText(req.body?.email, 254).toLowerCase();
  const challengeToken = cleanText(req.body?.challengeToken, 128);
  if (!validEmail(email) || !challengeToken) {
    return error(res, 400, "Your administrator verification session expired. Please sign in again.");
  }
  const tokenHash = hashToken(challengeToken);
  const challenge = db.prepare("SELECT * FROM auth_action_tokens WHERE token_hash = ? AND email = ? AND purpose = 'admin-2fa'").get(tokenHash, email);
  if (!challenge || challenge.expires_at <= nowSeconds()) {
    if (challenge) db.prepare("DELETE FROM auth_action_tokens WHERE token_hash = ?").run(tokenHash);
    return error(res, 410, "Your administrator verification session expired. Please sign in again.");
  }
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user || user.status !== "active" || (!["admin", "super_admin"].includes(user.role) && configuredAdminRole(email) === "user")) {
    clearAdminChallengeTokens(email);
    return error(res, 403, "This administrator account is unavailable.");
  }
  const sent = await createEmailCode(email, "admin-login", {}, "Typkira administrator sign-in code", "Enter this new code to finish signing in to the administrator account.");
  if (!sent.ok) {
    return res.status(sent.status).json({
      error: sent.message,
      ...(sent.retryAfterSeconds ? { retryAfterSeconds: sent.retryAfterSeconds } : {}),
    });
  }
  // Extend the active challenge window cleanly while keeping the same opaque token.
  db.prepare("UPDATE auth_action_tokens SET expires_at = ? WHERE token_hash = ?").run(nowSeconds() + 600, tokenHash);
  res.json({ ok: true, resendAfterSeconds: sent.resendAfterSeconds ?? 60, message: sent.message });
});

app.post("/api/auth/admin/verify-2fa", authCodeVerifyLimiter, (req, res) => {
  const email = cleanText(req.body?.email, 254).toLowerCase();
  const code = cleanText(req.body?.code, 6);
  if (!validEmail(email) || !/^\d{6}$/.test(code)) return error(res, 400, "Enter a valid email address and 6-digit security code.");
  const result = consumeEmailCode(email, "admin-login", code);
  if (!result.ok) return error(res, result.status, result.message);
  let user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user || user.status !== "active") return error(res, 403, "This administrator account is unavailable.");
  const configuredRole = configuredAdminRole(email);
  if (configuredRole !== "user" && user.role !== configuredRole) {
    db.transaction(() => {
      db.prepare("UPDATE users SET role = ? WHERE id = ?").run(configuredRole, user.id);
      if (configuredRole === "super_admin") transferPrimaryAdminTo(user.id);
      else audit(user.id, "user.promoted", "user", user.id, { role: configuredRole });
    })();
    user = db.prepare("SELECT * FROM users WHERE id = ?").get(user.id);
  }
  if (!["admin", "super_admin"].includes(user.role)) {
    return error(res, 403, "The security code was valid, but this email is not configured for administrator access on this API server. Check PRIMARY_ADMIN_EMAIL or SECONDARY_ADMIN_EMAIL and restart the server.");
  }
  clearAdminChallengeTokens(email);
  createUserSession(user.id, res, req);
  res.json({ user: publicUser(user) });
});

app.post("/api/auth/forgot-password", authCodeLimiter, async (req, res) => {
  const email = cleanText(req.body?.email, 254).toLowerCase();
  if (!validEmail(email)) return error(res, 400, "Enter a valid email address.");
  const user = db.prepare("SELECT status FROM users WHERE email = ?").get(email);
  if (user?.status === "active") {
    const sent = await createEmailCode(email, "reset", {}, "Reset your Typkira password", "Use this code to choose a new password for your Typkira account.");
    if (!sent.ok) {
      return res.status(sent.status).json({
        error: sent.message,
        ...(sent.retryAfterSeconds ? { retryAfterSeconds: sent.retryAfterSeconds } : {}),
      });
    }
    return res.json({
      ok: true,
      resendAfterSeconds: sent.resendAfterSeconds ?? 60,
      message: "If an active account uses this email, a reset code has been sent.",
    });
  }
  res.json({
    ok: true,
    resendAfterSeconds: 60,
    message: "If an active account uses this email, a reset code has been sent.",
  });
});

app.post("/api/auth/reset-password", authCodeVerifyLimiter, async (req, res) => {
  const email = cleanText(req.body?.email, 254).toLowerCase();
  const code = cleanText(req.body?.code, 6);
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  if (!validEmail(email) || !/^\d{6}$/.test(code)) return error(res, 400, "Enter a valid email address and 6-digit verification code.");
  if (newPassword.length < 8 || newPassword.length > 128) return error(res, 400, "Password must be 8 to 128 characters.");
  const result = consumeEmailCode(email, "reset", code);
  if (!result.ok) return error(res, result.status, result.message);
  const user = db.prepare("SELECT id, status, role FROM users WHERE email = ?").get(email);
  if (!user || user.status !== "active") return error(res, 403, "This account is unavailable.");
  const { salt, hash } = await hashPassword(newPassword);
  const configuredRole = configuredAdminRole(email);
  db.transaction(() => {
    db.prepare("UPDATE users SET password_salt = ?, password_hash = ?, role = CASE WHEN ? = 'user' THEN role ELSE ? END WHERE id = ?")
      .run(salt, hash, configuredRole, configuredRole, user.id);
    db.prepare("DELETE FROM auth_sessions WHERE user_id = ?").run(user.id);
    if (configuredRole === "super_admin" && user.role !== "super_admin") transferPrimaryAdminTo(user.id);
    else if (configuredRole === "admin" && user.role !== "admin") audit(user.id, "user.promoted", "user", user.id, { role: configuredRole });
  })();
  createUserSession(user.id, res, req);
  res.json({ user: publicUser(db.prepare("SELECT * FROM users WHERE id = ?").get(user.id)) });
});

app.post("/api/auth/google-sync", authLimiter, async (req, res) => {
  if (!GOOGLE_CLIENT_ID) return error(res, 503, "Google sign-in is not configured for this environment. Use Email & Password instead.");
  const idToken = cleanText(req.body?.idToken, 8192);
  if (!idToken) return error(res, 400, "Google sign-in did not return an ID token.");
  let tokenInfo;
  try {
    const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) return error(res, 401, "Google sign-in token is invalid or expired.");
    tokenInfo = await response.json();
  } catch {
    return error(res, 503, "Google sign-in could not be verified. Try again when the account service is online.");
  }
  const email = cleanText(tokenInfo?.email, 254).toLowerCase();
  const verified = tokenInfo?.email_verified === true || tokenInfo?.email_verified === "true";
  if (!verified || !validEmail(email) || tokenInfo?.aud !== GOOGLE_CLIENT_ID) return error(res, 401, "Use a verified Google account connected to this site.");

  let user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (user && user.status !== "active") return error(res, 403, "This account is unavailable.");
  if (!user) {
    const { salt, hash } = await hashPassword(randomBytes(32).toString("base64url"));
    const userId = randomId();
    const displayName = cleanText(tokenInfo?.name, 60) || email.split("@")[0];
    try {
      db.prepare(`INSERT INTO users (id, email, display_name, password_salt, password_hash, created_at)
        VALUES (?, ?, ?, ?, ?, ?)`)
        .run(userId, email, displayName, salt, hash, nowIso());
    } catch (cause) {
      if (String(cause?.code).includes("CONSTRAINT")) return error(res, 409, "This Google account could not be connected. Sign in with the account already linked to this email.");
      throw cause;
    }
    user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  }
  if (isEmailVerificationConfigured() && (["admin", "super_admin"].includes(user.role) || configuredAdminRole(email) !== "user")) {
    const sent = await createEmailCode(email, "admin-login", {}, "Typkira administrator sign-in code", "Google sign-in was accepted. Enter this code to finish signing in to the administrator account.");
    if (!sent.ok) {
      return res.status(sent.status).json({
        error: sent.message,
        ...(sent.retryAfterSeconds ? { retryAfterSeconds: sent.retryAfterSeconds } : {}),
      });
    }
    const challengeToken = createAdminChallengeToken(email, "google");
    return res.json({
      requiresTwoFactor: true,
      email,
      challengeToken,
      resendAfterSeconds: sent.resendAfterSeconds ?? 60,
      message: sent.message,
    });
  }
  createUserSession(user.id, res, req);
  res.json({ user: publicUser(user) });
});

app.post("/api/auth/logout", (req, res) => {
  const token = parseCookies(req.get("cookie")).get("typeforge_session");
  if (token) db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").run(hashToken(token));
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

app.get("/api/auth/me", (req, res) => {
  const token = parseCookies(req.get("cookie")).get("typeforge_session");
  if (!token || token.length > 128) return res.json({ user: null });
  const user = db.prepare(`SELECT u.* FROM auth_sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?`).get(hashToken(token), nowSeconds());
  if (!user || user.status !== "active") return res.json({ user: null });
  res.json({ user: publicUser(user) });
});

app.post("/api/auth/password", authLimiter, loadUser, async (req, res) => {
  const oldPassword = typeof req.body?.oldPassword === "string" ? req.body.oldPassword : "";
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  if (!await verifyPassword(oldPassword, user.password_salt, user.password_hash)) {
    return res.status(400).json({
      error: "Incorrect current password. Please try again or use Forgot password.",
      code: "INCORRECT_CURRENT_PASSWORD",
    });
  }
  if (newPassword.length < 8 || newPassword.length > 128) return error(res, 400, "New password must be 8 to 128 characters.");
  const { salt, hash } = await hashPassword(newPassword);
  db.prepare("UPDATE users SET password_salt = ?, password_hash = ? WHERE id = ?").run(salt, hash, user.id);
  db.prepare("DELETE FROM auth_sessions WHERE user_id = ?").run(user.id);
  createUserSession(user.id, res, req);
  res.json({ ok: true });
});

app.get("/api/plans", (_req, res) => {
  if (!SUBSCRIPTIONS_ENABLED) return res.json({ plans: [], billing: { configured: false, keyId: null } });
  const plans = db.prepare("SELECT * FROM plans WHERE is_active = 1 ORDER BY amount_paise, created_at").all().map(toPlan);
  res.json({ plans, billing: { configured: gatewayReady(), keyId: gatewayReady() ? process.env.RAZORPAY_KEY_ID : null } });
});

app.get("/api/account", loadUser, (req, res) => {
  const subscriptions = db.prepare(`SELECT s.id, s.status, s.current_start, s.current_end, s.cancel_at_cycle_end,
      s.created_at, p.name AS plan_name, p.amount_paise, p.currency, COALESCE(p.billing_period, p.period) AS period, 0 AS is_promo
    FROM subscriptions s JOIN plans p ON p.id = s.plan_id
    WHERE s.user_id = ? ORDER BY s.created_at DESC LIMIT 10`).all(req.user.id);
  const promoOrders = db.prepare(`SELECT o.id, 'paid' AS status, o.starts_at AS current_start, o.expires_at AS current_end,
      0 AS cancel_at_cycle_end, o.created_at, p.name AS plan_name, o.amount_paise, o.currency,
      COALESCE(p.billing_period, p.period) AS period, 1 AS is_promo
    FROM first_week_promo_orders o JOIN plans p ON p.id = o.plan_id
    WHERE o.user_id = ? AND o.status = 'paid' ORDER BY o.created_at DESC LIMIT 10`).all(req.user.id);
  const purchaseHistory = [...subscriptions, ...promoOrders].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 10);
  const feedback = db.prepare("SELECT id, category, message, status, created_at, updated_at FROM feedback WHERE user_id = ? ORDER BY created_at DESC LIMIT 30").all(req.user.id);
  res.json({
    user: publicUser(req.user),
    subscriptions: purchaseHistory.map((item) => ({ ...item, cancel_at_cycle_end: Boolean(item.cancel_at_cycle_end), is_promo: Boolean(item.is_promo) })),
    feedback,
  });
});

app.patch("/api/account/preferences", loadUser, (req, res) => {
  if (typeof req.body?.leaderboardPublic !== "boolean") return error(res, 400, "Select whether your profile appears on the leaderboard.");
  db.prepare("UPDATE users SET leaderboard_public = ? WHERE id = ?").run(req.body.leaderboardPublic ? 1 : 0, req.user.id);
  const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  res.json({ user: publicUser(updated) });
});

app.patch("/api/account/profile", loadUser, (req, res) => {
  const current = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  if (!current) return error(res, 404, "Account was not found.");
  const displayName = req.body?.displayName !== undefined ? cleanText(req.body.displayName, 60) : current.display_name;
  if (displayName.length < 2) return error(res, 400, "Enter a display name between 2 and 60 characters.");

  let phone = current.phone || null;
  if (req.body?.phone !== undefined) {
    const cleanedPhone = cleanText(req.body.phone, 20).replace(/\s+/g, "");
    if (cleanedPhone && !/^[+]?[\d-]{7,18}$/.test(cleanedPhone)) {
      return error(res, 400, "Enter a valid phone number or leave it blank.");
    }
    phone = cleanedPhone || null;
  }

  let avatarUrl = current.avatar_url || null;
  if (req.body?.avatarUrl !== undefined) {
    const candidate = req.body.avatarUrl;
    if (!isValidAvatarValue(candidate)) {
      return error(res, 400, "Choose a valid PNG/JPEG/WebP image under 180 KB or pick a default character.");
    }
    avatarUrl = candidate || null;
  }

  const reminderEnabled = req.body?.reminderEnabled !== undefined ? (req.body.reminderEnabled ? 1 : 0) : (current.reminder_enabled ? 1 : 0);
  let reminderTime = current.reminder_time || "20:00";
  if (req.body?.reminderTime !== undefined) {
    const candidateTime = cleanText(req.body.reminderTime, 5);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(candidateTime)) {
      return error(res, 400, "Choose a valid reminder time (HH:MM).");
    }
    reminderTime = candidateTime;
  }

  db.prepare(`UPDATE users SET display_name = ?, phone = ?, avatar_url = ?, reminder_enabled = ?, reminder_time = ?, last_active_at = ? WHERE id = ?`)
    .run(displayName, phone, avatarUrl, reminderEnabled, reminderTime, nowIso(), req.user.id);
  const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  res.json({ user: publicUser(updated) });
});

app.post("/api/account/onboarding", loadUser, (req, res) => {
  const allowedLevels = new Set(["beginner", "intermediate", "advanced"]);
  const rawLanguages = Array.isArray(req.body?.languages) ? req.body.languages : [];
  const languages = [...new Set(rawLanguages.filter((item) => item === "english" || item === "hindi"))];
  if (!languages.length) return error(res, 400, "Select at least one language.");

  const englishLevel = languages.includes("english") ? cleanText(req.body?.englishLevel, 20).toLowerCase() : null;
  const hindiLevel = languages.includes("hindi") ? cleanText(req.body?.hindiLevel, 20).toLowerCase() : null;
  if (languages.includes("english") && !allowedLevels.has(englishLevel)) {
    return error(res, 400, "Choose your English typing level.");
  }
  if (languages.includes("hindi") && !allowedLevels.has(hindiLevel)) {
    return error(res, 400, "Choose your Hindi typing level.");
  }

  const parseWpm = (val) => {
    if (val === null || val === undefined || val === "") return null;
    const num = Math.round(Number(val));
    return Number.isFinite(num) && num >= 1 && num <= 250 ? num : null;
  };
  const englishBaselineWpm = parseWpm(req.body?.englishBaselineWpm);
  const hindiBaselineWpm = parseWpm(req.body?.hindiBaselineWpm);

  if (englishLevel && ["intermediate", "advanced"].includes(englishLevel) && !englishBaselineWpm) {
    return error(res, 400, "Complete the quick English speed test to verify your level.");
  }
  if (hindiLevel && ["intermediate", "advanced"].includes(hindiLevel) && !hindiBaselineWpm) {
    return error(res, 400, "Complete the quick Hindi speed test to verify your level.");
  }

  db.prepare(`UPDATE users
    SET onboarding_completed = 1,
        preferred_languages_json = ?,
        english_level = ?,
        hindi_level = ?,
        english_baseline_wpm = ?,
        hindi_baseline_wpm = ?,
        last_active_at = ?
    WHERE id = ?`)
    .run(JSON.stringify(languages), englishLevel, hindiLevel, englishBaselineWpm, hindiBaselineWpm, nowIso(), req.user.id);

  const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  res.json({ user: publicUser(updated) });
});

app.post("/api/feedback", loadUser, (req, res) => {
  const category = cleanText(req.body?.category, 40);
  const message = cleanText(req.body?.message, 4000);
  if (!category || message.length < 10) return error(res, 400, "Choose a category and enter at least 10 characters.");
  const id = randomId();
  const now = nowIso();
  db.prepare("INSERT INTO feedback (id, user_id, category, message, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, req.user.id, category, message, now, now);
  res.status(201).json({ id, status: "open" });
});

app.post("/api/redeem", loadUser, redeemLimiter, (req, res) => {
  if (!SUBSCRIPTIONS_ENABLED) return error(res, 410, "Plans and redeem codes are currently disabled. All features are open.");
  const code = cleanText(req.body?.code, 80).toUpperCase();
  if (code.length < 10) return error(res, 400, "Enter a valid redeem code.");
  const codeHash = createHash("sha256").update(code).digest("hex");
  const redeem = db.transaction(() => {
    const row = db.prepare(`SELECT c.*, p.name AS plan_name FROM redeem_codes c
      JOIN plans p ON p.id = c.plan_id WHERE c.code_hash = ?`).get(codeHash);
    if (!row || !row.is_active) throw Object.assign(new Error("This code is invalid or inactive."), { status: 404 });
    if (row.expires_at && row.expires_at <= nowSeconds()) throw Object.assign(new Error("This code has expired."), { status: 410 });
    if (row.used_count >= row.max_uses) throw Object.assign(new Error("This code has already been fully redeemed."), { status: 410 });
    if (db.prepare("SELECT 1 FROM redemptions WHERE code_id = ? AND user_id = ?").get(row.id, req.user.id)) {
      throw Object.assign(new Error("This account has already used this code."), { status: 409 });
    }
    const now = nowSeconds();
    const existingEnd = db.prepare(`SELECT MAX(expires_at) AS end FROM (
      SELECT expires_at FROM entitlements WHERE user_id = ? AND expires_at > ?
      UNION ALL
      SELECT expires_at FROM first_week_promo_orders WHERE user_id = ? AND status = 'paid' AND expires_at > ?
    )`).get(req.user.id, now, req.user.id, now)?.end || now;
    const startsAt = Math.max(now, existingEnd);
    const expiresAt = startsAt + row.duration_days * 86400;
    const entitlementId = randomId();
    db.prepare(`INSERT INTO entitlements (id, user_id, plan_id, source, source_id, starts_at, expires_at, created_at)
      VALUES (?, ?, ?, 'redeem', ?, ?, ?, ?)`)
      .run(entitlementId, req.user.id, row.plan_id, `${row.id}:${req.user.id}`, startsAt, expiresAt, nowIso());
    db.prepare("INSERT INTO redemptions (id, code_id, user_id, entitlement_id, redeemed_at) VALUES (?, ?, ?, ?, ?)")
      .run(randomId(), row.id, req.user.id, entitlementId, nowIso());
    db.prepare("UPDATE redeem_codes SET used_count = used_count + 1 WHERE id = ?").run(row.id);
    return { planName: row.plan_name, expiresAt: new Date(expiresAt * 1000).toISOString() };
  });
  try {
    const result = redeem.immediate();
    res.json({ ok: true, ...result, user: publicUser(db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id)) });
  } catch (cause) {
    return error(res, cause.status || 400, cause.message || "Code could not be redeemed.");
  }
});

app.post("/api/billing/create-subscription", loadUser, async (req, res) => {
  if (!SUBSCRIPTIONS_ENABLED) return error(res, 410, "Subscriptions are paused while all features are open during the beta.");
  if (!gatewayReady()) return error(res, 503, "Payments are not configured yet. Ask the site administrator to add the Razorpay test/live keys and webhook secret.");
  const planId = cleanText(req.body?.planId, 80);
  const plan = db.prepare("SELECT * FROM plans WHERE id = ? AND is_active = 1").get(planId);
  if (!plan || plan.amount_paise < 100 || JSON.parse(plan.feature_flags).includes("firstWeeklyPromo")) return error(res, 404, "This paid subscription plan is unavailable.");
  const active = db.prepare(`SELECT 1 FROM subscriptions WHERE user_id = ? AND status IN ('created', 'authenticated', 'active', 'pending') LIMIT 1`).get(req.user.id);
  if (active) return error(res, 409, "You already have a subscription in progress. Check your account page.");
  try {
    const gatewayPlanId = await ensureGatewayPlan(plan);
    const gatewaySubscription = await gatewayRequest("/subscriptions", "POST", {
      plan_id: gatewayPlanId,
      total_count: plan.total_cycles,
      customer_notify: 0,
      notes: { typeforge_user_id: req.user.id, typeforge_plan_id: plan.id },
    });
    const id = randomId();
    db.prepare(`INSERT INTO subscriptions (id, user_id, plan_id, gateway_subscription_id, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(id, req.user.id, plan.id, gatewaySubscription.id, gatewaySubscription.status || "created", nowIso(), nowIso());
    res.status(201).json({
      subscriptionId: gatewaySubscription.id,
      keyId: process.env.RAZORPAY_KEY_ID,
      name: plan.name,
      amountPaise: plan.amount_paise,
      currency: plan.currency,
      period: plan.billing_period || plan.period,
      user: { name: req.user.display_name, email: req.user.email },
    });
  } catch (cause) {
    console.error("Payment subscription creation failed:", cause);
    return error(res, 502, `Payment provider could not start checkout: ${cause.message}`);
  }
});

app.post("/api/billing/create-first-week-order", loadUser, async (req, res) => {
  if (!SUBSCRIPTIONS_ENABLED) return error(res, 410, "Subscriptions are paused while all features are open during the beta.");
  if (!gatewayReady()) return error(res, 503, "Payments are not configured yet. Ask the site administrator to add the Razorpay test/live keys and webhook secret.");
  if (hasUsedFirstWeekOffer(req.user.id)) return error(res, 409, "The one-time first-week offer has already been used on this account.");
  const planId = cleanText(req.body?.planId, 80);
  const plan = db.prepare("SELECT * FROM plans WHERE id = ? AND is_active = 1").get(planId);
  if (!plan || plan.amount_paise !== 100 || (plan.billing_period || plan.period) !== "weekly" || !JSON.parse(plan.feature_flags).includes("firstWeeklyPromo")) {
    return error(res, 404, "The first-week offer is not currently available.");
  }
  const now = nowSeconds();
  db.prepare("UPDATE first_week_promo_orders SET status = 'failed', updated_at = ? WHERE user_id = ? AND status = 'created' AND checkout_expires_at <= ?")
    .run(nowIso(), req.user.id, now);
  const existing = db.prepare("SELECT * FROM first_week_promo_orders WHERE user_id = ? AND status = 'created' AND checkout_expires_at > ? ORDER BY created_at DESC LIMIT 1")
    .get(req.user.id, now);
  if (existing) {
    if (existing.plan_id !== plan.id) return error(res, 409, "Another first-week offer checkout is already open for this account. Finish it or retry after it expires.");
    return res.json({ orderId: existing.gateway_order_id, keyId: process.env.RAZORPAY_KEY_ID, name: plan.name, amountPaise: plan.amount_paise, currency: plan.currency, user: { name: req.user.display_name, email: req.user.email } });
  }
  try {
    const id = randomId();
    const expiresAt = now + 30 * 60;
    const gatewayOrder = await gatewayRequest("/orders", "POST", {
      amount: plan.amount_paise,
      currency: plan.currency,
      receipt: `fw_${randomBytes(8).toString("hex")}`,
      expire_by: expiresAt,
      notes: { typeforge_order_kind: "first_week_offer", typeforge_user_id: req.user.id, typeforge_plan_id: plan.id },
    });
    db.prepare(`INSERT INTO first_week_promo_orders
      (id, user_id, plan_id, gateway_order_id, amount_paise, currency, status, checkout_expires_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'created', ?, ?, ?)`)
      .run(id, req.user.id, plan.id, gatewayOrder.id, plan.amount_paise, plan.currency, expiresAt, nowIso(), nowIso());
    res.status(201).json({ orderId: gatewayOrder.id, keyId: process.env.RAZORPAY_KEY_ID, name: plan.name, amountPaise: plan.amount_paise, currency: plan.currency, user: { name: req.user.display_name, email: req.user.email } });
  } catch (cause) {
    console.error("First-week offer order creation failed:", cause);
    return error(res, 502, `Payment provider could not start the first-week offer: ${cause.message}`);
  }
});

app.post("/api/billing/verify-first-week-order", loadUser, async (req, res) => {
  if (!gatewayReady()) return error(res, 503, "Payments are not configured on this server.");
  const orderId = cleanText(req.body?.orderId, 120);
  const paymentId = cleanText(req.body?.paymentId, 120);
  const signature = cleanText(req.body?.signature, 128);
  const local = db.prepare("SELECT * FROM first_week_promo_orders WHERE gateway_order_id = ? AND user_id = ?").get(orderId, req.user.id);
  if (!local) return error(res, 404, "First-week checkout was not found for this account.");
  if (local.status === "paid") return res.json({ status: "paid", awaitingWebhook: false, user: publicUser(db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id)) });
  if (local.checkout_expires_at <= nowSeconds()) return error(res, 410, "This checkout expired. Start a new first-week offer checkout.");
  if (!paymentId || !/^[\da-f]{64}$/i.test(signature)) return error(res, 400, "Payment response is incomplete.");
  const expected = createHmacHex(process.env.RAZORPAY_KEY_SECRET || "", `${local.gateway_order_id}|${paymentId}`);
  if (!safeEqualHex(signature, expected)) return error(res, 400, "Payment signature could not be verified.");
  try {
    const payment = await gatewayRequest(`/payments/${encodeURIComponent(paymentId)}`);
    if (payment.order_id !== local.gateway_order_id || Number(payment.amount) !== local.amount_paise || payment.currency !== local.currency) return error(res, 400, "Payment did not match the saved first-week checkout.");
    if (payment.status !== "captured") return res.json({ status: payment.status, awaitingWebhook: true });
    const apply = db.transaction(() => applyFirstWeekPromoPayment(local, payment));
    apply();
    res.json({ status: "paid", awaitingWebhook: false, user: publicUser(db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id)) });
  } catch (cause) {
    console.error("First-week payment verification failed:", cause);
    return error(res, 502, `Payment could not be confirmed yet: ${cause.message}`);
  }
});

app.post("/api/billing/verify", loadUser, async (req, res) => {
  if (!gatewayReady()) return error(res, 503, "Payments are not configured on this server.");
  const subscriptionId = cleanText(req.body?.subscriptionId, 120);
  const paymentId = cleanText(req.body?.paymentId, 120);
  const signature = cleanText(req.body?.signature, 128);
  const local = db.prepare("SELECT * FROM subscriptions WHERE gateway_subscription_id = ? AND user_id = ?")
    .get(subscriptionId, req.user.id);
  if (!local) return error(res, 404, "Subscription checkout was not found for this account.");
  if (!/^[\da-f]{64}$/i.test(signature) || !/^[\w-]{6,120}$/.test(paymentId)) return error(res, 400, "Payment response is incomplete.");
  const expected = createHmacHex(process.env.RAZORPAY_KEY_SECRET || "", `${paymentId}|${local.gateway_subscription_id}`);
  if (!safeEqualHex(signature, expected)) return error(res, 400, "Payment signature could not be verified.");
  try {
    const remote = await gatewayRequest(`/subscriptions/${encodeURIComponent(local.gateway_subscription_id)}`);
    const remoteOwner = remote?.notes?.typeforge_user_id;
    if (remote?.id !== local.gateway_subscription_id || (remoteOwner && remoteOwner !== req.user.id)) return error(res, 400, "Payment subscription did not match this account.");
    const status = cleanText(remote.status, 40) || "authenticated";
    db.prepare("UPDATE subscriptions SET status = ?, current_start = ?, current_end = ?, updated_at = ? WHERE id = ?")
      .run(status, Number(remote.current_start) || null, Number(remote.current_end) || null, nowIso(), local.id);
    if (status === "active") {
      const updated = { ...local, status, current_start: Number(remote.current_start) || null, current_end: Number(remote.current_end) || null };
      applySubscriptionEntitlement(updated, remote);
    }
    return res.json({ status, access: entitlementFor(req.user.id), awaitingWebhook: status !== "active" });
  } catch (cause) {
    console.error("Payment verification status lookup failed:", cause);
    return error(res, 502, "The payment signature is valid, but the provider status could not be checked. Check your account again shortly.");
  }
});

app.post("/api/billing/cancel", loadUser, async (req, res) => {
  const row = db.prepare("SELECT * FROM subscriptions WHERE id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(cleanText(req.body?.subscriptionId, 80), req.user.id);
  if (!row || !["active", "authenticated", "pending"].includes(row.status)) return error(res, 404, "An active subscription was not found.");
  if (!gatewayReady()) return error(res, 503, "Payment cancellation is not configured on this server.");
  try {
    await gatewayRequest(`/subscriptions/${encodeURIComponent(row.gateway_subscription_id)}/cancel`, "POST", { cancel_at_cycle_end: 1 });
    db.prepare("UPDATE subscriptions SET cancel_at_cycle_end = 1, updated_at = ? WHERE id = ?").run(nowIso(), row.id);
    res.json({ ok: true, message: "Cancellation is scheduled for the end of the current billing cycle." });
  } catch (cause) {
    console.error("Subscription cancellation failed:", cause);
    return error(res, 502, `Payment provider could not cancel the subscription: ${cause.message}`);
  }
});

function listAegisSessions(userId) {
  return db.prepare(`SELECT payload_json FROM game_analytics_sessions
    WHERE user_id = ? AND game_id = 'aegis-orbit' ORDER BY started_at`).all(userId).flatMap((row) => {
    try {
      const session = JSON.parse(row.payload_json);
      return session && typeof session === "object" && !Array.isArray(session) ? [session] : [];
    } catch { return []; }
  });
}

function saveAegisSessions(userId, incoming) {
  const merged = mergeAegisSessions(listAegisSessions(userId), incoming);
  const transaction = db.transaction(() => {
    db.prepare("DELETE FROM game_analytics_sessions WHERE user_id = ? AND game_id = 'aegis-orbit'").run(userId);
    const insert = db.prepare(`INSERT INTO game_analytics_sessions
      (user_id, game_id, session_id, started_at, updated_at, payload_json)
      VALUES (?, 'aegis-orbit', ?, ?, ?, ?)`);
    for (const session of merged) {
      insert.run(userId, session.id, session.startedAt, session.updatedAt, JSON.stringify(session));
    }
  });
  transaction();
  return merged;
}

app.get("/api/game-analytics/aegis-orbit", loadUser, (req, res) => {
  res.json({ sessions: listAegisSessions(req.user.id) });
});

app.post("/api/game-analytics/aegis-orbit/session", loadUser, (req, res) => {
  const session = sanitizeAegisSession(req.body?.session);
  if (!session) return error(res, 400, "Invalid Aegis Orbit session.");
  saveAegisSessions(req.user.id, [session]);
  res.json({ ok: true });
});

app.post("/api/game-analytics/aegis-orbit/sync", loadUser, (req, res) => {
  const rawSessions = req.body?.sessions;
  if (!Array.isArray(rawSessions) || rawSessions.length > 50) return error(res, 400, "Invalid Aegis Orbit sync batch.");
  const sessions = rawSessions.map(sanitizeAegisSession);
  if (sessions.some((session) => !session)) return error(res, 400, "Aegis Orbit sync contains an invalid session.");
  saveAegisSessions(req.user.id, sessions);
  res.json({ ok: true, accepted: sessions.length });
});

app.delete("/api/game-analytics/aegis-orbit", loadUser, (req, res) => {
  db.prepare("DELETE FROM game_analytics_sessions WHERE user_id = ? AND game_id = 'aegis-orbit'").run(req.user.id);
  res.json({ ok: true });
});

app.post("/api/sync", loadUser, (req, res) => {
  const sessions = Array.isArray(req.body?.sessions) ? req.body.sessions.slice(0, 500) : [];
  const games = req.body?.gameProgress && typeof req.body.gameProgress === "object" ? Object.entries(req.body.gameProgress).slice(0, 100) : [];
  const operations = Array.isArray(req.body?.operations) ? req.body.operations.slice(0, 100) : [];
  const acknowledgedOperationIds = [];
  const transaction = db.transaction(() => {
    const addSession = db.prepare(`INSERT OR IGNORE INTO typing_sessions
      (id, user_id, client_id, wpm, accuracy, duration, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    for (const session of sessions) {
      const wpm = Number(session?.wpm);
      const accuracy = Number(session?.accuracy);
      const duration = Number(session?.duration);
      const completedAt = typeof session?.date === "string" && !Number.isNaN(Date.parse(session.date)) ? new Date(session.date).toISOString() : null;
      if (!completedAt || !Number.isFinite(wpm) || wpm < 0 || wpm > 500 || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100 || !Number.isInteger(duration) || duration < 1 || duration > 7200) continue;
      const clientId = cleanText(session.id, 120) || createHash("sha256").update(`${session.date}|${wpm}|${accuracy}|${duration}`).digest("hex");
      addSession.run(randomId(), req.user.id, clientId, wpm, accuracy, duration, completedAt);
    }
    const saveGame = db.prepare(`INSERT INTO game_progress
      (user_id, game_id, current_level, highest_level, total_xp, best_score, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, game_id) DO UPDATE SET
        current_level = MAX(game_progress.current_level, excluded.current_level),
        highest_level = MAX(game_progress.highest_level, excluded.highest_level),
        total_xp = MAX(game_progress.total_xp, excluded.total_xp),
        best_score = MAX(game_progress.best_score, excluded.best_score),
        updated_at = excluded.updated_at`);
    for (const [gameId, progress] of games) {
      if (!/^[\w-]{1,80}$/.test(gameId) || !progress || typeof progress !== "object") continue;
      const counts = [progress.currentLevel, progress.highestLevel, progress.totalXP, progress.bestScore].map((v) => Number.isFinite(Number(v)) ? Math.max(0, Math.min(1_000_000_000, Math.floor(Number(v)))) : 0);
      saveGame.run(req.user.id, gameId, Math.max(1, counts[0]), counts[1], counts[2], counts[3], nowIso());
    }

    const acceptOperation = db.prepare(`INSERT OR IGNORE INTO sync_operations
      (user_id, operation_id, kind, payload_json, received_at) VALUES (?, ?, ?, ?, ?)`);
    const storeSession = db.prepare(`INSERT OR IGNORE INTO typing_sessions
      (id, user_id, client_id, wpm, accuracy, duration, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const readGame = db.prepare(`SELECT current_level, highest_level, total_xp, best_score, completed_levels_json, processed_event_ids_json
      FROM game_progress WHERE user_id = ? AND game_id = ?`);
    const writeGame = db.prepare(`INSERT INTO game_progress
      (user_id, game_id, current_level, highest_level, total_xp, best_score, updated_at, completed_levels_json, processed_event_ids_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, game_id) DO UPDATE SET
        current_level = MAX(game_progress.current_level, excluded.current_level),
        highest_level = MAX(game_progress.highest_level, excluded.highest_level),
        total_xp = MAX(game_progress.total_xp, excluded.total_xp),
        best_score = MAX(game_progress.best_score, excluded.best_score),
        completed_levels_json = excluded.completed_levels_json,
        processed_event_ids_json = excluded.processed_event_ids_json,
        updated_at = excluded.updated_at`);
    const saveLesson = db.prepare(`INSERT INTO lesson_completions (user_id, lesson_id, completed_at)
      VALUES (?, ?, ?) ON CONFLICT(user_id, lesson_id) DO NOTHING`);

    for (const operation of operations) {
      const operationId = cleanText(operation?.id, 180);
      const kind = operation?.kind;
      const payload = operation?.payload;
      if (!operationId || !["typing-session", "game-progress", "lesson-completion"].includes(kind) || !payload || typeof payload !== "object" || Array.isArray(payload)) continue;

      const inserted = acceptOperation.run(req.user.id, operationId, kind, JSON.stringify(payload), nowIso());
      if (inserted.changes === 0) {
        acknowledgedOperationIds.push(operationId);
        continue;
      }

      if (kind === "typing-session") {
        const wpm = Number(payload.netWpm);
        const accuracy = Number(payload.accuracy);
        const duration = Math.floor(Number(payload.elapsedSeconds));
        const completedAt = typeof payload.completedAt === "string" && !Number.isNaN(Date.parse(payload.completedAt)) ? new Date(payload.completedAt).toISOString() : null;
        const clientId = cleanText(payload.id, 120);
        if (!clientId || !completedAt || !Number.isFinite(wpm) || wpm < 0 || wpm > 500 || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100 || !Number.isInteger(duration) || duration < 1 || duration > 7200) {
          db.prepare("DELETE FROM sync_operations WHERE user_id = ? AND operation_id = ?").run(req.user.id, operationId);
          continue;
        }
        storeSession.run(randomId(), req.user.id, clientId, wpm, accuracy, duration, completedAt);
      } else if (kind === "game-progress") {
        const gameId = cleanText(payload.gameId, 80);
        const progress = payload.progress;
        if (!gameId || !/^[\w-]{1,80}$/.test(gameId) || !progress || typeof progress !== "object" || Array.isArray(progress)) {
          db.prepare("DELETE FROM sync_operations WHERE user_id = ? AND operation_id = ?").run(req.user.id, operationId);
          continue;
        }
        const integer = (value, min = 0) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(1_000_000_000, Math.floor(Number(value)))) : min;
        const previous = readGame.get(req.user.id, gameId);
        const parseIds = (raw) => { try { const value = JSON.parse(raw || "[]"); return Array.isArray(value) ? value : []; } catch { return []; } };
        const completedLevels = [...new Set([...parseIds(previous?.completed_levels_json), ...(Array.isArray(progress.completedLevels) ? progress.completedLevels : [])].map((value) => integer(value)).filter((value) => value > 0))].sort((a, b) => a - b).slice(-500);
        const processedEventIds = [...new Set([...parseIds(previous?.processed_event_ids_json), ...(Array.isArray(progress.processedEventIds) ? progress.processedEventIds : []), operationId])].filter((value) => typeof value === "string").slice(-500);
        const currentLevel = integer(progress.currentLevel, 1);
        writeGame.run(req.user.id, gameId, currentLevel, Math.max(integer(progress.highestLevel), ...completedLevels, currentLevel), integer(progress.totalXP), integer(progress.bestScore), nowIso(), JSON.stringify(completedLevels), JSON.stringify(processedEventIds));
      } else {
        const lessonId = cleanText(payload.lessonId, 100);
        const completedAt = typeof payload.completedAt === "string" && !Number.isNaN(Date.parse(payload.completedAt)) ? new Date(payload.completedAt).toISOString() : nowIso();
        if (!lessonId || !/^[\w-]{1,100}$/.test(lessonId)) {
          db.prepare("DELETE FROM sync_operations WHERE user_id = ? AND operation_id = ?").run(req.user.id, operationId);
          continue;
        }
        saveLesson.run(req.user.id, lessonId, completedAt);
      }
      acknowledgedOperationIds.push(operationId);
    }
  });
  transaction();
  res.json({ ok: true, receivedSessions: sessions.length, receivedGames: games.length, acknowledgedOperationIds, syncedAt: nowIso() });
});

app.get("/api/sync", loadUser, (req, res) => {
  const sessions = db.prepare(`SELECT client_id AS id, wpm, accuracy, duration, completed_at AS date
    FROM typing_sessions WHERE user_id = ? ORDER BY completed_at DESC LIMIT 500`).all(req.user.id);
  const gameProgress = Object.fromEntries(db.prepare(`SELECT game_id, current_level, highest_level, total_xp, best_score, updated_at, completed_levels_json, processed_event_ids_json
    FROM game_progress WHERE user_id = ?`).all(req.user.id).map((item) => [item.game_id, {
    currentLevel: item.current_level,
    highestLevel: item.highest_level,
    totalXP: item.total_xp,
    bestScore: item.best_score,
    completedLevels: JSON.parse(item.completed_levels_json || "[]"),
    processedEventIds: JSON.parse(item.processed_event_ids_json || "[]"),
    updatedAt: item.updated_at,
  }]));
  const lessonCompletions = db.prepare("SELECT lesson_id AS lessonId, completed_at AS completedAt FROM lesson_completions WHERE user_id = ? ORDER BY completed_at").all(req.user.id);
  const typingHistory = db.prepare("SELECT payload_json FROM sync_operations WHERE user_id = ? AND kind = 'typing-session' ORDER BY received_at DESC LIMIT 500")
    .all(req.user.id).flatMap((row) => {
      try {
        const payload = JSON.parse(row.payload_json);
        return payload && typeof payload === "object" && !Array.isArray(payload) ? [payload] : [];
      } catch { return []; }
    });
  res.json({ sessions, gameProgress, lessonCompletions, typingHistory });
});

app.get(["/api/leaderboard", "/api/leaderboard/global"], loadOptionalUser, (req, res) => {
  const period = req.query.period === "week" ? "week" : "all";
  const startDate = period === "week" ? new Date(Date.now() - 7 * 86400000).toISOString() : "1970-01-01T00:00:00.000Z";
  const rows = db.prepare(`SELECT u.id AS userId, u.display_name AS displayName,
      u.avatar_url AS avatarUrl, u.english_level AS englishLevel, u.hindi_level AS hindiLevel,
      u.leaderboard_public AS leaderboardPublic, COUNT(t.id) AS sessions,
      ROUND(AVG(t.wpm)) AS averageWpm, MAX(t.wpm) AS bestWpm,
      ROUND(AVG(t.accuracy)) AS averageAccuracy
    FROM users u JOIN typing_sessions t ON t.user_id = u.id
    WHERE (u.leaderboard_public = 1 OR u.id = ?) AND u.status = 'active' AND t.completed_at >= ?
    GROUP BY u.id HAVING sessions > 0
    ORDER BY bestWpm DESC, averageAccuracy DESC, sessions DESC`).all(req.user?.id ?? "", startDate);
  const ranked = buildPracticeLeaderboard(rows.map((row) => ({ ...row, leaderboardPublic: Boolean(row.leaderboardPublic) })), req.user?.id ?? "", 25);
  res.json({ period, ...ranked });
});

app.get("/api/leaderboard/exam/:examId", (req, res) => {
  const profile = getExamProfile(db, cleanText(req.params.examId, 100));
  if (!profile) return error(res, 404, "Exam profile was not found.");
  const period = ["day", "week", "month", "all"].includes(req.query.period) ? req.query.period : "all";
  res.json({ profileId: profile.id, period, entries: getExamLeaderboard(db, profile.id, req.query) });
});

app.get("/api/leaderboard/language/:language", (req, res) => {
  const language = cleanText(req.params.language, 32).toLowerCase();
  const period = ["day", "week", "month", "all"].includes(req.query.period) ? req.query.period : "all";
  const windowMs = { day: 86400000, week: 7 * 86400000, month: 30 * 86400000 }[period];
  const since = windowMs ? new Date(Date.now() - windowMs).toISOString() : "1970-01-01T00:00:00.000Z";
  const entries = db.prepare(`SELECT u.display_name AS displayName, r.speed_measure AS speedMeasure,
      MAX(r.net_speed) AS bestSpeed, AVG(r.accuracy) AS averageAccuracy, COUNT(r.id) AS attempts
    FROM typing_results r JOIN exam_attempts a ON a.id = r.attempt_id
    JOIN exam_rule_profiles rp ON rp.id = a.rule_profile_id JOIN users u ON u.id = r.user_id
    WHERE rp.language = ? AND a.mode = 'test' AND a.status = 'submitted'
      AND r.validation_status = 'valid' AND r.qualification_status = 'qualified'
      AND u.leaderboard_public = 1 AND u.status = 'active' AND r.created_at >= ?
    GROUP BY u.id, r.speed_measure ORDER BY bestSpeed DESC, averageAccuracy DESC LIMIT 100`).all(language, since)
    .map((entry, index) => ({ rank: index + 1, ...entry }));
  res.json({ language, period, entries });
});

app.get("/api/admin/summary", loadUser, requireSuperAdmin, (_req, res) => {
  const count = (table) => db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;
  const now = nowSeconds();
  const activeSubscribers = db.prepare(`SELECT COUNT(DISTINCT user_id) AS count FROM (
    SELECT user_id FROM entitlements WHERE starts_at <= ? AND expires_at > ?
    UNION ALL
    SELECT user_id FROM first_week_promo_orders WHERE status = 'paid' AND starts_at <= ? AND expires_at > ?
  )`).get(now, now, now, now).count;
  const todayStart = `${indiaCalendarDate()}T00:00:00.000Z`;
  const typingStats = db.prepare("SELECT COUNT(*) AS total, ROUND(AVG(wpm)) AS avgWpm, ROUND(AVG(accuracy)) AS avgAccuracy FROM typing_sessions").get();
  const activeToday = db.prepare("SELECT COUNT(DISTINCT user_id) AS count FROM typing_sessions WHERE completed_at >= ?").get(todayStart).count;
  const recentUsers = db.prepare("SELECT id, display_name AS displayName, email, role, english_level AS englishLevel, hindi_level AS hindiLevel, created_at AS createdAt FROM users ORDER BY created_at DESC LIMIT 6").all();
  res.json({
    users: count("users"),
    activeSubscribers,
    openFeedback: db.prepare("SELECT COUNT(*) AS count FROM feedback WHERE status != 'resolved'").get().count,
    codes: count("redeem_codes"),
    redemptions: count("redemptions"),
    publishedExamProfiles: db.prepare("SELECT COUNT(*) AS count FROM exam_rule_profiles rp JOIN exams e ON e.id = rp.exam_id WHERE rp.is_active = 1 AND e.publication_status = 'published'").get().count,
    examAttempts: db.prepare("SELECT COUNT(*) AS count FROM exam_attempts").get().count,
    examParticipants: db.prepare("SELECT COUNT(DISTINCT user_id) AS count FROM exam_attempts WHERE status = 'submitted'").get().count,
    publishedPassages: db.prepare("SELECT COUNT(*) AS count FROM passages WHERE publication_status = 'published' AND review_status = 'approved'").get().count,
    dailyTests: db.prepare("SELECT COUNT(*) AS count FROM daily_tests WHERE publication_status IN ('published', 'scheduled')").get().count,
    typingSessions: typingStats?.total || 0,
    avgWpm: typingStats?.avgWpm || 0,
    avgAccuracy: typingStats?.avgAccuracy || 0,
    activeToday,
    announcements: db.prepare("SELECT COUNT(*) AS count FROM site_announcements WHERE active = 1").get().count,
    recentUsers,
    paymentsConfigured: SUBSCRIPTIONS_ENABLED && gatewayReady(),
  });
});

app.get("/api/admin/exams", loadUser, requireAdmin, (_req, res) => {
  const profiles = db.prepare(`
    SELECT rp.id AS profile_id, rp.exam_id, rp.stage_name, rp.language, rp.typing_mode,
      rp.verification_status, rp.active_version, e.slug, e.name AS exam_name, e.state,
      e.publication_status, o.name AS organization, ep.name AS post_name,
      ec.cycle_label, rv.publication_status AS rule_publication_status,
      rv.verification_status AS rule_verification_status, rv.source_url, rv.version,
      rv.id AS rule_version_id
    FROM exam_rule_profiles rp
    JOIN exams e ON e.id = rp.exam_id
    JOIN exam_organizations o ON o.id = e.organization_id
    JOIN exam_posts ep ON ep.id = rp.post_id
    JOIN exam_cycles ec ON ec.id = rp.cycle_id
    LEFT JOIN exam_rule_versions rv ON rv.profile_id = rp.id AND rv.version = COALESCE(rp.active_version, (SELECT MAX(v.version) FROM exam_rule_versions v WHERE v.profile_id = rp.id))
    ORDER BY e.updated_at DESC, e.name COLLATE NOCASE, ep.name COLLATE NOCASE LIMIT 500
  `).all();
  res.json({ profiles });
});

app.post("/api/admin/exams", loadUser, requireAdmin, (req, res) => {
  const organizationName = cleanText(req.body?.organization?.name, 120);
  const organizationSlug = safeSlug(req.body?.organization?.slug);
  const organizationUrl = req.body?.organization?.homepageUrl ? safeHttpUrl(req.body.organization.homepageUrl) : null;
  const examName = cleanText(req.body?.exam?.name, 160);
  const examSlug = safeSlug(req.body?.exam?.slug);
  const state = cleanText(req.body?.exam?.state, 80);
  const description = cleanText(req.body?.exam?.description, 1200);
  const categoryName = cleanText(req.body?.exam?.category, 100);
  const categorySlug = categoryName ? safeSlug(req.body?.exam?.categorySlug || categoryName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")) : "";
  const postName = cleanText(req.body?.post?.name, 160);
  const postSlug = safeSlug(req.body?.post?.slug || postName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
  const cycleLabel = cleanText(req.body?.cycle?.label, 80);
  const notificationDate = cleanText(req.body?.cycle?.notificationDate, 32);
  const stageName = cleanText(req.body?.profile?.stageName, 100);
  const language = cleanText(req.body?.profile?.language, 32).toLowerCase();
  const typingMode = cleanText(req.body?.profile?.typingMode, 40).toLowerCase();
  const sourceUrl = safeHttpUrl(req.body?.rule?.sourceUrl);
  const sourceTitle = cleanText(req.body?.rule?.sourceTitle || `${examName} ${cycleLabel} notification`, 200);
  const ruleConfiguration = parseRuleConfiguration(req.body?.rule?.configuration);
  const effectiveAt = cleanText(req.body?.rule?.effectiveAt, 32) || null;
  const expiresAt = cleanText(req.body?.rule?.expiresAt, 32) || null;
  if (organizationName.length < 2 || !organizationSlug || !examSlug || examName.length < 2 || state.length < 2
    || postName.length < 2 || !postSlug || cycleLabel.length < 2 || stageName.length < 2
    || language.length < 2 || !typingMode || !sourceUrl || !ruleConfiguration
    || (categoryName && !categorySlug)
    || (req.body?.organization?.homepageUrl && !organizationUrl)
    || (notificationDate && !/^\d{4}-\d{2}-\d{2}$/.test(notificationDate))
    || (effectiveAt && Number.isNaN(Date.parse(effectiveAt))) || (expiresAt && Number.isNaN(Date.parse(expiresAt)))) {
    return error(res, 400, "Complete the organization, exam, post, recruitment cycle, language, stage, official source URL, and valid rule configuration.");
  }
  const allowedLanguages = new Set(["english", "hindi"]);
  if (!allowedLanguages.has(language) && !/^[a-z][a-z0-9-]{1,30}$/.test(language)) return error(res, 400, "Enter a supported language code.");

  const examId = randomId();
  const profileId = randomId();
  const ruleVersionId = randomId();
  const notificationId = randomId();
  const postId = randomId();
  const cycleId = randomId();
  const categoryId = categoryName ? randomId() : null;
  const now = nowIso();
  const create = db.transaction(() => {
    let organization = db.prepare("SELECT id FROM exam_organizations WHERE slug = ?").get(organizationSlug);
    if (!organization) {
      const id = randomId();
      db.prepare("INSERT INTO exam_organizations (id, slug, name, homepage_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
        .run(id, organizationSlug, organizationName, organizationUrl, now, now);
      organization = { id };
    }
    let category = null;
    if (categoryName) {
      category = db.prepare("SELECT id FROM exam_categories WHERE slug = ?").get(categorySlug);
      if (!category) {
        db.prepare("INSERT INTO exam_categories (id, slug, name, created_at) VALUES (?, ?, ?, ?)")
          .run(categoryId, categorySlug, categoryName, now);
        category = { id: categoryId };
      }
    }
    db.prepare(`INSERT INTO exams (id, organization_id, category_id, slug, name, state, description, publication_status, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`).run(examId, organization.id, category?.id || null, examSlug, examName, state, description, req.user.id, now, now);
    db.prepare("INSERT INTO exam_posts (id, exam_id, slug, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(postId, examId, postSlug, postName, now, now);
    db.prepare(`INSERT INTO exam_notifications (id, organization_id, title, official_url, notification_date, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(notificationId, organization.id, sourceTitle, sourceUrl, notificationDate || null, req.user.id, now, now);
    db.prepare(`INSERT INTO exam_cycles (id, post_id, cycle_label, notification_date, notification_id, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'under-verification', ?, ?)`).run(cycleId, postId, cycleLabel, notificationDate || null, notificationId, now, now);
    db.prepare(`INSERT INTO exam_sources (id, exam_id, notification_id, source_role, created_at)
      VALUES (?, ?, ?, 'notification', ?)`).run(randomId(), examId, notificationId, now);
    db.prepare(`INSERT INTO exam_rule_profiles (id, exam_id, post_id, cycle_id, stage_name, language, typing_mode, verification_status, active_version, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'under-verification', NULL, ?, ?, ?)`).run(profileId, examId, postId, cycleId, stageName, language, typingMode, req.user.id, now, now);
    db.prepare(`INSERT INTO exam_rule_versions (id, profile_id, version, effective_at, expires_at, rule_config_json, source_url, source_document_id, verification_status, publication_status, created_by, created_at)
      VALUES (?, ?, 1, ?, ?, ?, ?, ?, 'under-verification', 'pending-review', ?, ?)`).run(ruleVersionId, profileId, effectiveAt, expiresAt, ruleConfiguration, sourceUrl, notificationId, req.user.id, now);
  });
  try { create(); } catch (cause) {
    if (String(cause?.code).includes("CONSTRAINT")) return error(res, 409, "An exam, organization, category, or cycle with these details already exists. Check the slug and try again.");
    throw cause;
  }
  audit(req.user.id, "exam.profile_created", "exam-profile", profileId, { examId, examSlug, profileLanguage: language, ruleVersionId, publicationStatus: "draft" });
  res.status(201).json({ examId, profileId, ruleVersionId, publicationStatus: "draft", verificationStatus: "under-verification" });
});

app.patch("/api/admin/exams/:id", loadUser, requireAdmin, (req, res) => {
  const id = cleanText(req.params.id, 100);
  const exam = db.prepare("SELECT * FROM exams WHERE id = ?").get(id);
  if (!exam) return error(res, 404, "Exam was not found.");
  const name = cleanText(req.body?.name ?? exam.name, 160);
  const state = cleanText(req.body?.state ?? exam.state, 80);
  const description = cleanText(req.body?.description ?? exam.description, 1200);
  const publicationStatus = req.body?.publicationStatus ?? exam.publication_status;
  if (name.length < 2 || state.length < 2 || !["draft", "published", "archived"].includes(publicationStatus)) return error(res, 400, "Enter a valid exam name, state, description, and publication status.");
  db.prepare("UPDATE exams SET name = ?, state = ?, description = ?, publication_status = ?, updated_at = ? WHERE id = ?")
    .run(name, state, description, publicationStatus, nowIso(), id);
  audit(req.user.id, "exam.updated", "exam", id, { publicationStatus });
  res.json({ ok: true, examId: id, publicationStatus });
});

app.patch("/api/admin/exams/profiles/:profileId", loadUser, requireAdmin, (req, res) => {
  const profileId = cleanText(req.params.profileId, 100);
  const profile = db.prepare(`SELECT rp.*, e.name AS exam_name, e.state, e.description, e.publication_status
    FROM exam_rule_profiles rp JOIN exams e ON e.id = rp.exam_id WHERE rp.id = ?`).get(profileId);
  if (!profile) return error(res, 404, "Exam profile was not found.");
  const examName = cleanText(req.body?.examName ?? profile.exam_name, 160);
  const state = cleanText(req.body?.state ?? profile.state, 80);
  const stageName = cleanText(req.body?.stageName ?? profile.stage_name, 100);
  const language = cleanText(req.body?.language ?? profile.language, 32).toLowerCase();
  const typingMode = cleanText(req.body?.typingMode ?? profile.typing_mode, 40).toLowerCase();
  const publicationStatus = req.body?.publicationStatus ?? profile.publication_status;
  const verificationStatus = req.body?.verificationStatus ?? profile.verification_status;
  if (examName.length < 2 || state.length < 2 || stageName.length < 2 || !language || !typingMode
    || !["draft", "published", "archived"].includes(publicationStatus)
    || !["under-verification", "verified", "deprecated"].includes(verificationStatus)) {
    return error(res, 400, "Enter valid exam profile details and statuses.");
  }
  const now = nowIso();
  const update = db.transaction(() => {
    db.prepare("UPDATE exams SET name = ?, state = ?, publication_status = ?, updated_at = ? WHERE id = ?")
      .run(examName, state, publicationStatus, now, profile.exam_id);
    db.prepare("UPDATE exam_rule_profiles SET stage_name = ?, language = ?, typing_mode = ?, verification_status = ?, updated_at = ? WHERE id = ?")
      .run(stageName, language, typingMode, verificationStatus, now, profileId);
  });
  update();
  audit(req.user.id, "exam.profile_edited", "exam-profile", profileId, { examName, state, publicationStatus, verificationStatus });
  res.json({ ok: true, profileId });
});

app.delete("/api/admin/exams/profiles/:profileId", loadUser, requireAdmin, (req, res) => {
  const profileId = cleanText(req.params.profileId, 100);
  const profile = db.prepare("SELECT id, exam_id FROM exam_rule_profiles WHERE id = ?").get(profileId);
  if (!profile) return error(res, 404, "Exam profile was not found.");
  const remove = db.transaction(() => {
    db.prepare("UPDATE exams SET publication_status = 'archived', updated_at = ? WHERE id = ?").run(nowIso(), profile.exam_id);
    db.prepare("UPDATE exam_rule_profiles SET is_active = 0, updated_at = ? WHERE id = ?").run(nowIso(), profileId);
  });
  remove();
  audit(req.user.id, "exam.profile_archived", "exam-profile", profileId, {});
  res.json({ ok: true });
});

app.post("/api/admin/exams/:id/rules", loadUser, requireAdmin, (req, res) => {
  const profileId = cleanText(req.params.id, 100);
  const profile = db.prepare(`SELECT rp.id, rp.exam_id, rp.active_version, o.id AS organization_id
    FROM exam_rule_profiles rp JOIN exams e ON e.id = rp.exam_id
    JOIN exam_organizations o ON o.id = e.organization_id WHERE rp.id = ?`).get(profileId);
  if (!profile) return error(res, 404, "Exam rule profile was not found.");
  const sourceUrl = safeHttpUrl(req.body?.sourceUrl);
  const sourceTitle = cleanText(req.body?.sourceTitle, 200) || "Revised official exam notification";
  const configuration = parseRuleConfiguration(req.body?.configuration);
  const notificationDate = cleanText(req.body?.notificationDate, 32);
  const effectiveAt = cleanText(req.body?.effectiveAt, 32) || null;
  const expiresAt = cleanText(req.body?.expiresAt, 32) || null;
  if (!sourceUrl || !configuration || (notificationDate && !/^\d{4}-\d{2}-\d{2}$/.test(notificationDate))
    || (effectiveAt && Number.isNaN(Date.parse(effectiveAt))) || (expiresAt && Number.isNaN(Date.parse(expiresAt)))) return error(res, 400, "Attach an official HTTP(S) source and a valid rule configuration before creating a version.");
  const nextVersion = db.prepare("SELECT COALESCE(MAX(version), 0) + 1 AS version FROM exam_rule_versions WHERE profile_id = ?").get(profileId).version;
  const versionId = randomId();
  const notificationId = randomId();
  const now = nowIso();
  const create = db.transaction(() => {
    db.prepare(`INSERT INTO exam_notifications (id, organization_id, title, official_url, notification_date, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(notificationId, profile.organization_id, sourceTitle, sourceUrl, notificationDate || null, req.user.id, now, now);
    db.prepare("INSERT OR IGNORE INTO exam_sources (id, exam_id, notification_id, source_role, created_at) VALUES (?, ?, ?, 'amendment', ?)")
      .run(randomId(), profile.exam_id, notificationId, now);
    db.prepare(`INSERT INTO exam_rule_versions (id, profile_id, version, effective_at, expires_at, rule_config_json, source_url, source_document_id, verification_status, publication_status, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'under-verification', 'pending-review', ?, ?)`).run(versionId, profileId, nextVersion, effectiveAt, expiresAt, configuration, sourceUrl, notificationId, req.user.id, now);
  });
  create();
  audit(req.user.id, "exam.rules_version_created", "exam-rule-version", versionId, { profileId, version: nextVersion });
  res.status(201).json({ profileId, ruleVersionId: versionId, version: nextVersion, publicationStatus: "pending-review" });
});

app.post("/api/admin/rules/:id/approve", loadUser, requireAdmin, (req, res) => {
  const rule = db.prepare("SELECT * FROM exam_rule_versions WHERE id = ?").get(cleanText(req.params.id, 100));
  if (!rule) return error(res, 404, "Rule version was not found.");
  let validConfiguration = null;
  try { validConfiguration = parseRuleConfiguration(JSON.parse(rule.rule_config_json)); } catch { validConfiguration = null; }
  if (rule.publication_status !== "pending-review" || !safeHttpUrl(rule.source_url) || !validConfiguration) return error(res, 409, "Only a valid rule version with an official source in pending review can be approved.");
  const now = nowIso();
  db.prepare(`UPDATE exam_rule_versions SET verification_status = 'verified', publication_status = 'approved',
    reviewer_id = ?, reviewer_note = ?, approved_by = ?, approved_at = ? WHERE id = ?`)
    .run(req.user.id, cleanText(req.body?.note, 1000), req.user.id, now, rule.id);
  audit(req.user.id, "exam.rules_approved", "exam-rule-version", rule.id, { profileId: rule.profile_id, version: rule.version });
  res.json({ ok: true, ruleVersionId: rule.id, publicationStatus: "approved" });
});

app.post("/api/admin/rules/:id/publish", loadUser, requireAdmin, (req, res) => {
  const rule = db.prepare("SELECT * FROM exam_rule_versions WHERE id = ?").get(cleanText(req.params.id, 100));
  if (!rule) return error(res, 404, "Rule version was not found.");
  if (rule.publication_status !== "approved" || rule.verification_status !== "verified") return error(res, 409, "Approve and verify this rule version before publishing it.");
  if (rule.effective_at && Date.parse(rule.effective_at) > Date.now()) return error(res, 409, "This rule version has a future effective date and cannot be activated yet.");
  if (rule.expires_at && Date.parse(rule.expires_at) <= Date.now()) return error(res, 409, "This rule version has expired and cannot be activated.");
  const now = nowIso();
  const publish = db.transaction(() => {
    db.prepare("UPDATE exam_rule_versions SET publication_status = 'published', published_at = ? WHERE id = ?").run(now, rule.id);
    db.prepare("UPDATE exam_rule_profiles SET active_version = ?, verification_status = 'verified', updated_at = ? WHERE id = ?").run(rule.version, now, rule.profile_id);
  });
  publish();
  audit(req.user.id, "exam.rules_published", "exam-rule-version", rule.id, { profileId: rule.profile_id, version: rule.version });
  res.json({ ok: true, ruleVersionId: rule.id, activeVersion: rule.version, publicationStatus: "published" });
});

app.get("/api/admin/exams/rule-overrides", loadUser, requireAdmin, (_req, res) => {
  const rows = db.prepare("SELECT * FROM exam_rule_overrides ORDER BY updated_at DESC").all();
  res.json({
    overrides: rows.map(mapExamRuleOverride),
    aiConfigured: isAiVerificationConfigured(),
  });
});

app.put("/api/admin/exams/rule-overrides/:presetId", loadUser, requireAdmin, (req, res) => {
  const presetId = safeSlug(req.params.presetId);
  if (!presetId) return error(res, 400, "Invalid exam identifier.");
  const body = req.body ?? {};
  const examName = cleanText(body.examName, 160);
  const conductingBody = cleanText(body.conductingBody, 160);
  const category = cleanText(body.category, 80);
  const state = cleanText(body.state, 80);
  const language = cleanText(body.language, 40) || "english";
  const targetSpeedWpm = Number(body.targetSpeedWpm);
  const hindiTargetWpm = body.hindiTargetWpm === null || body.hindiTargetWpm === "" || body.hindiTargetWpm === undefined
    ? null
    : Number(body.hindiTargetWpm);
  const durationMinutes = Number(body.durationMinutes);
  const targetKeystrokes = body.targetKeystrokes === null || body.targetKeystrokes === "" || body.targetKeystrokes === undefined
    ? null
    : Math.round(Number(body.targetKeystrokes));
  const minAccuracyPercent = body.minAccuracyPercent === null || body.minAccuracyPercent === "" || body.minAccuracyPercent === undefined
    ? null
    : Number(body.minAccuracyPercent);
  const backspacePolicy = ["Allowed", "Limited (Counted)", "Disabled"].includes(body.backspacePolicy)
    ? body.backspacePolicy
    : "Allowed";
  const wordHighlightAllowed = body.wordHighlightAllowed ? 1 : 0;
  const errorRuleLabel = cleanText(body.errorRuleLabel, 220);
  const sourceUrl = body.sourceUrl ? safeHttpUrl(cleanText(body.sourceUrl, 500)) : "";
  const notes = cleanText(body.notes, 1000);
  const verificationStatus = ["verified", "under-verification", "needs-update"].includes(body.verificationStatus)
    ? body.verificationStatus
    : "under-verification";

  if (examName.length < 2) return error(res, 400, "Enter a valid exam name.");
  if (!Number.isFinite(targetSpeedWpm) || targetSpeedWpm < 5 || targetSpeedWpm > 150) {
    return error(res, 400, "Target speed must be between 5 and 150 WPM.");
  }
  if (hindiTargetWpm !== null && (!Number.isFinite(hindiTargetWpm) || hindiTargetWpm < 5 || hindiTargetWpm > 150)) {
    return error(res, 400, "Hindi target speed must be between 5 and 150 WPM.");
  }
  if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 60) {
    return error(res, 400, "Duration must be between 1 and 60 minutes.");
  }
  if (targetKeystrokes !== null && (!Number.isFinite(targetKeystrokes) || targetKeystrokes < 50 || targetKeystrokes > 50000)) {
    return error(res, 400, "Target keystrokes must be between 50 and 50,000.");
  }
  if (minAccuracyPercent !== null && (!Number.isFinite(minAccuracyPercent) || minAccuracyPercent < 50 || minAccuracyPercent > 100)) {
    return error(res, 400, "Minimum accuracy must be between 50% and 100%.");
  }
  if (body.sourceUrl && !sourceUrl) return error(res, 400, "Official source URL must start with http:// or https://.");

  const aiVerdict = ["accurate", "needs_review", "mismatch"].includes(body.aiVerdict) ? body.aiVerdict : null;
  const aiConfidence = Number.isFinite(Number(body.aiConfidence)) ? Math.max(0, Math.min(100, Math.round(Number(body.aiConfidence)))) : null;
  const aiSummary = body.aiSummary ? cleanText(body.aiSummary, 1000) : null;
  const aiCheckedAt = body.aiCheckedAt && !Number.isNaN(Date.parse(String(body.aiCheckedAt))) ? String(body.aiCheckedAt) : null;
  const now = nowIso();

  db.prepare(`
    INSERT INTO exam_rule_overrides (
      preset_id, exam_name, conducting_body, category, state, language,
      target_speed_wpm, hindi_target_wpm, duration_minutes, target_keystrokes,
      min_accuracy_percent, backspace_policy, word_highlight_allowed,
      error_rule_label, source_url, notes, verification_status,
      ai_verdict, ai_confidence, ai_summary, ai_checked_at, updated_by, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(preset_id) DO UPDATE SET
      exam_name = excluded.exam_name,
      conducting_body = excluded.conducting_body,
      category = excluded.category,
      state = excluded.state,
      language = excluded.language,
      target_speed_wpm = excluded.target_speed_wpm,
      hindi_target_wpm = excluded.hindi_target_wpm,
      duration_minutes = excluded.duration_minutes,
      target_keystrokes = excluded.target_keystrokes,
      min_accuracy_percent = excluded.min_accuracy_percent,
      backspace_policy = excluded.backspace_policy,
      word_highlight_allowed = excluded.word_highlight_allowed,
      error_rule_label = excluded.error_rule_label,
      source_url = excluded.source_url,
      notes = excluded.notes,
      verification_status = excluded.verification_status,
      ai_verdict = COALESCE(excluded.ai_verdict, exam_rule_overrides.ai_verdict),
      ai_confidence = COALESCE(excluded.ai_confidence, exam_rule_overrides.ai_confidence),
      ai_summary = COALESCE(excluded.ai_summary, exam_rule_overrides.ai_summary),
      ai_checked_at = COALESCE(excluded.ai_checked_at, exam_rule_overrides.ai_checked_at),
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at
  `).run(
    presetId, examName, conductingBody, category, state, language,
    targetSpeedWpm, hindiTargetWpm, durationMinutes, targetKeystrokes,
    minAccuracyPercent, backspacePolicy, wordHighlightAllowed,
    errorRuleLabel, sourceUrl, notes, verificationStatus,
    aiVerdict, aiConfidence, aiSummary, aiCheckedAt, req.user.id, now,
  );
  const saved = db.prepare("SELECT * FROM exam_rule_overrides WHERE preset_id = ?").get(presetId);
  audit(req.user.id, "exam.rule_override_saved", "exam_rule_override", presetId, { targetSpeedWpm, durationMinutes, verificationStatus });
  res.json({ override: mapExamRuleOverride(saved) });
});

app.delete("/api/admin/exams/rule-overrides/:presetId", loadUser, requireAdmin, (req, res) => {
  const presetId = safeSlug(req.params.presetId);
  if (!presetId) return error(res, 400, "Invalid exam identifier.");
  db.prepare("DELETE FROM exam_rule_overrides WHERE preset_id = ?").run(presetId);
  audit(req.user.id, "exam.rule_override_reset", "exam_rule_override", presetId, {});
  res.json({ ok: true });
});

app.post("/api/admin/exams/rules/ai-verify", loadUser, requireAdmin, examRuleCheckLimiter, async (req, res) => {
  if (!isAiVerificationConfigured()) {
    return error(res, 503, "AI verification needs GEMINI_API_KEY configured in the server environment secrets.");
  }
  const body = req.body ?? {};
  const examName = cleanText(body.examName, 160);
  const targetSpeedWpm = Number(body.targetSpeedWpm);
  const durationMinutes = Number(body.durationMinutes);
  if (examName.length < 2 || !Number.isFinite(targetSpeedWpm) || !Number.isFinite(durationMinutes)) {
    return error(res, 400, "Provide exam name, target speed, and duration before running AI verification.");
  }
  try {
    const verification = await verifyExamRulesWithAi({
      examName,
      conductingBody: cleanText(body.conductingBody, 160),
      category: cleanText(body.category, 80),
      state: cleanText(body.state, 80),
      language: cleanText(body.language, 40),
      targetSpeedWpm,
      hindiTargetWpm: body.hindiTargetWpm ? Number(body.hindiTargetWpm) : null,
      durationMinutes,
      targetKeystrokes: body.targetKeystrokes ? Number(body.targetKeystrokes) : null,
      minAccuracyPercent: body.minAccuracyPercent ? Number(body.minAccuracyPercent) : null,
      backspacePolicy: cleanText(body.backspacePolicy, 40),
      wordHighlightAllowed: Boolean(body.wordHighlightAllowed),
      errorRuleLabel: cleanText(body.errorRuleLabel, 220),
      sourceUrl: cleanText(body.sourceUrl, 500),
      notes: cleanText(body.notes, 1000),
    });
    audit(req.user.id, "exam.rules_ai_verified", "exam_rule", safeSlug(body.presetId) || "custom", {
      verdict: verification.verdict,
      confidence: verification.confidence,
    });
    res.json({ verification });
  } catch (cause) {
    const status = typeof cause?.status === "number" ? cause.status : 502;
    return error(res, status, cause instanceof Error ? cause.message : "AI verification could not be completed.");
  }
});

app.get("/api/admin/passages", loadUser, requireAdmin, (_req, res) => {
  const passages = db.prepare(`SELECT p.id, p.title, p.language, p.difficulty, p.exam_difficulty AS examDifficulty,
      COALESCE((SELECT pc.name FROM passage_category_assignments pca JOIN passage_categories pc ON pc.id = pca.category_id WHERE pca.passage_id = p.id ORDER BY pc.name LIMIT 1), 'Other Categories') AS examCategory,
      p.format, p.source_type AS sourceType,
      p.source_url AS sourceUrl, p.usage_rights AS usageRights, p.review_status AS reviewStatus,
      p.publication_status AS publicationStatus, p.word_count AS wordCount, p.created_at AS createdAt,
      (SELECT COUNT(*) FROM passage_exposure_history h WHERE h.passage_id = p.id) AS uses
    FROM passages p ORDER BY p.created_at DESC LIMIT 500`).all();
  res.json({ passages });
});

app.post("/api/admin/passages", loadUser, requireAdmin, (req, res) => {
  const title = cleanText(req.body?.title, 160);
  const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
  const language = cleanText(req.body?.language, 32).toLowerCase();
  const examDifficulty = examPassageDifficulties.includes(req.body?.examDifficulty)
    ? req.body.examDifficulty
    : req.body?.difficulty === "expert" ? "Hard" : req.body?.difficulty === "intermediate" ? "Moderate" : "Exam Standard";
  const difficulty = legacyPassageDifficulty(examDifficulty);
  const examCategory = cleanText(req.body?.examCategory, 80);
  const format = cleanText(req.body?.format, 40) || "paragraph";
  const sourceType = req.body?.sourceType;
  const sourceUrl = req.body?.sourceUrl ? safeHttpUrl(req.body.sourceUrl) : null;
  const sourceLabel = cleanText(req.body?.sourceLabel, 120);
  const usageRights = req.body?.usageRights;
  const keyboardLayout = cleanText(req.body?.keyboardLayout, 80) || null;
  const fontFamily = cleanText(req.body?.fontFamily, 80) || null;
  const profileIds = Array.isArray(req.body?.profileIds) ? req.body.profileIds.slice(0, 20).map((id) => cleanText(id, 100)) : [];
  const sourceTypes = new Set(["official-previous-year", "official-sample", "editorial", "learning", "admin-created", "community"]);
  const rightsOptions = new Set(["original", "permission", "public-domain", "licensed", "unknown"]);
  if (title.length < 2 || content.length < 50 || content.length > 20000 || language.length < 2
    || !examPassageDifficulties.includes(examDifficulty)
    || (examCategory && !examPassageCategories.includes(examCategory))
    || !sourceTypes.has(sourceType) || !rightsOptions.has(usageRights) || (req.body?.sourceUrl && !sourceUrl)
    || (usageRights !== "unknown" && req.body?.rightsConfirmed !== true)
    || (["official-previous-year", "official-sample"].includes(sourceType) && !sourceUrl)
    || new Set(profileIds).size !== profileIds.length) return error(res, 400, "Check the passage title, length, language, difficulty, source, rights and exam assignments.");
  const mappings = profileIds.length ? db.prepare(`SELECT id, language FROM exam_rule_profiles WHERE id IN (${profileIds.map(() => "?").join(",")})`).all(...profileIds) : [];
  if (mappings.length !== profileIds.length || mappings.some((profile) => profile.language !== language)) return error(res, 400, "Each assigned exam profile must exist and use the passage language.");
  const passageId = randomId();
  const sourceId = randomId();
  const now = nowIso();
  const metrics = passageMetrics(content);
  const insert = db.transaction(() => {
    db.prepare(`INSERT INTO passages (id, title, content, language, difficulty, exam_difficulty, format, word_count, character_count,
      grapheme_count, keystroke_count, font_family, keyboard_layout, source_type, source_url, usage_rights,
      review_status, publication_status, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'draft', ?, ?, ?)`)
      .run(passageId, title, metrics.content, language, difficulty, examDifficulty, format, metrics.wordCount, metrics.characterCount,
        metrics.graphemeCount, Number.isInteger(Number(req.body?.keystrokeCount)) ? Number(req.body.keystrokeCount) : null,
        fontFamily, keyboardLayout, sourceType, sourceUrl, usageRights, req.user.id, now, now);
    if (sourceUrl || sourceLabel) db.prepare(`INSERT INTO passage_sources (id, passage_id, source_url, source_label, rights_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run(sourceId, passageId, sourceUrl, sourceLabel, usageRights, now);
    if (examCategory) {
      const categoryId = db.prepare("SELECT id FROM passage_categories WHERE name = ?").get(examCategory)?.id;
      if (categoryId) db.prepare("INSERT OR IGNORE INTO passage_category_assignments (passage_id, category_id) VALUES (?, ?)").run(passageId, categoryId);
    }
    const map = db.prepare("INSERT INTO passage_exam_mappings (passage_id, rule_profile_id, mapping_type, created_at) VALUES (?, ?, 'pattern-practice', ?)");
    for (const profileId of profileIds) map.run(passageId, profileId, now);
  });
  insert();
  audit(req.user.id, "passage.created", "passage", passageId, { language, examCategory, examDifficulty, sourceType, assignedProfiles: profileIds.length });
  res.status(201).json({ id: passageId, examCategory, examDifficulty, reviewStatus: "pending", publicationStatus: "draft", ...metrics, graphemeCount: metrics.graphemeCount });
});

app.post("/api/admin/passages/fetch-free", loadUser, requireAdmin, freePassageLimiter, async (req, res) => {
  const language = cleanText(req.body?.language, 16).toLowerCase();
  const examCategory = cleanText(req.body?.examCategory, 80);
  const topic = cleanText(req.body?.topic, 120);
  if (!["english", "hindi"].includes(language) || !examPassageCategories.includes(examCategory)) return error(res, 400, "Choose an exam category and a supported language.");
  try {
    const fetched = await fetchWikipediaPassage({ language, examCategory, topic });
    const passageId = randomId();
    const sourceUrl = safeHttpUrl(fetched.sourceUrl);
    if (!sourceUrl) throw new Error("Wikipedia did not return a safe source link.");
    const now = nowIso();
    const metrics = passageMetrics(fetched.content);
    const categoryId = db.prepare("SELECT id FROM passage_categories WHERE name = ?").get(examCategory)?.id;
    const insert = db.transaction(() => {
      db.prepare(`INSERT INTO passages (id, title, content, language, difficulty, exam_difficulty, format, word_count,
        character_count, grapheme_count, source_type, source_url, usage_rights, review_status, publication_status,
        created_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'advanced', ?, 'paragraph', ?, ?, ?, 'editorial', ?, 'licensed', 'pending', 'draft', ?, ?, ?)`)
        .run(passageId, fetched.title, metrics.content, language, fetched.difficulty, metrics.wordCount,
          metrics.characterCount, metrics.graphemeCount, sourceUrl, req.user.id, now, now);
      db.prepare(`INSERT INTO passage_sources (id, passage_id, source_url, source_label, rights_status, created_at)
        VALUES (?, ?, ?, ?, 'licensed', ?)`).run(randomId(), passageId, sourceUrl, fetched.source, now);
      if (categoryId) db.prepare("INSERT INTO passage_category_assignments (passage_id, category_id) VALUES (?, ?)").run(passageId, categoryId);
    });
    insert();
    audit(req.user.id, "passage.wikipedia_fetched", "passage", passageId, { language, examCategory, wordCount: metrics.wordCount });
    return res.status(201).json({
      passage: { id: passageId, title: fetched.title, content: metrics.content, language, examCategory, difficulty: fetched.difficulty, wordCount: metrics.wordCount, source: fetched.source, sourceUrl, reviewStatus: "pending", publicationStatus: "draft" },
      fallback: false,
      message: "Fetched from Wikipedia and saved as an attributed draft. Review its source and rights before publishing.",
    });
  } catch (cause) {
    const fallback = db.prepare(`${publicPracticePassageQuery()} AND p.language = ?
      AND EXISTS (SELECT 1 FROM passage_category_assignments pca JOIN passage_categories pc ON pc.id = pca.category_id WHERE pca.passage_id = p.id AND pc.name = ?)
      ORDER BY p.id LIMIT 1`).get(language, examCategory);
    if (!fallback) return error(res, 503, cause instanceof Error ? `${cause.message} No matching local passage was found.` : "Wikipedia is unavailable and no local passage was found.");
    res.json({ passage: fallback, fallback: true, message: "Wikipedia is unavailable; showing a curated local passage instead." });
  }
});

app.patch("/api/admin/passages/:id", loadUser, requireAdmin, (req, res) => {
  const id = cleanText(req.params.id, 100);
  const passage = db.prepare("SELECT * FROM passages WHERE id = ?").get(id);
  if (!passage) return error(res, 404, "Passage was not found.");
  if (passage.publication_status === "published") return error(res, 409, "Published passage text is pinned by prior attempts. Archive it and create a new passage version instead.");
  const title = cleanText(req.body?.title ?? passage.title, 160);
  const content = typeof req.body?.content === "string" ? req.body.content.trim() : passage.content;
  const language = cleanText(req.body?.language ?? passage.language, 32).toLowerCase();
  const difficulty = req.body?.difficulty ?? passage.difficulty;
  const sourceUrl = req.body?.sourceUrl === undefined ? passage.source_url : safeHttpUrl(req.body.sourceUrl);
  const usageRights = req.body?.usageRights ?? passage.usage_rights;
  if (title.length < 2 || content.length < 50 || content.length > 20000 || language.length < 2
    || !["beginner", "intermediate", "advanced", "expert"].includes(difficulty)
    || !["original", "permission", "public-domain", "licensed", "unknown"].includes(usageRights)
    || (req.body?.sourceUrl && !sourceUrl) || (usageRights !== "unknown" && req.body?.rightsConfirmed !== true)) return error(res, 400, "Check the passage fields and try again.");
  const metrics = passageMetrics(content);
  db.prepare(`UPDATE passages SET title = ?, content = ?, language = ?, difficulty = ?, word_count = ?,
    character_count = ?, grapheme_count = ?, source_url = ?, usage_rights = ?, review_status = 'pending',
    publication_status = 'draft', reviewed_by = NULL, reviewed_at = NULL, updated_at = ? WHERE id = ?`)
    .run(title, metrics.content, language, difficulty, metrics.wordCount, metrics.characterCount,
      metrics.graphemeCount, sourceUrl, usageRights, nowIso(), id);
  audit(req.user.id, "passage.updated", "passage", id, { language, usageRights });
  res.json({ ok: true, id, reviewStatus: "pending", publicationStatus: "draft" });
});

app.post("/api/admin/passages/:id/publish", loadUser, requireAdmin, (req, res) => {
  const id = cleanText(req.params.id, 100);
  const passage = db.prepare("SELECT * FROM passages WHERE id = ?").get(id);
  if (!passage) return error(res, 404, "Passage was not found.");
  if (req.body?.rightsConfirmed !== true) return error(res, 400, "Confirm that this passage content may be used on TypingPro before publishing it.");
  const sourceUrl = passage.source_url || db.prepare("SELECT source_url FROM passage_sources WHERE passage_id = ? AND source_url IS NOT NULL ORDER BY created_at DESC LIMIT 1").get(id)?.source_url;
  if (passage.usage_rights === "unknown" || (passage.usage_rights !== "original" && !sourceUrl)
    || (["official-previous-year", "official-sample"].includes(passage.source_type) && !sourceUrl)) return error(res, 409, "Confirm usage rights and attach a source for non-original passage content before publishing.");
  const now = nowIso();
  const publish = db.transaction(() => {
    db.prepare(`UPDATE passages SET review_status = 'approved', publication_status = 'published', reviewed_by = ?,
      reviewed_at = ?, published_at = ?, updated_at = ? WHERE id = ?`).run(req.user.id, now, now, now, id);
    db.prepare(`INSERT INTO passage_reviews (id, passage_id, reviewer_id, decision, note, created_at)
      VALUES (?, ?, ?, 'approved', ?, ?)`).run(randomId(), id, req.user.id, cleanText(req.body?.note, 1000), now);
  });
  publish();
  audit(req.user.id, "passage.published", "passage", id, { sourceType: passage.source_type, usageRights: passage.usage_rights });
  res.json({ ok: true, id, reviewStatus: "approved", publicationStatus: "published" });
});

app.get("/api/admin/community-passages", loadUser, requireSuperAdmin, (req, res) => {
  const status = ["pending", "in-review", "approved", "rejected", "needs-correction", "withdrawn"].includes(req.query.status) ? req.query.status : null;
  const submissions = status
    ? db.prepare(`SELECT s.*, u.display_name AS display_name, u.email, p.id AS passage_id FROM community_passage_submissions s JOIN users u ON u.id=s.user_id LEFT JOIN passages p ON p.id=s.published_passage_id WHERE s.status=? ORDER BY s.created_at DESC LIMIT 300`).all(status)
    : db.prepare(`SELECT s.*, u.display_name AS display_name, u.email, p.id AS passage_id FROM community_passage_submissions s JOIN users u ON u.id=s.user_id LEFT JOIN passages p ON p.id=s.published_passage_id ORDER BY s.created_at DESC LIMIT 300`).all();
  res.json({ submissions });
});

app.patch("/api/admin/community-passages/:id", loadUser, requireSuperAdmin, (req, res) => {
  const id = cleanText(req.params.id, 100);
  const submission = db.prepare("SELECT * FROM community_passage_submissions WHERE id = ?").get(id);
  if (!submission) return error(res, 404, "Community submission was not found.");
  const status = req.body?.status;
  const moderationNote = cleanText(req.body?.moderationNote, 1000);
  if (!["in-review", "approved", "rejected", "needs-correction"].includes(status)) return error(res, 400, "Choose a valid review status.");
  if (status === "approved" && !submission.rights_confirmation) return error(res, 409, "The user has not confirmed the right to submit this passage.");
  const now = nowIso();
  let passageId = submission.published_passage_id;
  if (status === "approved" && !passageId) {
    const metrics = passageMetrics(submission.content);
    passageId = randomId();
    const publish = db.transaction(() => {
      db.prepare(`INSERT INTO passages (id, title, content, language, difficulty, format, word_count, character_count,
        grapheme_count, source_type, source_url, usage_rights, review_status, publication_status, reviewed_by,
        reviewed_at, published_at, created_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'intermediate', 'paragraph', ?, ?, ?, 'community', ?, 'community-permission',
          'approved', 'published', ?, ?, ?, ?, ?, ?)`)
        .run(passageId, submission.title, metrics.content, submission.language, metrics.wordCount, metrics.characterCount,
          metrics.graphemeCount, submission.source_url, req.user.id, now, now, submission.user_id, now, now);
      if (submission.source_url) db.prepare(`INSERT INTO passage_sources (id, passage_id, source_url, source_label, rights_status, created_at)
        VALUES (?, ?, ?, 'Community contributor source', 'community-permission', ?)`).run(randomId(), passageId, submission.source_url, now);
      db.prepare(`INSERT INTO passage_reviews (id, passage_id, reviewer_id, decision, note, created_at)
        VALUES (?, ?, ?, 'approved', ?, ?)`).run(randomId(), passageId, req.user.id, moderationNote, now);
      db.prepare(`UPDATE community_passage_submissions SET status = ?, moderation_note = ?, reviewed_by = ?,
        reviewed_at = ?, published_passage_id = ?, updated_at = ? WHERE id = ?`)
        .run(status, moderationNote, req.user.id, now, passageId, now, id);
    });
    publish();
  } else {
    db.prepare(`UPDATE community_passage_submissions SET status = ?, moderation_note = ?, reviewed_by = ?,
      reviewed_at = ?, updated_at = ? WHERE id = ?`).run(status, moderationNote, req.user.id, now, now, id);
  }
  audit(req.user.id, `community_passage.${status}`, "community-passage", id, { passageId, note: moderationNote });
  res.json({ ok: true, status, passageId });
});

app.get("/api/admin/daily-tests", loadUser, requireSuperAdmin, (_req, res) => {
  const tests = db.prepare(`SELECT d.id, d.test_date AS testDate, d.test_type AS testType,
      d.rule_profile_id AS profileId, d.language, d.difficulty, d.publication_status AS publicationStatus,
      d.publish_at AS publishAt, e.name AS examName, ep.name AS postName,
      (SELECT COUNT(*) FROM daily_test_passages p WHERE p.daily_test_id = d.id) AS passageCount
    FROM daily_tests d LEFT JOIN exam_rule_profiles rp ON rp.id = d.rule_profile_id
    LEFT JOIN exams e ON e.id = rp.exam_id LEFT JOIN exam_posts ep ON ep.id = rp.post_id
    ORDER BY d.test_date DESC, d.created_at DESC LIMIT 300`).all();
  res.json({ tests });
});

app.post("/api/admin/daily-tests", loadUser, requireSuperAdmin, (req, res) => {
  const testDate = cleanText(req.body?.testDate, 10);
  const testType = req.body?.testType;
  const profileId = cleanText(req.body?.profileId, 100) || null;
  const language = cleanText(req.body?.language, 32).toLowerCase();
  const difficulty = req.body?.difficulty;
  const passageIds = Array.isArray(req.body?.passageIds) ? req.body.passageIds.slice(0, 20).map((id) => cleanText(id, 100)) : [];
  const publishAt = req.body?.publishAt ? Date.parse(req.body.publishAt) : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(testDate) || testDate < indiaCalendarDate()
    || !["general", "exam", "language"].includes(testType) || !language
    || !["beginner", "intermediate", "advanced", "expert"].includes(difficulty)
    || passageIds.length < 1 || new Set(passageIds).size !== passageIds.length
    || (req.body?.publishAt && !Number.isFinite(publishAt))) return error(res, 400, "Choose a future/current date, test type, language, difficulty and at least one reviewed passage.");
  let profile = null;
  if (testType === "exam") {
    profile = getExamProfile(db, profileId);
    if (!profile?.verified || profile.language !== language) return error(res, 400, "Exam daily tests require a published verified profile in the same language.");
  } else if (profileId) return error(res, 400, "Only exam daily tests may use an exam profile.");
  const placeholders = passageIds.map(() => "?").join(",");
  const passages = db.prepare(`SELECT p.id, p.language FROM passages p WHERE p.id IN (${placeholders})
    AND p.publication_status = 'published' AND p.review_status = 'approved'`).all(...passageIds);
  if (passages.length !== passageIds.length || passages.some((passage) => passage.language !== language)) return error(res, 400, "All daily test passages must be reviewed, published and match the selected language.");
  if (profileId) {
    const mappedCount = db.prepare(`SELECT COUNT(*) AS count FROM passage_exam_mappings WHERE rule_profile_id = ? AND passage_id IN (${placeholders})`).get(profileId, ...passageIds).count;
    if (mappedCount !== passageIds.length) return error(res, 400, "Every exam daily-test passage must be assigned to that exam profile.");
  }
  const id = randomId();
  const now = nowIso();
  const publicationStatus = publishAt && publishAt > Date.now() ? "scheduled" : "draft";
  const create = db.transaction(() => {
    db.prepare(`INSERT INTO daily_tests (id, test_date, test_type, rule_profile_id, language, difficulty,
      publication_status, publish_at, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, testDate, testType, profileId, language, difficulty, publicationStatus, publishAt ? new Date(publishAt).toISOString() : null, req.user.id, now, now);
    const insert = db.prepare("INSERT INTO daily_test_passages (daily_test_id, passage_id, order_index) VALUES (?, ?, ?)");
    passageIds.forEach((passageId, index) => insert.run(id, passageId, index));
  });
  try { create(); } catch (cause) {
    if (String(cause?.code).includes("CONSTRAINT")) return error(res, 409, "A daily test already exists for this date, type, profile and language.");
    throw cause;
  }
  audit(req.user.id, "daily_test.created", "daily-test", id, { testDate, testType, profileId, passageCount: passageIds.length });
  res.status(201).json({ id, publicationStatus });
});

app.post("/api/admin/daily-tests/:id/publish", loadUser, requireSuperAdmin, (req, res) => {
  const id = cleanText(req.params.id, 100);
  const daily = db.prepare("SELECT * FROM daily_tests WHERE id = ?").get(id);
  if (!daily) return error(res, 404, "Daily test was not found.");
  if (daily.test_date < indiaCalendarDate()) return error(res, 409, "Past daily tests cannot be published.");
  const passageCount = db.prepare("SELECT COUNT(*) AS count FROM daily_test_passages WHERE daily_test_id = ?").get(id).count;
  if (!passageCount) return error(res, 409, "Add at least one reviewed passage before publishing the daily test.");
  if (daily.test_type === "exam" && !getExamProfile(db, daily.rule_profile_id)?.verified) return error(res, 409, "The exam rule profile is no longer verified and cannot be published as a daily test.");
  const publishAt = daily.publish_at ? Date.parse(daily.publish_at) : 0;
  const publicationStatus = publishAt > Date.now() ? "scheduled" : "published";
  const now = nowIso();
  db.prepare("UPDATE daily_tests SET publication_status = ?, published_at = ?, updated_at = ? WHERE id = ?")
    .run(publicationStatus, publicationStatus === "published" ? now : null, now, id);
  audit(req.user.id, "daily_test.published", "daily-test", id, { publicationStatus });
  res.json({ ok: true, publicationStatus });
});

app.get("/api/admin/plans", loadUser, requireSuperAdmin, (_req, res) => {
  if (!SUBSCRIPTIONS_ENABLED) return error(res, 410, "Plan management is paused while all features are open.");
  res.json({ plans: db.prepare("SELECT * FROM plans ORDER BY amount_paise, created_at").all().map(toPlan) });
});

app.post("/api/admin/plans", loadUser, requireSuperAdmin, (req, res) => {
  if (!SUBSCRIPTIONS_ENABLED) return error(res, 410, "Plan management is paused while all features are open.");
  const name = cleanText(req.body?.name, 70);
  const description = cleanText(req.body?.description, 300);
  const amountPaise = Number(req.body?.amountPaise);
  const period = req.body?.period;
  const intervalCount = Number(req.body?.intervalCount ?? 1);
  const totalCycles = Number(req.body?.totalCycles ?? 120);
  const features = Array.isArray(req.body?.features) ? req.body.features.filter((feature) => allowedFeatureFlags.has(feature)) : [];
  const isFirstWeekPromo = features.includes("firstWeeklyPromo");
  if (name.length < 2 || !Number.isSafeInteger(amountPaise) || amountPaise < 100 || amountPaise > 100_000_000 || !["weekly", "monthly", "yearly"].includes(period) || !Number.isInteger(intervalCount) || intervalCount < 1 || intervalCount > 12 || !Number.isInteger(totalCycles) || totalCycles < 1 || totalCycles > 120 || (isFirstWeekPromo && (amountPaise !== 100 || period !== "weekly" || intervalCount !== 1 || totalCycles !== 1))) return error(res, 400, "Check the plan fields. Paid plans must be at least ₹1.00; the first-week offer must be ₹1, one week, and one cycle.");
  const id = randomId();
  const now = nowIso();
  const legacyPeriod = period === "weekly" ? "monthly" : period;
  db.prepare(`INSERT INTO plans (id, name, description, amount_paise, currency, period, billing_period, interval_count, total_cycles, feature_flags, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, 1, ?, ?)`)
    .run(id, name, description, amountPaise, legacyPeriod, period, intervalCount, totalCycles, JSON.stringify(features), now, now);
  audit(req.user.id, "plan.created", "plan", id, { name, amountPaise, period });
  res.status(201).json({ plan: toPlan(db.prepare("SELECT * FROM plans WHERE id = ?").get(id)) });
});

app.patch("/api/admin/plans/:id", loadUser, requireSuperAdmin, (req, res) => {
  if (!SUBSCRIPTIONS_ENABLED) return error(res, 410, "Plan management is paused while all features are open.");
  const plan = db.prepare("SELECT * FROM plans WHERE id = ?").get(cleanText(req.params.id, 80));
  if (!plan || plan.id === "free") return error(res, 404, "Paid plan was not found.");
  const name = cleanText(req.body?.name ?? plan.name, 70);
  const description = cleanText(req.body?.description ?? plan.description, 300);
  const amountPaise = req.body?.amountPaise === undefined ? plan.amount_paise : Number(req.body.amountPaise);
  const period = req.body?.period ?? plan.billing_period ?? plan.period;
  const intervalCount = req.body?.intervalCount === undefined ? plan.interval_count : Number(req.body.intervalCount);
  const totalCycles = req.body?.totalCycles === undefined ? plan.total_cycles : Number(req.body.totalCycles);
  const features = Array.isArray(req.body?.features) ? req.body.features.filter((feature) => allowedFeatureFlags.has(feature)) : JSON.parse(plan.feature_flags);
  const isActive = req.body?.isActive === undefined ? Boolean(plan.is_active) : Boolean(req.body.isActive);
  const isFirstWeekPromo = features.includes("firstWeeklyPromo");
  const immutableTermsChanged = plan.gateway_plan_id && (amountPaise !== plan.amount_paise || period !== (plan.billing_period || plan.period) || intervalCount !== plan.interval_count);
  if (immutableTermsChanged) return error(res, 409, "This plan already has a Razorpay plan. Create a new plan to change its price or billing period.");
  if (name.length < 2 || !Number.isSafeInteger(amountPaise) || amountPaise < 100 || !["weekly", "monthly", "yearly"].includes(period) || !Number.isInteger(intervalCount) || intervalCount < 1 || intervalCount > 12 || !Number.isInteger(totalCycles) || totalCycles < 1 || totalCycles > 120 || (isFirstWeekPromo && (amountPaise !== 100 || period !== "weekly" || intervalCount !== 1 || totalCycles !== 1))) return error(res, 400, "Check the plan fields. Paid plans must be at least ₹1.00; the first-week offer must be ₹1, one week, and one cycle.");
  const legacyPeriod = period === "weekly" ? "monthly" : period;
  db.prepare(`UPDATE plans SET name = ?, description = ?, amount_paise = ?, period = ?, billing_period = ?, interval_count = ?, total_cycles = ?, feature_flags = ?, is_active = ?, updated_at = ? WHERE id = ?`)
    .run(name, description, amountPaise, legacyPeriod, period, intervalCount, totalCycles, JSON.stringify(features), isActive ? 1 : 0, nowIso(), plan.id);
  audit(req.user.id, "plan.updated", "plan", plan.id, { isActive });
  res.json({ plan: toPlan(db.prepare("SELECT * FROM plans WHERE id = ?").get(plan.id)) });
});

app.post("/api/admin/redeem-codes", loadUser, requireSuperAdmin, (req, res) => {
  if (!SUBSCRIPTIONS_ENABLED) return error(res, 410, "Redeem codes are disabled while all features are open.");
  const count = Number(req.body?.count);
  const durationDays = Number(req.body?.durationDays);
  const maxUses = Number(req.body?.maxUses);
  const planId = cleanText(req.body?.planId, 80);
  const label = cleanText(req.body?.label, 80);
  const expiresAt = req.body?.expiresAt ? Date.parse(req.body.expiresAt) : 0;
  const plan = db.prepare("SELECT id, name, feature_flags FROM plans WHERE id = ? AND is_active = 1 AND amount_paise > 0").get(planId);
  if (!plan) return error(res, 400, "Choose an active paid plan for these codes.");
  if (JSON.parse(plan.feature_flags).includes("firstWeeklyPromo")) return error(res, 400, "The one-time first-week offer cannot be issued as a redeem plan. Choose a regular paid plan.");
  if (!Number.isInteger(count) || count < 1 || count > 100 || !Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650 || !Number.isInteger(maxUses) || maxUses < 1 || maxUses > 100000 || (req.body?.expiresAt && (!Number.isFinite(expiresAt) || expiresAt <= Date.now()))) return error(res, 400, "Check the number of codes, access days, uses, and expiry date.");
  const created = [];
  const transaction = db.transaction(() => {
    for (let index = 0; index < count; index += 1) {
      const code = `TF-${randomBytes(12).toString("hex").toUpperCase().match(/.{1,4}/g).join("-")}`;
      const id = randomId();
      db.prepare(`INSERT INTO redeem_codes (id, code_hash, code_prefix, label, plan_id, duration_days, max_uses, expires_at, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, createHash("sha256").update(code).digest("hex"), code.slice(0, 7), label, plan.id, durationDays, maxUses, expiresAt ? Math.floor(expiresAt / 1000) : null, req.user.id, nowIso());
      created.push(code);
    }
  });
  transaction();
  audit(req.user.id, "redeem.batch_created", "plan", plan.id, { count, durationDays, maxUses, label });
  res.status(201).json({ codes: created, planName: plan.name, count, durationDays });
});

app.get("/api/admin/redeem-codes", loadUser, requireSuperAdmin, (_req, res) => {
  if (!SUBSCRIPTIONS_ENABLED) return error(res, 410, "Redeem codes are disabled while all features are open.");
  const rows = db.prepare(`SELECT c.id, c.code_prefix, c.label, c.duration_days, c.max_uses, c.used_count, c.expires_at,
      c.is_active, c.created_at, p.name AS plan_name, u.display_name AS created_by_name
    FROM redeem_codes c JOIN plans p ON p.id = c.plan_id JOIN users u ON u.id = c.created_by
    ORDER BY c.created_at DESC LIMIT 200`).all();
  res.json({ codes: rows.map((row) => ({ ...row, expiresAt: row.expires_at ? new Date(row.expires_at * 1000).toISOString() : null, isActive: Boolean(row.is_active) })) });
});

app.patch("/api/admin/redeem-codes/:id", loadUser, requireSuperAdmin, (req, res) => {
  if (!SUBSCRIPTIONS_ENABLED) return error(res, 410, "Redeem codes are disabled while all features are open.");
  const active = Boolean(req.body?.isActive);
  const result = db.prepare("UPDATE redeem_codes SET is_active = ? WHERE id = ?").run(active ? 1 : 0, cleanText(req.params.id, 80));
  if (!result.changes) return error(res, 404, "Redeem campaign was not found.");
  audit(req.user.id, active ? "redeem.activated" : "redeem.deactivated", "redeem", req.params.id);
  res.json({ ok: true });
});

app.get("/api/admin/feedback", loadUser, requireSuperAdmin, (req, res) => {
  const status = ["open", "reviewing", "resolved"].includes(req.query.status) ? req.query.status : null;
  const rows = status
    ? db.prepare(`SELECT f.*, u.email, u.display_name FROM feedback f JOIN users u ON u.id=f.user_id WHERE f.status=? ORDER BY f.created_at DESC LIMIT 300`).all(status)
    : db.prepare(`SELECT f.*, u.email, u.display_name FROM feedback f JOIN users u ON u.id=f.user_id ORDER BY f.created_at DESC LIMIT 300`).all();
  res.json({ feedback: rows });
});

app.patch("/api/admin/feedback/:id", loadUser, requireSuperAdmin, (req, res) => {
  const status = req.body?.status;
  if (!["open", "reviewing", "resolved"].includes(status)) return error(res, 400, "Choose open, reviewing, or resolved.");
  const result = db.prepare("UPDATE feedback SET status = ?, updated_at = ? WHERE id = ?").run(status, nowIso(), cleanText(req.params.id, 80));
  if (!result.changes) return error(res, 404, "Feedback item was not found.");
  audit(req.user.id, "feedback.status_changed", "feedback", req.params.id, { status });
  res.json({ ok: true });
});

app.get("/api/admin/users", loadUser, requireSuperAdmin, (req, res) => {
  const rows = db.prepare(`SELECT u.id, u.email, u.display_name, u.role, u.status, u.created_at, u.last_active_at,
      COALESCE(
        (SELECT p.name FROM entitlements e JOIN plans p ON p.id=e.plan_id WHERE e.user_id=u.id AND e.starts_at<=? AND e.expires_at>? ORDER BY e.expires_at DESC LIMIT 1),
        (SELECT p.name FROM first_week_promo_orders o JOIN plans p ON p.id=o.plan_id WHERE o.user_id=u.id AND o.status='paid' AND o.starts_at<=? AND o.expires_at>? ORDER BY o.expires_at DESC LIMIT 1)
      ) AS plan_name
    FROM users u ORDER BY u.created_at DESC LIMIT 500`).all(nowSeconds(), nowSeconds(), nowSeconds(), nowSeconds());
  res.json({ users: rows });
});

app.patch("/api/admin/users/:id", loadUser, requireSuperAdmin, (req, res) => {
  const targetId = cleanText(req.params.id, 80);
  const status = req.body?.status;
  if (!["active", "suspended"].includes(status)) return error(res, 400, "Choose active or suspended.");
  const target = db.prepare("SELECT id, role FROM users WHERE id = ?").get(targetId);
  if (!target) return error(res, 404, "User was not found.");
  if (target.role === "super_admin" && req.user.role !== "super_admin") return error(res, 403, "Only a super administrator can change a super administrator account.");
  if (target.id === req.user.id && status === "suspended") return error(res, 400, "You cannot suspend your own account.");
  db.prepare("UPDATE users SET status = ? WHERE id = ?").run(status, targetId);
  if (status === "suspended") db.prepare("DELETE FROM auth_sessions WHERE user_id = ?").run(targetId);
  audit(req.user.id, "user.status_changed", "user", targetId, { status });
  res.json({ ok: true });
});

app.patch("/api/admin/users/:id/role", loadUser, requireSuperAdmin, (req, res) => {
  const targetId = cleanText(req.params.id, 80);
  const role = req.body?.role;
  if (!["user", "admin"].includes(role)) return error(res, 400, "Choose user or admin. Super administrator roles are assigned during server provisioning.");
  const target = db.prepare("SELECT id, role FROM users WHERE id = ?").get(targetId);
  if (!target) return error(res, 404, "User was not found.");
  if (target.role === "super_admin") return error(res, 403, "A super administrator role cannot be changed from the web panel.");
  if (targetId === req.user.id && role !== "super_admin") return error(res, 400, "You cannot change your own administrator role.");
  db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, targetId);
  if (role === "user") db.prepare("DELETE FROM auth_sessions WHERE user_id = ?").run(targetId);
  audit(req.user.id, role === "admin" ? "user.promoted" : "user.demoted", "user", targetId, { role });
  res.json({ ok: true, role });
});

app.get(["/api/admin/audit", "/api/admin/audit-logs"], loadUser, requireSuperAdmin, (_req, res) => {
  const rows = db.prepare(`SELECT a.*, u.email AS actor_email FROM audit_log a JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 500`).all();
  res.json({ events: rows });
});

const MAX_ARENA_ROOMS = 200;
const MAX_PARTICIPANTS_PER_ROOM = 20;
const MAX_SSE_LISTENERS_PER_PARTICIPANT = 3;

const serverPassageBank = (() => {
  try {
    const raw = readFileSync(resolve(projectRoot, "src/features/exams/passageBank.json"), "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
})();

const arenaPassages = {
  english: "Public service depends on clear information, careful planning, and reliable work. Local offices help people complete forms, understand notices, and receive support without unnecessary delays. Good records make each decision easier to review, while thoughtful communication helps staff and citizens solve problems together. Digital tools can speed up routine work, but they must remain simple to use and available to people with different needs. A steady typing rhythm, accurate spelling, and calm attention to detail are useful in every office task. When teams practise these skills regularly, they can respond faster and keep their records clear. A fair assessment should measure both speed and accuracy, because a correct document is more useful than a fast one filled with errors.",
  hindi: "किसी भी कार्यालय में साफ जानकारी, सही अभिलेख और समय पर सेवा बहुत आवश्यक होती है। कर्मचारी जब ध्यान से पत्र और आवेदन लिखते हैं, तब नागरिकों को काम की स्थिति समझने में सुविधा मिलती है। नियमित अभ्यास से टाइपिंग की गति और शुद्धता दोनों बढ़ती हैं। सरकारी कार्यों में नाम, तारीख और संख्या की छोटी गलती भी परेशानी पैदा कर सकती है, इसलिए हर पंक्ति को ध्यान से पढ़ना चाहिए। सरल भाषा और व्यवस्थित दस्तावेज़ अच्छे प्रशासन की पहचान हैं। अभ्यास करते समय शांत रहें, सही कुंजी दबाएँ और गति बढ़ाने से पहले अक्षरों की शुद्धता पर ध्यान दें।",
};

function shuffleArray(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildArenaPassage(layout, durationMinutes = 2, examId = "") {
  const targetLang = layout === "english" ? "english" : "hindi";
  const bankCandidates = serverPassageBank.filter(
    (p) => p?.language === targetLang && typeof p?.content === "string" && p.content.trim().length > 220,
  );
  if (bankCandidates.length > 0) {
    const examMatched = examId
      ? bankCandidates.filter((p) => Array.isArray(p.exams) && p.exams.includes(examId))
      : [];
    const pool = examMatched.length > 0 ? examMatched : bankCandidates;
    const count = durationMinutes >= 5 ? 2 : 1;
    const picked = shuffleArray(pool).slice(0, Math.min(count, pool.length));
    const combined = picked.map((p) => p.content.trim()).join(" ");
    if (combined.length >= 260) return combined;
  }
  return arenaPassages[targetLang];
}

const arenaRateBuckets = new Map();
function allowArenaRate(key, limit, windowMs) {
  const now = Date.now();
  const entry = arenaRateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    arenaRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

const arenaRooms = new Map();
function createArenaRoom(config, passageText) {
  const room = {
    config,
    passageText,
    status: "waiting",
    startedAt: null,
    winnerId: null,
    endReason: null,
    participants: new Map(),
    expiresAt: null,
    endTimer: null,
    lastActivityAt: Date.now(),
  };
  arenaRooms.set(config.id, room);
  return room;
}

function clearArenaRoomTimer(room) {
  if (room?.endTimer) {
    clearTimeout(room.endTimer);
    room.endTimer = null;
  }
}

function closeArenaRoom(room, reason = "This room has expired or was closed.") {
  clearArenaRoomTimer(room);
  const message = `data: ${JSON.stringify({ type: "error", message: reason })}\n\n`;
  for (const participant of room.participants.values()) {
    for (const response of participant.listeners) {
      try { response.write(message); response.end(); } catch { /* ignore closed socket */ }
    }
    participant.listeners.clear();
  }
  room.participants.clear();
  arenaRooms.delete(room.config.id);
}

// Prune expired private rooms and stale rate-limit buckets so memory stays flat under heavy load
setInterval(() => {
  const nowSec = nowSeconds();
  const nowMs = Date.now();
  for (const [, room] of arenaRooms.entries()) {
    if (!room.config.isPrivate) continue;
    const expired = room.expiresAt && room.expiresAt <= nowSec;
    const abandoned = room.participants.size === 0 && nowMs - room.lastActivityAt > 30 * 60 * 1000;
    if (expired || abandoned) closeArenaRoom(room, expired ? "This private room has expired." : "This idle room was closed.");
    else if (arenaRooms.size > MAX_ARENA_ROOMS && room.participants.size === 0) closeArenaRoom(room, "Room closed to free capacity.");
  }
  if (arenaRateBuckets.size > 5000) {
    for (const [k, v] of arenaRateBuckets.entries()) {
      if (v.resetAt <= nowMs) arenaRateBuckets.delete(k);
    }
  }
}, 60 * 1000).unref?.();

createArenaRoom({ id: "room-ssc-chsl", title: "SSC CHSL · English Live Race", examId: "ssc-chsl", examName: "SSC CHSL", layout: "english", durationMinutes: 2, passageId: "arena-ssc-chsl", difficulty: "Exam Standard", isPrivate: false, maxParticipants: MAX_PARTICIPANTS_PER_ROOM }, buildArenaPassage("english", 2, "ssc-chsl"));
createArenaRoom({ id: "room-up-police", title: "UP Police · Hindi Inscript Race", examId: "up-police-si-asi", examName: "UP Police SI / ASI", layout: "mangal-inscript", durationMinutes: 2, passageId: "arena-up-police", difficulty: "Exam Standard", isPrivate: false, maxParticipants: MAX_PARTICIPANTS_PER_ROOM }, buildArenaPassage("mangal-inscript", 2, "up-police-si-asi"));
createArenaRoom({ id: "room-high-court", title: "High Court · English Legal Race", examId: "ahc-ro-aro", examName: "AHC RO / ARO", layout: "english", durationMinutes: 3, passageId: "arena-ahc-ro", difficulty: "Hard", isPrivate: false, maxParticipants: MAX_PARTICIPANTS_PER_ROOM }, buildArenaPassage("english", 3, "ahc-ro-aro"));
createArenaRoom({ id: "room-railway", title: "RRB NTPC · Accuracy Sprint", examId: "rrb-ntpc", examName: "RRB NTPC", layout: "english", durationMinutes: 2, passageId: "arena-rrb-ntpc", difficulty: "Exam Standard", isPrivate: false, maxParticipants: MAX_PARTICIPANTS_PER_ROOM }, buildArenaPassage("english", 2, "rrb-ntpc"));
createArenaRoom({ id: "room-cpct", title: "MP CPCT · Hindi Typing Race", examId: "mp-cpct", examName: "MP CPCT", layout: "mangal-inscript", durationMinutes: 2, passageId: "arena-mp-cpct", difficulty: "Exam Standard", isPrivate: false, maxParticipants: MAX_PARTICIPANTS_PER_ROOM }, buildArenaPassage("mangal-inscript", 2, "mp-cpct"));
createArenaRoom({ id: "room-speed-english", title: "Open Speed Race · English", examId: "open-speed-en", examName: "Speed Race", layout: "english", durationMinutes: 1, passageId: "arena-speed-en", difficulty: "Open", isPrivate: false, maxParticipants: MAX_PARTICIPANTS_PER_ROOM }, buildArenaPassage("english", 1));
createArenaRoom({ id: "room-speed-hindi", title: "Open Speed Race · Hindi", examId: "open-speed-hi", examName: "Speed Race", layout: "mangal-inscript", durationMinutes: 1, passageId: "arena-speed-hi", difficulty: "Open", isPrivate: false, maxParticipants: MAX_PARTICIPANTS_PER_ROOM }, buildArenaPassage("mangal-inscript", 1));

function closeParticipantListeners(participant) {
  for (const response of participant.listeners) {
    try { response.end(); } catch { /* ignore closed socket */ }
  }
  participant.listeners.clear();
}

function removeUserParticipants(room, userId, keepParticipantId = null) {
  let removed = false;
  for (const [id, participant] of room.participants.entries()) {
    if (participant.userId === userId && id !== keepParticipantId) {
      closeParticipantListeners(participant);
      room.participants.delete(id);
      removed = true;
    }
  }
  return removed;
}

function arenaParticipants(room) {
  const byUser = new Map();
  for (const participant of room.participants.values()) {
    const { listeners: _listeners, ...safe } = participant;
    byUser.set(safe.userId || safe.clientId, safe);
  }
  return [...byUser.values()];
}

function arenaRoomSummary(room) {
  return {
    ...room.config,
    status: room.status,
    activeUsers: arenaParticipants(room).length,
    maxParticipants: room.config.maxParticipants || MAX_PARTICIPANTS_PER_ROOM,
    winnerId: room.winnerId || null,
    endReason: room.endReason || null,
  };
}

function broadcastArenaRoom(room) {
  room.lastActivityAt = Date.now();
  const payload = `data: ${JSON.stringify({
    type: "room:state",
    room: arenaRoomSummary(room),
    status: room.status,
    startedAt: room.startedAt,
    winnerId: room.winnerId || null,
    endReason: room.endReason || null,
    participants: arenaParticipants(room),
    passage: { id: room.config.passageId, content: room.passageText, language: room.config.layout === "english" ? "english" : "hindi" },
  })}\n\n`;
  for (const participant of room.participants.values()) {
    for (const response of participant.listeners) {
      try { response.write(payload); } catch { participant.listeners.delete(response); }
    }
  }
}

function resolveRaceWinner(room) {
  const list = [...room.participants.values()];
  if (list.length === 0) return;
  list.sort((a, b) => (b.progressPercent - a.progressPercent) || (b.wpm - a.wpm) || (b.accuracy - a.accuracy));
  room.winnerId = list[0].clientId;
}

function startArenaRoom(room) {
  clearArenaRoomTimer(room);
  room.status = "racing";
  room.startedAt = Date.now();
  room.winnerId = null;
  room.endReason = null;
  for (const participant of room.participants.values()) {
    participant.wpm = 0;
    participant.accuracy = 100;
    participant.progressPercent = 0;
    participant.finished = false;
  }
  const startedAt = room.startedAt;
  broadcastArenaRoom(room);
  room.endTimer = setTimeout(() => {
    room.endTimer = null;
    if (room.status === "racing" && room.startedAt === startedAt) {
      room.status = "finished";
      room.endReason = "timer";
      resolveRaceWinner(room);
      broadcastArenaRoom(room);
    }
  }, room.config.durationMinutes * 60 * 1000);
  room.endTimer.unref?.();
}

app.get("/api/arena/rooms", (_req, res) => {
  res.json({ rooms: [...arenaRooms.values()].filter((room) => !room.config.isPrivate).map(arenaRoomSummary) });
});

app.get("/api/arena/rooms/:roomId", (req, res) => {
  const room = arenaRooms.get(cleanText(req.params.roomId, 100));
  if (!room || (room.config.isPrivate && room.expiresAt && room.expiresAt <= nowSeconds())) return error(res, 404, "Arena room was not found or has expired.");
  res.json({ room: arenaRoomSummary(room), passage: { id: room.config.passageId, content: room.passageText, language: room.config.layout === "english" ? "english" : "hindi" } });
});

app.post("/api/arena/rooms/invite", loadUser, (req, res) => {
  if (!allowArenaRate(`create:${req.user.id}`, 12, 60 * 1000)) {
    return error(res, 429, "Too many rooms created recently. Please wait a minute.");
  }
  if (arenaRooms.size >= MAX_ARENA_ROOMS) {
    return error(res, 503, "Arena is currently at capacity. Try again in a moment.");
  }
  const layout = ["english", "mangal-inscript", "krutidev-010"].includes(req.body?.layout) ? req.body.layout : "english";
  const difficulty = ["Exam Standard", "Easy", "Medium", "Hard", "Open"].includes(req.body?.difficulty)
    ? req.body.difficulty
    : "Exam Standard";
  const examId = cleanText(req.body?.examId, 100) || "ssc-chsl";
  const examName = cleanText(req.body?.examName, 100) || examId.toUpperCase();
  const durationMinutes = Math.min(10, Math.max(1, Number(req.body?.durationMinutes) || 2));
  let id;
  do { id = `INV-${randomBytes(3).toString("hex").toUpperCase()}`; } while (arenaRooms.has(id));
  const passageText = buildArenaPassage(layout, durationMinutes, examId);
  const passageId = `arena-${layout}-${Date.now()}`;
  const room = createArenaRoom(
    {
      id,
      title: `${req.user.display_name}'s ${examName} Race`,
      examId,
      examName,
      layout,
      durationMinutes,
      passageId,
      difficulty,
      isPrivate: true,
      maxParticipants: MAX_PARTICIPANTS_PER_ROOM,
      createdBy: req.user.id,
    },
    passageText,
  );
  room.expiresAt = nowSeconds() + 86400;
  res.status(201).json({ room: arenaRoomSummary(room) });
});

app.post("/api/arena/rooms/:roomId/join", loadUser, (req, res) => {
  if (!allowArenaRate(`join:${req.user.id}`, 30, 60 * 1000)) {
    return error(res, 429, "Too many join requests. Please wait a few seconds.");
  }
  const room = arenaRooms.get(cleanText(req.params.roomId, 100));
  if (!room || (room.config.isPrivate && room.expiresAt && room.expiresAt <= nowSeconds())) return error(res, 404, "Arena room was not found or has expired.");
  // Remove any stale or duplicate entry for this exact user BEFORE checking capacity or adding
  removeUserParticipants(room, req.user.id);
  const maxPlayers = room.config.maxParticipants || MAX_PARTICIPANTS_PER_ROOM;
  if (arenaParticipants(room).length >= maxPlayers) {
    return error(res, 409, `This room is full (${maxPlayers} players max). Create a new room to race.`);
  }
  if (room.status === "finished") {
    room.status = "waiting";
    room.startedAt = null;
    room.winnerId = null;
    room.endReason = null;
    clearArenaRoomTimer(room);
  }
  const participantId = randomId();
  room.participants.set(participantId, {
    clientId: participantId,
    userId: req.user.id,
    name: req.user.display_name,
    wpm: 0,
    accuracy: 100,
    progressPercent: 0,
    ready: false,
    finished: false,
    listeners: new Set(),
  });
  broadcastArenaRoom(room);
  res.status(201).json({
    participantId,
    room: arenaRoomSummary(room),
    passage: { id: room.config.passageId, content: room.passageText, language: room.config.layout === "english" ? "english" : "hindi" },
  });
});

app.post("/api/arena/rooms/:roomId/leave", loadUser, (req, res) => {
  const room = arenaRooms.get(cleanText(req.params.roomId, 100));
  if (!room) return res.json({ ok: true });
  const removed = removeUserParticipants(room, req.user.id);
  if (room.participants.size === 0 && room.status === "finished") {
    room.status = "waiting";
    room.startedAt = null;
    room.winnerId = null;
    room.endReason = null;
    clearArenaRoomTimer(room);
  }
  if (removed) broadcastArenaRoom(room);
  res.json({ ok: true });
});

app.get("/api/arena/rooms/:roomId/events", loadUser, (req, res) => {
  const room = arenaRooms.get(cleanText(req.params.roomId, 100));
  const participantId = cleanText(req.query.participantId, 80);
  const participant = room?.participants.get(participantId);
  if (!room || !participant || participant.userId !== req.user.id) return error(res, 404, "Arena connection was not found. Join the room again.");
  if (participant.listeners.size >= MAX_SSE_LISTENERS_PER_PARTICIPANT) {
    const oldest = participant.listeners.values().next().value;
    if (oldest) { try { oldest.end(); } catch { /* ignore */ } participant.listeners.delete(oldest); }
  }
  res.status(200);
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  res.flushHeaders?.();
  participant.listeners.add(res);
  res.write("retry: 2000\n\n");
  broadcastArenaRoom(room);
  const heartbeat = setInterval(() => { if (!res.destroyed) { try { res.write(": keep-alive\n\n"); } catch { clearInterval(heartbeat); } } }, 20000);
  heartbeat.unref?.();
  res.on("close", () => {
    clearInterval(heartbeat);
    participant.listeners.delete(res);
    if (participant.listeners.size === 0) {
      room.participants.delete(participantId);
    }
    if (room.participants.size === 0 && room.status === "finished") {
      room.status = "waiting";
      room.startedAt = null;
      room.winnerId = null;
      room.endReason = null;
      clearArenaRoomTimer(room);
    }
    broadcastArenaRoom(room);
  });
});

app.post("/api/arena/rooms/:roomId/action", loadUser, (req, res) => {
  const room = arenaRooms.get(cleanText(req.params.roomId, 100));
  const participantId = cleanText(req.body?.participantId, 80);
  const participant = room?.participants.get(participantId);
  if (!room || !participant || participant.userId !== req.user.id) return error(res, 404, "Arena participant was not found. Join the room again.");
  const action = cleanText(req.body?.action, 32);
  if (action === "toggle-ready" && room.status === "waiting") participant.ready = !participant.ready;
  else if (action === "start" && room.status !== "racing") {
    startArenaRoom(room);
  } else if (action === "restart" && room.status === "finished") {
    clearArenaRoomTimer(room);
    room.status = "waiting";
    room.startedAt = null;
    room.winnerId = null;
    room.endReason = null;
    room.passageText = buildArenaPassage(room.config.layout, room.config.durationMinutes, room.config.examId);
    room.config.passageId = `arena-${room.config.layout}-${Date.now()}`;
    for (const item of room.participants.values()) {
      item.ready = false; item.finished = false; item.wpm = 0; item.accuracy = 100; item.progressPercent = 0;
    }
  } else if (!["toggle-ready", "start", "restart"].includes(action)) return error(res, 400, "Arena action is not supported.");
  broadcastArenaRoom(room);
  res.json({ ok: true });
});

app.post("/api/arena/rooms/:roomId/progress", loadUser, (req, res) => {
  if (!allowArenaRate(`prog:${req.user.id}`, 180, 60 * 1000)) return res.json({ ok: true });
  const room = arenaRooms.get(cleanText(req.params.roomId, 100));
  const participantId = cleanText(req.body?.participantId, 80);
  const participant = room?.participants.get(participantId);
  if (!room || !participant || participant.userId !== req.user.id) return error(res, 404, "Arena participant was not found.");
  if (room.status !== "racing") return res.json({ ok: true });
  const wpm = Number(req.body?.wpm);
  const accuracy = Number(req.body?.accuracy);
  const progressPercent = Number(req.body?.progressPercent);
  if (![wpm, accuracy, progressPercent].every(Number.isFinite)) return error(res, 400, "Arena progress values are invalid.");
  participant.wpm = Math.round(Math.min(250, Math.max(0, wpm)) * 10) / 10;
  participant.accuracy = Math.round(Math.min(100, Math.max(0, accuracy)) * 10) / 10;
  participant.progressPercent = Math.round(Math.min(100, Math.max(0, progressPercent)) * 10) / 10;
  participant.finished = req.body?.finished === true;
  if (participant.finished && [...room.participants.values()].every((item) => item.finished)) {
    clearArenaRoomTimer(room);
    room.status = "finished";
    room.endReason = "finished";
    resolveRaceWinner(room);
  }
  broadcastArenaRoom(room);
  res.json({ ok: true });
});

app.get("/api/admin/arena/rooms", loadUser, requireSuperAdmin, (_req, res) => {
  res.json({ rooms: [...arenaRooms.values()].map(arenaRoomSummary) });
});

app.post("/api/admin/arena/rooms", loadUser, requireSuperAdmin, (req, res) => {
  const title = cleanText(req.body?.title, 90);
  const examId = cleanText(req.body?.examId, 100) || "ssc-chsl";
  const examName = cleanText(req.body?.examName, 100) || examId.toUpperCase();
  const layout = ["english", "mangal-inscript", "krutidev-010"].includes(req.body?.layout) ? req.body.layout : "english";
  const durationMinutes = Math.min(30, Math.max(1, Number(req.body?.durationMinutes) || 3));
  let id;
  do { id = `PUB-${randomBytes(2).toString("hex").toUpperCase()}`; } while (arenaRooms.has(id));
  const room = createArenaRoom(
    { id, title: title || `${examName} Live Race`, examId, examName, layout, durationMinutes, passageId: `arena-${layout}-${Date.now()}`, difficulty: "Exam Standard", isPrivate: false, maxParticipants: MAX_PARTICIPANTS_PER_ROOM, createdBy: req.user.id },
    buildArenaPassage(layout, durationMinutes, examId),
  );
  res.status(201).json({ room: arenaRoomSummary(room) });
});

app.post("/api/admin/arena/rooms/:roomId/action", loadUser, requireSuperAdmin, (req, res) => {
  const room = arenaRooms.get(cleanText(req.params.roomId, 100));
  if (!room) return error(res, 404, "Arena room was not found.");
  const action = cleanText(req.body?.action, 32);
  if (action === "start") startArenaRoom(room);
  else if (action === "reset") { clearArenaRoomTimer(room); room.status = "waiting"; room.startedAt = null; room.winnerId = null; room.endReason = null; for (const participant of room.participants.values()) { participant.ready = false; participant.finished = false; participant.wpm = 0; participant.accuracy = 100; participant.progressPercent = 0; } }
  else if (action === "delete") { closeArenaRoom(room, "This room was closed by an administrator."); return res.json({ ok: true }); }
  else return error(res, 400, "Arena room action is not supported.");
  broadcastArenaRoom(room);
  res.json({ ok: true });
});

app.use("/api", (_req, res) => error(res, 404, "API route not found."));

const distPath = resolve(projectRoot, "dist");
if (existsSync(distPath)) app.use(express.static(distPath, { index: false, maxAge: isProduction ? "1h" : 0 }));
app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
  const indexPath = resolve(distPath, "index.html");
  if (!existsSync(indexPath)) return res.status(503).send("Build the web app with npm run build first.");
  return res.sendFile(indexPath);
});

app.use((cause, _req, res, _next) => {
  console.error("Unhandled API error:", cause);
  if (res.headersSent) return;
  res.status(500).json({ error: "An unexpected server error occurred." });
});

const server = app.listen(port, "0.0.0.0", () => {
  console.log(`Typkira API listening on http://0.0.0.0:${port}`);
  console.log(`Database: ${process.env.DATA_DIR || resolve(projectRoot, "data")}`);
  console.log(`Payments: ${SUBSCRIPTIONS_ENABLED && gatewayReady() ? "enabled and configured" : SUBSCRIPTIONS_ENABLED ? "enabled, credentials missing" : "disabled"}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
