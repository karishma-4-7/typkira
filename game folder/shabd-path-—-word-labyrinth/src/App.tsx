import { getScopedGameItem, setScopedGameItem } from '../../../src/app/gameStorage';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Keyboard,
  Pause,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TitleScreen } from './components/TitleScreen';
import { ZombieArena2D } from './components/ZombieArena2D';
import { GameModals } from './components/GameModals';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  DifficultyLevel,
  GamePlayMode,
  GameState,
  HindiKeyboardLayout,
  HudSnapshot,
  LanguageMode,
  SavedProgress,
  WORLDS,
  WordFocus,
  WorldId,
} from './types/game';
import {
  DEFAULT_SKILL_PROFILE,
  computeRoundConfig,
  updateSkillProfileOnClear,
  updateSkillProfileOnFail,
} from './utils/adaptiveDifficulty';
import { soundEngine } from './utils/sound';
import { evaluateRoundStars, RoundRatingResult } from './utils/starEvaluator';
import { preloadAllVisualAssets } from './canvas/spriteLoader';

const STORAGE_KEY = 'outpost_protocol_zombie_progress_v4';
const MAX_BOUNDARY_HP = 100;

const DEFAULT_UNLOCKED_ROUNDS: Record<WorldId, number> = {
  meadow: 1,
  canyon: 1,
  deadwood: 1,
};

