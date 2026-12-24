import { getScopedGameItem, setScopedGameItem } from '../../../src/app/gameStorage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Heart,
  Info,
  Pause,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { computeAdaptiveAdjustment } from './game/adaptive';
import {
  buildWorldLayout,
  LexiLeapCanvasController,
  WorldPlatform,
} from './game/canvasWorld';
import {
  buildCustomIslandLevel,
  buildDailyChallengeLevel,
  buildEndlessLevel,
  buildWeakWordsLevel,
  EXPEDITION_LEVELS,
  getEffectiveWaveTime,
  getTodayDateKey,
} from './game/levels';
import {
  HindiKeyboardLayout,
  resolveBuiltInHindiKey,
} from './game/hindiKeyboards';
import {
  CustomDeck,
  GameState,
  LanguageMode,
  LevelDefinition,
  LevelNode,
  LifetimeStats,
  ProgressMap,
  RoundStats,
  SkillTier,
} from './game/types';
import { CustomDeckModal } from './components/CustomDeckModal';
import { IslandInfoModal } from './components/IslandInfoModal';
import { getLevelInfoDetails } from './game/levelInfo';
import {
  GameOverModal,
  LevelCompleteModal,
  PauseModal,
} from './components/Modals';
import { TitleScreen } from './components/TitleScreen';
import { TypingDock } from './components/TypingDock';
import { VisualKeyboard } from './components/VisualKeyboard';

const PROGRESS_STORAGE_KEY = 'lexileap_progress_v1';
const LIFETIME_STORAGE_KEY = 'lexileap_lifetime_v1';
const CUSTOM_DECK_STORAGE_KEY = 'lexileap_custom_deck_v1';
const HINDI_LAYOUT_STORAGE_KEY = 'lexileap_hindi_layout_v1';

function loadProgress(): ProgressMap {
  try {
    const raw = getScopedGameItem(PROGRESS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ProgressMap) : {};
  } catch {
    return {};
  }
}

