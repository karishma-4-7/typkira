import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnalyticsModal } from './components/AnalyticsModal';
import { CustomWordsModal } from './components/CustomWordsModal';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/GameModals';
import { KeyboardHintPanel } from './components/KeyboardHintPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TargetLabelsOverlay } from './components/TargetLabelsOverlay';
import { TitleScreen } from './components/TitleScreen';
import {
  ALLY_CALLSIGNS_EN,
  ALLY_CALLSIGNS_HI,
  BUILTIN_ENGLISH_WORDS,
  BUILTIN_HINDI_WORDS,
  getStageConfig,
  INSCRIPT_CODE_MAP,
  normalizeDevanagariText,
  STAGES,
} from './data/wordBank';
import { soundEngine } from './audio/soundEngine';
import { ArcadeScene } from './engine/ArcadeScene';
import {
  ActiveTarget,
  AnalyticsSummary,
  GamePhase,
  GameSettings,
  HudSnapshot,
  LanguageMode,
  LanguagePerformance,
  SessionRecord,
  ShipClass,
  WordDifficulty,
  WordEntry,
} from './types/game';
import {
  clearAllAnalytics,
  fetchAnalyticsSummary,
  saveSessionAnalytics,
  syncPendingSessions,
} from './utils/analyticsClient';
import { createEmptyLanguagePerformance } from './utils/analyticsCore';
import {
  loadCustomWords,
  loadHighScore,
  loadSettings,
  saveCustomWords,
  saveHighScore,
  saveSettings,
} from './utils/storage';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  planetHp: 100,
  maxPlanetHp: 100,
  stage: 1,
  round: 1,
  totalRoundsInStage: STAGES[0].rounds,
  roundProgress: 0,
  roundTargetCount: 6,
  combo: 0,
  bestCombo: 0,
  wpm: 0,
  accuracy: 100,
  englishWpm: 0,
  englishAccuracy: 100,
  englishWords: 0,
  hindiWpm: 0,
  hindiAccuracy: 100,
  hindiWords: 0,
  wordsDestroyed: 0,
  friendlyFireCount: 0,
  lockedTargetId: null,
  activePromptText: '',
  activeTypedCount: 0,
};

function getRoundTargetCount(stage: number, round: number): number {
  return Math.min(28, 4 + Math.min(stage, 8) * 2 + Math.floor(Math.max(0, stage - 8) * 0.8) + round);
}