function loadProgress(): SavedProgress {
  try {
    const raw =
      getScopedGameItem(STORAGE_KEY) ||
      getScopedGameItem('outpost_protocol_zombie_progress_v3') ||
      getScopedGameItem('outpost_protocol_zombie_progress_v2');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      return {
        bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
        highestWave: typeof parsed.highestWave === 'number' ? parsed.highestWave : 1,
        totalZombiesDefeated:
          typeof parsed.totalZombiesDefeated === 'number' ? parsed.totalZombiesDefeated : 0,
        unlockedWorlds: Array.isArray(parsed.unlockedWorlds)
          ? (parsed.unlockedWorlds as WorldId[])
          : ['meadow', 'canyon', 'deadwood'],
        unlockedRoundByWorld: {
          ...DEFAULT_UNLOCKED_ROUNDS,
          ...(parsed.unlockedRoundByWorld || {}),
        },
        roundStarsByWorld: {
          meadow: { ...(parsed.roundStarsByWorld?.meadow || {}) },
          canyon: { ...(parsed.roundStarsByWorld?.canyon || {}) },
          deadwood: { ...(parsed.roundStarsByWorld?.deadwood || {}) },
        },
        skillProfile: {
          ...DEFAULT_SKILL_PROFILE,
          ...(parsed.skillProfile || {}),
          consecutiveFailsOnRound: {
            ...(parsed.skillProfile?.consecutiveFailsOnRound || {}),
          },
        },
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    bestScore: 0,
    highestWave: 1,
    totalZombiesDefeated: 0,
    unlockedWorlds: ['meadow', 'canyon', 'deadwood'],
    unlockedRoundByWorld: { ...DEFAULT_UNLOCKED_ROUNDS },
    roundStarsByWorld: { meadow: {}, canyon: {}, deadwood: {} },
    skillProfile: { ...DEFAULT_SKILL_PROFILE, consecutiveFailsOnRound: {} },
  };
}

function saveProgress(progress: SavedProgress) {
  try {
    setScopedGameItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [worldId, setWorldId] = useState<WorldId>('meadow');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('normal');
  const [playMode, setPlayMode] = useState<GamePlayMode>('rounds');
  const [languageMode, setLanguageMode] = useState<LanguageMode>('bilingual');
  const [hindiLayout, setHindiLayout] = useState<HindiKeyboardLayout>('krutidev');
  const [wordFocus, setWordFocus] = useState<WordFocus>('all');
  const [showKeyHints, setShowKeyHints] = useState<boolean>(true);
  const [muted, setMuted] = useState<boolean>(false);

  const [savedProgress, setSavedProgress] = useState<SavedProgress>(() => loadProgress());
  const [selectedRound, setSelectedRound] = useState<number>(
    () => loadProgress().unlockedRoundByWorld.meadow || 1
  );
  const [lastRoundRating, setLastRoundRating] = useState<RoundRatingResult | null>(null);

  const [runId, setRunId] = useState(1);
  const [wave, setWave] = useState(1);

  const [runCarryState, setRunCarryState] = useState({
    score: 0,
    leftBoundaryHp: MAX_BOUNDARY_HP,
    rightBoundaryHp: MAX_BOUNDARY_HP,
    bestCombo: 0,
    totalDefeated: 0,
  });

  const [hud, setHud] = useState<HudSnapshot>({
    worldId: 'meadow',
    difficulty: 'normal',
    wave: 1,
    playMode: 'rounds',
    score: 0,
    lives: 4,
    maxLives: 4,
    leftBoundaryHp: MAX_BOUNDARY_HP,
    rightBoundaryHp: MAX_BOUNDARY_HP,
    leftLaneWalls: [MAX_BOUNDARY_HP, MAX_BOUNDARY_HP, MAX_BOUNDARY_HP, MAX_BOUNDARY_HP],
    rightLaneWalls: [MAX_BOUNDARY_HP, MAX_BOUNDARY_HP, MAX_BOUNDARY_HP, MAX_BOUNDARY_HP],
    maxBoundaryHp: MAX_BOUNDARY_HP,
    combo: 0,
    bestCombo: 0,
    zombiesRemainingInWave: 8,
    zombiesDefeatedTotal: 0,
    wpm: 0,
    accuracy: 100,
    roundDurationSec: 0,
    lockedZombieWord: null,
    lockedZombieNextKey: null,
    lockedZombieLang: null,
  });

  const triggerTabSwitchRef = useRef<(() => void) | null>(null);
  const resetLockRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    preloadAllVisualAssets();
  }, []);

  const handleSelectWorld = useCallback(
    (nextWorld: WorldId) => {
      setWorldId(nextWorld);
      const nextFrontier = savedProgress.unlockedRoundByWorld[nextWorld] || 1;
      setSelectedRound(nextFrontier);
    },
    [savedProgress.unlockedRoundByWorld]
  );

  const persistSnapshot = useCallback(
    (snap: HudSnapshot, awardedStars?: 1 | 2 | 3, didFailRound = false) => {
      setSavedProgress((prev) => {
        const prevWorldStars = prev.roundStarsByWorld[snap.worldId] || {};
        const prevStarForRound = prevWorldStars[snap.wave] || 0;
        const nextWorldStars = awardedStars
          ? {
              ...prevWorldStars,
              [snap.wave]: Math.max(prevStarForRound, awardedStars) as 1 | 2 | 3,
            }
          : prevWorldStars;

        const prevUnlocked = prev.unlockedRoundByWorld[snap.worldId] || 1;
        const nextUnlocked =
          awardedStars && snap.playMode === 'rounds'
            ? Math.max(prevUnlocked, snap.wave + 1)
            : prevUnlocked;

        let nextSkill = prev.skillProfile;
        if (awardedStars) {
          nextSkill = updateSkillProfileOnClear(prev.skillProfile, {
            worldId: snap.worldId,
            round: snap.wave,
            wpm: snap.wpm,
            accuracy: snap.accuracy,
          });
        } else if (didFailRound && snap.playMode === 'rounds') {
          nextSkill = updateSkillProfileOnFail(prev.skillProfile, {
            worldId: snap.worldId,
            round: snap.wave,
          });
        }

        const updated: SavedProgress = {
          bestScore: Math.max(prev.bestScore, snap.score),
          highestWave: Math.max(prev.highestWave, snap.wave),
          totalZombiesDefeated: Math.max(prev.totalZombiesDefeated, snap.zombiesDefeatedTotal),
          unlockedWorlds: prev.unlockedWorlds,
          unlockedRoundByWorld: {
            ...prev.unlockedRoundByWorld,
            [snap.worldId]: nextUnlocked,
          },
          roundStarsByWorld: {
            ...prev.roundStarsByWorld,
            [snap.worldId]: nextWorldStars,
          },
          skillProfile: nextSkill,
        };
        saveProgress(updated);
        return updated;
      });
    },
    []
  );

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (!next) {
        soundEngine.unlock();
      }
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const startBattleAtRound = useCallback((roundNum: number) => {
    soundEngine.unlock();
    soundEngine.startMusic('battle');
    setLastRoundRating(null);
    setSelectedRound(roundNum);
    setRunCarryState({
      score: 0,
      leftBoundaryHp: MAX_BOUNDARY_HP,
      rightBoundaryHp: MAX_BOUNDARY_HP,
      bestCombo: 0,
      totalDefeated: 0,
    });
    setWave(roundNum);
    setRunId((id) => id + 1);
    setGameState('PLAYING');
  }, []);

  const handleStartNewRun = useCallback(() => {
    const startRound = playMode === 'rounds' ? selectedRound : 1;
    startBattleAtRound(startRound);
  }, [playMode, selectedRound, startBattleAtRound]);

  const handleStartRoundBattle = useCallback(
    (roundNum: number) => {
      setPlayMode('rounds');
      startBattleAtRound(roundNum);
    },
    [startBattleAtRound]
  );

  const handleHudSync = useCallback((snap: HudSnapshot) => {
    setHud(snap);
  }, []);

  const handleWaveClear = useCallback(
    (snap: HudSnapshot) => {
      const minWallHp = Math.min(...snap.leftLaneWalls, ...snap.rightLaneWalls);
      const roundCfg = computeRoundConfig({
        worldId: snap.worldId,
        difficulty: snap.difficulty,
        round: snap.wave,
        playMode: snap.playMode,
        skillProfile: savedProgress.skillProfile,
      });
      const rating = evaluateRoundStars({
        worldId: snap.worldId,
        difficulty: snap.difficulty,
        round: snap.wave,
        targetKills: roundCfg.targetKills,
        durationSec: snap.roundDurationSec,
        wpm: snap.wpm,
        accuracy: snap.accuracy,
        minWallHp,
      });

      setLastRoundRating(rating);
      soundEngine.playStarEarned(rating.stars);

      const nextFrontier = snap.wave + 1;
      setSelectedRound(nextFrontier);

      setHud(snap);
      setRunCarryState({
        score: snap.score,
        leftBoundaryHp: Math.min(MAX_BOUNDARY_HP, Math.max(50, snap.leftBoundaryHp + 35)),
        rightBoundaryHp: Math.min(MAX_BOUNDARY_HP, Math.max(50, snap.rightBoundaryHp + 35)),
        bestCombo: snap.bestCombo,
        totalDefeated: snap.zombiesDefeatedTotal,
      });
      persistSnapshot(snap, rating.stars, false);
      setGameState('WAVE_CLEAR');
    },
    [persistSnapshot, savedProgress.skillProfile]
  );

  const handleGameOver = useCallback(
    (snap: HudSnapshot) => {
      setHud(snap);
      persistSnapshot(snap, undefined, true);
      setGameState('GAME_OVER');
    },
    [persistSnapshot]
  );

  const handleNextWave = useCallback(() => {
    soundEngine.unlock();
    soundEngine.setMusicPaused(false);
    setLastRoundRating(null);
    setWave((w) => {
      const next = w + 1;
      setSelectedRound(next);
      return next;
    });
    setGameState('PLAYING');
  }, []);

  useEffect(() => {
    if (gameState === 'PLAYING') {
      soundEngine.setMusicPaused(false);
    } else if (gameState === 'PAUSED' || gameState === 'WAVE_CLEAR') {
      soundEngine.setMusicPaused(true);
    } else if (gameState === 'TITLE_MENU' || gameState === 'GAME_OVER') {
      soundEngine.stopMusic();
    }
  }, [gameState]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setGameState('PAUSED');
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [gameState]);

  if (gameState === 'TITLE_MENU') {
    return (
      <>
        <TitleScreen
          worldId={worldId}
          difficulty={difficulty}
          playMode={playMode}
          selectedRound={selectedRound}
          unlockedRoundByWorld={savedProgress.unlockedRoundByWorld}
          roundStarsByWorld={savedProgress.roundStarsByWorld}
          languageMode={languageMode}
          hindiLayout={hindiLayout}
          onChangeWorldId={handleSelectWorld}
          onChangeDifficulty={setDifficulty}
          onChangePlayMode={setPlayMode}
          onStartRoundBattle={handleStartRoundBattle}
          onChangeLanguageMode={setLanguageMode}
          onChangeHindiLayout={setHindiLayout}
          onStartGame={handleStartNewRun}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
        <OfflineIndicator />
      </>
    );
  }

  const currentWorld = WORLDS.find((w) => w.id === worldId) || WORLDS[0];
  const worldIdx = WORLDS.findIndex((w) => w.id === worldId) + 1;

  const layoutLabel =
    languageMode === 'english'
      ? 'English'
      : hindiLayout === 'krutidev'
        ? 'Kruti Dev 010'
        : hindiLayout === 'inscript'
          ? 'InScript'
          : 'Phonetic';

  const leftBreached = hud.leftLaneWalls.some((hp) => hp <= 0);
  const rightBreached = hud.rightLaneWalls.some((hp) => hp <= 0);

  const wallBarColor = (hp: number, breached: boolean) =>
    breached || hp <= 30 ? 'bg-rose-500' : hp > 60 ? 'bg-emerald-400' : 'bg-amber-400';

  return (
    <div className="h-screen w-full overflow-hidden bg-[#0F172A] flex flex-col">
      {/* Crisp Compact Tactical HUD */}
      <header className="shrink-0 h-12 px-4 sm:px-6 border-b border-white/10 bg-[#0F172A] flex items-center justify-between gap-3">
        {/* Left: World, Round/Tier, Difficulty, Kills, Speed & Audio */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 text-xs tabular-nums">
          <span className={`hidden lg:inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${currentWorld.badgeClass}`}>
            W{worldIdx} · {currentWorld.hindiName}
          </span>

          <span className="font-semibold text-amber-300 whitespace-nowrap">
            {playMode === 'endless' ? `Endless · Tier ${hud.wave}` : `Round ${hud.wave}`}
          </span>

          <span className="hidden md:inline text-[11px] font-medium capitalize text-slate-400 whitespace-nowrap">
            ({difficulty})
          </span>

          <span className="text-slate-600" aria-hidden="true">·</span>

          <span className="text-slate-200 font-medium whitespace-nowrap">
            Kills <strong className="font-mono-tabular text-sky-400">{hud.zombiesDefeatedTotal}</strong>
          </span>

          {playMode === 'rounds' && (
            <>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">·</span>
              <span className="hidden sm:inline text-slate-300 whitespace-nowrap">
                Left <strong className="font-mono-tabular text-white">{hud.zombiesRemainingInWave}</strong>
              </span>
            </>
          )}

          <span className="hidden xl:inline text-slate-400 whitespace-nowrap">
            {hud.wpm} WPM · {hud.accuracy}% · {layoutLabel}
          </span>

          {languageMode !== 'english' && (
            <button
              type="button"
              onClick={() => setShowKeyHints((v) => !v)}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                showKeyHints
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                  : 'border-white/12 bg-white/5 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span>{showKeyHints ? 'Hints On' : 'Hints Off'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="p-1.5 rounded border border-white/12 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white transition-colors shrink-0"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-amber-400" />}
          </button>
        </div>

        {/* Right: Overdrive, West & East Wooden Fence Integrity, Target Switch, Score, Pause */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 tabular-nums text-xs">
          {hud.boostTimeLeft && hud.boostTimeLeft > 0 ? (
            <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-mono text-[11px] font-bold whitespace-nowrap">
              2x ({hud.boostTimeLeft}s)
            </span>
          ) : null}

          <div
            className="flex items-center gap-2.5"
            aria-label={`West wood ${hud.leftBoundaryHp}%, East wood ${hud.rightBoundaryHp}%`}
          >
            <div className="flex items-center gap-1.5">
              <span className={`text-[11px] font-mono ${leftBreached ? 'text-rose-400 font-bold' : 'text-slate-400'}`}>
                W
              </span>
              <div className="w-12 sm:w-14 h-2 rounded-sm bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${wallBarColor(hud.leftBoundaryHp, leftBreached)}`}
                  style={{ width: `${hud.leftBoundaryHp}%` }}
                />
              </div>
              <span className={`font-mono-tabular text-[11px] hidden md:inline ${leftBreached ? 'text-rose-400 font-bold' : 'text-slate-200'}`}>
                {leftBreached ? 'OPEN' : `${hud.leftBoundaryHp}%`}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`text-[11px] font-mono ${rightBreached ? 'text-rose-400 font-bold' : 'text-slate-400'}`}>
                E
              </span>
              <div className="w-12 sm:w-14 h-2 rounded-sm bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${wallBarColor(hud.rightBoundaryHp, rightBreached)}`}
                  style={{ width: `${hud.rightBoundaryHp}%` }}
                />
              </div>
              <span className={`font-mono-tabular text-[11px] hidden md:inline ${rightBreached ? 'text-rose-400 font-bold' : 'text-slate-200'}`}>
                {rightBreached ? 'OPEN' : `${hud.rightBoundaryHp}%`}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => triggerTabSwitchRef.current?.()}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-white/12 bg-white/5 hover:border-sky-400/50 text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Crosshair className="w-3.5 h-3.5 text-sky-400" />
            <span>Switch (Enter)</span>
          </button>

          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-slate-400 hidden sm:inline">Score:</span>
            <span className="font-mono-tabular font-bold text-sm text-white">
              {hud.score.toLocaleString()}
            </span>
          </div>

          <div className="hidden lg:block">
            <PWAInstallButton />
          </div>

          <button
            type="button"
            onClick={() => setGameState('PAUSED')}
            aria-label="Pause game (Escape)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-white/12 bg-white/5 hover:border-white/25 text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Pause className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pause</span>
          </button>
        </div>
      </header>

      {/* Full Colorful 2D Battlefield Arena */}
      <main className="flex-1 min-h-0">
        <ZombieArena2D
          runId={runId}
          worldId={worldId}
          difficulty={difficulty}
          wave={wave}
          playMode={playMode}
          gameState={gameState}
          languageMode={languageMode}
          hindiLayout={hindiLayout}
          wordFocus={wordFocus}
          showKeyHints={showKeyHints}
          skillProfile={savedProgress.skillProfile}
          initialScore={runCarryState.score}
          initialLeftBoundaryHp={runCarryState.leftBoundaryHp}
          initialRightBoundaryHp={runCarryState.rightBoundaryHp}
          initialBestCombo={runCarryState.bestCombo}
          initialTotalDefeated={runCarryState.totalDefeated}
          onHudSync={handleHudSync}
          onWaveClear={handleWaveClear}
          onGameOver={handleGameOver}
          onTriggerTabSwitchRef={triggerTabSwitchRef}
          onResetLockRef={resetLockRef}
        />
      </main>

      <GameModals
        gameState={gameState}
        worldId={worldId}
        difficulty={difficulty}
        playMode={playMode}
        hud={hud}
        lastRoundRating={lastRoundRating}
        bestScore={savedProgress.bestScore}
        languageMode={languageMode}
        hindiLayout={hindiLayout}
        wordFocus={wordFocus}
        showKeyHints={showKeyHints}
        onResume={() => setGameState('PLAYING')}
        onNextWave={handleNextWave}
        onRestartRun={handleStartNewRun}
        onReturnToTitle={() => {
          const frontier = savedProgress.unlockedRoundByWorld[worldId] || 1;
          setSelectedRound(frontier);
          setGameState('TITLE_MENU');
        }}
        onChangeDifficulty={setDifficulty}
        onChangePlayMode={(mode) => {
          setPlayMode(mode);
          setRunCarryState({
            score: 0,
            leftBoundaryHp: MAX_BOUNDARY_HP,
            rightBoundaryHp: MAX_BOUNDARY_HP,
            bestCombo: 0,
            totalDefeated: 0,
          });
          setWave(1);
          setRunId((id) => id + 1);
        }}
        onChangeLanguageMode={setLanguageMode}
        onChangeHindiLayout={setHindiLayout}
        onChangeWordFocus={setWordFocus}
        onToggleKeyHints={() => setShowKeyHints((v) => !v)}
      />

      <OfflineIndicator />
    </div>
  );
}
