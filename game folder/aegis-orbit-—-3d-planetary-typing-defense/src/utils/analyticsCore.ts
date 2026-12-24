import type {
  AnalyticsSummary,
  DifficultyCounts,
  LanguageAnalysisReport,
  LanguageMode,
  LanguagePerformance,
  SessionRecord,
  SkillTier,
} from '../types/game.ts';

export function createEmptyDifficultyCounts(): DifficultyCounts {
  return {
    easy: 0,
    medium: 0,
    hard: 0,
    expert: 0,
    sentence: 0,
  };
}

export function createEmptyLanguagePerformance(): LanguagePerformance {
  return {
    correctChars: 0,
    totalKeystrokes: 0,
    wordsCompleted: 0,
    activeSeconds: 0,
    wpm: 0,
    accuracy: 100,
    difficultyCounts: createEmptyDifficultyCounts(),
    weakChars: {},
  };
}

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, Number(n.toFixed(2))));
}

function sanitizeWeakChars(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 48);
  for (const [key, val] of entries) {
    if (typeof key !== 'string' || key.length === 0 || key.length > 8) continue;
    const count = clampInt(val, 0, 100000, 0);
    if (count > 0) {
      out[key] = count;
    }
  }
  return out;
}

function sanitizeDifficultyCounts(raw: unknown): DifficultyCounts {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  return {
    easy: clampInt(obj.easy, 0, 1000000, 0),
    medium: clampInt(obj.medium, 0, 1000000, 0),
    hard: clampInt(obj.hard, 0, 1000000, 0),
    expert: clampInt(obj.expert, 0, 1000000, 0),
    sentence: clampInt(obj.sentence, 0, 1000000, 0),
  };
}

function sanitizeLanguagePerformance(raw: unknown): LanguagePerformance {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  const correctChars = clampInt(obj.correctChars, 0, 10000000, 0);
  const totalKeystrokes = Math.max(correctChars, clampInt(obj.totalKeystrokes, 0, 10000000, 0));
  const wordsCompleted = clampInt(obj.wordsCompleted, 0, 1000000, 0);
  const activeSeconds = clampNum(obj.activeSeconds, 0, 86400 * 7, 0);
  const computedWpm =
    correctChars > 0 ? Math.round(correctChars / 5 / Math.max(0.08, activeSeconds / 60)) : 0;
  const wpm = clampInt(obj.wpm, 0, 400, computedWpm);
  const computedAcc =
    totalKeystrokes > 0 ? Math.round((correctChars / totalKeystrokes) * 100) : 100;
  const accuracy = clampInt(obj.accuracy, 0, 100, computedAcc);

  return {
    correctChars,
    totalKeystrokes,
    wordsCompleted,
    activeSeconds,
    wpm,
    accuracy,
    difficultyCounts: sanitizeDifficultyCounts(obj.difficultyCounts),
    weakChars: sanitizeWeakChars(obj.weakChars),
  };
}

function sanitizeIsoTimestamp(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string' || raw.length < 10 || raw.length > 40) return fallback;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return fallback;
  return new Date(ms).toISOString();
}

export function sanitizeSessionRecord(raw: unknown): SessionRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.id !== 'string' || !/^[a-zA-Z0-9_-]{4,64}$/.test(obj.id)) {
    return null;
  }

  const allowedModes: LanguageMode[] = ['english', 'hindi', 'bilingual'];
  const languageMode = allowedModes.includes(obj.languageMode as LanguageMode)
    ? (obj.languageMode as LanguageMode)
    : 'bilingual';

  const nowIso = new Date().toISOString();
  const startedAt = sanitizeIsoTimestamp(obj.startedAt, nowIso);
  const updatedAt = sanitizeIsoTimestamp(obj.updatedAt, startedAt);

  const english = sanitizeLanguagePerformance(obj.english);
  const hindi = sanitizeLanguagePerformance(obj.hindi);

  const durationSec = clampNum(obj.durationSec, 0, 86400 * 7, 0);
  const totalCorrect = english.correctChars + hindi.correctChars;
  const totalKeys = Math.max(totalCorrect, english.totalKeystrokes + hindi.totalKeystrokes);
  const computedOverallWpm =
    totalCorrect > 0 ? Math.round(totalCorrect / 5 / Math.max(0.08, durationSec / 60)) : 0;
  const computedOverallAcc =
    totalKeys > 0 ? Math.round((totalCorrect / totalKeys) * 100) : 100;

  return {
    id: obj.id,
    startedAt,
    updatedAt,
    languageMode,
    stageReached: clampInt(obj.stageReached, 1, 10000, 1),
    roundReached: clampInt(obj.roundReached, 1, 100, 1),
    score: clampInt(obj.score, 0, 1000000000, 0),
    bestCombo: clampInt(obj.bestCombo, 0, 100000, 0),
    durationSec,
    overallWpm: clampInt(obj.overallWpm, 0, 400, computedOverallWpm),
    overallAccuracy: clampInt(obj.overallAccuracy, 0, 100, computedOverallAcc),
    wordsDestroyed: clampInt(
      obj.wordsDestroyed,
      0,
      1000000,
      english.wordsCompleted + hindi.wordsCompleted
    ),
    english,
    hindi,
  };
}