function saveProgress(map: ProgressMap): void {
  try {
    setScopedGameItem(PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function loadLifetimeStats(): LifetimeStats {
  try {
    const raw = getScopedGameItem(LIFETIME_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LifetimeStats>;
      return {
        totalWordsTyped: parsed.totalWordsTyped ?? 0,
        totalApplesEaten: parsed.totalApplesEaten ?? 0,
        roundsCompleted: parsed.roundsCompleted ?? 0,
        dailyStreak: parsed.dailyStreak ?? 0,
        lastDailyDate: parsed.lastDailyDate ?? null,
        weakWords: parsed.weakWords ?? {},
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    totalWordsTyped: 0,
    totalApplesEaten: 0,
    roundsCompleted: 0,
    dailyStreak: 0,
    lastDailyDate: null,
    weakWords: {},
  };
}

function saveLifetimeStats(stats: LifetimeStats): void {
  try {
    setScopedGameItem(LIFETIME_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
}

function loadCustomDeck(): CustomDeck {
  try {
    const raw = getScopedGameItem(CUSTOM_DECK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CustomDeck>;
      return {
        words: Array.isArray(parsed.words) ? parsed.words : [],
        sentences: Array.isArray(parsed.sentences) ? parsed.sentences : [],
        challengeMode: Boolean(parsed.challengeMode),
        wordSource: parsed.wordSource ?? 'mixed',
        biome: parsed.biome ?? 'archipelago',
        difficulty: parsed.difficulty ?? 'intermediate',
        targetWpm: typeof parsed.targetWpm === 'number' ? parsed.targetWpm : 0,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    words: ['friend', 'mountain', 'treasure'],
    sentences: ['Keep typing carefully to cross every bridge safely.'],
    challengeMode: false,
    wordSource: 'mixed',
    biome: 'archipelago',
    difficulty: 'intermediate',
    targetWpm: 0,
  };
}

function saveCustomDeck(deck: CustomDeck): void {
  try {
    setScopedGameItem(CUSTOM_DECK_STORAGE_KEY, JSON.stringify(deck));
  } catch {
    // Ignore storage errors
  }
}

function loadHindiLayout(): HindiKeyboardLayout {
  try {
    const raw = getScopedGameItem(HINDI_LAYOUT_STORAGE_KEY);
    if (
      raw === 'phonetic' ||
      raw === 'inscript' ||
      raw === 'krutidev' ||
      raw === 'ime'
    ) {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'phonetic';
}

function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

function computeConsistency(intervalsMs: number[]): number {
  if (intervalsMs.length < 4) return 100;
  const filtered = intervalsMs.filter((v) => v > 20 && v < 1800);
  if (filtered.length < 3) return 100;
  const mean = filtered.reduce((a, b) => a + b, 0) / filtered.length;
  if (mean <= 0) return 100;
  const variance =
    filtered.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) /
    filtered.length;
  const stdDev = Math.sqrt(variance);
  const cv = stdDev / mean;
  return Math.round(Math.max(15, Math.min(100, 100 - cv * 72)));
}

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const isTitleMenu = gameState === 'TITLE_MENU';
  const [selectedLevelId, setSelectedLevelId] = useState<number>(1);
  const [endlessRound, setEndlessRound] = useState<number>(1);
  const [skillTier, setSkillTier] = useState<SkillTier>('intermediate');
  const [lang, setLang] = useState<LanguageMode>('en');
  const [hindiLayout, setHindiLayout] = useState<HindiKeyboardLayout>(() =>
    loadHindiLayout()
  );
  const [phoneticBuffer, setPhoneticBuffer] = useState<string>('');
  const [showVisualKeyboard, setShowVisualKeyboard] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 768
  );
  const [showIslandInfo, setShowIslandInfo] = useState<boolean>(false);
  const [islandRound, setIslandRound] = useState<number>(1);
  const [adaptiveFactor, setAdaptiveFactor] = useState<number>(1.0);
  const [progress, setProgress] = useState<ProgressMap>(() => loadProgress());
  const [lifetime, setLifetime] = useState<LifetimeStats>(() =>
    loadLifetimeStats()
  );
  const [customDeck, setCustomDeck] = useState<CustomDeck>(() =>
    loadCustomDeck()
  );
  const [showCustomModal, setShowCustomModal] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  const [activeLevel, setActiveLevel] = useState<LevelDefinition>(
    EXPEDITION_LEVELS[0]
  );
  const [pathNodes, setPathNodes] = useState<LevelNode[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(1);
  const [typedText, setTypedText] = useState<string>('');
  const [composingText, setComposingText] = useState<string>('');
  const [typoFlashChar, setTypoFlashChar] = useState<string | null>(null);
  const [typoShakeKey, setTypoShakeKey] = useState<number>(0);
  const [lastRuneStatus, setLastRuneStatus] = useState<
    'none' | 'pure' | 'cracked'
  >('none');

  const maxHearts = skillTier === 'beginner' ? 4 : 3;
  const maxRoundMistakes = skillTier === 'advanced' ? 4 : 5;
  const [hearts, setHearts] = useState<number>(3);
  const [hasShield, setHasShield] = useState<boolean>(false);
  const [stoneCracks, setStoneCracks] = useState<number>(0);
  const [roundMistakes, setRoundMistakes] = useState<number>(0);
  const [waveProgress, setWaveProgress] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [liveWpm, setLiveWpm] = useState<number>(0);
  const [liveAccuracy, setLiveAccuracy] = useState<number>(100);
  const [disappearingStability, setDisappearingStability] = useState<number>(1);
  const [roundStats, setRoundStats] = useState<RoundStats | null>(null);
  const [gameOverTitle, setGameOverTitle] = useState<string>('Out of Hearts');
  const [gameOverReason, setGameOverReason] = useState<string>('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasCtrlRef = useRef<LexiLeapCanvasController | null>(null);
  const hiddenInputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef<boolean>(false);
  const phoneticBufferRef = useRef<string>('');
  const platformsRef = useRef<WorldPlatform[]>([]);
  const explorerNodeIdRef = useRef<string>('');
  const explorerMoveKindRef = useRef<
    'idle' | 'hop' | 'bridge_run' | 'stumble' | 'fall' | 'victory'
  >('idle');
  const chosenBranchRef = useRef<number | null>(null);
  const branchMultRef = useRef<number>(1);
  const branchesTakenRef = useRef<string[]>([]);

  // Live synchronous refs so multi-char IME flushes never read stale React state
  const typedTextRef = useRef<string>('');
  const activeIndexRef = useRef<number>(1);
  const pathNodesRef = useRef<LevelNode[]>([]);

  // Telemetry refs
  const startTimeRef = useRef<number>(0);
  const pausedDurationRef = useRef<number>(0);
  const pauseStartedAtRef = useRef<number>(0);
  const lastKeyTimeRef = useRef<number>(0);
  const intervalsRef = useRef<number[]>([]);
  const totalCharsRef = useRef<number>(0);
  const correctCharsRef = useRef<number>(0);
  const errorCountRef = useRef<number>(0);
  const maxStreakRef = useRef<number>(0);
  const streakRef = useRef<number>(0);
  const scoreRef = useRef<number>(0);
  const wordsCompletedRef = useRef<number>(0);
  const bridgesBuiltRef = useRef<number>(0);
  const pureWordsRef = useRef<number>(0);
  const applesEatenRef = useRef<number>(0);
  const promptErrorsRef = useRef<number>(0);
  const stoneCracksRef = useRef<number>(0);
  const roundMistakesRef = useRef<number>(0);
  const nextAdaptiveFactorRef = useRef<number>(1.0);
  const mistypedMapRef = useRef<Map<string, number>>(new Map());
  const stabilityRef = useRef<number>(1);
  const waveProgressRef = useRef<number>(0);
  const heartsRef = useRef<number>(3);
  const hasShieldRef = useRef<boolean>(false);
  const transitionLockRef = useRef<boolean>(false);

  const activeNode = useMemo(
    () => pathNodes[activeIndex] ?? null,
    [pathNodes, activeIndex]
  );

  const effectiveWaveSeconds = useMemo(
    () =>
      getEffectiveWaveTime(
        activeLevel.wavePressureSeconds,
        skillTier,
        islandRound,
        adaptiveFactor
      ),
    [activeLevel.wavePressureSeconds, skillTier, islandRound, adaptiveFactor]
  );

  const feverActive = streak >= 15;

  const resolveLevelDef = useCallback(
    (
      levelId: number,
      endlessLeg: number,
      weakMap: Record<string, number>,
      deck: CustomDeck
    ) => {
      if (levelId === 200) return buildDailyChallengeLevel();
      if (levelId === 300) return buildWeakWordsLevel(weakMap);
      if (levelId === 400) return buildCustomIslandLevel(deck);
      if (levelId >= 100) return buildEndlessLevel(endlessLeg);
      return (
        EXPEDITION_LEVELS.find((l) => l.id === levelId) || EXPEDITION_LEVELS[0]
      );
    },
    []
  );

  const startRound = useCallback(
    (
      levelId: number,
      tier: SkillTier,
      language: LanguageMode,
      endlessLeg = 1,
      deckOverride?: CustomDeck,
      roundNum = 1,
      paceFactor = 1.0
    ) => {
      const def = resolveLevelDef(
        levelId,
        endlessLeg,
        lifetime.weakWords,
        deckOverride ?? customDeck
      );
      const nodes = def.buildNodes(tier, language, roundNum, paceFactor);
      const layout = buildWorldLayout(nodes);
      platformsRef.current = layout;

      const startingHearts = tier === 'beginner' ? 4 : 3;
      heartsRef.current = startingHearts;
      setHearts(startingHearts);

      hasShieldRef.current = false;
      setHasShield(false);
      stoneCracksRef.current = 0;
      setStoneCracks(0);
      roundMistakesRef.current = 0;
      setRoundMistakes(0);
      waveProgressRef.current = 0;
      setWaveProgress(0);

      nextAdaptiveFactorRef.current = paceFactor;
      setIslandRound(roundNum);
      setAdaptiveFactor(paceFactor);
      setShowIslandInfo(false);

      chosenBranchRef.current = null;
      branchMultRef.current = 1;
      branchesTakenRef.current = [];
      explorerNodeIdRef.current = nodes[0]?.id ?? '';
      explorerMoveKindRef.current = 'idle';

      startTimeRef.current = performance.now();
      pausedDurationRef.current = 0;
      pauseStartedAtRef.current = 0;
      lastKeyTimeRef.current = 0;
      intervalsRef.current = [];
      totalCharsRef.current = 0;
      correctCharsRef.current = 0;
      errorCountRef.current = 0;
      maxStreakRef.current = 0;
      streakRef.current = 0;
      scoreRef.current = 0;
      wordsCompletedRef.current = 0;
      bridgesBuiltRef.current = 0;
      pureWordsRef.current = 0;
      applesEatenRef.current = 0;
      promptErrorsRef.current = 0;
      mistypedMapRef.current = new Map();
      stabilityRef.current = 1;
      transitionLockRef.current = false;

      pathNodesRef.current = nodes;
      activeIndexRef.current = 1;
      typedTextRef.current = '';
      phoneticBufferRef.current = '';

      setActiveLevel(def);
      setPathNodes(nodes);
      setActiveIndex(1);
      setTypedText('');
      setPhoneticBuffer('');
      setComposingText('');
      setTypoFlashChar(null);
      setLastRuneStatus('none');
      setScore(0);
      setStreak(0);
      setLiveWpm(0);
      setLiveAccuracy(100);
      setDisappearingStability(1);
      setRoundStats(null);
      setGameOverTitle('Out of Hearts');
      setGameOverReason('');
      setGameState('PLAYING');

      setTimeout(() => {
        if (hiddenInputRef.current) {
          hiddenInputRef.current.value = '';
          hiddenInputRef.current.focus();
        }
      }, 40);
    },
    [resolveLevelDef, lifetime.weakWords, customDeck]
  );

  const applyHeartDamage = useCallback(
    (floatingReason: string, gameOverText: string): boolean => {
      roundMistakesRef.current = 0;
      setRoundMistakes(0);

      if (hasShieldRef.current) {
        hasShieldRef.current = false;
        setHasShield(false);
        soundEngine.playShieldBlock();
        canvasCtrlRef.current?.triggerShieldDeflect();
        return false;
      }

      const nextHearts = heartsRef.current - 1;
      heartsRef.current = nextHearts;
      setHearts(nextHearts);
      streakRef.current = 0;
      setStreak(0);

      soundEngine.playHeartLost();
      canvasCtrlRef.current?.triggerHeartLost(floatingReason);

      if (nextHearts <= 0) {
        soundEngine.playGameOver();
        const elapsedMin = Math.max(
          0.05,
          (performance.now() -
            startTimeRef.current -
            pausedDurationRef.current) /
            60000
        );
        setLiveWpm(Math.round(correctCharsRef.current / 5 / elapsedMin));
        setGameOverTitle('Out of Hearts');
        setGameOverReason(gameOverText);
        setGameState('GAME_OVER');
        return true;
      }
      return false;
    },
    []
  );

  useEffect(() => {
    if (isTitleMenu) {
      canvasCtrlRef.current?.stop();
      canvasCtrlRef.current = null;
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctrl = new LexiLeapCanvasController(canvas);
    canvasCtrlRef.current = ctrl;
    ctrl.start();

    const handleResize = () => ctrl.resize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      ctrl.stop();
      canvasCtrlRef.current = null;
    };
  }, [isTitleMenu]);

  useEffect(() => {
    const ctrl = canvasCtrlRef.current;
    if (!ctrl) return;
    ctrl.setPaused(gameState === 'PAUSED' || showIslandInfo);
  }, [gameState, showIslandInfo]);

  useEffect(() => {
    const ctrl = canvasCtrlRef.current;
    if (!ctrl) return;
    const progressRatio =
      activeNode && activeNode.prompt.length > 0
        ? typedText.length / activeNode.prompt.length
        : 0;

    ctrl.syncSnapshot({
      biome: activeLevel.biome,
      platforms: platformsRef.current,
      activeNodeId: activeNode?.id ?? null,
      activeWordProgress: progressRatio,
      disappearingStability,
      disappearingActive:
        gameState === 'PLAYING' &&
        activeNode?.kind === 'disappearing_bridge',
      waveProgress,
      waveActive:
        gameState === 'PLAYING' &&
        effectiveWaveSeconds > 0 &&
        activeNode?.kind !== 'disappearing_bridge' &&
        activeNode?.kind !== 'goal',
      hasShield,
      feverActive,
      stoneCracks,
      chosenBranchIndex: chosenBranchRef.current,
      explorerTargetNodeId: explorerNodeIdRef.current,
      explorerMoveKind: explorerMoveKindRef.current,
      streak,
    });
  }, [
    activeLevel.biome,
    activeNode,
    typedText,
    disappearingStability,
    waveProgress,
    effectiveWaveSeconds,
    hasShield,
    feverActive,
    stoneCracks,
    gameState,
    streak,
    activeIndex,
  ]);

  useEffect(() => {
    if (gameState !== 'PLAYING' || showIslandInfo) return;
    const id = window.setInterval(() => {
      const elapsedMin =
        Math.max(
          1500,
          performance.now() - startTimeRef.current - pausedDurationRef.current
        ) / 60000;
      const wpm = Math.round(correctCharsRef.current / 5 / elapsedMin);
      setLiveWpm(wpm);
    }, 450);
    return () => window.clearInterval(id);
  }, [gameState, showIslandInfo]);

  useEffect(() => {
    if (
      gameState !== 'PLAYING' ||
      showIslandInfo ||
      effectiveWaveSeconds <= 0 ||
      !activeNode ||
      activeNode.kind === 'disappearing_bridge' ||
      activeNode.kind === 'goal'
    ) {
      return;
    }

    let lastTs = performance.now();
    let lastUiUpdate = lastTs;
    let raf = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      if (!transitionLockRef.current) {
        waveProgressRef.current = Math.min(
          1,
          waveProgressRef.current + dt / effectiveWaveSeconds
        );
        if (now - lastUiUpdate >= 50) {
          setWaveProgress(waveProgressRef.current);
          lastUiUpdate = now;
        }

        if (waveProgressRef.current >= 1) {
          waveProgressRef.current = 0.12;
          setWaveProgress(0.12);
          lastUiUpdate = now;
          const dead = applyHeartDamage(
            '−1 ♥ WAVE HIT!',
            'The chasing shark wave caught up while you waited on the stone.'
          );
          if (dead) return;
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [gameState, showIslandInfo, activeNode, effectiveWaveSeconds, applyHeartDamage]);

  useEffect(() => {
    if (
      gameState !== 'PLAYING' ||
      showIslandInfo ||
      !activeNode ||
      activeNode.kind !== 'disappearing_bridge'
    ) {
      return;
    }

    const decaySeconds = activeNode.decaySeconds || 9;
    let lastTs = performance.now();
    let lastUiUpdate = lastTs;
    let raf = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      if (!transitionLockRef.current) {
        stabilityRef.current = Math.max(
          0,
          stabilityRef.current - dt / decaySeconds
        );
        if (now - lastUiUpdate >= 50) {
          setDisappearingStability(stabilityRef.current);
          lastUiUpdate = now;
        }

        if (stabilityRef.current < 0.5 && stabilityRef.current > 0) {
          soundEngine.playFragileTick(1 - stabilityRef.current);
        }

        if (stabilityRef.current <= 0) {
          transitionLockRef.current = true;
          soundEngine.playBridgeCollapse();

          const plat = platformsRef.current.find(
            (p) => p.nodeId === activeNode.id
          );
          if (plat) {
            plat.shattered = true;
            canvasCtrlRef.current?.triggerBridgeCollapse(
              plat.bridgeStartX ?? plat.x - 90,
              plat.y
            );
          }

          const dead = applyHeartDamage(
            '−1 ♥ BRIDGE BROKE!',
            'The fading bridge broke before you reached solid ground.'
          );
          if (dead) return;

          window.setTimeout(() => {
            if (plat) plat.shattered = false;
            stabilityRef.current = 1;
            setDisappearingStability(1);
            typedTextRef.current = '';
            setTypedText('');
            setTypoFlashChar(null);
            promptErrorsRef.current = 0;
            stoneCracksRef.current = 0;
            setStoneCracks(0);
            transitionLockRef.current = false;
          }, 520);
          return;
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [gameState, showIslandInfo, activeNode, applyHeartDamage]);

  const finishLevel = useCallback(
    (finalGoalNodeId: string) => {
      const elapsedSec = Math.max(
        1,
        (performance.now() -
          startTimeRef.current -
          pausedDurationRef.current) /
          1000
      );
      const wpm = Math.round(correctCharsRef.current / 5 / (elapsedSec / 60));
      const accuracy =
        totalCharsRef.current > 0
          ? Math.round((correctCharsRef.current / totalCharsRef.current) * 100)
          : 100;
      const consistency = computeConsistency(intervalsRef.current);

      let stars = 1;
      if (accuracy >= 90 && consistency >= 65) stars = 2;
      if (
        accuracy >= 96 &&
        consistency >= 78 &&
        heartsRef.current === maxHearts
      ) {
        stars = 3;
      }

      const finalScore = Math.round(
        scoreRef.current +
          accuracy * 5 +
          consistency * 3 +
          heartsRef.current * 100
      );
      scoreRef.current = finalScore;
      setScore(finalScore);

      const mistypedWords = Array.from(mistypedMapRef.current.entries())
        .map(([word, mistakes]) => ({ word, mistakes }))
        .sort((a, b) => b.mistakes - a.mistakes);

      // Enforce Custom Speed Goal (Minimum WPM) if enabled!
      const goalWpm = activeLevel.targetWpm ?? 0;
      if (goalWpm > 0 && wpm < goalWpm) {
        soundEngine.playGameOver();
        setLiveWpm(wpm);
        setLiveAccuracy(accuracy);
        setGameOverTitle('Speed Goal Missed');
        setGameOverReason(
          `Your custom goal was ${goalWpm}+ WPM, and you typed ${wpm} WPM. Try again!`
        );
        setGameState('GAME_OVER');
        return;
      }

      const maxRoundsForLevel = 999;
      const summary: RoundStats = {
        levelId: activeLevel.id,
        levelName: activeLevel.name,
        roundNumber: islandRound,
        maxRounds: maxRoundsForLevel,
        heartsRemaining: heartsRef.current,
        tier: activeLevel.isCustom ? customDeck.difficulty : skillTier,
        lang,
        score: finalScore,
        wpm,
        targetWpm: goalWpm,
        accuracy,
        consistency,
        totalChars: totalCharsRef.current,
        correctChars: correctCharsRef.current,
        errorCount: errorCountRef.current,
        maxStreak: maxStreakRef.current,
        wordsCompleted: wordsCompletedRef.current,
        bridgesBuilt: bridgesBuiltRef.current,
        pureSpellingWords: pureWordsRef.current,
        applesEaten: applesEatenRef.current,
        elapsedSeconds: elapsedSec,
        stars,
        mistypedWords,
        branchesTaken: [...branchesTakenRef.current],
      };

      if (!activeLevel.isEndless) {
        const adj = computeAdaptiveAdjustment(
          summary,
          adaptiveFactor,
          maxHearts
        );
        summary.adaptiveSummary = adj.summary;
        nextAdaptiveFactorRef.current = adj.paceFactor;
      }

      const goalPlat = platformsRef.current.find(
        (p) => p.nodeId === finalGoalNodeId
      );
      if (goalPlat) {
        goalPlat.completed = true;
        canvasCtrlRef.current?.triggerVictoryBurst(goalPlat.x, goalPlat.y);
      }

      soundEngine.playLevelVictory();

      if (
        !activeLevel.isEndless &&
        !activeLevel.isDaily &&
        !activeLevel.isWeakPractice &&
        !activeLevel.isCustom
      ) {
        const key = `${activeLevel.id}_${skillTier}_${lang}`;
        setProgress((prev) => {
          const existing = prev[key];
          const updated: ProgressMap = {
            ...prev,
            [key]: {
              stars: Math.max(existing?.stars ?? 0, stars),
              bestWpm: Math.max(existing?.bestWpm ?? 0, wpm),
              bestAccuracy: Math.max(existing?.bestAccuracy ?? 0, accuracy),
              bestConsistency: Math.max(
                existing?.bestConsistency ?? 0,
                consistency
              ),
              bestScore: Math.max(existing?.bestScore ?? 0, finalScore),
              bestRound: Math.max(existing?.bestRound ?? 0, islandRound),
            },
          };
          saveProgress(updated);
          return updated;
        });
      }

      setLifetime((prev) => {
        const nextWeak = { ...prev.weakWords };
        for (const { word, mistakes } of mistypedWords) {
          const clean = word.toLowerCase();
          if (clean.length >= 2) {
            nextWeak[clean] = (nextWeak[clean] ?? 0) + mistakes;
          }
        }
        if (activeLevel.isWeakPractice && accuracy >= 94) {
          for (const node of pathNodesRef.current) {
            const w = node.prompt.toLowerCase();
            if (nextWeak[w] && !mistypedMapRef.current.has(node.prompt)) {
              if (nextWeak[w] <= 2) delete nextWeak[w];
              else nextWeak[w] -= 2;
            }
          }
        }

        const todayKey = getTodayDateKey();
        let nextStreak = prev.dailyStreak;
        let nextLastDate = prev.lastDailyDate;
        if (activeLevel.isDaily && prev.lastDailyDate !== todayKey) {
          nextStreak =
            prev.lastDailyDate === getYesterdayKey() ? prev.dailyStreak + 1 : 1;
          nextLastDate = todayKey;
        }

        const updated: LifetimeStats = {
          totalWordsTyped:
            prev.totalWordsTyped +
            wordsCompletedRef.current +
            bridgesBuiltRef.current * 4,
          totalApplesEaten: prev.totalApplesEaten + applesEatenRef.current,
          roundsCompleted: prev.roundsCompleted + 1,
          dailyStreak: nextStreak,
          lastDailyDate: nextLastDate,
          weakWords: nextWeak,
        };
        saveLifetimeStats(updated);
        return updated;
      });

      setRoundStats(summary);
      setGameState('LEVEL_COMPLETE');
    },
    [
      activeLevel,
      skillTier,
      lang,
      maxHearts,
      customDeck.difficulty,
      islandRound,
      adaptiveFactor,
    ]
  );

  const commitForkBranch = useCallback(
    (branchIdx: number, initialTyped: string) => {
      const currentFork = pathNodesRef.current[activeIndexRef.current];
      if (!currentFork || currentFork.kind !== 'fork' || !currentFork.branches) {
        return;
      }
      const chosen = currentFork.branches[branchIdx];
      chosenBranchRef.current = branchIdx;
      branchMultRef.current = chosen.bonusMultiplier;
      branchesTakenRef.current = [...branchesTakenRef.current, chosen.label];

      const forkPlat = platformsRef.current.find(
        (p) => p.nodeId === currentFork.id
      );
      if (forkPlat) forkPlat.completed = true;

      const before = pathNodesRef.current.slice(0, activeIndexRef.current + 1);
      const after = pathNodesRef.current.slice(activeIndexRef.current + 1);
      const updatedPath = [...before, ...chosen.nodes, ...after];

      soundEngine.playBranchSelect();
      waveProgressRef.current = 0;
      setWaveProgress(0);
      stoneCracksRef.current = 0;
      setStoneCracks(0);

      pathNodesRef.current = updatedPath;
      activeIndexRef.current = activeIndexRef.current + 1;
      typedTextRef.current = initialTyped;

      setPathNodes(updatedPath);
      setActiveIndex(activeIndexRef.current);
      setTypedText(initialTyped);
      setTypoFlashChar(null);
      promptErrorsRef.current = 0;
      stabilityRef.current = 1;
      setDisappearingStability(1);
    },
    []
  );

  const completeCurrentNode = useCallback(
    (node: LevelNode) => {
      const plat = platformsRef.current.find((p) => p.nodeId === node.id);
      const isPure = promptErrorsRef.current === 0;
      const isBridge =
        node.kind === 'sentence' || node.kind === 'disappearing_bridge';

      if (plat) {
        plat.completed = true;
        if (node.kind === 'precision_rune' && !isPure) {
          plat.failedRune = true;
        }
      }

      if (isPure) {
        pureWordsRef.current += 1;
      }

      if (isBridge) {
        bridgesBuiltRef.current += 1;
        soundEngine.playBridgeBuild();
        explorerMoveKindRef.current = 'bridge_run';
      } else {
        wordsCompletedRef.current += 1;
        soundEngine.playWordHop(node.kind === 'precision_rune' && isPure);
        explorerMoveKindRef.current = 'hop';
      }

      const feverMult = streakRef.current >= 15 ? 2 : 1;
      const basePts = isBridge ? 140 : 60;
      const runeBonus =
        node.kind === 'precision_rune' && isPure ? node.bonusPoints || 150 : 0;
      let earned = Math.round(
        (basePts + runeBonus) * branchMultRef.current * feverMult
      );

      if (plat && plat.collectible && !plat.collectibleClaimed) {
        plat.collectibleClaimed = true;
        const cType = plat.collectible;

        if (cType === 'red_apple') {
          applesEatenRef.current += 1;
          soundEngine.playAppleChomp(false);
          canvasCtrlRef.current?.triggerAppleEat(false);
          if (heartsRef.current < maxHearts) {
            heartsRef.current += 1;
            setHearts(heartsRef.current);
            canvasCtrlRef.current?.spawnFloatingText(
              'ATE APPLE! +1 ♥',
              '#fca5a5',
              -66
            );
          } else {
            earned += 150;
            canvasCtrlRef.current?.spawnFloatingText(
              'CRISP APPLE! +150',
              '#fde047',
              -66
            );
          }
        } else if (cType === 'golden_apple') {
          applesEatenRef.current += 1;
          soundEngine.playAppleChomp(true);
          canvasCtrlRef.current?.triggerAppleEat(true);
          if (heartsRef.current < maxHearts) {
            heartsRef.current += 1;
            setHearts(heartsRef.current);
          }
          hasShieldRef.current = true;
          setHasShield(true);
          earned += 180;
          canvasCtrlRef.current?.spawnFloatingText(
            'GOLDEN SHIELD +1 ♥!',
            '#fde047',
            -70
          );
        } else if (cType === 'treasure') {
          earned += 250;
          canvasCtrlRef.current?.spawnFloatingText(
            'TREASURE +250!',
            '#fcd34d',
            -66
          );
        }
      } else if (node.kind === 'precision_rune' && isPure) {
        canvasCtrlRef.current?.spawnFloatingText(
          `BONUS +${earned}`,
          '#fde047',
          -56
        );
      }

      scoreRef.current += earned;
      setScore(scoreRef.current);

      setLastRuneStatus(
        node.kind === 'precision_rune'
          ? isPure
            ? 'pure'
            : 'cracked'
          : 'none'
      );

      explorerNodeIdRef.current = node.id;
      if (plat) {
        canvasCtrlRef.current?.triggerHopParticles(
          plat.x,
          plat.y,
          node.kind === 'precision_rune' && isPure
        );
      }

      promptErrorsRef.current = 0;
      stoneCracksRef.current = 0;
      setStoneCracks(0);
      waveProgressRef.current = 0;
      setWaveProgress(0);
      typedTextRef.current = '';
      setTypedText('');
      phoneticBufferRef.current = '';
      setPhoneticBuffer('');
      setTypoFlashChar(null);
      stabilityRef.current = 1;
      setDisappearingStability(1);

      const nextIdx = activeIndexRef.current + 1;
      const nextNode = pathNodesRef.current[nextIdx];

      if (!nextNode || nextNode.kind === 'goal') {
        const goalId = nextNode?.id ?? node.id;
        transitionLockRef.current = true;
        explorerNodeIdRef.current = goalId;
        explorerMoveKindRef.current = 'victory';
        activeIndexRef.current = nextIdx;
        setActiveIndex(nextIdx);
        window.setTimeout(() => {
          finishLevel(goalId);
        }, 580);
        return;
      }

      if (nextNode.kind === 'fork') {
        explorerNodeIdRef.current = nextNode.id;
      }

      activeIndexRef.current = nextIdx;
      setActiveIndex(nextIdx);
    },
    [maxHearts, finishLevel]
  );

  // Synchronous character processor (safe for multi-char IME commits like Hindi words!)
  const processTypedChar = useCallback(
    (char: string, ignoreTrailingSpaceIfNewNode = false): boolean => {
      if (gameState !== 'PLAYING' || transitionLockRef.current) {
        return false;
      }

      const currentNode = pathNodesRef.current[activeIndexRef.current];
      if (!currentNode) return false;

      if (
        ignoreTrailingSpaceIfNewNode &&
        char === ' ' &&
        typedTextRef.current.length === 0
      ) {
        return false;
      }

      const now = performance.now();

      if (currentNode.kind === 'fork' && currentNode.branches) {
        const [b0, b1] = currentForkBranches(currentNode);
        const w0 = b0.nodes[0]?.prompt || '';
        const w1 = b1.nodes[0]?.prompt || '';
        const match0 = w0.startsWith(char);
        const match1 = w1.startsWith(char);

        if (match0 || match1) {
          totalCharsRef.current += 1;
          correctCharsRef.current += 1;
          streakRef.current += 1;
          maxStreakRef.current = Math.max(
            maxStreakRef.current,
            streakRef.current
          );
          setStreak(streakRef.current);
          lastKeyTimeRef.current = now;
          commitForkBranch(match0 ? 0 : 1, char);
          return false;
        } else {
          soundEngine.playTypoError();
          totalCharsRef.current += 1;
          errorCountRef.current += 1;
          roundMistakesRef.current += 1;
          setRoundMistakes(roundMistakesRef.current);
          streakRef.current = 0;
          setStreak(0);
          setTypoFlashChar(w0[0] || w1[0] || null);
          setTypoShakeKey((k) => k + 1);
          setLiveAccuracy(
            Math.round(
              (correctCharsRef.current / totalCharsRef.current) * 100
            )
          );
          if (roundMistakesRef.current >= maxRoundMistakes) {
            applyHeartDamage(
              `−1 ♥ ${maxRoundMistakes} MISTAKES!`,
              `${maxRoundMistakes} mistakes in this round cost 1 heart.`
            );
          }
          return false;
        }
      }

      const targetPrompt = currentNode.prompt;
      const expectedChar = targetPrompt[typedTextRef.current.length];
      if (expectedChar === undefined) return false;

      totalCharsRef.current += 1;

      if (char === expectedChar) {
        if (lastKeyTimeRef.current > 0) {
          intervalsRef.current.push(now - lastKeyTimeRef.current);
        }
        lastKeyTimeRef.current = now;

        correctCharsRef.current += 1;
        const prevStreak = streakRef.current;
        streakRef.current += 1;
        maxStreakRef.current = Math.max(
          maxStreakRef.current,
          streakRef.current
        );
        setStreak(streakRef.current);
        setTypoFlashChar(null);

        if (prevStreak < 15 && streakRef.current === 15) {
          soundEngine.playFeverStart();
          canvasCtrlRef.current?.spawnFloatingText('FEVER 2X!', '#fde047', -60);
        }

        if (effectiveWaveSeconds > 0) {
          waveProgressRef.current = Math.max(
            0,
            waveProgressRef.current - 0.055
          );
          setWaveProgress(waveProgressRef.current);
        }

        const nextTyped = typedTextRef.current + char;
        typedTextRef.current = nextTyped;
        setTypedText(nextTyped);

        const acc = Math.round(
          (correctCharsRef.current / totalCharsRef.current) * 100
        );
        setLiveAccuracy(acc);

        soundEngine.playKeyHit(streakRef.current);

        if (nextTyped.length === targetPrompt.length) {
          completeCurrentNode(currentNode);
          return true; // Node completed!
        }
        return false;
      } else {
        errorCountRef.current += 1;
        promptErrorsRef.current += 1;
        stoneCracksRef.current += 1;
        setStoneCracks(stoneCracksRef.current);
        roundMistakesRef.current += 1;
        setRoundMistakes(roundMistakesRef.current);

        streakRef.current = 0;
        setStreak(0);
        setTypoFlashChar(expectedChar);
        setTypoShakeKey((k) => k + 1);
        setLiveAccuracy(
          Math.round((correctCharsRef.current / totalCharsRef.current) * 100)
        );

        const words = targetPrompt.split(' ');
        let charAccum = 0;
        let currentWord = targetPrompt;
        for (const w of words) {
          if (typedTextRef.current.length <= charAccum + w.length) {
            currentWord = w.replace(/[.,!?;:।]/g, '') || w;
            break;
          }
          charAccum += w.length + 1;
        }
        mistypedMapRef.current.set(
          currentWord,
          (mistypedMapRef.current.get(currentWord) ?? 0) + 1
        );

        soundEngine.playTypoError();
        canvasCtrlRef.current?.triggerTypoStumble();

        if (currentNode.kind === 'disappearing_bridge') {
          stabilityRef.current = Math.max(0.02, stabilityRef.current - 0.11);
          setDisappearingStability(stabilityRef.current);
        }

        if (stoneCracksRef.current >= 3) {
          stoneCracksRef.current = 0;
          setStoneCracks(0);
          applyHeartDamage(
            '−1 ♥ 3 MISTAKES!',
            '3 mistakes on the same stone cost 1 heart.'
          );
        } else if (roundMistakesRef.current >= maxRoundMistakes) {
          applyHeartDamage(
            `−1 ♥ ${maxRoundMistakes} MISTAKES!`,
            `${maxRoundMistakes} mistakes in this round cost 1 heart.`
          );
        }
        return false;
      }
    },
    [
      gameState,
      effectiveWaveSeconds,
      maxRoundMistakes,
      commitForkBranch,
      completeCurrentNode,
      applyHeartDamage,
    ]
  );

  const flushInputText = useCallback(
    (text: string) => {
      if (!text) return;
      let justCompleted = false;
      for (let i = 0; i < text.length; i++) {
        justCompleted = processTypedChar(text[i], justCompleted);
      }
    },
    [processTypedChar]
  );

  const handleBuiltInHindiPhysicalKey = useCallback(
    (rawKey: string): boolean => {
      if (lang !== 'hi' || hindiLayout === 'ime') return false;
      const currentNode = pathNodesRef.current[activeIndexRef.current];
      if (!currentNode) return false;

      if (rawKey === 'Backspace' && phoneticBufferRef.current.length > 0) {
        const nextBuf = phoneticBufferRef.current.slice(0, -1);
        phoneticBufferRef.current = nextBuf;
        setPhoneticBuffer(nextBuf);
        return true;
      }

      if (rawKey.length !== 1) return false;

      let expectedChar: string;
      if (currentNode.kind === 'fork' && currentNode.branches) {
        // Check branch 0 or branch 1 starter char!
        const c0 = currentNode.branches[0].nodes[0]?.prompt[0] ?? '';
        const c1 = currentNode.branches[1].nodes[0]?.prompt[0] ?? '';
        // Try resolving against branch 0 first; if typo, try branch 1
        const try0 = resolveBuiltInHindiKey(
          rawKey,
          c0,
          hindiLayout,
          phoneticBufferRef.current
        );
        if (try0.handled && !try0.isTypo && (try0.nextBuffer || try0.outputText === c0)) {
          phoneticBufferRef.current = try0.nextBuffer;
          setPhoneticBuffer(try0.nextBuffer);
          if (try0.outputText) flushInputText(try0.outputText);
          return true;
        }
        expectedChar = c1;
      } else {
        expectedChar = currentNode.prompt[typedTextRef.current.length] ?? '';
      }

      const res = resolveBuiltInHindiKey(
        rawKey,
        expectedChar,
        hindiLayout,
        phoneticBufferRef.current
      );
      if (!res.handled) return false;

      phoneticBufferRef.current = res.nextBuffer;
      setPhoneticBuffer(res.nextBuffer);
      if (res.outputText) {
        flushInputText(res.outputText);
      }
      return true;
    },
    [lang, hindiLayout, flushInputText]
  );

  // Global keyboard handler (handles Escape, Title Enter, built-in Hindi keymaps, and fallback focus)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showCustomModal) return;

      if (showIslandInfo) {
        if (e.key === 'Escape') {
          e.preventDefault();
          pausedDurationRef.current +=
            performance.now() - pauseStartedAtRef.current;
          setShowIslandInfo(false);
          setTimeout(() => hiddenInputRef.current?.focus(), 30);
        }
        return;
      }

      if (gameState === 'TITLE_MENU') {
        if (e.key === 'Enter') {
          e.preventDefault();
          startRound(selectedLevelId, skillTier, lang, endlessRound);
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (gameState === 'PLAYING') {
          pauseStartedAtRef.current = performance.now();
          setGameState('PAUSED');
        } else if (gameState === 'PAUSED') {
          pausedDurationRef.current +=
            performance.now() - pauseStartedAtRef.current;
          setGameState('PLAYING');
          setTimeout(() => hiddenInputRef.current?.focus(), 30);
        }
        return;
      }

      if (gameState !== 'PLAYING') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // Let IME handle composition cleanly
      if (e.isComposing || isComposingRef.current || e.key === 'Process') {
        return;
      }

      // Built-in Hindi physical keyboard translation (Phonetic / InScript / Kruti Dev)
      if (lang === 'hi' && hindiLayout !== 'ime') {
        if (handleBuiltInHindiPhysicalKey(e.key)) {
          e.preventDefault();
          return;
        }
      }

      // If hiddenInput is NOT currently focused, focus it and process ASCII key directly
      if (document.activeElement !== hiddenInputRef.current) {
        hiddenInputRef.current?.focus();
        if (e.key === ' ') e.preventDefault();
        if (e.key.length === 1) {
          e.preventDefault();
          processTypedChar(e.key);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    showCustomModal,
    showIslandInfo,
    gameState,
    selectedLevelId,
    skillTier,
    lang,
    hindiLayout,
    endlessRound,
    startRound,
    processTypedChar,
    handleBuiltInHindiPhysicalKey,
  ]);

  const handleToggleMute = () => {
    setMuted(soundEngine.toggleMute());
  };

  const handleResume = () => {
    pausedDurationRef.current += performance.now() - pauseStartedAtRef.current;
    setGameState('PLAYING');
    setTimeout(() => hiddenInputRef.current?.focus(), 40);
  };

  const handleNextRound = () => {
    if (activeLevel.isEndless) {
      const nextLeg = endlessRound + 1;
      setEndlessRound(nextLeg);
      startRound(100 + nextLeg, skillTier, lang, nextLeg, undefined, 1, 1.0);
      return;
    }
    startRound(
      activeLevel.id,
      skillTier,
      lang,
      endlessRound,
      undefined,
      islandRound + 1,
      nextAdaptiveFactorRef.current
    );
  };

  const handleNextIsland = () => {
    if (
      activeLevel.isDaily ||
      activeLevel.isWeakPractice ||
      activeLevel.isCustom ||
      activeLevel.isEndless
    ) {
      setSelectedLevelId(101);
      setEndlessRound(1);
      startRound(101, skillTier, lang, 1, undefined, 1, 1.0);
      return;
    }
    const nextId = activeLevel.id + 1;
    if (nextId <= EXPEDITION_LEVELS.length) {
      setSelectedLevelId(nextId);
      startRound(nextId, skillTier, lang, 1, undefined, 1, 1.0);
    } else {
      setSelectedLevelId(101);
      setEndlessRound(1);
      startRound(101, skillTier, lang, 1, undefined, 1, 1.0);
    }
  };

  const handleSaveCustomDeck = (next: CustomDeck) => {
    setCustomDeck(next);
    saveCustomDeck(next);
  };

  const handleChangeHindiLayout = (next: HindiKeyboardLayout) => {
    setHindiLayout(next);
    phoneticBufferRef.current = '';
    setPhoneticBuffer('');
    try {
      setScopedGameItem(HINDI_LAYOUT_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  if (gameState === 'TITLE_MENU') {
    return (
      <>
        <TitleScreen
          selectedLevelId={selectedLevelId}
          onSelectLevel={setSelectedLevelId}
          skillTier={skillTier}
          onChangeSkillTier={setSkillTier}
          lang={lang}
          onChangeLang={setLang}
          hindiLayout={hindiLayout}
          onChangeHindiLayout={handleChangeHindiLayout}
          customDeck={customDeck}
          onOpenCustomStudio={() => setShowCustomModal(true)}
          progress={progress}
          lifetime={lifetime}
          muted={muted}
          onToggleMute={handleToggleMute}
          onStartGame={(overrideId) =>
            startRound(
              overrideId ?? selectedLevelId,
              skillTier,
              lang,
              endlessRound
            )
          }
        />

        {showCustomModal && (
          <CustomDeckModal
            deck={customDeck}
            lang={lang}
            onSaveDeck={handleSaveCustomDeck}
            onPlayCustom={(deck) => {
              handleSaveCustomDeck(deck);
              setShowCustomModal(false);
              setSelectedLevelId(400);
              startRound(400, skillTier, lang, 1, deck);
            }}
            onClose={() => setShowCustomModal(false)}
          />
        )}
      </>
    );
  }

  const totalProgressSteps = Math.max(1, pathNodes.length - 2);
  const completedSteps = Math.max(
    0,
    Math.min(totalProgressSteps, activeIndex - 1)
  );

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#06151e] select-none">
      <canvas
        ref={canvasRef}
        className="block w-full h-full"
        onClick={() => hiddenInputRef.current?.focus()}
      />

      {/* Active IME-compatible hidden input (supports English, Windows/Mac Hindi IME, and mobile keyboards) */}
      <input
        ref={hiddenInputRef}
        type="text"
        defaultValue=""
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionUpdate={(e) => {
          setComposingText(e.data || '');
        }}
        onCompositionEnd={(e) => {
          isComposingRef.current = false;
          setComposingText('');
          const val = e.currentTarget.value;
          e.currentTarget.value = '';
          flushInputText(val);
        }}
        onChange={(e) => {
          if (isComposingRef.current) return;
          const val = e.target.value;
          if (val) {
            e.target.value = '';
            flushInputText(val);
          }
        }}
        aria-label="Typing input"
        className="fixed opacity-0 pointer-events-none w-1 h-1 left-0 top-0"
      />

      {/* Clean Top HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 p-3 md:px-6 flex flex-wrap items-center justify-between gap-3">
        <div className="bg-[#071822]/90 border border-slate-700/75 rounded-xl px-4 py-2 flex items-center gap-3.5">
          <div>
            <div className="text-xs font-medium text-cyan-300">
              {activeLevel.isEndless
                ? `Endless · Round ${endlessRound}`
                : activeLevel.isDaily
                ? `Daily · Round ${islandRound}`
                : activeLevel.isWeakPractice
                ? `Weak Words · Round ${islandRound}`
                : activeLevel.isCustom
                ? `Custom · Round ${islandRound}`
                : `Island ${activeLevel.id}/${EXPEDITION_LEVELS.length} · Round ${islandRound}`}{' '}
              · {lang === 'hi' ? 'हिंदी' : 'EN'}
            </div>
            <div
              className="text-base font-bold text-white leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {activeLevel.name}
            </div>
          </div>

          <div className="hidden sm:flex items-center pl-3 border-l border-slate-700/80 text-xs text-slate-300 tabular-nums">
            <span>
              Step {completedSteps}/{totalProgressSteps}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-[#071822]/90 border border-slate-700/75 rounded-xl px-3.5 py-2 flex items-center gap-4 text-xs tabular-nums">
            <div
              className="flex items-center gap-1"
              title={`Hearts (lost on wave hit, 3 mistakes on one word, ${maxRoundMistakes} mistakes in a round, or broken bridge; healed by Apples)`}
            >
              {Array.from({ length: maxHearts }).map((_, idx) => (
                <Heart
                  key={idx}
                  className={`w-4 h-4 ${
                    idx < hearts
                      ? 'fill-rose-500 text-rose-500'
                      : 'text-slate-700'
                  }`}
                />
              ))}
              {hasShield && (
                <Shield className="w-4 h-4 fill-sky-400/30 text-sky-300 ml-1" />
              )}
            </div>

            <div className="h-4 w-px bg-slate-700/80" />

            <div>
              <span className="text-slate-400">Acc </span>
              <span
                className={`font-bold ${
                  liveAccuracy >= 95
                    ? 'text-emerald-400'
                    : liveAccuracy >= 85
                    ? 'text-amber-300'
                    : 'text-rose-400'
                }`}
              >
                {liveAccuracy}%
              </span>
            </div>

            <div>
              <span className="text-slate-400">WPM </span>
              <span className="font-bold text-amber-300">{liveWpm}</span>
            </div>

            <div className="hidden md:block">
              <span className="text-slate-400">Score </span>
              <span className="font-bold text-amber-200">{score}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              pauseStartedAtRef.current = performance.now();
              setShowIslandInfo(true);
            }}
            aria-label="Island hint and info"
            title="What makes this island special?"
            className="pointer-events-auto p-2.5 rounded-xl bg-[#071822]/90 border border-slate-700/75 text-cyan-300 hover:border-cyan-400 hover:text-white transition-colors cursor-pointer"
          >
            <Info className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="pointer-events-auto p-2.5 rounded-xl bg-[#071822]/90 border border-slate-700/75 text-slate-200 hover:border-amber-400/60 hover:text-white transition-colors cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-slate-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              startRound(
                activeLevel.id,
                skillTier,
                lang,
                endlessRound,
                undefined,
                islandRound,
                adaptiveFactor
              )
            }
            aria-label="Restart round"
            className="pointer-events-auto p-2.5 rounded-xl bg-[#071822]/90 border border-slate-700/75 text-slate-200 hover:border-amber-400/60 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              pauseStartedAtRef.current = performance.now();
              setGameState('PAUSED');
            }}
            aria-label="Pause game"
            className="pointer-events-auto p-2.5 rounded-xl bg-[#071822]/90 border border-slate-700/75 text-slate-200 hover:border-amber-400/60 hover:text-white transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {gameState === 'PLAYING' && (
        <>
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20">
            <TypingDock
              activeNode={activeNode}
              lang={lang}
              typedText={typedText}
              composingText={composingText}
              typoFlashChar={typoFlashChar}
              typoShakeKey={typoShakeKey}
              disappearingStability={disappearingStability}
              waveProgress={waveProgress}
              waveActive={
                effectiveWaveSeconds > 0 &&
                activeNode?.kind !== 'disappearing_bridge' &&
                activeNode?.kind !== 'fork'
              }
              roundMistakes={roundMistakes}
              maxRoundMistakes={maxRoundMistakes}
              lastRuneStatus={lastRuneStatus}
              onFocusKeyboard={() => hiddenInputRef.current?.focus()}
              onVirtualText={(t) => flushInputText(t)}
              onSelectBranchByClick={(idx) => commitForkBranch(idx, '')}
            />
          </div>

          <VisualKeyboard
            lang={lang}
            hindiLayout={hindiLayout}
            onChangeHindiLayout={handleChangeHindiLayout}
            expectedChar={
              activeNode?.kind === 'fork' && activeNode.branches
                ? activeNode.branches[0].nodes[0]?.prompt[0] ?? ''
                : activeNode?.prompt[typedText.length] ?? ''
            }
            phoneticBuffer={phoneticBuffer}
            visible={showVisualKeyboard}
            onToggleVisible={() => setShowVisualKeyboard((v) => !v)}
            onKeyClick={(k) => {
              if (lang === 'hi' && hindiLayout !== 'ime') {
                handleBuiltInHindiPhysicalKey(k);
              } else {
                processTypedChar(k);
              }
            }}
            onFocusKeyboard={() => hiddenInputRef.current?.focus()}
          />
        </>
      )}

      {showIslandInfo && (
        <IslandInfoModal
          level={getLevelInfoDetails(activeLevel)}
          onClose={() => {
            pausedDurationRef.current +=
              performance.now() - pauseStartedAtRef.current;
            setShowIslandInfo(false);
            setTimeout(() => hiddenInputRef.current?.focus(), 30);
          }}
        />
      )}

      {gameState === 'PAUSED' && (
        <PauseModal
          levelName={activeLevel.name}
          onResume={handleResume}
          onRestart={() =>
            startRound(
              activeLevel.id,
              skillTier,
              lang,
              endlessRound,
              undefined,
              islandRound,
              adaptiveFactor
            )
          }
          onExitToMap={() => setGameState('TITLE_MENU')}
        />
      )}

      {gameState === 'LEVEL_COMPLETE' && roundStats && (
        <LevelCompleteModal
          stats={roundStats}
          onNextRound={handleNextRound}
          onNextIsland={handleNextIsland}
          onReplay={() =>
            startRound(
              activeLevel.id,
              skillTier,
              lang,
              endlessRound,
              undefined,
              islandRound,
              adaptiveFactor
            )
          }
          onExitToMap={() => setGameState('TITLE_MENU')}
        />
      )}

      {gameState === 'GAME_OVER' && (
        <GameOverModal
          levelName={activeLevel.name}
          titleLabel={gameOverTitle}
          reason={gameOverReason}
          accuracy={liveAccuracy}
          wpm={liveWpm}
          onRetry={() =>
            startRound(
              activeLevel.id,
              skillTier,
              lang,
              endlessRound,
              undefined,
              islandRound,
              adaptiveFactor
            )
          }
          onExitToMap={() => setGameState('TITLE_MENU')}
        />
      )}
    </div>
  );
}

function currentForkBranches(node: LevelNode) {
  return node.branches!;
}