function generateSessionId(): string {
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function computeLangMetrics(perf: LanguagePerformance): { wpm: number; accuracy: number } {
  const minutes = Math.max(0.08, perf.activeSeconds / 60);
  const wpm = perf.correctChars > 0 ? Math.round(perf.correctChars / 5 / minutes) : 0;
  const accuracy =
    perf.totalKeystrokes > 0 ? Math.round((perf.correctChars / perf.totalKeystrokes) * 100) : 100;
  return { wpm, accuracy };
}

export default function App() {
  const playfieldContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ArcadeScene | null>(null);
  const imeInputRef = useRef<HTMLInputElement | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [customWords, setCustomWords] = useState<WordEntry[]>(() => loadCustomWords());
  const [highScore, setHighScore] = useState<number>(() => loadHighScore());
  const [phase, setPhase] = useState<GamePhase>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [targets, setTargets] = useState<ActiveTarget[]>([]);
  const [playfieldSize, setPlayfieldSize] = useState({ width: 960, height: 640 });
  const [pressedCodes, setPressedCodes] = useState<Set<string>>(() => new Set());
  const [shiftHeld, setShiftHeld] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [analyticsModalOpen, setAnalyticsModalOpen] = useState(false);
  const [analyticsSummary, setAnalyticsSummary] = useState<AnalyticsSummary | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    tone: 'good' | 'warn' | 'bad';
  } | null>(null);
  const [learnedWords, setLearnedWords] = useState<Array<{ word: string; meaning?: string }>>([]);

  // Mutable simulation state accessed by timers/callbacks without stale closures
  const simRef = useRef({
    sessionId: generateSessionId(),
    sessionStartedAt: new Date().toISOString(),
    phase: 'title' as GamePhase,
    settings,
    customWords,
    targets: new Map<string, ActiveTarget>(),
    lockedTargetId: null as string | null,
    lastTypedLanguage: 'english' as 'english' | 'hindi',
    score: 0,
    planetHp: 100,
    maxPlanetHp: 100,
    stage: 1,
    round: 1,
    roundSpawnedHostiles: 0,
    roundDefeatedHostiles: 0,
    roundTargetCount: 6,
    combo: 0,
    bestCombo: 0,
    correctChars: 0,
    totalKeystrokes: 0,
    wordsDestroyed: 0,
    friendlyFireCount: 0,
    playSeconds: 0,
    spawnTimer: 0,
    lastAnalyticsSyncSec: 0,
    english: createEmptyLanguagePerformance(),
    hindi: createEmptyLanguagePerformance(),
  });

  useEffect(() => {
    simRef.current.settings = settings;
    saveSettings(settings);
    soundEngine.setMuted(settings.muted);
  }, [settings]);

  useEffect(() => {
    simRef.current.customWords = customWords;
    saveCustomWords(customWords);
  }, [customWords]);

  useEffect(() => {
    simRef.current.phase = phase;
    sceneRef.current?.setPhase(phase);
    if (phase === 'playing' && settings.hindiInputMode === 'ime') {
      imeInputRef.current?.focus();
    }
  }, [phase, settings.hindiInputMode]);

  // Measure playfield container so word badges stay cleanly inside canvas bounds
  useEffect(() => {
    const el = playfieldContainerRef.current;
    if (!el) return;
    const updateSize = () => {
      const r = el.getBoundingClientRect();
      setPlayfieldSize({
        width: Math.max(320, Math.round(r.width)),
        height: Math.max(240, Math.round(r.height)),
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const showToast = useCallback((text: string, tone: 'good' | 'warn' | 'bad') => {
    setToastMessage({ text, tone });
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2400);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    const onOfflineReady = () => {
      showToast('Game cached for offline play', 'good');
    };
    window.addEventListener('aegis-offline-ready', onOfflineReady);
    return () => window.removeEventListener('aegis-offline-ready', onOfflineReady);
  }, [showToast]);

  const buildSessionSnapshot = useCallback((): SessionRecord => {
    const s = simRef.current;
    const minutes = Math.max(0.08, s.playSeconds / 60);
    const overallWpm = s.correctChars > 0 ? Math.round(s.correctChars / 5 / minutes) : 0;
    const overallAccuracy =
      s.totalKeystrokes > 0 ? Math.round((s.correctChars / s.totalKeystrokes) * 100) : 100;

    const enMetrics = computeLangMetrics(s.english);
    const hiMetrics = computeLangMetrics(s.hindi);

    return {
      id: s.sessionId,
      startedAt: s.sessionStartedAt,
      updatedAt: new Date().toISOString(),
      languageMode: s.settings.languageMode,
      stageReached: s.stage,
      roundReached: s.round,
      score: s.score,
      bestCombo: s.bestCombo,
      durationSec: Math.round(s.playSeconds),
      overallWpm,
      overallAccuracy,
      wordsDestroyed: s.wordsDestroyed,
      english: {
        ...s.english,
        activeSeconds: Math.round(s.english.activeSeconds),
        wpm: enMetrics.wpm,
        accuracy: enMetrics.accuracy,
        difficultyCounts: { ...s.english.difficultyCounts },
        weakChars: { ...s.english.weakChars },
      },
      hindi: {
        ...s.hindi,
        activeSeconds: Math.round(s.hindi.activeSeconds),
        wpm: hiMetrics.wpm,
        accuracy: hiMetrics.accuracy,
        difficultyCounts: { ...s.hindi.difficultyCounts },
        weakChars: { ...s.hindi.weakChars },
      },
    };
  }, []);

  const persistCurrentSession = useCallback(async () => {
    const s = simRef.current;
    if (s.totalKeystrokes === 0 && s.wordsDestroyed === 0) return;
    const record = buildSessionSnapshot();
    const summary = await saveSessionAnalytics(record);
    setAnalyticsSummary(summary);
  }, [buildSessionSnapshot]);

  const refreshAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const s = simRef.current;
      if (s.totalKeystrokes > 0 || s.wordsDestroyed > 0) {
        const updated = await saveSessionAnalytics(buildSessionSnapshot());
        setAnalyticsSummary(updated);
      } else {
        const fetched = await fetchAnalyticsSummary();
        setAnalyticsSummary(fetched);
      }
    } finally {
      setAnalyticsLoading(false);
    }
  }, [buildSessionSnapshot]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refreshAnalytics(); }, 0);
    const handleOnline = () => {
      syncPendingSessions().then((summary) => {
        if (summary) setAnalyticsSummary(summary);
      });
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', handleOnline);
    };
  }, [refreshAnalytics]);

  const openAnalytics = useCallback(() => {
    if (simRef.current.phase === 'playing') {
      setPhase('paused');
    }
    setAnalyticsModalOpen(true);
    refreshAnalytics();
  }, [refreshAnalytics]);

  const syncHud = useCallback(() => {
    const s = simRef.current;
    const locked = s.lockedTargetId ? s.targets.get(s.lockedTargetId) ?? null : null;
    const minutes = Math.max(0.08, s.playSeconds / 60);
    const wpm = s.correctChars > 0 ? Math.round(s.correctChars / 5 / minutes) : 0;
    const accuracy =
      s.totalKeystrokes > 0 ? Math.round((s.correctChars / s.totalKeystrokes) * 100) : 100;
    const enMetrics = computeLangMetrics(s.english);
    const hiMetrics = computeLangMetrics(s.hindi);
    const stageCfg = getStageConfig(s.stage);

    setHud({
      score: s.score,
      planetHp: s.planetHp,
      maxPlanetHp: s.maxPlanetHp,
      stage: s.stage,
      round: s.round,
      totalRoundsInStage: stageCfg.rounds,
      roundProgress: s.roundDefeatedHostiles,
      roundTargetCount: s.roundTargetCount,
      combo: s.combo,
      bestCombo: s.bestCombo,
      wpm,
      accuracy,
      englishWpm: enMetrics.wpm,
      englishAccuracy: enMetrics.accuracy,
      englishWords: s.english.wordsCompleted,
      hindiWpm: hiMetrics.wpm,
      hindiAccuracy: hiMetrics.accuracy,
      hindiWords: s.hindi.wordsCompleted,
      wordsDestroyed: s.wordsDestroyed,
      friendlyFireCount: s.friendlyFireCount,
      lockedTargetId: s.lockedTargetId,
      activePromptText: locked?.word ?? '',
      activeTypedCount: locked?.typedIndex ?? 0,
      activeMeaning: locked?.meaning,
      activeLanguage: locked?.language,
    });
  }, []);

  const pickWordEntry = useCallback(
    (shipClass: ShipClass, stage: number, round: number): WordEntry => {
      const s = simRef.current;
      const mode = s.settings.languageMode;

      if (shipClass === 'ally') {
        const pool =
          mode === 'hindi'
            ? ALLY_CALLSIGNS_HI
            : mode === 'english'
            ? ALLY_CALLSIGNS_EN
            : [...ALLY_CALLSIGNS_EN, ...ALLY_CALLSIGNS_HI];
        return pool[Math.floor(Math.random() * pool.length)];
      }

      const activeCustom = s.customWords.filter((w) =>
        mode === 'bilingual' ? true : w.language === mode
      );
      const customPool = activeCustom.length > 0 ? activeCustom : s.customWords;

      if (s.settings.customWordsMixMode === 'customOnly' && customPool.length > 0) {
        return customPool[Math.floor(Math.random() * customPool.length)];
      }

      if (customPool.length > 0 && Math.random() < 0.35) {
        return customPool[Math.floor(Math.random() * customPool.length)];
      }

      // Smoothly balance Hindi & English in Mixed mode
      let chosenLang: 'english' | 'hindi';
      if (mode === 'english') chosenLang = 'english';
      else if (mode === 'hindi') chosenLang = 'hindi';
      else {
        const activeHostiles = Array.from(s.targets.values()).filter((t) => t.isHostile);
        const enCount = activeHostiles.filter((t) => t.language === 'english').length;
        const hiCount = activeHostiles.filter((t) => t.language === 'hindi').length;
        if (enCount < hiCount) chosenLang = 'english';
        else if (hiCount < enCount) chosenLang = 'hindi';
        else chosenLang = Math.random() < 0.5 ? 'english' : 'hindi';
      }

      const builtinPool = chosenLang === 'hindi' ? BUILTIN_HINDI_WORDS : BUILTIN_ENGLISH_WORDS;

      // Endless progressive difficulty ramp: gentle start -> escalating hard, expert, and multi-word sentences
      let allowedDiffs: WordDifficulty[] = ['easy'];
      if (stage === 1) {
        if (round === 1) {
          allowedDiffs = ['easy'];
        } else if (round === 2) {
          allowedDiffs = shipClass === 'raider' ? ['easy'] : Math.random() < 0.55 ? ['easy'] : ['medium'];
        } else {
          if (shipClass === 'dreadnought') allowedDiffs = ['medium', 'hard'];
          else if (shipClass === 'raider') allowedDiffs = ['easy'];
          else allowedDiffs = ['easy', 'medium'];
        }
      } else if (stage === 2) {
        if (round === 1) {
          allowedDiffs = shipClass === 'raider' ? ['easy', 'medium'] : ['medium'];
        } else {
          if (shipClass === 'dreadnought') allowedDiffs = ['hard', 'sentence'];
          else if (shipClass === 'raider') allowedDiffs = ['easy', 'medium'];
          else allowedDiffs = ['medium', 'hard'];
        }
      } else if (stage === 3) {
        if (shipClass === 'dreadnought') allowedDiffs = ['hard', 'expert', 'sentence'];
        else if (shipClass === 'raider') allowedDiffs = ['medium', 'hard'];
        else allowedDiffs = round >= 2 ? ['medium', 'hard', 'sentence'] : ['medium', 'hard'];
      } else if (stage === 4) {
        if (shipClass === 'dreadnought') allowedDiffs = ['expert', 'sentence'];
        else if (shipClass === 'raider') allowedDiffs = ['medium', 'hard'];
        else allowedDiffs = ['hard', 'expert', 'sentence'];
      } else {
        // Stage 5+ endless escalation: lots of very difficult words & multi-word phrases
        if (shipClass === 'dreadnought') allowedDiffs = ['expert', 'sentence'];
        else if (shipClass === 'raider') allowedDiffs = ['hard', 'medium'];
        else allowedDiffs = Math.random() < 0.72 ? ['hard', 'expert'] : ['sentence'];
      }

      let candidates = builtinPool.filter((w) => allowedDiffs.includes(w.difficulty));
      if (candidates.length === 0) candidates = builtinPool;

      const usedFirstChars = new Set(
        Array.from(s.targets.values()).map((t) => Array.from(t.word)[0])
      );
      const distinct = candidates.filter((c) => !usedFirstChars.has(Array.from(c.text)[0]));
      const finalPool = distinct.length > 0 ? distinct : candidates;
      return finalPool[Math.floor(Math.random() * finalPool.length)];
    },
    []
  );

  const spawnNextWaveTarget = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'playing') return;

    const stageCfg = getStageConfig(s.stage);
    const maxConc = Math.min(8, stageCfg.maxConcurrent + Math.floor((s.round - 1) * 0.7));
    if (s.targets.size >= maxConc) return;

    const hostilesRemainingToSpawn = s.roundTargetCount - s.roundSpawnedHostiles;
    if (hostilesRemainingToSpawn <= 0) return;

    const hasAllyActive = Array.from(s.targets.values()).some((t) => !t.isHostile);
    const shouldSpawnAlly =
      !hasAllyActive && s.roundSpawnedHostiles >= 1 && Math.random() < stageCfg.allyChance;

    let shipClass: ShipClass;
    if (shouldSpawnAlly) {
      shipClass = 'ally';
    } else {
      const r = Math.random();
      const dreadChance =
        s.stage === 1 && s.round < 3
          ? 0
          : s.round >= 2
          ? stageCfg.dreadnoughtChance
          : stageCfg.dreadnoughtChance * 0.55;
      const raiderChance = s.stage === 1 && s.round === 1 ? 0.15 : stageCfg.raiderChance;
      if (r < dreadChance) {
        shipClass = 'dreadnought';
      } else if (r < dreadChance + raiderChance) {
        shipClass = 'raider';
      } else {
        shipClass = 'striker';
      }
    }

    const entry = pickWordEntry(shipClass, s.stage, s.round);
    const roundSpeedBoost = 1 + (s.round - 1) * 0.11;
    let speed = stageCfg.baseSpeed * roundSpeedBoost;
    if (shipClass === 'raider') speed *= 1.28;
    else if (shipClass === 'dreadnought') speed *= 0.65;
    else if (shipClass === 'ally') speed = 2.2;

    if (entry.language === 'hindi' && shipClass !== 'ally') {
      speed *= 0.85;
    }

    const charLen = Array.from(entry.text).length;
    if (charLen > 15) {
      speed *= 0.72;
    } else if (charLen > 11) {
      speed *= 0.8;
    }

    const target: ActiveTarget = {
      id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      word: entry.text,
      meaning: entry.meaning,
      language: entry.language,
      difficulty: entry.difficulty,
      shipClass,
      typedIndex: 0,
      isLocked: false,
      isHostile: shipClass !== 'ally',
      speed,
      maxHp: charLen,
      hp: charLen,
      hitFlash: 0,
      screenX: 0,
      screenY: 0,
      visible: false,
      distanceToPlanet: 600,
      maxDistance: 600,
    };

    s.targets.set(target.id, target);
    if (target.isHostile) {
      s.roundSpawnedHostiles += 1;
    }
    sceneRef.current?.spawnEnemy(target);
  }, [pickWordEntry]);

  // Endless Progression: Never ends in victory; seamlessly advances to Sector N+1 infinitely!
  const advanceRoundOrStage = useCallback(() => {
    const s = simRef.current;
    const stageCfg = getStageConfig(s.stage);

    if (s.round < stageCfg.rounds) {
      s.round += 1;
      s.roundSpawnedHostiles = 0;
      s.roundDefeatedHostiles = 0;
      s.roundTargetCount = getRoundTargetCount(s.stage, s.round);
      s.spawnTimer = 0.75;
      showToast(`Stage ${s.stage} · Round ${s.round} Incoming!`, 'warn');
      soundEngine.playLockChime();
      syncHud();
    } else {
      const nextStage = s.stage + 1;
      const nextCfg = getStageConfig(nextStage);
      s.stage = nextStage;
      s.round = 1;
      s.roundSpawnedHostiles = 0;
      s.roundDefeatedHostiles = 0;
      s.roundTargetCount = getRoundTargetCount(nextStage, 1);
      s.planetHp = Math.min(s.maxPlanetHp, s.planetHp + 20);
      s.spawnTimer = 1.1;

      sceneRef.current?.setStageTheme(nextCfg);
      soundEngine.playStageClear();
      saveHighScore(s.score);
      setHighScore((prev) => Math.max(prev, s.score));
      showToast(`Stage ${nextStage}: ${nextCfg.name} · +20% Shield!`, 'good');
      persistCurrentSession();
      syncHud();
    }
  }, [persistCurrentSession, showToast, syncHud]);

  // Mount 2D ArcadeScene once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const scene = new ArcadeScene(mount, STAGES[0], {
      onTargetsProjected: (projected) => {
        setTargets(projected);
      },
      onEnemyImpactPlanet: (impacted) => {
        const s = simRef.current;
        if (!s.targets.has(impacted.id)) return;
        s.targets.delete(impacted.id);
        if (s.lockedTargetId === impacted.id) {
          s.lockedTargetId = null;
          sceneRef.current?.clearAllLocks();
        }
        const dmg = impacted.shipClass === 'dreadnought' ? 24 : impacted.shipClass === 'raider' ? 12 : 16;
        s.planetHp = Math.max(0, s.planetHp - dmg);
        s.combo = 0;
        s.roundDefeatedHostiles += 1;
        soundEngine.playShieldHit();
        showToast(`Shield Hit! -${dmg}%`, 'bad');

        if (s.planetHp <= 0) {
          saveHighScore(s.score);
          setHighScore((prev) => Math.max(prev, s.score));
          setPhase('gameOver');
          persistCurrentSession();
        } else if (
          s.roundDefeatedHostiles >= s.roundTargetCount &&
          Array.from(s.targets.values()).every((t) => !t.isHostile)
        ) {
          advanceRoundOrStage();
        }
        syncHud();
      },
      onAllyPassedSafely: (ally) => {
        const s = simRef.current;
        if (!s.targets.has(ally.id)) return;
        s.targets.delete(ally.id);
        if (s.lockedTargetId === ally.id) {
          s.lockedTargetId = null;
        }
        s.planetHp = Math.min(s.maxPlanetHp, s.planetHp + 5);
        s.score += 50;
        soundEngine.playAllyHeal();
        showToast('Allied Shuttle Saved · +5% Shield', 'good');
        syncHud();
      },
    });

    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [advanceRoundOrStage, persistCurrentSession, showToast, syncHud]);

  // Gameplay wave spawner, per-language speed clock, and periodic analytics checkpointing
  useEffect(() => {
    if (phase !== 'playing') return;

    const interval = window.setInterval(() => {
      const s = simRef.current;
      if (s.phase !== 'playing') return;

      s.playSeconds += 0.2;
      s.spawnTimer -= 0.2;

      // Attribute active typing time accurately per language for independent EN/HI WPM
      const locked = s.lockedTargetId ? s.targets.get(s.lockedTargetId) : undefined;
      if (locked) {
        s[locked.language].activeSeconds += 0.2;
      } else if (s.settings.languageMode === 'english') {
        s.english.activeSeconds += 0.2;
      } else if (s.settings.languageMode === 'hindi') {
        s.hindi.activeSeconds += 0.2;
      } else {
        const activeHostiles = Array.from(s.targets.values()).filter((t) => t.isHostile);
        const hasEn = activeHostiles.some((t) => t.language === 'english');
        const hasHi = activeHostiles.some((t) => t.language === 'hindi');
        if (hasEn && hasHi) {
          s.english.activeSeconds += 0.1;
          s.hindi.activeSeconds += 0.1;
        } else if (hasEn) {
          s.english.activeSeconds += 0.2;
        } else if (hasHi) {
          s.hindi.activeSeconds += 0.2;
        } else {
          s[s.lastTypedLanguage].activeSeconds += 0.2;
        }
      }

      // Auto-sync live progress to backend every 15s while playing
      if (s.playSeconds - s.lastAnalyticsSyncSec >= 15) {
        s.lastAnalyticsSyncSec = s.playSeconds;
        persistCurrentSession();
      }

      const stageCfg = getStageConfig(s.stage);
      const dynamicInterval = Math.max(1.2, stageCfg.spawnIntervalSec - (s.round - 1) * 0.18);

      const hostileCount = Array.from(s.targets.values()).filter((t) => t.isHostile).length;
      if (
        (s.spawnTimer <= 0 || hostileCount === 0) &&
        s.roundSpawnedHostiles < s.roundTargetCount
      ) {
        spawnNextWaveTarget();
        s.spawnTimer = dynamicInterval;
      } else if (
        s.roundDefeatedHostiles >= s.roundTargetCount &&
        hostileCount === 0
      ) {
        advanceRoundOrStage();
      }
      syncHud();
    }, 200);

    return () => clearInterval(interval);
  }, [phase, spawnNextWaveTarget, advanceRoundOrStage, persistCurrentSession, syncHud]);

  const startNewGame = useCallback(() => {
    const s = simRef.current;
    sceneRef.current?.clearAllEnemies();
    sceneRef.current?.setStageTheme(STAGES[0]);

    s.sessionId = generateSessionId();
    s.sessionStartedAt = new Date().toISOString();
    s.targets.clear();
    s.lockedTargetId = null;
    s.lastTypedLanguage = s.settings.languageMode === 'hindi' ? 'hindi' : 'english';
    s.score = 0;
    s.planetHp = 100;
    s.maxPlanetHp = 100;
    s.stage = 1;
    s.round = 1;
    s.roundSpawnedHostiles = 0;
    s.roundDefeatedHostiles = 0;
    s.roundTargetCount = getRoundTargetCount(1, 1);
    s.combo = 0;
    s.bestCombo = 0;
    s.correctChars = 0;
    s.totalKeystrokes = 0;
    s.wordsDestroyed = 0;
    s.friendlyFireCount = 0;
    s.playSeconds = 0;
    s.spawnTimer = 0.25;
    s.lastAnalyticsSyncSec = 0;
    s.english = createEmptyLanguagePerformance();
    s.hindi = createEmptyLanguagePerformance();

    setLearnedWords([]);
    setTargets([]);
    setPhase('playing');
    syncHud();
    window.setTimeout(() => {
      if (simRef.current.phase === 'playing') spawnNextWaveTarget();
    }, 120);
    window.setTimeout(() => {
      if (simRef.current.phase === 'playing') spawnNextWaveTarget();
    }, 950);
  }, [spawnNextWaveTarget, syncHud]);

  const handleNextStage = useCallback(() => {
    const s = simRef.current;
    const nextStage = s.stage + 1;
    const stageCfg = getStageConfig(nextStage);
    sceneRef.current?.clearAllEnemies();
    sceneRef.current?.setStageTheme(stageCfg);

    s.targets.clear();
    s.lockedTargetId = null;
    s.stage = nextStage;
    s.round = 1;
    s.roundSpawnedHostiles = 0;
    s.roundDefeatedHostiles = 0;
    s.roundTargetCount = getRoundTargetCount(nextStage, 1);
    s.planetHp = Math.min(s.maxPlanetHp, s.planetHp + 20);
    s.spawnTimer = 0.25;

    setPhase('playing');
    syncHud();
    window.setTimeout(() => {
      if (simRef.current.phase === 'playing') spawnNextWaveTarget();
    }, 100);
    window.setTimeout(() => {
      if (simRef.current.phase === 'playing') spawnNextWaveTarget();
    }, 900);
  }, [spawnNextWaveTarget, syncHud]);

  const unlockCurrentTarget = useCallback(() => {
    const s = simRef.current;
    if (!s.lockedTargetId) return;
    const prev = s.targets.get(s.lockedTargetId);
    if (prev) {
      prev.isLocked = false;
      sceneRef.current?.updateTargetState(prev.id, prev.typedIndex, false);
    }
    s.lockedTargetId = null;
    sceneRef.current?.clearAllLocks();
    syncHud();
  }, [syncHud]);

  const switchTargetLock = useCallback(() => {
    const s = simRef.current;
    const hostiles = Array.from(s.targets.values())
      .filter((t) => t.isHostile)
      .sort((a, b) => a.distanceToPlanet - b.distanceToPlanet);
    if (hostiles.length === 0) return;
    const curIdx = hostiles.findIndex((t) => t.id === s.lockedTargetId);
    const nextTarget = hostiles[(curIdx + 1) % hostiles.length];
    if (s.lockedTargetId && s.targets.has(s.lockedTargetId)) {
      const prev = s.targets.get(s.lockedTargetId)!;
      prev.isLocked = false;
      sceneRef.current?.updateTargetState(prev.id, prev.typedIndex, false);
    }
    s.lockedTargetId = nextTarget.id;
    nextTarget.isLocked = true;
    sceneRef.current?.updateTargetState(nextTarget.id, nextTarget.typedIndex, true);
    soundEngine.playLockChime();
    syncHud();
  }, [syncHud]);

  const processTypedInput = useCallback(
    (rawChar: string, inScriptCandidate?: string) => {
      const s = simRef.current;
      if (s.phase !== 'playing') return;

      const tryConsumeOnTarget = (target: ActiveTarget, candidate: string): boolean => {
        const chars = Array.from(target.word);
        const candChars = Array.from(candidate);
        if (target.typedIndex + candChars.length > chars.length) return false;
        for (let i = 0; i < candChars.length; i++) {
          if (chars[target.typedIndex + i] !== candChars[i]) return false;
        }
        return true;
      };

      let locked = s.lockedTargetId ? s.targets.get(s.lockedTargetId) : undefined;

      if (!locked) {
        const allTargets = Array.from(s.targets.values());
        const sortedHostiles = allTargets
          .filter((t) => t.isHostile)
          .sort((a, b) => a.distanceToPlanet - b.distanceToPlanet);
        const allies = allTargets.filter((t) => !t.isHostile);
        const ordered = [...sortedHostiles, ...allies];

        let matchedChar = rawChar;
        let match = ordered.find((t) => {
          if (t.language === 'hindi' && inScriptCandidate && s.settings.hindiInputMode === 'inscript') {
            return tryConsumeOnTarget(t, inScriptCandidate);
          }
          return tryConsumeOnTarget(t, rawChar);
        });

        if (!match && inScriptCandidate) {
          match = ordered.find((t) => tryConsumeOnTarget(t, inScriptCandidate));
          if (match) matchedChar = inScriptCandidate;
        }

        if (!match) {
          s.totalKeystrokes += 1;
          const fallbackLang =
            s.settings.languageMode === 'bilingual'
              ? sortedHostiles[0]?.language ?? s.lastTypedLanguage
              : s.settings.languageMode;
          s[fallbackLang].totalKeystrokes += 1;
          s.combo = 0;
          soundEngine.playErrorBuzz();
          syncHud();
          return;
        }

        if (match.language === 'hindi' && inScriptCandidate && s.settings.hindiInputMode === 'inscript') {
          if (tryConsumeOnTarget(match, inScriptCandidate)) {
            matchedChar = inScriptCandidate;
          }
        }

        s.lockedTargetId = match.id;
        match.isLocked = true;
        locked = match;
        soundEngine.playLockChime();
        rawChar = matchedChar;
      } else {
        if (
          locked.language === 'hindi' &&
          inScriptCandidate &&
          s.settings.hindiInputMode === 'inscript' &&
          tryConsumeOnTarget(locked, inScriptCandidate)
        ) {
          rawChar = inScriptCandidate;
        }
      }

      const langPerf = s[locked.language];
      s.lastTypedLanguage = locked.language;

      if (!tryConsumeOnTarget(locked, rawChar)) {
        s.totalKeystrokes += 1;
        langPerf.totalKeystrokes += 1;
        const expectedChar = Array.from(locked.word)[locked.typedIndex];
        if (expectedChar) {
          langPerf.weakChars[expectedChar] = (langPerf.weakChars[expectedChar] ?? 0) + 1;
        }
        s.combo = 0;
        soundEngine.playErrorBuzz();
        syncHud();
        return;
      }

      const consumedLen = Array.from(rawChar).length;
      locked.typedIndex += consumedLen;
      s.correctChars += consumedLen;
      s.totalKeystrokes += consumedLen;
      langPerf.correctChars += consumedLen;
      langPerf.totalKeystrokes += consumedLen;
      s.combo += 1;
      s.bestCombo = Math.max(s.bestCombo, s.combo);

      sceneRef.current?.updateTargetState(locked.id, locked.typedIndex, true);
      sceneRef.current?.fireShotAt(locked.id);
      soundEngine.playLaserShot(s.combo);

      const totalChars = Array.from(locked.word).length;
      if (locked.typedIndex >= totalChars) {
        const destroyed = locked;
        s.targets.delete(destroyed.id);
        s.lockedTargetId = null;
        sceneRef.current?.clearAllLocks();
        sceneRef.current?.destroyEnemy(destroyed.id, !destroyed.isHostile);

        if (destroyed.isHostile) {
          const mult = 1 + Math.min(2.5, Math.floor(s.combo / 10) * 0.25);
          const classBonus =
            destroyed.shipClass === 'dreadnought'
              ? 180
              : destroyed.shipClass === 'raider'
              ? 75
              : 40;
          s.score += Math.round((totalChars * 15 + classBonus) * mult);
          s.wordsDestroyed += 1;
          s.roundDefeatedHostiles += 1;
          langPerf.wordsCompleted += 1;
          const diffKey: WordDifficulty = destroyed.difficulty ?? 'medium';
          langPerf.difficultyCounts[diffKey] = (langPerf.difficultyCounts[diffKey] ?? 0) + 1;

          soundEngine.playExplosion(destroyed.shipClass === 'dreadnought');
          setLearnedWords((prev) => [
            { word: destroyed.word, meaning: destroyed.meaning },
            ...prev.slice(0, 15),
          ]);

          if (
            s.roundDefeatedHostiles >= s.roundTargetCount &&
            Array.from(s.targets.values()).every((t) => !t.isHostile)
          ) {
            advanceRoundOrStage();
          }
        } else {
          s.score = Math.max(0, s.score - 100);
          s.combo = 0;
          s.friendlyFireCount += 1;
          soundEngine.playShieldHit();
          showToast('Friendly Fire! Spare Allied Shuttles (-100)', 'bad');
        }
      }

      syncHud();
    },
    [advanceRoundOrStage, showToast, syncHud]
  );

  // Global Keyboard Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (analyticsModalOpen) {
        if (e.key === 'Escape') setAnalyticsModalOpen(false);
        return;
      }
      if (customModalOpen) {
        if (e.key === 'Escape') setCustomModalOpen(false);
        return;
      }

      setCapsLockOn(e.getModifierState('CapsLock'));
      if (e.key === 'Shift') setShiftHeld(true);

      setPressedCodes((prev) => {
        const next = new Set(prev);
        next.add(e.code);
        return next;
      });

      if (e.key === 'F2') {
        e.preventDefault();
        setSettings((prev) => ({ ...prev, showKeyboardHint: !prev.showKeyboardHint }));
        return;
      }

      if (simRef.current.phase === 'title') {
        if (e.key === 'Enter') {
          e.preventDefault();
          startNewGame();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (simRef.current.phase === 'playing') {
          setPhase('paused');
          persistCurrentSession();
        } else if (simRef.current.phase === 'paused') {
          setPhase('playing');
        }
        return;
      }

      if (simRef.current.phase !== 'playing') return;

      if (e.key === 'Tab') {
        e.preventDefault();
        switchTargetLock();
        return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        unlockCurrentTarget();
        return;
      }

      if (e.isComposing || e.key === 'Process') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const activeElIsIme = document.activeElement === imeInputRef.current;
      if (activeElIsIme && simRef.current.settings.hindiInputMode === 'ime') {
        if (e.key === ' ') {
          e.preventDefault();
          processTypedInput(' ');
        }
        return;
      }

      if (e.key.length === 1) {
        e.preventDefault();
        const mapped = INSCRIPT_CODE_MAP[e.code];
        const inScriptChar = mapped ? (e.shiftKey ? mapped.shift : mapped.normal) : undefined;
        processTypedInput(e.key, inScriptChar);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftHeld(false);
      setCapsLockOn(e.getModifierState('CapsLock'));
      setPressedCodes((prev) => {
        if (!prev.has(e.code)) return prev;
        const next = new Set(prev);
        next.delete(e.code);
        return next;
      });
    };

    const onBlur = () => {
      setShiftHeld(false);
      setPressedCodes(new Set());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    analyticsModalOpen,
    customModalOpen,
    persistCurrentSession,
    processTypedInput,
    startNewGame,
    switchTargetLock,
    unlockCurrentTarget,
  ]);

  const hintTarget = useMemo(() => {
    if (hud.lockedTargetId) {
      return targets.find((t) => t.id === hud.lockedTargetId) ?? null;
    }
    const hostiles = targets
      .filter((t) => t.isHostile)
      .sort((a, b) => a.distanceToPlanet - b.distanceToPlanet);
    return hostiles[0] ?? targets[0] ?? null;
  }, [hud.lockedTargetId, targets]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#060911] text-slate-100">
      {/* Hidden input for OS Hindi IME composition */}
      <input
        ref={imeInputRef}
        type="text"
        aria-hidden="true"
        tabIndex={-1}
        className="pointer-events-none fixed -left-[9999px] top-0 h-1 w-1 opacity-0"
        onChange={(e) => {
          const val = normalizeDevanagariText(e.target.value);
          if (!val) return;
          e.target.value = '';
          for (const ch of Array.from(val)) {
            processTypedInput(ch);
          }
        }}
      />

      {/* Slim Top Command Header (Only during active / paused / summary phases; never covers canvas) */}
      {phase !== 'title' && (
        <GameHud
          hud={hud}
          showKeyboardHint={settings.showKeyboardHint}
          onToggleKeyboardHint={() =>
            setSettings((prev) => ({ ...prev, showKeyboardHint: !prev.showKeyboardHint }))
          }
          muted={settings.muted}
          onToggleMute={() => setSettings((prev) => ({ ...prev, muted: !prev.muted }))}
          languageMode={settings.languageMode}
          hindiInputMode={settings.hindiInputMode}
          onToggleHindiInputMode={() => {
            const nextMode = settings.hindiInputMode === 'inscript' ? 'ime' : 'inscript';
            setSettings((prev) => ({ ...prev, hindiInputMode: nextMode }));
            if (nextMode === 'ime') {
              setTimeout(() => imeInputRef.current?.focus(), 20);
            }
          }}
          onPause={() => {
            if (phase === 'paused') {
              setPhase('playing');
            } else {
              setPhase('paused');
              persistCurrentSession();
            }
          }}
          onOpenAnalytics={openAnalytics}
          capsLockOn={capsLockOn}
          toastMessage={toastMessage}
        />
      )}

      {/* Main Split Workspace: Left 2D Playfield + Optional Right Side Keyboard Hint Dock */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        {/* Left: Unobstructed 2D Arcade Playfield */}
        <div
          ref={playfieldContainerRef}
          className="relative min-h-0 min-w-0 flex-1 overflow-hidden"
        >
          <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

          {phase !== 'title' && (
            <TargetLabelsOverlay
              targets={targets}
              lockedTargetId={hud.lockedTargetId}
              playfieldWidth={playfieldSize.width}
              playfieldHeight={playfieldSize.height}
            />
          )}
        </div>

        {/* Right: Side Hint & Keyboard Panel (Sibling layout — NEVER covers the game!) */}
        {phase === 'playing' && (
          <KeyboardHintPanel
            visible={settings.showKeyboardHint}
            onToggleVisible={() =>
              setSettings((prev) => ({ ...prev, showKeyboardHint: false }))
            }
            activeTarget={hintTarget}
            languageMode={settings.languageMode}
            hindiInputMode={settings.hindiInputMode}
            pressedCodes={pressedCodes}
            shiftHeld={shiftHeld}
            learnedWords={learnedWords}
            onVirtualKeyClick={(char) => processTypedInput(char, char)}
            onUnlockTarget={unlockCurrentTarget}
            onSwitchTarget={switchTargetLock}
          />
        )}
      </div>

      {/* Title Screen */}
      {phase === 'title' && (
        <TitleScreen
          settings={settings}
          highScore={highScore}
          customCount={customWords.length}
          onStart={startNewGame}
          onChangeLanguage={(languageMode: LanguageMode) =>
            setSettings((prev) => ({ ...prev, languageMode }))
          }
          onToggleKeyboardHint={() =>
            setSettings((prev) => ({ ...prev, showKeyboardHint: !prev.showKeyboardHint }))
          }
          onToggleMute={() => setSettings((prev) => ({ ...prev, muted: !prev.muted }))}
          onOpenCustomWords={() => setCustomModalOpen(true)}
          onOpenAnalytics={openAnalytics}
        />
      )}

      {/* Pause / Game Over Modals */}
      <GameModals
        phase={phase}
        hud={hud}
        settings={settings}
        highScore={highScore}
        learnedWords={learnedWords}
        onResume={() => setPhase('playing')}
        onNextStage={handleNextStage}
        onRestart={() => {
          persistCurrentSession();
          startNewGame();
        }}
        onReturnTitle={() => {
          persistCurrentSession();
          sceneRef.current?.clearAllEnemies();
          sceneRef.current?.setStageTheme(STAGES[0]);
          setTargets([]);
          setPhase('title');
        }}
        onToggleKeyboardHint={() =>
          setSettings((prev) => ({ ...prev, showKeyboardHint: !prev.showKeyboardHint }))
        }
        onOpenCustomWords={() => setCustomModalOpen(true)}
        onOpenAnalytics={openAnalytics}
      />

      {/* Custom Words & Sentences Manager */}
      <CustomWordsModal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        customWords={customWords}
        mixMode={settings.customWordsMixMode}
        onChangeMixMode={(customWordsMixMode) =>
          setSettings((prev) => ({ ...prev, customWordsMixMode }))
        }
        onUpdateWords={setCustomWords}
      />

      {/* Backend Progress & English/Hindi Analytics Dashboard */}
      <AnalyticsModal
        open={analyticsModalOpen}
        onClose={() => setAnalyticsModalOpen(false)}
        summary={analyticsSummary}
        loading={analyticsLoading}
        onRefresh={refreshAnalytics}
        onReset={async () => {
          const cleared = await clearAllAnalytics();
          setAnalyticsSummary(cleared);
          showToast('Typing progress history cleared', 'warn');
        }}
      />

      {/* Offline Connectivity Banner */}
      <OfflineIndicator />
    </div>
  );
}
