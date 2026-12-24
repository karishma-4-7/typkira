import React, { useEffect, useRef } from 'react';
import { pickWordForZombie } from '../data/wordCollection';
import {
  DifficultyLevel,
  GamePlayMode,
  GameState,
  GiftType,
  HindiKeyboardLayout,
  HudSnapshot,
  KeyStep,
  LanguageMode,
  SkillProfile,
  WordFocus,
  WorldId,
  ZombieKind,
} from '../types/game';
import { computeRoundConfig } from '../utils/adaptiveDifficulty';
import { doesKeyMatchStep, wordToKeySteps } from '../utils/hindiKeymaps';
import { soundEngine } from '../utils/sound';
import {
  Bolt2D,
  drawActiveLaneSightline,
  drawBoltAndParticles,
  drawBoundaryBarricade,
  drawDeadwoodLanternAndFog,
  drawLaneHopTelegraph,
  drawRoadRewardChest,
  drawShockwaves,
  drawSupplyDrop,
  drawSurvivor2D,
  drawVisiblePathways,
  drawWindLaneEffect,
  drawWorldBackdrop,
  drawZombie2D,
  Particle2D,
  Shockwave2D,
} from '../canvas/painterlyRenderer';
import { loadGameSprites } from '../canvas/spriteLoader';

// 4 evenly spaced lanes sitting squarely across the sunlit emerald meadow
const LANE_Y_RATIOS = [0.27, 0.42, 0.57, 0.72];
const LEFT_WALL_X = 0.422;
const RIGHT_WALL_X = 0.578;
const CORRIDOR_MIN_X = 0.452;
const CORRIDOR_MAX_X = 0.548;
const ZOMBIE_SPAWN_MARGIN = 0.04;

interface Zombie2DEntity {
  id: string;
  side: 'left' | 'right';
  kind: ZombieKind;
  lang: 'en' | 'hi';
  word: string;
  subLabel?: string;
  keySteps: KeyStep[];
  typedIndex: number;
  lane: number; // 0..3
  xNorm: number;
  yNorm: number;
  speedNorm: number;
  maxHp: number;
  hp: number;
  hitFlash: number;
  knockbackVel: number;
  walkPhase: number;
  atBoundary: boolean;
  breached: boolean;
  bashTimer: number;
  bashPhase: number;
  bashDamage: number;
  isBoss: boolean;
  isPhased: boolean;
  frozenTimer: number;
  hopCooldown: number;
  hopTelegraphTimer: number;
  hopTargetLane: number | null;
}

interface RoadReward2D {
  id: string;
  giftType: GiftType;
  side: 'left' | 'right';
  lang: 'en' | 'hi';
  word: string;
  subLabel?: string;
  keySteps: KeyStep[];
  typedIndex: number;
  lane: number; // 0..3
  xNorm: number;
  yNorm: number;
  maxHp: number;
  hp: number;
  hitFlash: number;
  life: number;
}

interface InsidePickup2D {
  id: string;
  xNorm: number;
  yNorm: number;
  life: number;
}