function getSkillTier(avgWpm: number, accuracy: number, advancedCount: number): SkillTier {
  const weighted = avgWpm * (0.7 + (accuracy / 100) * 0.3) + Math.min(18, advancedCount * 0.35);
  if (weighted >= 62) return 'Grandmaster';
  if (weighted >= 46) return 'Vanguard';
  if (weighted >= 32) return 'Ace';
  if (weighted >= 18) return 'Pilot';
  return 'Cadet';
}

function buildLanguageReport(
  sessionsChrono: SessionRecord[],
  lang: 'english' | 'hindi'
): LanguageAnalysisReport {
  const activeSessions = sessionsChrono.filter((s) => {
    const perf = s[lang];
    return perf.totalKeystrokes > 0 || perf.wordsCompleted > 0;
  });

  if (activeSessions.length === 0) {
    return {
      sessionsCount: 0,
      wordsCompleted: 0,
      correctChars: 0,
      totalKeystrokes: 0,
      activeSeconds: 0,
      avgWpm: 0,
      peakWpm: 0,
      latestWpm: 0,
      accuracy: 100,
      wpmDelta: 0,
      skillTier: 'Cadet',
      masteryScore: 0,
      difficultyCounts: createEmptyDifficultyCounts(),
      topWeakChars: [],
      wpmHistory: [],
    };
  }

  let wordsCompleted = 0;
  let correctChars = 0;
  let totalKeystrokes = 0;
  let activeSeconds = 0;
  let peakWpm = 0;
  const difficultyCounts = createEmptyDifficultyCounts();
  const mergedWeak: Record<string, number> = {};

  for (const s of activeSessions) {
    const p = s[lang];
    wordsCompleted += p.wordsCompleted;
    correctChars += p.correctChars;
    totalKeystrokes += p.totalKeystrokes;
    activeSeconds += p.activeSeconds;
    if (p.wpm > peakWpm) peakWpm = p.wpm;

    difficultyCounts.easy += p.difficultyCounts.easy;
    difficultyCounts.medium += p.difficultyCounts.medium;
    difficultyCounts.hard += p.difficultyCounts.hard;
    difficultyCounts.expert += p.difficultyCounts.expert;
    difficultyCounts.sentence += p.difficultyCounts.sentence;

    for (const [ch, count] of Object.entries(p.weakChars)) {
      mergedWeak[ch] = (mergedWeak[ch] ?? 0) + count;
    }
  }

  const avgWpm =
    correctChars > 0 && activeSeconds > 0
      ? Math.round(correctChars / 5 / Math.max(0.1, activeSeconds / 60))
      : Math.round(
          activeSessions.reduce((acc, s) => acc + s[lang].wpm, 0) / activeSessions.length
        );

  const accuracy =
    totalKeystrokes > 0 ? Math.round((correctChars / totalKeystrokes) * 100) : 100;

  const latestWpm = activeSessions[activeSessions.length - 1][lang].wpm;

  let wpmDelta = 0;
  if (activeSessions.length >= 2) {
    const split = Math.max(1, Math.floor(activeSessions.length / 2));
    const early = activeSessions.slice(0, split);
    const recent = activeSessions.slice(split);
    const earlyAvg = early.reduce((sum, s) => sum + s[lang].wpm, 0) / early.length;
    const recentAvg = recent.reduce((sum, s) => sum + s[lang].wpm, 0) / recent.length;
    wpmDelta = Math.round(recentAvg - earlyAvg);
  }

  const advancedCount =
    difficultyCounts.hard + difficultyCounts.expert + difficultyCounts.sentence;
  const speedPart = Math.min(50, (avgWpm / 65) * 50);
  const accPart = Math.min(30, (accuracy / 100) * 30);
  const complexityPart = Math.min(20, (advancedCount / 35) * 20);
  const masteryScore = Math.min(100, Math.round(speedPart + accPart + complexityPart));

  const topWeakChars = Object.entries(mergedWeak)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([char, count]) => ({ char, count }));

  const wpmHistory = activeSessions.slice(-12).map((s, idx) => ({
    sessionId: s.id,
    label: `#${idx + 1} S${s.stageReached}`,
    wpm: s[lang].wpm,
    accuracy: s[lang].accuracy,
    stageReached: s.stageReached,
  }));

  return {
    sessionsCount: activeSessions.length,
    wordsCompleted,
    correctChars,
    totalKeystrokes,
    activeSeconds: Math.round(activeSeconds),
    avgWpm,
    peakWpm,
    latestWpm,
    accuracy,
    wpmDelta,
    skillTier: getSkillTier(avgWpm, accuracy, advancedCount),
    masteryScore,
    difficultyCounts,
    topWeakChars,
    wpmHistory,
  };
}

