const MAX_SESSIONS = 200;

function boundedNumber(value, min, max, fallback = 0) {
  const parsed = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.max(min, Math.min(max, parsed));
}

function timestamp(value, fallback) {
  if (typeof value !== "string" || value.length > 40 || !Number.isFinite(Date.parse(value))) return fallback;
  return new Date(value).toISOString();
}

function languagePerformance(value) {
  const input = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const correctChars = boundedNumber(input.correctChars, 0, 10_000_000);
  const totalKeystrokes = Math.max(correctChars, boundedNumber(input.totalKeystrokes, 0, 10_000_000));
  const weakChars = {};
  if (input.weakChars && typeof input.weakChars === "object" && !Array.isArray(input.weakChars)) {
    for (const [key, count] of Object.entries(input.weakChars).slice(0, 48)) {
      if (key.length > 0 && key.length <= 8) weakChars[key] = boundedNumber(count, 0, 100_000);
    }
  }
  const rawDifficulty = input.difficultyCounts && typeof input.difficultyCounts === "object" && !Array.isArray(input.difficultyCounts)
    ? input.difficultyCounts
    : {};
  const difficultyCounts = Object.fromEntries(["easy", "medium", "hard", "expert", "sentence"].map((key) => [key, boundedNumber(rawDifficulty[key], 0, 1_000_000)]));
  const activeSeconds = typeof input.activeSeconds === "number" && Number.isFinite(input.activeSeconds)
    ? Math.max(0, Math.min(604_800, Math.round(input.activeSeconds * 100) / 100))
    : 0;
  return {
    correctChars,
    totalKeystrokes,
    wordsCompleted: boundedNumber(input.wordsCompleted, 0, 1_000_000),
    activeSeconds,
    wpm: boundedNumber(input.wpm, 0, 400),
    accuracy: boundedNumber(input.accuracy, 0, 100, 100),
    difficultyCounts,
    weakChars,
  };
}

export function sanitizeAegisSession(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value;
  if (typeof input.id !== "string" || !/^[a-zA-Z0-9_-]{4,64}$/u.test(input.id)) return null;
  const now = new Date().toISOString();
  const startedAt = timestamp(input.startedAt, now);
  const english = languagePerformance(input.english);
  const hindi = languagePerformance(input.hindi);
  const totalCorrect = english.correctChars + hindi.correctChars;
  const totalKeys = Math.max(totalCorrect, english.totalKeystrokes + hindi.totalKeystrokes);
  const durationSec = typeof input.durationSec === "number" && Number.isFinite(input.durationSec)
    ? Math.max(0, Math.min(604_800, Math.round(input.durationSec * 100) / 100))
    : 0;
  const fallbackWpm = totalCorrect > 0 && durationSec > 0 ? Math.round(totalCorrect / 5 / Math.max(0.08, durationSec / 60)) : 0;
  const fallbackAccuracy = totalKeys > 0 ? Math.round((totalCorrect / totalKeys) * 100) : 100;
  const languageMode = ["english", "hindi", "bilingual"].includes(input.languageMode) ? input.languageMode : "bilingual";
  const session = {
    id: input.id,
    startedAt,
    updatedAt: timestamp(input.updatedAt, startedAt),
    languageMode,
    stageReached: boundedNumber(input.stageReached, 1, 10_000, 1),
    roundReached: boundedNumber(input.roundReached, 1, 100, 1),
    score: boundedNumber(input.score, 0, 1_000_000_000),
    bestCombo: boundedNumber(input.bestCombo, 0, 100_000),
    durationSec,
    overallWpm: boundedNumber(input.overallWpm, 0, 400, fallbackWpm),
    overallAccuracy: boundedNumber(input.overallAccuracy, 0, 100, fallbackAccuracy),
    wordsDestroyed: boundedNumber(input.wordsDestroyed, 0, 1_000_000),
    english,
    hindi,
  };
  return Buffer.byteLength(JSON.stringify(session), "utf8") <= 32_768 ? session : null;
}

export function mergeAegisSessions(existing, incoming) {
  const byId = new Map();
  for (const session of [...existing, ...incoming]) {
    const previous = byId.get(session.id);
    if (!previous || Date.parse(session.updatedAt) >= Date.parse(previous.updatedAt) || session.score >= previous.score) {
      byId.set(session.id, session);
    }
  }
  return [...byId.values()]
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .slice(-MAX_SESSIONS);
}

export const AEGIS_MAX_SESSIONS = MAX_SESSIONS;