interface FloatingCue2D {
  xNorm: number;
  yNorm: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

type LockedTargetRef =
  | { kind: 'zombie'; id: string }
  | { kind: 'reward'; id: string }
  | null;

interface ZombieArena2DProps {
  runId: number;
  worldId: WorldId;
  difficulty: DifficultyLevel;
  wave: number;
  playMode: GamePlayMode;
  gameState: GameState;
  languageMode: LanguageMode;
  hindiLayout: HindiKeyboardLayout;
  wordFocus: WordFocus;
  showKeyHints: boolean;
  skillProfile: SkillProfile;
  initialScore: number;
  initialLeftBoundaryHp: number;
  initialRightBoundaryHp: number;
  initialBestCombo: number;
  initialTotalDefeated: number;
  onHudSync: (snapshot: HudSnapshot) => void;
  onWaveClear: (snapshot: HudSnapshot) => void;
  onGameOver: (snapshot: HudSnapshot) => void;
  onTriggerTabSwitchRef: React.MutableRefObject<(() => void) | null>;
  onResetLockRef: React.MutableRefObject<(() => void) | null>;
}

function getNearestLane(yNorm: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < LANE_Y_RATIOS.length; i++) {
    const d = Math.abs(yNorm - LANE_Y_RATIOS[i]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export const ZombieArena2D: React.FC<ZombieArena2DProps> = ({
  runId,
  worldId,
  difficulty,
  wave,
  playMode,
  gameState,
  languageMode,
  hindiLayout,
  wordFocus,
  showKeyHints,
  skillProfile,
  initialScore,
  initialLeftBoundaryHp,
  initialRightBoundaryHp,
  initialBestCombo,
  initialTotalDefeated,
  onHudSync,
  onWaveClear,
  onGameOver,
  onTriggerTabSwitchRef,
  onResetLockRef,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const gameStateRef = useRef(gameState);
  const worldIdRef = useRef(worldId);
  const difficultyRef = useRef(difficulty);
  const playModeRef = useRef(playMode);
  const langModeRef = useRef(languageMode);
  const hindiLayoutRef = useRef(hindiLayout);
  const wordFocusRef = useRef(wordFocus);
  const showKeyHintsRef = useRef(showKeyHints);
  const skillProfileRef = useRef(skillProfile);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);
  useEffect(() => {
    worldIdRef.current = worldId;
  }, [worldId]);
  useEffect(() => {
    difficultyRef.current = difficulty;
  }, [difficulty]);
  useEffect(() => {
    playModeRef.current = playMode;
  }, [playMode]);
  useEffect(() => {
    langModeRef.current = languageMode;
  }, [languageMode]);
  useEffect(() => {
    wordFocusRef.current = wordFocus;
  }, [wordFocus]);
  useEffect(() => {
    showKeyHintsRef.current = showKeyHints;
  }, [showKeyHints]);
  useEffect(() => {
    skillProfileRef.current = skillProfile;
  }, [skillProfile]);

  const simRef = useRef({
    wave: 1,
    score: 0,
    leftBoundaryHp: 100,
    rightBoundaryHp: 100,
    leftLaneWalls: [100, 100, 100, 100] as [number, number, number, number],
    rightLaneWalls: [100, 100, 100, 100] as [number, number, number, number],
    leftLaneShake: [0, 0, 0, 0] as [number, number, number, number],
    rightLaneShake: [0, 0, 0, 0] as [number, number, number, number],
    maxBoundaryHp: 100,
    leftWallShake: 0,
    rightWallShake: 0,
    combo: 0,
    bestCombo: 0,
    zombiesDefeatedTotal: 0,
    waveTargetKills: 8,
    waveKills: 0,
    waveSpawnedCount: 0,
    spawnTimer: 0.45,
    giftCooldown: 6,
    insidePickupTimer: 22,
    ambientGrowlTimer: 1.6,
    boostTimeLeft: 0,
    windLane: 1,
    windTimer: 8.0,
    windActive: true,
    overrunActive: false,
    overrunTimer: 0,
    overrunKillerId: null as string | null,
    shotCounter: 0,
    correctKeystrokes: 0,
    totalKeystrokes: 0,
    elapsedTypingTime: 0,
    roundDurationSec: 0,
    screenShake: 0,
    lockedTarget: null as LockedTargetRef,
    clickTarget: null as { xNorm: number; yNorm: number } | null,
    survivor: {
      xNorm: 0.5,
      yNorm: LANE_Y_RATIOS[1],
      lane: 1,
      facing: 'right' as 'left' | 'right',
      aimAngle: 0,
      recoil: 0,
      muzzleFlash: 0,
      walkPhase: 0,
    },
    zombies: [] as Zombie2DEntity[],
    roadRewards: [] as RoadReward2D[],
    pickups: [] as InsidePickup2D[],
    bolts: [] as Bolt2D[],
    particles: [] as Particle2D[],
    shockwaves: [] as Shockwave2D[],
    cues: [] as FloatingCue2D[],
    heldKeys: new Set<string>(),
    nextEntityId: 1,
    waveEnded: false,
    plaqueMap: new Map<string, { el: HTMLDivElement; sig: string }>(),
  });

  useEffect(() => {
    hindiLayoutRef.current = hindiLayout;
    simRef.current.zombies.forEach((z) => {
      if (z.lang === 'hi') {
        const nextSteps = wordToKeySteps(z.word, 'hi', hindiLayout, z.subLabel);
        z.keySteps = nextSteps;
        z.maxHp = nextSteps.length;
        z.typedIndex = Math.min(z.typedIndex, Math.max(0, nextSteps.length - 1));
        z.hp = Math.max(1, nextSteps.length - z.typedIndex);
      }
    });
    simRef.current.roadRewards.forEach((r) => {
      if (r.lang === 'hi') {
        const nextSteps = wordToKeySteps(r.word, 'hi', hindiLayout, r.subLabel);
        r.keySteps = nextSteps;
        r.maxHp = nextSteps.length;
        r.typedIndex = Math.min(r.typedIndex, Math.max(0, nextSteps.length - 1));
        r.hp = Math.max(1, nextSteps.length - r.typedIndex);
      }
    });
  }, [hindiLayout]);

  useEffect(() => {
    const s = simRef.current;
    s.score = initialScore;
    s.leftBoundaryHp = initialLeftBoundaryHp;
    s.rightBoundaryHp = initialRightBoundaryHp;
    s.leftLaneWalls = [
      initialLeftBoundaryHp,
      initialLeftBoundaryHp,
      initialLeftBoundaryHp,
      initialLeftBoundaryHp,
    ];
    s.rightLaneWalls = [
      initialRightBoundaryHp,
      initialRightBoundaryHp,
      initialRightBoundaryHp,
      initialRightBoundaryHp,
    ];
    s.leftLaneShake = [0, 0, 0, 0];
    s.rightLaneShake = [0, 0, 0, 0];
    s.combo = 0;
    s.bestCombo = initialBestCombo;
    s.zombiesDefeatedTotal = initialTotalDefeated;
    s.correctKeystrokes = 0;
    s.totalKeystrokes = 0;
    s.elapsedTypingTime = 0;
    s.roundDurationSec = 0;
    s.overrunActive = false;
    s.overrunTimer = 0;
    s.overrunKillerId = null;
    s.boostTimeLeft = 0;
    s.shotCounter = 0;
    s.survivor = {
      xNorm: 0.5,
      yNorm: LANE_Y_RATIOS[1],
      lane: 1,
      facing: 'right',
      aimAngle: 0,
      recoil: 0,
      muzzleFlash: 0,
      walkPhase: 0,
    };
  }, [
    runId,
    initialScore,
    initialLeftBoundaryHp,
    initialRightBoundaryHp,
    initialBestCombo,
    initialTotalDefeated,
  ]);

  useEffect(() => {
    const s = simRef.current;
    s.wave = wave;
    const pacing = computeRoundConfig({
      worldId,
      difficulty,
      round: wave,
      playMode,
      skillProfile: skillProfileRef.current,
    });
    s.waveTargetKills = pacing.targetKills;
    s.waveKills = 0;
    s.waveSpawnedCount = 0;
    s.spawnTimer = 0.4;
    s.giftCooldown = 8;
    s.insidePickupTimer = 24;
    s.boostTimeLeft = 0;
    s.windLane = (wave - 1) % LANE_Y_RATIOS.length;
    s.windTimer = 8.0;
    s.windActive = worldId === 'meadow';
    s.roundDurationSec = 0;
    s.overrunActive = false;
    s.overrunTimer = 0;
    s.overrunKillerId = null;
    s.lockedTarget = null;
    s.clickTarget = null;
    s.waveEnded = false;

    for (let i = 0; i < 4; i++) {
      s.leftLaneWalls[i] = Math.max(s.leftLaneWalls[i], Math.min(s.maxBoundaryHp, initialLeftBoundaryHp));
      s.rightLaneWalls[i] = Math.max(s.rightLaneWalls[i], Math.min(s.maxBoundaryHp, initialRightBoundaryHp));
    }
    s.leftBoundaryHp = Math.round(s.leftLaneWalls.reduce((a, b) => a + b, 0) / 4);
    s.rightBoundaryHp = Math.round(s.rightLaneWalls.reduce((a, b) => a + b, 0) / 4);

    s.zombies = [];
    s.roadRewards = [];
    s.plaqueMap.forEach((entry) => entry.el.remove());
    s.plaqueMap.clear();
    s.pickups = [];
    s.bolts = [];
    s.particles = [];
    s.shockwaves = [];
    s.cues = [];

    onHudSync({
      worldId,
      difficulty,
      wave,
      playMode,
      score: s.score,
      lives: Math.ceil(Math.min(s.leftBoundaryHp, s.rightBoundaryHp) / 25),
      maxLives: 4,
      leftBoundaryHp: s.leftBoundaryHp,
      rightBoundaryHp: s.rightBoundaryHp,
      leftLaneWalls: [...s.leftLaneWalls] as [number, number, number, number],
      rightLaneWalls: [...s.rightLaneWalls] as [number, number, number, number],
      maxBoundaryHp: s.maxBoundaryHp,
      combo: s.combo,
      bestCombo: s.bestCombo,
      zombiesRemainingInWave: playMode === 'endless' ? 0 : s.waveTargetKills,
      zombiesDefeatedTotal: s.zombiesDefeatedTotal,
      wpm: 0,
      accuracy: 100,
      roundDurationSec: 0,
      lockedZombieWord: null,
      lockedZombieNextKey: null,
      lockedZombieLang: null,
      boostTimeLeft: 0,
    });
  }, [runId, worldId, difficulty, wave, playMode, initialLeftBoundaryHp, initialRightBoundaryHp, onHudSync]);

  useEffect(() => {
    const containerEl = containerRef.current;
    const canvasEl = canvasRef.current;
    const overlayEl = overlayRef.current;
    if (!containerEl || !canvasEl || !overlayEl) return;
    const cleanupSim = simRef.current;

    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;

    const sprites = loadGameSprites(() => {});

    const resizeCanvas = () => {
      const w = Math.max(1, containerEl.clientWidth);
      const h = Math.max(1, containerEl.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasEl.width = Math.floor(w * dpr);
      canvasEl.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();

    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(containerEl);

    const isInActiveLine = (lane: number, side: 'left' | 'right') => {
      const sv = simRef.current.survivor;
      return lane === sv.lane && side === sv.facing;
    };

    const getEffectiveWave = () => {
      const s = simRef.current;
      if (playModeRef.current === 'endless') {
        return 1 + Math.floor(s.zombiesDefeatedTotal / 9);
      }
      return s.wave;
    };

    const getLockedEntity = () => {
      const s = simRef.current;
      if (!s.lockedTarget) return null;
      if (s.lockedTarget.kind === 'zombie') {
        const z = s.zombies.find((item) => item.id === s.lockedTarget?.id);
        return z ? { kind: 'zombie' as const, entity: z } : null;
      }
      const r = s.roadRewards.find((item) => item.id === s.lockedTarget?.id);
      return r ? { kind: 'reward' as const, entity: r } : null;
    };

    const getSnapshot = (): HudSnapshot => {
      const s = simRef.current;
      const locked = getLockedEntity();
      const nextStep = locked ? locked.entity.keySteps[locked.entity.typedIndex] : null;
      const minutes = Math.max(0.05, s.elapsedTypingTime / 60);
      const wpm = Math.round(s.correctKeystrokes / 5 / minutes);
      const accuracy =
        s.totalKeystrokes > 0
          ? Math.round((s.correctKeystrokes / s.totalKeystrokes) * 100)
          : 100;
      const minWall = Math.min(s.leftBoundaryHp, s.rightBoundaryHp);

      return {
        worldId: worldIdRef.current,
        difficulty: difficultyRef.current,
        wave: getEffectiveWave(),
        playMode: playModeRef.current,
        score: s.score,
        lives: Math.max(0, Math.ceil(minWall / 25)),
        maxLives: 4,
        leftBoundaryHp: Math.max(0, Math.round(s.leftBoundaryHp)),
        rightBoundaryHp: Math.max(0, Math.round(s.rightBoundaryHp)),
        leftLaneWalls: [...s.leftLaneWalls] as [number, number, number, number],
        rightLaneWalls: [...s.rightLaneWalls] as [number, number, number, number],
        maxBoundaryHp: s.maxBoundaryHp,
        combo: s.combo,
        bestCombo: s.bestCombo,
        zombiesRemainingInWave:
          playModeRef.current === 'endless'
            ? s.zombies.length
            : Math.max(0, s.waveTargetKills - s.waveKills),
        zombiesDefeatedTotal: s.zombiesDefeatedTotal,
        wpm: s.correctKeystrokes >= 3 ? wpm : 0,
        accuracy,
        roundDurationSec: Math.round(s.roundDurationSec),
        lockedZombieWord: locked ? locked.entity.word : null,
        lockedZombieNextKey: nextStep ? nextStep.keyHint : null,
        lockedZombieLang: locked ? locked.entity.lang : null,
        boostTimeLeft: Math.ceil(s.boostTimeLeft),
      };
    };

    const addCue = (xNorm: number, yNorm: number, text: string, color: string) => {
      simRef.current.cues.push({
        xNorm,
        yNorm,
        text,
        color,
        life: 0,
        maxLife: 0.95,
      });
    };

    const spawnParticles = (
      xNorm: number,
      yNorm: number,
      color: string,
      count: number,
      speedPx = 180
    ) => {
      const w = containerEl.clientWidth || 1200;
      const h = containerEl.clientHeight || 680;
      const px = xNorm * w;
      const py = yNorm * h;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * speedPx;
        simRef.current.particles.push({
          x: px,
          y: py,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd - 35,
          size: 3 + Math.random() * 4,
          color,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.28,
        });
      }
    };

    // Occasional inside-corridor walk-over repair/boost pack (never in Easy mode; earned in harder waves)
    const spawnInsidePickup = () => {
      const s = simRef.current;
      if (s.pickups.length >= 1 || s.roadRewards.length >= 1) return;
      const laneIdx = Math.floor(Math.random() * LANE_Y_RATIOS.length);
      s.pickups.push({
        id: `pk-${s.nextEntityId++}`,
        xNorm: 0.465 + Math.random() * 0.07,
        yNorm: LANE_Y_RATIOS[laneIdx],
        life: 12,
      });
    };

    // Crisis-Only Tactical Gifts placed on a pathway (Click OR Type to trigger!)
    const spawnCrisisGift = (giftType: GiftType, preferredLane?: number) => {
      const s = simRef.current;
      if (s.roadRewards.length >= 1) return;

      const mode = langModeRef.current;
      const layout = hindiLayoutRef.current;
      const focus = wordFocusRef.current;

      const lang: 'en' | 'hi' =
        mode === 'english'
          ? 'en'
          : mode === 'hindi'
            ? 'hi'
            : (s.nextEntityId % 2 === 0 ? 'hi' : 'en');

      const activeStarts = new Set<string>();
      s.zombies.forEach((z) => {
        const first = z.keySteps[0]?.expectedKeys[0]?.toLowerCase();
        if (first) activeStarts.add(first);
      });

      const entry = pickWordForZombie(lang, 1, focus, activeStarts, false);
      const keySteps = wordToKeySteps(entry.word, lang, layout, entry.phonetic);

      const lane =
        preferredLane !== undefined
          ? preferredLane
          : Math.floor(Math.random() * LANE_Y_RATIOS.length);
      const side: 'left' | 'right' = Math.random() < 0.5 ? 'left' : 'right';
      const xNorm =
        side === 'left'
          ? 0.22 + Math.random() * 0.13
          : 0.65 + Math.random() * 0.13;

      s.roadRewards.push({
        id: `rw-${s.nextEntityId++}`,
        giftType,
        side,
        lang,
        word: entry.word,
        subLabel: entry.phonetic,
        keySteps,
        typedIndex: 0,
        lane,
        xNorm,
        yNorm: LANE_Y_RATIOS[lane],
        maxHp: keySteps.length,
        hp: keySteps.length,
        hitFlash: 0,
        life: 16,
      });
    };

    const spawnZombie = (forceBoss = false) => {
      const s = simRef.current;
      const effWave = getEffectiveWave();
      const diff = difficultyRef.current;
      const pacing = computeRoundConfig({
        worldId: worldIdRef.current,
        difficulty: diff,
        round: effWave,
        playMode: playModeRef.current,
        skillProfile: skillProfileRef.current,
      });
      const mode = langModeRef.current;
      const layout = hindiLayoutRef.current;
      const focus = wordFocusRef.current;

      const lang: 'en' | 'hi' =
        mode === 'english'
          ? 'en'
          : mode === 'hindi'
            ? 'hi'
            : s.waveSpawnedCount % 2 === 0
              ? 'hi'
              : 'en';

      const activeStarts = new Set<string>();
      s.zombies.forEach((z) => {
        const first = z.keySteps[0]?.expectedKeys[0]?.toLowerCase();
        if (first) activeStarts.add(first);
      });
      s.roadRewards.forEach((r) => {
        const first = r.keySteps[0]?.expectedKeys[0]?.toLowerCase();
        if (first) activeStarts.add(first);
      });

      let kind: ZombieKind = 'shambler';
      if (forceBoss) {
        kind = 'boss';
      } else {
        const roll = Math.random();
        if (roll < pacing.runnerChance) {
          kind = 'runner';
        } else if (roll > 1 - pacing.bruteChance) {
          kind = 'brute';
        }
      }

      const effectiveFocus: WordFocus =
        diff === 'easy' && focus === 'all' && effWave <= 2 ? 'easy' : focus;
      const preferHard =
        kind === 'boss' || kind === 'brute' || Math.random() < pacing.preferHardChance;

      const entry = pickWordForZombie(
        lang,
        effWave,
        effectiveFocus,
        activeStarts,
        preferHard
      );
      const keySteps = wordToKeySteps(entry.word, lang, layout, entry.phonetic);
      const lane = Math.floor(Math.random() * LANE_Y_RATIOS.length);
      const side: 'left' | 'right' = s.waveSpawnedCount % 2 === 0 ? 'left' : 'right';
      const startX = side === 'left' ? -ZOMBIE_SPAWN_MARGIN : 1 + ZOMBIE_SPAWN_MARGIN;

      const kindSpeed =
        kind === 'runner'
          ? 0.036
          : kind === 'brute'
            ? 0.02
            : kind === 'boss'
              ? 0.018
              : 0.025;
      const rawSpeed = kindSpeed * pacing.speedMultiplier;

      const rawBash =
        kind === 'boss' ? 14 : kind === 'brute' ? 11 : kind === 'runner' ? 6 : 8;
      const bashDamage = Math.max(3, Math.round(rawBash * pacing.damageMultiplier));

      s.zombies.push({
        id: `z-${s.nextEntityId++}`,
        side,
        kind,
        lang,
        word: entry.word,
        subLabel: entry.phonetic,
        keySteps,
        typedIndex: 0,
        lane,
        xNorm: startX,
        yNorm: LANE_Y_RATIOS[lane],
        speedNorm: Math.min(0.088, rawSpeed),
        maxHp: keySteps.length,
        hp: keySteps.length,
        hitFlash: 0,
        knockbackVel: 0,
        walkPhase: Math.random() * Math.PI * 2,
        atBoundary: false,
        breached: false,
        bashTimer: 0.45,
        bashPhase: 0,
        bashDamage,
        isBoss: kind === 'boss',
        isPhased: worldIdRef.current === 'deadwood' && kind !== 'boss' && Math.random() < 0.44,
        frozenTimer: 0,
        hopCooldown: 2.8 + Math.random() * 2.4,
        hopTelegraphTimer: 0,
        hopTargetLane: null,
      });

      s.waveSpawnedCount += 1;

      if (kind === 'boss' || kind === 'brute' || Math.random() < 0.65) {
        soundEngine.playZombieGrowl(kind === 'boss' || kind === 'brute');
      }
    };

    const removePlaque = (plaqueKey: string) => {
      const s = simRef.current;
      const plaque = s.plaqueMap.get(plaqueKey);
      if (plaque) {
        plaque.el.remove();
        s.plaqueMap.delete(plaqueKey);
      }
    };

    const removeZombie = (zId: string) => {
      const s = simRef.current;
      removePlaque(zId);
      s.zombies = s.zombies.filter((z) => z.id !== zId);
      if (s.lockedTarget?.kind === 'zombie' && s.lockedTarget.id === zId) {
        s.lockedTarget = null;
      }
    };

    const removeRoadReward = (rId: string) => {
      const s = simRef.current;
      removePlaque(rId);
      s.roadRewards = s.roadRewards.filter((r) => r.id !== rId);
      if (s.lockedTarget?.kind === 'reward' && s.lockedTarget.id === rId) {
        s.lockedTarget = null;
      }
    };

    const cycleTargetLock = () => {
      const s = simRef.current;
      const candidates: Array<{
        kind: 'zombie' | 'reward';
        id: string;
        xNorm: number;
      }> = [];

      s.zombies.forEach((z) => {
        if (isInActiveLine(z.lane, z.side)) {
          candidates.push({ kind: 'zombie', id: z.id, xNorm: z.xNorm });
        }
      });
      s.roadRewards.forEach((r) => {
        if (isInActiveLine(r.lane, r.side)) {
          candidates.push({ kind: 'reward', id: r.id, xNorm: r.xNorm });
        }
      });

      if (candidates.length === 0) {
        s.lockedTarget = null;
        addCue(s.survivor.xNorm, s.survivor.yNorm - 0.08, 'No Target In Line', '#F59E0B');
        onHudSync(getSnapshot());
        return;
      }

      candidates.sort((a, b) => Math.abs(a.xNorm - 0.5) - Math.abs(b.xNorm - 0.5));
      const idx = candidates.findIndex(
        (c) => s.lockedTarget && c.kind === s.lockedTarget.kind && c.id === s.lockedTarget.id
      );
      const next = candidates[(idx + 1) % candidates.length];
      s.lockedTarget = { kind: next.kind, id: next.id };
      soundEngine.playTargetLock();
      onHudSync(getSnapshot());
    };

    const clearTargetLock = () => {
      simRef.current.lockedTarget = null;
      onHudSync(getSnapshot());
    };

    onTriggerTabSwitchRef.current = cycleTargetLock;
    onResetLockRef.current = clearTargetLock;

    const triggerGiftEffect = (gift: RoadReward2D) => {
      const s = simRef.current;
      const w = containerEl.clientWidth || 1200;
      const h = containerEl.clientHeight || 680;
      const gx = gift.xNorm * w;
      const gy = gift.yNorm * h;

      s.combo += 1;
      s.bestCombo = Math.max(s.bestCombo, s.combo);
      removeRoadReward(gift.id);

      if (gift.giftType === 'door_heal') {
        for (let ln = 0; ln < 4; ln++) {
          const prevL = s.leftLaneWalls[ln];
          const prevR = s.rightLaneWalls[ln];
          s.leftLaneWalls[ln] = Math.min(s.maxBoundaryHp, Math.max(prevL <= 0 ? 55 : 0, prevL + 45));
          s.rightLaneWalls[ln] = Math.min(s.maxBoundaryHp, Math.max(prevR <= 0 ? 55 : 0, prevR + 45));
        }
        s.leftBoundaryHp = Math.round(s.leftLaneWalls.reduce((a, b) => a + b, 0) / 4);
        s.rightBoundaryHp = Math.round(s.rightLaneWalls.reduce((a, b) => a + b, 0) / 4);

        // Push any breached zombies outside the rebuilt wooden gates
        s.zombies.forEach((z) => {
          if (z.breached) {
            z.breached = false;
            z.xNorm = z.side === 'left' ? LEFT_WALL_X - 0.075 : RIGHT_WALL_X + 0.075;
          }
        });

        s.score += 120;
        soundEngine.playDoorRepair();
        spawnParticles(gift.xNorm, gift.yNorm, '#34D399', 22, 200);
        s.shockwaves.push({
          x: gx,
          y: gy,
          radius: 16,
          maxRadius: 210,
          color: '#34D399',
          life: 0,
          maxLife: 0.45,
        });
        addCue(gift.xNorm, gift.yNorm - 0.06, 'ALL DOORS REPAIRED!', '#6EE7B7');
      } else if (gift.giftType === 'lane_freeze') {
        let count = 0;
        s.zombies.forEach((z) => {
          if (z.lane === gift.lane) {
            z.frozenTimer = Math.max(z.frozenTimer, 6.5);
            z.atBoundary = false;
            z.hopTargetLane = null;
            spawnParticles(z.xNorm, z.yNorm, '#7DD3FC', 12, 150);
            count += 1;
          }
        });
        s.score += 100 + count * 20;
        soundEngine.playFreezeChime(false);
        s.shockwaves.push({
          x: gx,
          y: gy,
          radius: 16,
          maxRadius: 260,
          color: '#38BDF8',
          life: 0,
          maxLife: 0.48,
        });
        addCue(gift.xNorm, gift.yNorm - 0.06, `LANE ${gift.lane + 1} FROZEN!`, '#7DD3FC');
      } else if (gift.giftType === 'all_freeze') {
        s.zombies.forEach((z) => {
          z.frozenTimer = Math.max(z.frozenTimer, 5.5);
          z.atBoundary = false;
          z.hopTargetLane = null;
          spawnParticles(z.xNorm, z.yNorm, '#A5B4FC', 10, 140);
        });
        s.score += 140 + s.zombies.length * 20;
        soundEngine.playFreezeChime(true);
        s.shockwaves.push({
          x: gx,
          y: gy,
          radius: 20,
          maxRadius: Math.max(w, h) * 0.72,
          color: '#60A5FA',
          life: 0,
          maxLife: 0.55,
        });
        addCue(gift.xNorm, gift.yNorm - 0.06, 'ALL LANES FROZEN!', '#BAE6FD');
      } else if (gift.giftType === 'nuke_clear') {
        const allIds = s.zombies.map((z) => z.id);
        const killedCount = allIds.length;
        s.zombies.forEach((z) => {
          spawnParticles(z.xNorm, z.yNorm, '#F97316', 18, 220);
          spawnParticles(z.xNorm, z.yNorm, '#FDE047', 10, 180);
        });
        allIds.forEach((id) => removeZombie(id));

        s.waveKills += killedCount;
        s.zombiesDefeatedTotal += killedCount;
        const nukeScore = 200 + killedCount * 95;
        s.score += nukeScore;
        s.screenShake = 0.55;
        soundEngine.playMegaClearBoom();
        s.shockwaves.push({
          x: gx,
          y: gy,
          radius: 24,
          maxRadius: Math.max(w, h) * 0.88,
          color: '#F97316',
          life: 0,
          maxLife: 0.62,
        });
        addCue(gift.xNorm, gift.yNorm - 0.06, `ALL CLEAR! -${killedCount} ZOMBIES`, '#FDE047');

        if (
          playModeRef.current === 'rounds' &&
          s.waveKills >= s.waveTargetKills &&
          s.zombies.length === 0 &&
          !s.waveEnded
        ) {
          s.waveEnded = true;
          soundEngine.playWaveClear();
          onWaveClear(getSnapshot());
          return;
        }
      }

      onHudSync(getSnapshot());
    };

    const handleShotOnReward = (reward: RoadReward2D) => {
      const s = simRef.current;
      s.shotCounter += 1;

      reward.typedIndex = Math.min(reward.keySteps.length, reward.typedIndex + 1);
      reward.hp = Math.max(0, reward.maxHp - reward.typedIndex);
      reward.hitFlash = 1;

      const w = containerEl.clientWidth || 1200;
      const h = containerEl.clientHeight || 680;
      const sx = s.survivor.xNorm * w;
      const sy = s.survivor.yNorm * h - 14;
      const rx = reward.xNorm * w;
      const ry = reward.yNorm * h - 8;

      s.survivor.aimAngle = Math.atan2(ry - sy, rx - sx);
      s.survivor.recoil = 1;
      s.survivor.muzzleFlash = 1;

      s.bolts.push({
        startX: sx + (s.survivor.facing === 'left' ? -26 : 26),
        startY: sy,
        endX: rx,
        endY: ry,
        progress: 0,
        color: '#FEF08A',
        glowColor: 'rgba(250, 204, 21, 0.78)',
      });

      soundEngine.playLaserBolt();
      soundEngine.playRewardHit(false);
      spawnParticles(reward.xNorm, reward.yNorm, '#FBBF24', 8, 150);

      if (reward.typedIndex >= reward.keySteps.length) {
        triggerGiftEffect(reward);
        return;
      }

      onHudSync(getSnapshot());
    };

    const handleShotOnZombie = (zombie: Zombie2DEntity) => {
      const s = simRef.current;
      s.shotCounter += 1;

      const hasOverdrive = s.boostTimeLeft > 0;
      const onWindBoost =
        worldIdRef.current === 'meadow' &&
        s.windActive &&
        zombie.lane === s.windLane &&
        s.survivor.lane === s.windLane;

      // Advance strictly 1 keystep per keystroke so every letter of every word must be typed
      zombie.typedIndex = Math.min(zombie.keySteps.length, zombie.typedIndex + 1);
      zombie.hp = Math.max(0, zombie.maxHp - zombie.typedIndex);
      zombie.hitFlash = 1;

      if (zombie.isPhased) {
        zombie.isPhased = false;
        spawnParticles(zombie.xNorm, zombie.yNorm, '#A78BFA', 12, 165);
        if (zombie.typedIndex < zombie.keySteps.length) {
          addCue(zombie.xNorm, zombie.yNorm - 0.05, 'CURSE BROKEN!', '#C4B5FD');
        }
      }

      const kb = zombie.kind === 'brute' || zombie.isBoss ? 0.025 : 0.048;
      zombie.knockbackVel = kb * (hasOverdrive ? 1.45 : 1) * (onWindBoost ? 2.0 : 1);
      if (zombie.atBoundary) {
        zombie.atBoundary = false;
      }

      const w = containerEl.clientWidth || 1200;
      const h = containerEl.clientHeight || 680;
      const sx = s.survivor.xNorm * w;
      const sy = s.survivor.yNorm * h - 14;
      const zx = zombie.xNorm * w;
      const zy = zombie.yNorm * h - 10;

      s.survivor.aimAngle = Math.atan2(zy - sy, zx - sx);
      s.survivor.recoil = 1;
      s.survivor.muzzleFlash = 1;

      const boltColor = hasOverdrive
        ? '#FEF08A'
        : onWindBoost
          ? '#6EE7B7'
          : zombie.lang === 'hi'
            ? '#FDE047'
            : '#E0F2FE';
      const glowColor = hasOverdrive
        ? 'rgba(245, 158, 11, 0.7)'
        : onWindBoost
          ? 'rgba(52, 211, 153, 0.75)'
          : zombie.lang === 'hi'
            ? 'rgba(245, 158, 11, 0.65)'
            : 'rgba(56, 189, 248, 0.65)';

      s.bolts.push({
        startX: sx + (s.survivor.facing === 'left' ? -26 : 26),
        startY: sy,
        endX: zx,
        endY: zy,
        progress: 0,
        color: boltColor,
        glowColor,
      });

      soundEngine.playLaserBolt();
      spawnParticles(
        zombie.xNorm,
        zombie.yNorm,
        hasOverdrive ? '#FBBF24' : onWindBoost ? '#34D399' : zombie.lang === 'hi' ? '#F59E0B' : '#38BDF8',
        hasOverdrive || onWindBoost ? 9 : 6,
        140
      );

      if (zombie.typedIndex >= zombie.keySteps.length) {
        s.combo += 1;
        s.bestCombo = Math.max(s.bestCombo, s.combo);
        s.waveKills += 1;
        s.zombiesDefeatedTotal += 1;

        const basePts =
          (zombie.isBoss ? 240 : zombie.kind === 'brute' ? 130 : 65) +
          zombie.keySteps.length * 10;
        const comboBonus = Math.min(5, Math.floor(s.combo / 3)) * 20;
        const rawEarned = (basePts + comboBonus) * (hasOverdrive ? 2 : 1);
        const earned = onWindBoost ? Math.round(rawEarned * 1.5) : rawEarned;
        s.score += earned;

        soundEngine.playZombieDefeated();
        spawnParticles(zombie.xNorm, zombie.yNorm, '#34D399', zombie.isBoss ? 24 : 14, 210);
        if (zombie.kind === 'brute' || zombie.isBoss) {
          s.screenShake = 0.25;
        }
        addCue(
          zombie.xNorm,
          zombie.yNorm - 0.06,
          onWindBoost ? `WIND +${earned}` : `+${earned}`,
          onWindBoost ? '#6EE7B7' : '#34D399'
        );

        removeZombie(zombie.id);

        if (
          playModeRef.current === 'rounds' &&
          s.waveKills >= s.waveTargetKills &&
          s.zombies.length === 0 &&
          !s.waveEnded
        ) {
          s.waveEnded = true;
          soundEngine.playWaveClear();
          onWaveClear(getSnapshot());
          return;
        }
      }

      onHudSync(getSnapshot());
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameStateRef.current !== 'PLAYING') return;
      const s = simRef.current;
      if (s.overrunActive) return;
      soundEngine.unlock();

      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (!e.repeat) {
          const delta = e.key === 'ArrowUp' ? -1 : 1;
          const nextLane = Math.max(0, Math.min(LANE_Y_RATIOS.length - 1, s.survivor.lane + delta));
          if (nextLane !== s.survivor.lane) {
            s.survivor.lane = nextLane;
            s.lockedTarget = null;
          }
          s.clickTarget = {
            xNorm: s.survivor.xNorm,
            yNorm: LANE_Y_RATIOS[nextLane],
          };
        }
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        s.heldKeys.add(e.key);
        if (e.key === 'ArrowLeft' && s.survivor.facing !== 'left') {
          s.survivor.facing = 'left';
          s.lockedTarget = null;
        }
        if (e.key === 'ArrowRight' && s.survivor.facing !== 'right') {
          s.survivor.facing = 'right';
          s.lockedTarget = null;
        }
        return;
      }

      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        cycleTargetLock();
        return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        clearTargetLock();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length !== 1 || e.key === ' ') return;

      e.preventDefault();
      s.totalKeystrokes += 1;

      let locked = getLockedEntity();
      if (locked && !isInActiveLine(locked.entity.lane, locked.entity.side)) {
        s.lockedTarget = null;
        locked = null;
      }

      if (locked) {
        const expectedStep = locked.entity.keySteps[locked.entity.typedIndex];
        if (doesKeyMatchStep(e.key, expectedStep)) {
          s.correctKeystrokes += 1;
          if (locked.kind === 'zombie') {
            handleShotOnZombie(locked.entity);
          } else {
            handleShotOnReward(locked.entity);
          }
        } else {
          s.combo = 0;
          soundEngine.playMismatchKey();
          onHudSync(getSnapshot());
        }
        return;
      }

      // Strictly find matching zombies OR road reward chests in current lane & facing side
      const inLineMatches: Array<
        | { kind: 'zombie'; entity: Zombie2DEntity }
        | { kind: 'reward'; entity: RoadReward2D }
      > = [];

      s.zombies.forEach((z) => {
        if (isInActiveLine(z.lane, z.side) && doesKeyMatchStep(e.key, z.keySteps[z.typedIndex])) {
          inLineMatches.push({ kind: 'zombie', entity: z });
        }
      });
      s.roadRewards.forEach((r) => {
        if (isInActiveLine(r.lane, r.side) && doesKeyMatchStep(e.key, r.keySteps[r.typedIndex])) {
          inLineMatches.push({ kind: 'reward', entity: r });
        }
      });

      inLineMatches.sort(
        (a, b) => Math.abs(a.entity.xNorm - 0.5) - Math.abs(b.entity.xNorm - 0.5)
      );

      if (inLineMatches.length > 0) {
        const chosen = inLineMatches[0];
        s.lockedTarget = { kind: chosen.kind, id: chosen.entity.id };
        s.correctKeystrokes += 1;
        if (chosen.kind === 'zombie') {
          handleShotOnZombie(chosen.entity);
        } else {
          handleShotOnReward(chosen.entity);
        }
      } else {
        // Helpful directional hint if matching target is in another lane or behind
        const otherTarget =
          s.zombies.find((z) => doesKeyMatchStep(e.key, z.keySteps[z.typedIndex])) ||
          s.roadRewards.find((r) => doesKeyMatchStep(e.key, r.keySteps[r.typedIndex]));

        if (otherTarget) {
          let hint = '';
          if (otherTarget.lane < s.survivor.lane) hint = 'Move Up ↑';
          else if (otherTarget.lane > s.survivor.lane) hint = 'Move Down ↓';
          else if (otherTarget.side !== s.survivor.facing) {
            hint = otherTarget.side === 'left' ? 'Face Left ←' : 'Face Right →';
          }
          if (hint) {
            addCue(s.survivor.xNorm, s.survivor.yNorm - 0.08, hint, '#FBBF24');
          }
        } else {
          s.combo = 0;
        }
        soundEngine.playMismatchKey();
        onHudSync(getSnapshot());
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      simRef.current.heldKeys.delete(e.key);
    };

    const handleBlur = () => {
      simRef.current.heldKeys.clear();
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (gameStateRef.current !== 'PLAYING') return;
      soundEngine.unlock();
      const rect = canvasEl.getBoundingClientRect();
      const xNorm = (e.clientX - rect.left) / Math.max(1, rect.width);
      const yNorm = (e.clientY - rect.top) / Math.max(1, rect.height);
      const s = simRef.current;

      // Clicking/tapping ANY Tactical Gift crate or its label activates it IMMEDIATELY!
      const clickedReward = s.roadRewards.find(
        (r) =>
          Math.abs(r.xNorm - xNorm) < 0.065 &&
          yNorm >= r.yNorm - 0.115 &&
          yNorm <= r.yNorm + 0.06
      );
      if (clickedReward) {
        s.survivor.facing = clickedReward.side;
        triggerGiftEffect(clickedReward);
        return;
      }

      const clickedZombie = s.zombies.find(
        (z) => Math.abs(z.xNorm - xNorm) < 0.04 && Math.abs(z.yNorm - yNorm) < 0.065
      );

      if (clickedZombie) {
        s.survivor.facing = clickedZombie.side;
        s.clickTarget = {
          xNorm: s.survivor.xNorm,
          yNorm: LANE_Y_RATIOS[clickedZombie.lane],
        };
        if (clickedZombie.lane === s.survivor.lane) {
          s.lockedTarget = { kind: 'zombie', id: clickedZombie.id };
          soundEngine.playTargetLock();
          onHudSync(getSnapshot());
        }
        return;
      }

      const targetLane = getNearestLane(yNorm);
      if (xNorm >= LEFT_WALL_X && xNorm <= RIGHT_WALL_X) {
        s.clickTarget = {
          xNorm: Math.max(CORRIDOR_MIN_X, Math.min(CORRIDOR_MAX_X, xNorm)),
          yNorm: LANE_Y_RATIOS[targetLane],
        };
      } else {
        s.survivor.facing = xNorm < 0.5 ? 'left' : 'right';
        s.clickTarget = {
          xNorm: s.survivor.xNorm,
          yNorm: LANE_Y_RATIOS[targetLane],
        };
        s.lockedTarget = null;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    canvasEl.addEventListener('pointerdown', handlePointerDown);

    const syncTargetPlaque = (
      item: {
        id: string;
        lang: 'en' | 'hi';
        word: string;
        keySteps: KeyStep[];
        typedIndex: number;
        lane: number;
        side: 'left' | 'right';
        xNorm: number;
        yNorm: number;
        isPhased?: boolean;
      },
      isReward: boolean,
      headOffsetPx: number,
      w: number,
      h: number
    ) => {
      const s = simRef.current;
      const inLine = isInActiveLine(item.lane, item.side);
      const isLocked =
        inLine &&
        s.lockedTarget !== null &&
        s.lockedTarget.id === item.id &&
        s.lockedTarget.kind === (isReward ? 'reward' : 'zombie');

      const showHints =
        showKeyHintsRef.current && (item.lang === 'hi' || langModeRef.current !== 'english');
      const nextStep = item.keySteps[item.typedIndex];
      const hintText = showHints && nextStep ? nextStep.keyHint : '';

      const inDeadwoodFog =
        worldIdRef.current === 'deadwood' &&
        !inLine &&
        (item.xNorm < 0.22 || item.xNorm > 0.78);
      const phasedFlag = item.isPhased ? 1 : 0;

      const giftTypeTag = isReward ? (item as RoadReward2D).giftType : '';
      const sig = `${isReward ? `R:${giftTypeTag}` : 'Z'}|${item.typedIndex}|${isLocked ? 1 : 0}|${inLine ? 1 : 0}|${phasedFlag}|${inDeadwoodFog ? 1 : 0}|${hintText}|${item.word}`;
      let entry = s.plaqueMap.get(item.id);

      if (!entry) {
        const el = document.createElement('div');
        el.className = 'absolute left-0 top-0 pointer-events-none select-none will-change-transform';
        overlayEl.appendChild(el);
        entry = { el, sig: '' };
        s.plaqueMap.set(item.id, entry);
      }

      if (entry.sig !== sig) {
        entry.sig = sig;
        const rewardColors: Record<GiftType, string> = {
          door_heal: '#10B981',
          lane_freeze: '#38BDF8',
          all_freeze: '#818CF8',
          nuke_clear: '#F87171',
        };
        const rewardLabels: Record<GiftType, string> = {
          door_heal: 'REPAIR',
          lane_freeze: `FREEZE L${item.lane + 1}`,
          all_freeze: 'FREEZE ALL',
          nuke_clear: 'BOOM ALL',
        };
        const accentColor = isReward
          ? rewardColors[(item as RoadReward2D).giftType] || '#10B981'
          : item.isPhased
            ? '#A78BFA'
            : item.lang === 'hi'
              ? '#F59E0B'
              : '#38BDF8';
        const wordFont =
          item.lang === 'hi'
            ? "'Noto Sans Devanagari', sans-serif"
            : "'Plus Jakarta Sans', sans-serif";

        const container = document.createElement('div');
        container.className = isReward
          ? 'relative overflow-hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0E1824]/95 shadow-lg whitespace-nowrap'
          : 'relative overflow-hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0E1522]/94 shadow-lg whitespace-nowrap';
        container.style.border = isLocked
          ? '1.5px solid #FACC15'
          : inLine || item.isPhased || isReward
            ? `1.2px solid ${accentColor}`
            : '1px solid rgba(255, 255, 255, 0.18)';
        container.style.opacity = inLine || isReward
          ? '1'
          : inDeadwoodFog
            ? '0.52'
            : '0.64';

        if (isReward) {
          const badge = document.createElement('span');
          badge.className = 'px-1 py-0.5 rounded text-[9px] font-mono font-extrabold tracking-wider';
          badge.style.backgroundColor = 'rgba(255,255,255,0.12)';
          badge.style.color = accentColor;
          badge.textContent = rewardLabels[(item as RoadReward2D).giftType];
          container.appendChild(badge);
        }

        const wordRow = document.createElement('span');
        wordRow.className = 'text-sm sm:text-[15px] font-bold leading-tight';
        wordRow.style.fontFamily = wordFont;

        if (item.lang === 'en') {
          const typedStr = item.word.slice(0, item.typedIndex);
          const nextChar = item.word.slice(item.typedIndex, item.typedIndex + 1);
          const restStr = item.word.slice(item.typedIndex + 1);

          if (typedStr) {
            const sp = document.createElement('span');
            sp.style.color = '#34D399';
            sp.textContent = typedStr;
            wordRow.appendChild(sp);
          }
          if (nextChar) {
            const sp = document.createElement('span');
            sp.style.color = isLocked
              ? '#FACC15'
              : isReward
                ? '#FDE047'
                : inLine
                  ? '#FFFFFF'
                  : '#CBD5E1';
            sp.style.textDecoration = inLine ? 'underline' : 'none';
            sp.textContent = nextChar;
            wordRow.appendChild(sp);
          }
          if (restStr) {
            const sp = document.createElement('span');
            sp.style.color = isReward ? '#FDE68A' : '#E2E8F0';
            sp.textContent = restStr;
            wordRow.appendChild(sp);
          }
        } else {
          const totalSteps = Math.max(1, item.keySteps.length);
          const chars = Array.from(item.word);
          const approxTypedChars = Math.floor((item.typedIndex / totalSteps) * chars.length);
          const typedPart = chars.slice(0, approxTypedChars).join('');
          const remPart = chars.slice(approxTypedChars).join('');

          if (typedPart) {
            const sp = document.createElement('span');
            sp.style.color = '#34D399';
            sp.textContent = typedPart;
            wordRow.appendChild(sp);
          }
          if (remPart) {
            const sp = document.createElement('span');
            sp.style.color = isLocked ? '#FACC15' : inLine ? '#FDE047' : '#CBD5E1';
            sp.textContent = remPart;
            wordRow.appendChild(sp);
          }
        }
        container.appendChild(wordRow);

        if (hintText && inLine) {
          const hintSpan = document.createElement('span');
          hintSpan.className =
            'px-1 py-0.5 rounded bg-white/10 text-[10px] font-mono font-bold text-amber-300';
          hintSpan.textContent = hintText;
          container.appendChild(hintSpan);
        }

        if (isLocked || item.typedIndex > 0) {
          const totalSteps = Math.max(1, item.keySteps.length);
          const pct = Math.min(100, Math.round((item.typedIndex / totalSteps) * 100));
          const barTrack = document.createElement('div');
          barTrack.className = 'absolute left-0 right-0 bottom-0 h-[2px] bg-white/15';
          const barFill = document.createElement('div');
          barFill.style.width = `${pct}%`;
          barFill.style.height = '100%';
          barFill.style.backgroundColor = '#FACC15';
          barTrack.appendChild(barFill);
          container.appendChild(barTrack);
        }

        entry.el.replaceChildren(container);
      }

      const px = Math.max(54, Math.min(w - 54, item.xNorm * w));
      const py = item.yNorm * h - headOffsetPx;

      entry.el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
      entry.el.style.zIndex = isLocked ? '30' : inLine ? '22' : '12';
    };

    let lastTime = performance.now();
    let rafId = 0;
    let hudSyncTimer = 0;
    let elapsedTotal = 0;
    let disposed = false;

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsedTotal += dt;

      const s = simRef.current;
      const w = containerEl.clientWidth || 1200;
      const h = containerEl.clientHeight || 680;
      const spriteScale = Math.max(0.78, Math.min(1.15, h / 650));

      if (gameStateRef.current === 'PLAYING') {
        s.elapsedTypingTime += dt;
        s.roundDurationSec += dt;
        if (s.boostTimeLeft > 0) s.boostTimeLeft = Math.max(0, s.boostTimeLeft - dt);
        if (s.leftWallShake > 0) s.leftWallShake = Math.max(0, s.leftWallShake - dt * 4);
        if (s.rightWallShake > 0) s.rightWallShake = Math.max(0, s.rightWallShake - dt * 4);
        for (let ln = 0; ln < 4; ln++) {
          if (s.leftLaneShake[ln] > 0) s.leftLaneShake[ln] = Math.max(0, s.leftLaneShake[ln] - dt * 4.5);
          if (s.rightLaneShake[ln] > 0) s.rightLaneShake[ln] = Math.max(0, s.rightLaneShake[ln] - dt * 4.5);
        }
        if (s.screenShake > 0) s.screenShake = Math.max(0, s.screenShake - dt * 2.5);

        // Overrun Dramatic Beat: Zombie has walked inside and struck down the Ranger
        if (s.overrunActive) {
          s.overrunTimer -= dt;
          s.heldKeys.clear();
          s.clickTarget = null;
          const killer = s.zombies.find((z) => z.id === s.overrunKillerId);
          if (killer) {
            killer.atBoundary = true;
            killer.bashPhase += dt * 16;
            killer.xNorm += (s.survivor.xNorm - killer.xNorm) * Math.min(1, dt * 8);
            killer.yNorm += (s.survivor.yNorm - killer.yNorm) * Math.min(1, dt * 8);
          }
          for (let i = s.particles.length - 1; i >= 0; i--) {
            const pt = s.particles[i];
            pt.life += dt;
            pt.vy += 240 * dt;
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            if (pt.life >= pt.maxLife) s.particles.splice(i, 1);
          }
          for (let i = s.cues.length - 1; i >= 0; i--) {
            s.cues[i].life += dt;
            s.cues[i].yNorm -= 0.045 * dt;
            if (s.cues[i].life >= s.cues[i].maxLife) s.cues.splice(i, 1);
          }
          if (s.overrunTimer <= 0) {
            s.overrunActive = false;
            soundEngine.playGameOver();
            onGameOver(getSnapshot());
          }
        } else {

        // 1. Move Survivor inside Central Corridor with smooth eased lane gliding & wood footsteps
        const moveXSpeed = s.boostTimeLeft > 0 ? 0.19 : 0.135;
        let mx = 0;
        if (s.heldKeys.has('ArrowLeft')) mx -= 1;
        if (s.heldKeys.has('ArrowRight')) mx += 1;

        const prevLane = s.survivor.lane;
        const prevSurvivorPhase = s.survivor.walkPhase;
        let survivorMoving = false;

        if (mx !== 0) {
          survivorMoving = true;
          s.survivor.xNorm = Math.max(
            CORRIDOR_MIN_X,
            Math.min(CORRIDOR_MAX_X, s.survivor.xNorm + mx * moveXSpeed * dt)
          );
          if (s.clickTarget) {
            s.clickTarget.xNorm = s.survivor.xNorm;
          }
          s.survivor.walkPhase += dt * 15;
        }

        if (s.clickTarget) {
          const dx = mx === 0 ? s.clickTarget.xNorm - s.survivor.xNorm : 0;
          const dy = s.clickTarget.yNorm - s.survivor.yNorm;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.0025) {
            s.survivor.yNorm = s.clickTarget.yNorm;
            if (mx === 0) s.survivor.xNorm = s.clickTarget.xNorm;
            s.clickTarget = null;
          } else {
            survivorMoving = true;
            const glideLerp = Math.min(1, dt * (s.boostTimeLeft > 0 ? 18 : 14));
            if (mx === 0 && Math.abs(dx) > 0.0005) {
              s.survivor.xNorm += dx * glideLerp;
            }
            if (Math.abs(dy) > 0.0005) {
              s.survivor.yNorm += dy * glideLerp;
            }
            s.survivor.walkPhase += dt * 15;
          }
        }

        if (
          survivorMoving &&
          Math.floor(prevSurvivorPhase / Math.PI) !== Math.floor(s.survivor.walkPhase / Math.PI)
        ) {
          soundEngine.playWoodFootstep();
        }

        s.survivor.lane = getNearestLane(s.survivor.yNorm);
        if (s.survivor.lane !== prevLane) {
          s.lockedTarget = null;
        }

        const locked = getLockedEntity();
        const validLocked =
          locked && isInActiveLine(locked.entity.lane, locked.entity.side) ? locked.entity : null;
        s.survivor.aimAngle = validLocked
          ? Math.atan2(
              validLocked.yNorm * h - s.survivor.yNorm * h,
              validLocked.xNorm * w - s.survivor.xNorm * w
            )
          : s.survivor.facing === 'left'
            ? Math.PI
            : 0;
        s.survivor.recoil = Math.max(0, s.survivor.recoil - dt * 8);
        s.survivor.muzzleFlash = Math.max(0, s.survivor.muzzleFlash - dt * 11);

        const effWave = getEffectiveWave();
        const diff = difficultyRef.current;
        const pacing = computeRoundConfig({
          worldId: worldIdRef.current,
          difficulty: diff,
          round: effWave,
          playMode: playModeRef.current,
          skillProfile: skillProfileRef.current,
        });
        const minWallHp = Math.min(...s.leftLaneWalls, ...s.rightLaneWalls);
        const hasBreach = s.zombies.some((z) => z.breached);
        const laneCounts = [0, 0, 0, 0];
        s.zombies.forEach((z) => {
          laneCounts[z.lane] = (laneCounts[z.lane] || 0) + 1;
        });
        let crowdedLane = 0;
        let maxLaneCount = 0;
        laneCounts.forEach((cnt, idx) => {
          if (cnt > maxLaneCount) {
            maxLaneCount = cnt;
            crowdedLane = idx;
          }
        });

        // 2A. Crisis-Only Tactical Gifts (NEVER appear on calm/easy stretches — only when heavily pressured!)
        s.giftCooldown = Math.max(0, s.giftCooldown - dt);
        const isUnderCrisis =
          s.zombies.length >= 5 || hasBreach || minWallHp < 55 || maxLaneCount >= 3;

        if (isUnderCrisis && s.roadRewards.length === 0 && s.giftCooldown <= 0) {
          let chosenGift: GiftType = 'lane_freeze';
          if (s.zombies.length >= 7 || (s.zombies.length >= 5 && minWallHp < 45)) {
            chosenGift = 'nuke_clear';
          } else if (hasBreach || minWallHp < 60) {
            chosenGift = 'door_heal';
          } else if (effWave >= 3 && s.zombies.length >= 6) {
            chosenGift = 'all_freeze';
          }
          spawnCrisisGift(
            chosenGift,
            chosenGift === 'lane_freeze' ? crowdedLane : undefined
          );
          s.giftCooldown = diff === 'hard' ? 14 : 18;
        }

        for (let i = s.roadRewards.length - 1; i >= 0; i--) {
          const rw = s.roadRewards[i];
          rw.hitFlash = Math.max(0, rw.hitFlash - dt * 6);
          rw.life -= dt;
          if (rw.life <= 0) {
            removeRoadReward(rw.id);
          }
        }

        // 2B. Rare Bridge Supply Packs: only when walls are heavily battered (<65%)
        const allowInsidePickups = effWave >= 2 && minWallHp < 65;
        if (allowInsidePickups) {
          s.insidePickupTimer -= dt;
          if (s.insidePickupTimer <= 0) {
            spawnInsidePickup();
            s.insidePickupTimer = diff === 'hard' ? 24.0 : 30.0;
          }
        }
        for (let i = s.pickups.length - 1; i >= 0; i--) {
          const pk = s.pickups[i];
          pk.life -= dt;
          const dist = Math.hypot((pk.xNorm - s.survivor.xNorm) * 1.4, pk.yNorm - s.survivor.yNorm);
          if (dist < 0.055) {
            s.boostTimeLeft = Math.max(s.boostTimeLeft, 6.0);
            for (let ln = 0; ln < 4; ln++) {
              s.leftLaneWalls[ln] = Math.min(s.maxBoundaryHp, s.leftLaneWalls[ln] + 18);
              s.rightLaneWalls[ln] = Math.min(s.maxBoundaryHp, s.rightLaneWalls[ln] + 18);
            }
            s.leftBoundaryHp = Math.round(s.leftLaneWalls.reduce((a, b) => a + b, 0) / 4);
            s.rightBoundaryHp = Math.round(s.rightLaneWalls.reduce((a, b) => a + b, 0) / 4);
            soundEngine.playDoorRepair();
            spawnParticles(pk.xNorm, pk.yNorm, '#34D399', 14, 150);
            addCue(pk.xNorm, pk.yNorm - 0.05, '+18% WOOD · 2x SPEED', '#6EE7B7');
            s.pickups.splice(i, 1);
            onHudSync(getSnapshot());
          } else if (pk.life <= 0) {
            s.pickups.splice(i, 1);
          }
        }

        // 3. Spawn Zombies (Adaptive Monotonic Round Scaling vs Endless Escalation)
        s.spawnTimer -= dt;
        if (
          s.spawnTimer <= 0 &&
          s.waveSpawnedCount < s.waveTargetKills &&
          s.zombies.length < pacing.maxConcurrent
        ) {
          const isRoundBoss =
            playModeRef.current === 'rounds' &&
            ((pacing.bossAtEnd && s.waveSpawnedCount === s.waveTargetKills - 1) ||
              (pacing.midBossInterval > 0 &&
                s.waveSpawnedCount > 0 &&
                s.waveSpawnedCount % pacing.midBossInterval === 0));
          const isEndlessBoss =
            playModeRef.current === 'endless' &&
            s.waveSpawnedCount > 0 &&
            s.waveSpawnedCount % 10 === 0;
          spawnZombie(isRoundBoss || isEndlessBoss);
          s.spawnTimer = pacing.spawnInterval;
        }

        // Dynamic music intensity shift for later waves, bosses & 2x Overdrive
        const hasBossActive = s.zombies.some((z) => z.isBoss);
        soundEngine.setMusicIntensity(effWave >= 3 || s.boostTimeLeft > 0 || hasBossActive);

        // Periodic ambient undead groans when zombies are active on screen
        if (s.zombies.length > 0) {
          s.ambientGrowlTimer -= dt;
          if (s.ambientGrowlTimer <= 0) {
            const hasHeavy = s.zombies.some((z) => z.kind === 'brute' || z.isBoss);
            soundEngine.playZombieGrowl(hasHeavy);
            s.ambientGrowlTimer = 2.4 + Math.random() * 1.6;
          }
        }

        // World 1 Twist: Tailwind Surge wind cycle
        if (worldIdRef.current === 'meadow') {
          s.windTimer -= dt;
          if (s.windTimer <= 0) {
            if (s.windActive) {
              s.windActive = false;
              s.windTimer = 4.5;
            } else {
              const otherLanes = [0, 1, 2, 3].filter((l) => l !== s.windLane);
              s.windLane = otherLanes[Math.floor(Math.random() * otherLanes.length)];
              s.windActive = true;
              s.windTimer = 8.0;
              addCue(
                s.survivor.xNorm,
                LANE_Y_RATIOS[s.windLane] - 0.05,
                `WIND LANE L${s.windLane + 1} · 2x`,
                '#34D399'
              );
            }
          }
        }

        // 4. Advance Zombies with natural gait stride, freeze state, per-lane breakage & bridge breach
        for (let i = s.zombies.length - 1; i >= 0; i--) {
          const z = s.zombies[i];
          const dir = z.side === 'left' ? 1 : -1;
          z.hitFlash = Math.max(0, z.hitFlash - dt * 6);

          if (z.knockbackVel > 0) {
            z.xNorm -= dir * z.knockbackVel * dt;
            z.knockbackVel = Math.max(0, z.knockbackVel - 0.24 * dt);
          }

          if (z.frozenTimer > 0) {
            z.frozenTimer = Math.max(0, z.frozenTimer - dt);
            continue;
          }

          const laneWallArr = z.side === 'left' ? s.leftLaneWalls : s.rightLaneWalls;
          const laneShakeArr = z.side === 'left' ? s.leftLaneShake : s.rightLaneShake;
          const laneWallHp = laneWallArr[z.lane] ?? 100;

          if (z.breached || laneWallHp <= 0) {
            // Check if zombie has crossed past the broken wooden wall threshold
            const pastWall =
              (z.side === 'left' && z.xNorm >= LEFT_WALL_X - 0.02) ||
              (z.side === 'right' && z.xNorm <= RIGHT_WALL_X + 0.02);
            if (pastWall) {
              z.breached = true;
            }
          }

          if (z.breached) {
            // Breached Zombie marches INSIDE onto the wooden bridge straight toward the Ranger!
            z.atBoundary = false;
            z.hopTargetLane = null;
            z.hopTelegraphTimer = 0;

            const dx = s.survivor.xNorm - z.xNorm;
            const dy = s.survivor.yNorm - z.yNorm;
            const dist = Math.hypot(dx, dy);
            const prevWalk = z.walkPhase;
            z.walkPhase += dt * (z.kind === 'runner' ? 12 : 8.2);
            const stalkSpeed = Math.max(0.048, z.speedNorm * 1.38);

            if (dist > 0.001) {
              z.xNorm += (dx / dist) * stalkSpeed * dt;
              z.yNorm += (dy / dist) * stalkSpeed * dt;
            }
            z.lane = getNearestLane(z.yNorm);
            z.side = z.xNorm <= s.survivor.xNorm ? 'left' : 'right';

            if (Math.floor(prevWalk / Math.PI) !== Math.floor(z.walkPhase / Math.PI)) {
              soundEngine.playWoodFootstep();
            }

            // Reached the Ranger -> Overrun strike before Game Over modal!
            if (Math.hypot((s.survivor.xNorm - z.xNorm) * 1.35, s.survivor.yNorm - z.yNorm) < 0.046) {
              s.overrunActive = true;
              s.overrunTimer = 0.72;
              s.overrunKillerId = z.id;
              s.screenShake = 0.45;
              soundEngine.playSurvivorAttacked();
              spawnParticles(s.survivor.xNorm, s.survivor.yNorm, '#EF4444', 22, 220);
              addCue(s.survivor.xNorm, s.survivor.yNorm - 0.07, 'OVERRUN!', '#EF4444');
              break;
            }
            continue;
          }

          // Smooth vertical interpolation during lane hops
          const targetLaneY = LANE_Y_RATIOS[z.lane];
          if (Math.abs(z.yNorm - targetLaneY) > 0.0008) {
            z.yNorm += (targetLaneY - z.yNorm) * Math.min(1, dt * 12);
          } else {
            z.yNorm = targetLaneY;
          }

          const stopX = z.side === 'left' ? LEFT_WALL_X - 0.018 : RIGHT_WALL_X + 0.018;
          const reachedWall =
            (z.side === 'left' && z.xNorm >= stopX) ||
            (z.side === 'right' && z.xNorm <= stopX);

          if (reachedWall && laneWallHp > 0) {
            z.xNorm = stopX;
            z.atBoundary = true;
            z.hopTargetLane = null;
            z.hopTelegraphTimer = 0;
            z.bashPhase += dt * (z.kind === 'runner' ? 10 : 7);
            z.bashTimer -= dt;

            if (z.bashTimer <= 0) {
              z.bashTimer = z.kind === 'runner' ? 0.72 : 0.95;
              const prevLaneHp = laneWallArr[z.lane];
              const nextLaneHp = Math.max(0, prevLaneHp - z.bashDamage);
              laneWallArr[z.lane] = nextLaneHp;
              laneShakeArr[z.lane] = 1;

              s.leftBoundaryHp = Math.round(s.leftLaneWalls.reduce((a, b) => a + b, 0) / 4);
              s.rightBoundaryHp = Math.round(s.rightLaneWalls.reduce((a, b) => a + b, 0) / 4);

              const wallPxX = z.side === 'left' ? LEFT_WALL_X : RIGHT_WALL_X;
              spawnParticles(wallPxX, z.yNorm, '#D97706', 7, 135);
              spawnParticles(wallPxX, z.yNorm, '#92400E', 5, 110);

              if (prevLaneHp > 0 && nextLaneHp <= 0) {
                // Wooden gate on this lane just shattered! Zombies pour inside!
                z.breached = true;
                z.atBoundary = false;
                s.screenShake = Math.max(s.screenShake, 0.36);
                soundEngine.playWoodShatter();
                spawnParticles(wallPxX, z.yNorm, '#b45309', 16, 210);
                spawnParticles(wallPxX, z.yNorm, '#fef3c7', 8, 170);
                addCue(wallPxX, z.yNorm - 0.06, `L${z.lane + 1} WOOD BROKEN!`, '#EF4444');
              } else {
                s.screenShake = Math.max(s.screenShake, 0.14);
                soundEngine.playBarricadeHit();
                addCue(wallPxX, z.yNorm - 0.05, `-${z.bashDamage}%`, '#F87171');
              }
              onHudSync(getSnapshot());
            }
          } else {
            z.atBoundary = false;

            // World 2 Twist: Lane-Hopping Raiders (fair: only untyped, unlocked zombies mid-road)
            const isLockedOnThis = s.lockedTarget?.kind === 'zombie' && s.lockedTarget.id === z.id;
            const inHopZone =
              (z.side === 'left' && z.xNorm > 0.14 && z.xNorm < 0.34) ||
              (z.side === 'right' && z.xNorm < 0.86 && z.xNorm > 0.66);

            if (
              worldIdRef.current === 'canyon' &&
              !z.isBoss &&
              z.typedIndex === 0 &&
              !isLockedOnThis &&
              inHopZone
            ) {
              if (z.hopTargetLane !== null) {
                z.hopTelegraphTimer -= dt;
                if (z.hopTelegraphTimer <= 0) {
                  z.lane = z.hopTargetLane;
                  z.hopTargetLane = null;
                  z.hopCooldown = 5.4 + Math.random() * 2.8;
                  spawnParticles(z.xNorm, z.yNorm, '#FBBF24', 6, 90);
                  addCue(z.xNorm, z.yNorm - 0.05, 'HOP!', '#FBBF24');
                }
              } else {
                z.hopCooldown -= dt;
                if (z.hopCooldown <= 0) {
                  const adj =
                    z.lane === 0
                      ? 1
                      : z.lane === LANE_Y_RATIOS.length - 1
                        ? LANE_Y_RATIOS.length - 2
                        : Math.random() < 0.5
                          ? z.lane - 1
                          : z.lane + 1;
                  z.hopTargetLane = adj;
                  z.hopTelegraphTimer = 0.82;
                }
              }
            } else if (z.hopTargetLane !== null) {
              z.hopTargetLane = null;
              z.hopTelegraphTimer = 0;
            }

            const prevWalk = z.walkPhase;
            const stepFreq = z.kind === 'runner' ? 11.5 : z.kind === 'brute' || z.isBoss ? 5.6 : 7.2;
            z.walkPhase += dt * stepFreq;

            // World 3 Twist: Phased phantom zombies glide 1.32x faster until hit
            const phaseMult = z.isPhased ? 1.32 : 1.0;
            const gaitPulse = 0.72 + 0.52 * Math.abs(Math.sin(z.walkPhase));
            z.xNorm += dir * z.speedNorm * gaitPulse * phaseMult * dt;

            // Footfall dust puff + earthy zombie step sound on visible pathways
            if (Math.floor(prevWalk / Math.PI) !== Math.floor(z.walkPhase / Math.PI)) {
              if (z.xNorm > 0.02 && z.xNorm < 0.98) {
                soundEngine.playZombieFootstep(z.kind === 'brute' || z.isBoss);
                spawnParticles(
                  z.xNorm,
                  z.yNorm + 0.028,
                  z.isPhased ? '#A78BFA' : '#d4b079',
                  2,
                  32
                );
              }
            }
          }
        }

        // 5. Update Bolts, Particles & Cues
        for (let i = s.bolts.length - 1; i >= 0; i--) {
          s.bolts[i].progress += dt * 12;
          if (s.bolts[i].progress >= 1.15) {
            s.bolts.splice(i, 1);
          }
        }

        for (let i = s.particles.length - 1; i >= 0; i--) {
          const pt = s.particles[i];
          pt.life += dt;
          pt.vy += 240 * dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          if (pt.life >= pt.maxLife) s.particles.splice(i, 1);
        }

        for (let i = s.cues.length - 1; i >= 0; i--) {
          s.cues[i].life += dt;
          s.cues[i].yNorm -= 0.045 * dt;
          if (s.cues[i].life >= s.cues[i].maxLife) s.cues.splice(i, 1);
        }

        for (let i = s.shockwaves.length - 1; i >= 0; i--) {
          const sw = s.shockwaves[i];
          sw.life += dt;
          const t = Math.min(1, sw.life / Math.max(0.01, sw.maxLife));
          sw.radius = 16 + (sw.maxRadius - 16) * (1 - Math.pow(1 - t, 2));
          if (sw.life >= sw.maxLife) s.shockwaves.splice(i, 1);
        }

        hudSyncTimer += dt;
        if (hudSyncTimer >= 0.3) {
          hudSyncTimer = 0;
          onHudSync(getSnapshot());
        }
        }
      }

      // === RENDER VIBRANT 2D BATTLEFIELD ===
      ctx.save();
      if (s.screenShake > 0) {
        ctx.translate(
          (Math.random() - 0.5) * 9 * s.screenShake,
          (Math.random() - 0.5) * 9 * s.screenShake
        );
      }

      drawWorldBackdrop(ctx, sprites.meadowBg, w, h, worldIdRef.current, elapsedTotal);

      // Hand-painted 4 cobblestone pathways + central oak/iron fortress bridge graded per World
      const laneGap = (LANE_Y_RATIOS[1] - LANE_Y_RATIOS[0]) * h;
      drawVisiblePathways(
        ctx,
        w,
        LANE_Y_RATIOS,
        LEFT_WALL_X,
        RIGHT_WALL_X,
        s.survivor.lane,
        s.survivor.facing,
        s.boostTimeLeft > 0,
        worldIdRef.current
      );

      // World 1 Twist: Tailwind Surge lane highlight
      if (worldIdRef.current === 'meadow' && s.windActive) {
        drawWindLaneEffect(
          ctx,
          w,
          LANE_Y_RATIOS[s.windLane] * h,
          laneGap,
          elapsedTotal,
          s.survivor.lane === s.windLane
        );
      }

      // Subtle L1..L4 markers on the outer grass verge beside each road
      LANE_Y_RATIOS.forEach((lr, idx) => {
        const ly = lr * h;
        const isActive = idx === s.survivor.lane;
        ctx.fillStyle = isActive ? 'rgba(14, 21, 34, 0.9)' : 'rgba(14, 21, 34, 0.58)';
        ctx.beginPath();
        ctx.roundRect(10, ly - 11, 26, 22, 4);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(w - 36, ly - 11, 26, 22, 4);
        ctx.fill();

        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = isActive ? '#38BDF8' : 'rgba(248, 250, 252, 0.85)';
        ctx.textAlign = 'center';
        ctx.fillText(`L${idx + 1}`, 23, ly + 4);
        ctx.fillText(`L${idx + 1}`, w - 23, ly + 4);
      });

      // Active Firing Lane & Facing Beam with animated chevrons
      drawActiveLaneSightline(
        ctx,
        w,
        LANE_Y_RATIOS[s.survivor.lane] * h,
        s.survivor.xNorm * w,
        s.survivor.facing,
        s.boostTimeLeft > 0,
        elapsedTotal
      );

      // Left & Right Destructible Per-Lane Wooden Boundary Barricades
      const wallTopY = LANE_Y_RATIOS[0] * h - laneGap * 0.42;
      const wallBottomY = LANE_Y_RATIOS[3] * h + laneGap * 0.44;
      const laneYPx = LANE_Y_RATIOS.map((r) => r * h);
      drawBoundaryBarricade(
        ctx,
        LEFT_WALL_X * w,
        wallTopY,
        wallBottomY,
        s.leftLaneWalls,
        s.maxBoundaryHp,
        s.leftLaneShake,
        laneYPx,
        laneGap,
        'left',
        'WEST WOOD'
      );
      drawBoundaryBarricade(
        ctx,
        RIGHT_WALL_X * w,
        wallTopY,
        wallBottomY,
        s.rightLaneWalls,
        s.maxBoundaryHp,
        s.rightLaneShake,
        laneYPx,
        laneGap,
        'right',
        'EAST WOOD'
      );

      // World 2 Twist: Canyon Raider Lane-Hop Telegraph Arcs
      if (worldIdRef.current === 'canyon') {
        s.zombies.forEach((z) => {
          if (z.hopTargetLane !== null && z.hopTelegraphTimer > 0) {
            drawLaneHopTelegraph(
              ctx,
              z.xNorm * w,
              LANE_Y_RATIOS[z.lane] * h,
              LANE_Y_RATIOS[z.hopTargetLane] * h,
              elapsedTotal
            );
          }
        });
      }

      // Inside Corridor Supply Packs (walk-over)
      s.pickups.forEach((pk) => {
        drawSupplyDrop(
          ctx,
          pk.xNorm * w,
          pk.yNorm * h,
          Math.sin(elapsedTotal * 3.8) * 3.5,
          elapsedTotal
        );
      });

      // Depth-sort Zombies + Road Reward Chests + Survivor cleanly by Y coordinate
      type Renderable =
        | { type: 'survivor'; y: number }
        | { type: 'zombie'; y: number; z: Zombie2DEntity }
        | { type: 'reward'; y: number; r: RoadReward2D };

      const queue: Renderable[] = [{ type: 'survivor', y: s.survivor.yNorm }];
      s.zombies.forEach((z) => queue.push({ type: 'zombie', y: z.yNorm, z }));
      s.roadRewards.forEach((r) => queue.push({ type: 'reward', y: r.yNorm, r }));
      queue.sort((a, b) => a.y - b.y);

      const isMovingNow =
        s.heldKeys.has('ArrowUp') ||
        s.heldKeys.has('ArrowDown') ||
        s.heldKeys.has('ArrowLeft') ||
        s.heldKeys.has('ArrowRight') ||
        s.clickTarget !== null;

      queue.forEach((item) => {
        if (item.type === 'survivor') {
          drawSurvivor2D(ctx, {
            x: s.survivor.xNorm * w,
            y: s.survivor.yNorm * h,
            scale: spriteScale,
            facing: s.survivor.facing,
            walkPhase: s.survivor.walkPhase,
            isMoving: isMovingNow,
            recoil: s.survivor.recoil,
            muzzleFlash: s.survivor.muzzleFlash,
            hasOverdrive: s.boostTimeLeft > 0,
            sprite: sprites.hero,
          });
        } else if (item.type === 'reward') {
          const r = item.r;
          const inLine = isInActiveLine(r.lane, r.side);
          const isLocked =
            inLine && s.lockedTarget?.kind === 'reward' && s.lockedTarget.id === r.id;
          drawRoadRewardChest(ctx, {
            x: r.xNorm * w,
            y: r.yNorm * h,
            scale: spriteScale,
            bobOffset: Math.sin(elapsedTotal * 3.6 + r.xNorm * 8) * 3,
            pulse: elapsedTotal,
            hitFlash: r.hitFlash,
            inActiveLine: inLine,
            isLocked,
            hpRatio: r.hp / Math.max(1, r.maxHp),
            giftType: r.giftType,
          });
        } else {
          const z = item.z;
          const inLine = isInActiveLine(z.lane, z.side);
          const isLocked =
            inLine && s.lockedTarget?.kind === 'zombie' && s.lockedTarget.id === z.id;
          drawZombie2D(ctx, {
            x: z.xNorm * w,
            y: z.yNorm * h,
            scale: spriteScale,
            side: z.side,
            kind: z.kind,
            walkPhase: z.walkPhase,
            atBoundary: z.atBoundary,
            bashPhase: z.bashPhase,
            hitFlash: z.hitFlash,
            inActiveLine: inLine,
            isLocked,
            hpRatio: z.hp / Math.max(1, z.maxHp),
            sprite: sprites[z.kind],
            isPhased: z.isPhased,
            isFrozen: z.frozenTimer > 0,
          });
        }
      });

      // World 3 Twist: Haunted Deadwood outer mist + glowing Lantern sight beam
      if (worldIdRef.current === 'deadwood') {
        drawDeadwoodLanternAndFog(
          ctx,
          w,
          h,
          s.survivor.xNorm * w,
          s.survivor.yNorm * h,
          s.survivor.facing,
          LEFT_WALL_X,
          RIGHT_WALL_X,
          elapsedTotal
        );
      }

      // Shockwaves, Tracer Bolts & Particles
      drawShockwaves(ctx, s.shockwaves);
      drawBoltAndParticles(ctx, s.bolts, s.particles);

      // Floating Tactical Cues
      s.cues.forEach((c) => {
        const alpha = Math.max(0, 1 - c.life / c.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        const cx = c.xNorm * w;
        const cy = c.yNorm * h;
        ctx.fillStyle = 'rgba(11, 16, 24, 0.9)';
        const textW = ctx.measureText(c.text).width + 14;
        ctx.beginPath();
        ctx.roundRect(cx - textW / 2, cy - 14, textW, 20, 5);
        ctx.fill();
        ctx.fillStyle = c.color;
        ctx.fillText(c.text, cx, cy);
        ctx.restore();
      });

      ctx.restore();

      // Sync crisp DOM word plaques above every Zombie & Road Reward Chest
      const scaleFactor = Math.max(0.78, Math.min(1.15, h / 660));
      s.zombies.forEach((z) => {
        const headOffset =
          (z.isBoss ? 88 : z.kind === 'brute' ? 75 : z.kind === 'runner' ? 60 : 64) * scaleFactor;
        syncTargetPlaque(z, false, headOffset, w, h);
      });
      s.roadRewards.forEach((r) => {
        syncTargetPlaque(r, true, 30 * scaleFactor, w, h);
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      canvasEl.removeEventListener('pointerdown', handlePointerDown);

      cleanupSim.plaqueMap.forEach((entry) => entry.el.remove());
      cleanupSim.plaqueMap.clear();
    };
  }, [onHudSync, onWaveClear, onGameOver, onTriggerTabSwitchRef, onResetLockRef]);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-[#2d5a27]">
      <canvas ref={canvasRef} className="w-full h-full block cursor-crosshair outline-none" />
      <div
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      />
    </div>
  );
};
