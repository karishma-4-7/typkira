import React, { useEffect } from 'react';
import { ArrowRight, Globe2, Home, Play, RotateCcw, ShieldAlert, Star, Trophy } from 'lucide-react';
import {
  DifficultyLevel,
  GamePlayMode,
  GameState,
  HindiKeyboardLayout,
  HudSnapshot,
  LanguageMode,
  WORLDS,
  WordFocus,
  WorldId,
} from '../types/game';
import { RoundRatingResult } from '../utils/starEvaluator';

interface GameModalsProps {
  gameState: GameState;
  worldId: WorldId;
  difficulty: DifficultyLevel;
  playMode: GamePlayMode;
  hud: HudSnapshot;
  lastRoundRating: RoundRatingResult | null;
  bestScore: number;
  languageMode: LanguageMode;
  hindiLayout: HindiKeyboardLayout;
  wordFocus: WordFocus;
  showKeyHints: boolean;
  onResume: () => void;
  onNextWave: () => void;
  onRestartRun: () => void;
  onReturnToTitle: () => void;
  onChangeDifficulty: (difficulty: DifficultyLevel) => void;
  onChangePlayMode: (mode: GamePlayMode) => void;
  onChangeLanguageMode: (mode: LanguageMode) => void;
  onChangeHindiLayout: (layout: HindiKeyboardLayout) => void;
  onChangeWordFocus: (focus: WordFocus) => void;
  onToggleKeyHints: () => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  gameState,
  worldId,
  difficulty,
  playMode,
  hud,
  lastRoundRating,
  bestScore,
  languageMode,
  hindiLayout,
  wordFocus,
  showKeyHints,
  onResume,
  onNextWave,
  onRestartRun,
  onReturnToTitle,
  onChangeDifficulty,
  onChangePlayMode,
  onChangeLanguageMode,
  onChangeHindiLayout,
  onChangeWordFocus,
  onToggleKeyHints,
}) => {
  const worldIdx = Math.max(0, WORLDS.findIndex((w) => w.id === worldId));
  const currentWorld = WORLDS[worldIdx] || WORLDS[0];
  const isFiftyMilestone = hud.wave > 0 && hud.wave % 50 === 0;

  useEffect(() => {
    if (gameState === 'PLAYING' || gameState === 'TITLE_MENU') return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && gameState === 'PAUSED') {
        e.preventDefault();
        onResume();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (gameState === 'WAVE_CLEAR') onNextWave();
        else if (gameState === 'GAME_OVER') onRestartRun();
        else if (gameState === 'PAUSED') onResume();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [gameState, onResume, onNextWave, onRestartRun]);

  if (gameState === 'PLAYING' || gameState === 'TITLE_MENU') {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1120]/84"
      role="dialog"
      aria-modal="true"
    >
      {/* PAUSED */}
      {gameState === 'PAUSED' && (
        <div className="w-full max-w-md rounded-xl bg-[#0F172A] border border-white/15 p-6 sm:p-7 shadow-2xl space-y-4">
          <div className="space-y-1">
            <div className="text-xs text-amber-300 font-medium tabular-nums">
              {currentWorld.name} ·{' '}
              {playMode === 'endless' ? `Endless Tier ${hud.wave}` : `Round ${hud.wave}`} · Score{' '}
              {hud.score.toLocaleString()}
            </div>
            <h2 className="font-display text-2xl font-semibold text-white tracking-tight">
              Game Paused
            </h2>
            <p className="text-xs text-slate-300">
              <span className="font-semibold" style={{ color: currentWorld.accentHex }}>
                {currentWorld.twistTitle}
              </span>
            </p>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <div className="text-xs text-slate-400">Difficulty</div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B1120] border border-white/10">
                  {(['easy', 'normal', 'hard'] as DifficultyLevel[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onChangeDifficulty(d)}
                      className={`py-1.5 px-1 rounded text-[11px] font-semibold capitalize transition-colors ${
                        difficulty === d
                          ? d === 'easy'
                            ? 'bg-emerald-400 text-slate-950'
                            : d === 'hard'
                              ? 'bg-rose-500 text-white'
                              : 'bg-sky-400 text-slate-950'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs text-slate-400">Game Mode</div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0B1120] border border-white/10">
                  <button
                    type="button"
                    onClick={() => onChangePlayMode('rounds')}
                    className={`py-1.5 px-1 rounded text-[11px] font-semibold transition-colors ${
                      playMode === 'rounds'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    Rounds
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangePlayMode('endless')}
                    className={`py-1.5 px-1 rounded text-[11px] font-semibold transition-colors ${
                      playMode === 'endless'
                        ? 'bg-emerald-400 text-slate-950'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    Endless
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs text-slate-400">Language Mode</div>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#0B1120] border border-white/10">
                {(['bilingual', 'hindi', 'english'] as LanguageMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeLanguageMode(m)}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors ${
                      languageMode === m
                        ? 'bg-sky-500/20 border border-sky-400/60 text-white font-semibold'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    {m === 'bilingual' ? 'Mix' : m === 'hindi' ? 'हिंदी' : 'English'}
                  </button>
                ))}
              </div>
            </div>

            {languageMode !== 'english' && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Hindi Keyboard Layout</span>
                  <button
                    type="button"
                    onClick={onToggleKeyHints}
                    className="text-sky-400 hover:text-sky-300 underline underline-offset-2"
                  >
                    Hints: {showKeyHints ? 'On' : 'Off'}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#0B1120] border border-white/10">
                  {(['krutidev', 'inscript', 'phonetic'] as HindiKeyboardLayout[]).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => onChangeHindiLayout(l)}
                      className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium transition-colors ${
                        hindiLayout === l
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-400/50 font-semibold'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      {l === 'krutidev' ? 'Kruti Dev' : l === 'inscript' ? 'InScript' : 'Phonetic'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <div className="text-xs text-slate-400">Word Focus</div>
              <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#0B1120] border border-white/10">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'home_row', label: 'Home' },
                    { id: 'top_row', label: 'Top' },
                    { id: 'easy', label: 'Easy' },
                    { id: 'hard', label: 'Hard' },
                  ] as Array<{ id: WordFocus; label: string }>
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChangeWordFocus(f.id)}
                    className={`py-1.5 px-1 rounded-md text-[11px] font-medium transition-colors ${
                      wordFocus === f.id
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-400/50 font-semibold'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={onResume}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>Resume</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onRestartRun}
                className="inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-white/8 hover:bg-white/12 text-slate-200 font-medium text-sm transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={onReturnToTitle}
                className="inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-white/12 hover:bg-white/5 text-slate-300 font-medium text-sm transition-colors"
              >
                <Home className="w-4 h-4" />
                <span>Home</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WAVE CLEAR (Round-by-Round, Hidden 1-3 Star Verdict & World Advancement) */}
      {gameState === 'WAVE_CLEAR' && (
        <div className="w-full max-w-md rounded-xl bg-[#0F172A] border border-emerald-400/40 p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-medium text-emerald-400">
                {currentWorld.name} · Round {hud.wave} Cleared · +35% Wood Repaired
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                {isFiftyMilestone
                  ? `Milestone: Round ${hud.wave}!`
                  : lastRoundRating?.headline || 'Round Cleared!'}
              </h2>
              <p className="text-xs text-slate-300">
                {isFiftyMilestone
                  ? `Next 50 Rounds (${hud.wave + 1}–${hud.wave + 50}) are now open in the Round Map!`
                  : lastRoundRating?.subline ||
                    `Round ${hud.wave + 1} is now unlocked and ready!`}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-400">
              {isFiftyMilestone ? <Globe2 className="w-5 h-5" /> : <Trophy className="w-5 h-5" />}
            </div>
          </div>

          {/* 3-Star Rating Award */}
          {lastRoundRating && (
            <div className="flex items-center justify-center gap-3 py-3 rounded-xl bg-[#0B1120] border border-amber-400/25">
              {[1, 2, 3].map((idx) => {
                const earned = idx <= lastRoundRating.stars;
                return (
                  <Star
                    key={idx}
                    className={`w-8 h-8 transition-transform ${
                      earned
                        ? 'fill-amber-400 text-amber-400 scale-110 drop-shadow-[0_0_10px_rgba(251,191,36,0.55)]'
                        : 'text-slate-700'
                    }`}
                  />
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-3 gap-4 py-4 border-y border-white/10 tabular-nums">
            <div>
              <div className="text-xs text-slate-400">Speed</div>
              <div className="text-xl font-mono-tabular font-semibold text-sky-400 mt-0.5">
                {hud.wpm} WPM
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Accuracy</div>
              <div className="text-xl font-mono-tabular font-semibold text-emerald-400 mt-0.5">
                {hud.accuracy}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Best Streak</div>
              <div className="text-xl font-mono-tabular font-semibold text-white mt-0.5">
                {hud.bestCombo}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onReturnToTitle}
              className="px-4 py-2.5 rounded-lg border border-white/12 hover:bg-white/5 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap"
            >
              Home
            </button>
            <button
              type="button"
              onClick={onNextWave}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap"
            >
              <span>Start Round {hud.wave + 1}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* GAME OVER */}
      {gameState === 'GAME_OVER' && (
        <div className="w-full max-w-md rounded-xl bg-[#0F172A] border border-rose-500/40 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400">
              <ShieldAlert className="w-4 h-4" />
              <span>{currentWorld.name} · Wooden Gate Breached & Overrun</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Game Over
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-4 py-4 border-y border-white/10 tabular-nums">
            <div>
              <div className="text-xs text-slate-400">Final Score</div>
              <div className="text-2xl font-mono-tabular font-semibold text-white mt-0.5">
                {hud.score.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Best Score</div>
              <div className="text-2xl font-mono-tabular font-semibold text-amber-300 mt-0.5">
                {bestScore.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Zombies Defeated</div>
              <div className="text-lg font-mono-tabular font-semibold text-sky-400 mt-0.5">
                {hud.zombiesDefeatedTotal}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Speed / Accuracy</div>
              <div className="text-lg font-mono-tabular font-semibold text-slate-200 mt-0.5">
                {hud.wpm} WPM · {hud.accuracy}%
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onReturnToTitle}
              className="px-4 py-2.5 rounded-lg border border-white/12 hover:bg-white/5 text-sm font-medium text-slate-300 transition-colors whitespace-nowrap"
            >
              Home
            </button>
            <button
              type="button"
              onClick={onRestartRun}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