export function computeAnalyticsSummary(
  sessionsInput: SessionRecord[],
  storageSource: 'server' | 'local'
): AnalyticsSummary {
  const chrono = [...sessionsInput].sort(
    (a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)
  );

  const english = buildLanguageReport(chrono, 'english');
  const hindi = buildLanguageReport(chrono, 'hindi');

  let totalPlaySeconds = 0;
  let totalWordsDestroyed = 0;
  let highestStage = 1;
  let highestRound = 1;
  let bestScore = 0;
  let overallPeakWpm = 0;
  let totalCorrect = 0;
  let totalKeys = 0;

  for (const s of chrono) {
    totalPlaySeconds += s.durationSec;
    totalWordsDestroyed += s.wordsDestroyed;
    if (s.score > bestScore) bestScore = s.score;
    if (s.overallWpm > overallPeakWpm) overallPeakWpm = s.overallWpm;
    if (s.stageReached > highestStage) {
      highestStage = s.stageReached;
      highestRound = s.roundReached;
    } else if (s.stageReached === highestStage && s.roundReached > highestRound) {
      highestRound = s.roundReached;
    }
    totalCorrect += s.english.correctChars + s.hindi.correctChars;
    totalKeys += s.english.totalKeystrokes + s.hindi.totalKeystrokes;
  }

  const overallAvgWpm =
    chrono.length === 0
      ? 0
      : totalCorrect > 0 && totalPlaySeconds > 0
      ? Math.round(totalCorrect / 5 / Math.max(0.1, totalPlaySeconds / 60))
      : Math.round(chrono.reduce((sum, s) => sum + s.overallWpm, 0) / chrono.length);

  const overallAccuracy =
    chrono.length === 0
      ? 100
      : totalKeys > 0
      ? Math.round((totalCorrect / totalKeys) * 100)
      : 100;

  const insights: string[] = [];
  if (chrono.length === 0) {
    insights.push('Play your first round to analyze your live English and Hindi typing progress.');
  } else {
    if (english.sessionsCount > 0 && hindi.sessionsCount > 0) {
      if (english.avgWpm >= hindi.avgWpm + 8) {
        insights.push(
          `English leads at ${english.avgWpm} WPM while Hindi averages ${hindi.avgWpm} WPM — practice Hindi InScript conjuncts to balance speed.`
        );
      } else if (hindi.avgWpm >= english.avgWpm + 6) {
        insights.push(
          `Strong Hindi velocity (${hindi.avgWpm} WPM) vs English (${english.avgWpm} WPM) — challenge yourself with Expert Shift-symbol English targets.`
        );
      } else {
        insights.push(
          `Balanced bilingual rhythm: English ${english.avgWpm} WPM (${english.accuracy}%) and Hindi ${hindi.avgWpm} WPM (${hindi.accuracy}%).`
        );
      }
    } else if (english.sessionsCount > 0) {
      insights.push(
        `English mastery is ${english.skillTier} tier (${english.avgWpm} avg WPM). Try Mixed mode to track Hindi progress alongside English.`
      );
    } else if (hindi.sessionsCount > 0) {
      insights.push(
        `Hindi mastery is ${hindi.skillTier} tier (${hindi.avgWpm} avg WPM). Try Mixed mode to benchmark English speed too.`
      );
    }

    if (english.wpmDelta > 0) {
      insights.push(`English speed improved by +${english.wpmDelta} WPM compared to earlier runs.`);
    }
    if (hindi.wpmDelta > 0) {
      insights.push(`Hindi speed improved by +${hindi.wpmDelta} WPM compared to earlier runs.`);
    }

    const enWeak = english.topWeakChars[0];
    if (enWeak) {
      insights.push(
        `English focus key: '${enWeak.char === ' ' ? 'Space' : enWeak.char}' caused ${enWeak.count} miss${enWeak.count > 1 ? 'es' : ''}.`
      );
    }
    const hiWeak = hindi.topWeakChars[0];
    if (hiWeak) {
      insights.push(
        `Hindi focus character: '${hiWeak.char === ' ' ? 'Space' : hiWeak.char}' caused ${hiWeak.count} miss${hiWeak.count > 1 ? 'es' : ''}.`
      );
    }
  }

  return {
    totalSessions: chrono.length,
    totalPlaySeconds: Math.round(totalPlaySeconds),
    totalWordsDestroyed,
    highestStage,
    highestRound,
    bestScore,
    overallAvgWpm,
    overallPeakWpm,
    overallAccuracy,
    english,
    hindi,
    recentSessions: [...chrono].reverse().slice(0, 15),
    insights: insights.slice(0, 4),
    storageSource,
  };
}
