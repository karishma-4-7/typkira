import React, { useEffect, useState } from 'react';
import { ArrowRight, Volume2, VolumeX } from 'lucide-react';
import {
  DifficultyLevel,
  GamePlayMode,
  HindiKeyboardLayout,
  LanguageMode,
  WORLDS,
  WorldId,
} from '../types/game';
import { soundEngine } from '../utils/sound';
import { preloadAllVisualAssets, TITLE_BACKDROP_URL } from '../canvas/spriteLoader';
import { PWAInstallButton } from './PWAInstallButton';
import { RoundMapModal } from './RoundMapModal';

interface TitleScreenProps {
  worldId: WorldId;
  difficulty: DifficultyLevel;
  playMode: GamePlayMode;
  selectedRound: number;
  unlockedRoundByWorld: Record<WorldId, number>;
  roundStarsByWorld: Record<WorldId, Record<number, 1 | 2 | 3>>;
  languageMode: LanguageMode;
  hindiLayout: HindiKeyboardLayout;
  onChangeWorldId: (world: WorldId) => void;
  onChangeDifficulty: (difficulty: DifficultyLevel) => void;
  onChangePlayMode: (mode: GamePlayMode) => void;
  onStartRoundBattle: (round: number) => void;
  onChangeLanguageMode: (mode: LanguageMode) => void;
  onChangeHindiLayout: (layout: HindiKeyboardLayout) => void;
  onStartGame: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

type PresetId = 'english' | 'krutidev' | 'inscript' | 'bilingual';

export const TitleScreen: React.FC<TitleScreenProps> = ({
  worldId,
  difficulty,
  playMode,
  selectedRound,
  unlockedRoundByWorld,
  roundStarsByWorld,
  languageMode,
  hindiLayout,
  onChangeWorldId,
  onChangeDifficulty,
  onChangePlayMode,
  onStartRoundBattle,
  onChangeLanguageMode,
  onChangeHindiLayout,
  onStartGame,
  muted,
  onToggleMute,
}) => {
  const [roundMapOpen, setRoundMapOpen] = useState(false);

  const activeWorld = WORLDS.find((w) => w.id === worldId) || WORLDS[0];
  const worldUnlockedRound = unlockedRoundByWorld[worldId] || 1;
  const worldRoundStars = roundStarsByWorld[worldId] || {};

  useEffect(() => {
    preloadAllVisualAssets();
  }, []);

  useEffect(() => {
    if (roundMapOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        soundEngine.unlock();
        onStartGame();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onStartGame, roundMapOpen]);

  const activePreset: PresetId =
    languageMode === 'english'
      ? 'english'
      : languageMode === 'bilingual'
        ? 'bilingual'
        : hindiLayout === 'inscript'
          ? 'inscript'
          : 'krutidev';

  const selectPreset = (id: PresetId) => {
    if (id === 'english') {
      onChangeLanguageMode('english');
    } else if (id === 'krutidev') {
      onChangeLanguageMode('hindi');
      onChangeHindiLayout('krutidev');
    } else if (id === 'inscript') {
      onChangeLanguageMode('hindi');
      onChangeHindiLayout('inscript');
    } else {
      onChangeLanguageMode('bilingual');
      if (hindiLayout === 'phonetic') {
        onChangeHindiLayout('krutidev');
      }
    }
  };

  const presets: Array<{ id: PresetId; label: string }> = [
    { id: 'english', label: 'English' },
    { id: 'krutidev', label: 'Kruti Dev' },
    { id: 'inscript', label: 'InScript' },
    { id: 'bilingual', label: 'Bilingual Mix' },
  ];

  const difficulties: Array<{ id: DifficultyLevel; label: string; activeClass: string }> = [
    { id: 'easy', label: 'Easy', activeClass: 'bg-emerald-400 text-slate-950' },
    { id: 'normal', label: 'Normal', activeClass: 'bg-sky-400 text-slate-950' },
    { id: 'hard', label: 'Hard', activeClass: 'bg-rose-500 text-white' },
  ];

  return (
    <div className="relative w-full min-h-screen overflow-x-hidden overflow-y-auto bg-[#0F172A] flex flex-col justify-between">
      {/* Atmospheric Backdrop */}
      <div className="fixed inset-0 pointer-events-none">
        <img
          src={TITLE_BACKDROP_URL}
          alt="Sunlit frontier outpost overlooking mountain valley"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(15,23,42,0.96) 0%, rgba(15,23,42,0.88) 40%, rgba(15,23,42,0.46) 66%, rgba(15,23,42,0.14) 100%)',
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/80 via-transparent to-[#0F172A]/30" />
      </div>

      {/* Top Controls */}
      <div className="relative z-10 flex items-center justify-end gap-2.5 px-6 sm:px-10 pt-5">
        <PWAInstallButton />
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          className="p-2.5 rounded-lg border border-white/15 bg-[#0F172A]/85 text-slate-200 hover:border-amber-400/70 hover:text-white transition-colors shadow-lg"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
        </button>
      </div>

      {/* Minimal, Clean Title Menu */}
      <div className="relative z-10 flex-1 flex items-center px-6 sm:px-14 lg:px-20 py-4">
        <div className="max-w-md w-full space-y-6">
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
            Outpost Protocol
          </h1>

          {/* World */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-300">World</div>
            <div className="grid grid-cols-3 gap-2">
              {WORLDS.map((w) => {
                const active = worldId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onChangeWorldId(w.id)}
                    className={`px-3 py-2.5 rounded-lg text-center border text-xs font-semibold transition-all whitespace-nowrap truncate ${
                      active
                        ? 'bg-amber-400/20 border-amber-400 text-white'
                        : 'bg-[#0B1120]/85 border-white/12 text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    {w.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Difficulty + Game Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">Difficulty</div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B1120]/90 border border-white/15">
                {difficulties.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onChangeDifficulty(d.id)}
                    className={`py-2 px-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      difficulty === d.id
                        ? `${d.activeClass} shadow-sm`
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">Game Mode</div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0B1120]/90 border border-white/15">
                <button
                  type="button"
                  onClick={() => {
                    onChangePlayMode('rounds');
                    setRoundMapOpen(true);
                  }}
                  className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    playMode === 'rounds'
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Rounds · R{selectedRound}
                </button>
                <button
                  type="button"
                  onClick={() => onChangePlayMode('endless')}
                  className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    playMode === 'endless'
                      ? 'bg-emerald-400 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Endless
                </button>
              </div>
            </div>
          </div>

          {/* Typing Keyboard */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-300">Typing Keyboard</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {presets.map((p) => {
                const active = activePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPreset(p.id)}
                    className={`px-2.5 py-2.5 rounded-lg text-center border text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#0B1120]/85 border-white/12 text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {activePreset === 'bilingual' && (
              <div className="flex items-center gap-3 text-xs text-slate-300 pt-0.5">
                <span className="text-slate-400">Hindi:</span>
                <button
                  type="button"
                  onClick={() => onChangeHindiLayout('krutidev')}
                  className={`font-medium transition-colors whitespace-nowrap ${
                    hindiLayout === 'krutidev'
                      ? 'text-amber-300 underline underline-offset-4'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Kruti Dev
                </button>
                <span className="text-slate-600">/</span>
                <button
                  type="button"
                  onClick={() => onChangeHindiLayout('inscript')}
                  className={`font-medium transition-colors whitespace-nowrap ${
                    hindiLayout === 'inscript'
                      ? 'text-amber-300 underline underline-offset-4'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  InScript
                </button>
              </div>
            )}
          </div>

          {/* Primary Play Action */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                onStartGame();
              }}
              className="group w-full sm:w-auto inline-flex items-center justify-center gap-3 px-9 py-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-bold text-sm tracking-wide transition-all shadow-xl shadow-black/40 whitespace-nowrap"
            >
              <span>{playMode === 'rounds' ? `Start Round ${selectedRound}` : 'Start Endless'}</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="h-4" />

      <RoundMapModal
        key={`${roundMapOpen}-${activeWorld.id}-${selectedRound}`}
        open={roundMapOpen}
        world={activeWorld}
        unlockedRound={worldUnlockedRound}
        selectedRound={selectedRound}
        roundStars={worldRoundStars}
        onSelectAndBattle={(r) => {
          setRoundMapOpen(false);
          onStartRoundBattle(r);
        }}
        onClose={() => setRoundMapOpen(false)}
      />
    </div>
  );
};
