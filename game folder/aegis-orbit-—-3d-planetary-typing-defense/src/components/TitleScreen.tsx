import React from 'react';
import { BarChart3, BookOpen, Keyboard, Play, Volume2, VolumeX } from 'lucide-react';
import { GameSettings, LanguageMode } from '../types/game';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  settings: GameSettings;
  highScore: number;
  customCount: number;
  onStart: () => void;
  onChangeLanguage: (mode: LanguageMode) => void;
  onToggleKeyboardHint: () => void;
  onToggleMute: () => void;
  onOpenCustomWords: () => void;
  onOpenAnalytics: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  settings,
  highScore,
  customCount,
  onStart,
  onChangeLanguage,
  onToggleKeyboardHint,
  onToggleMute,
  onOpenCustomWords,
  onOpenAnalytics,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center p-4 sm:p-6">
      {/* Top-right compact Install, High Score & Audio */}
      <div className="pointer-events-auto fixed right-4 top-4 flex items-center gap-3 sm:right-6 sm:top-5">
        <PWAInstallButton compact />
        <div className="text-right text-xs tabular-nums">
          <div className="text-slate-400">Best Score</div>
          <div className="font-mono-typing font-bold text-amber-300">
            {highScore.toLocaleString()}
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#0b101b]/95 text-slate-200 hover:border-slate-500 hover:text-white transition-colors"
        >
          {settings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Centered Clean Arcade Launch Card */}
      <div className="pointer-events-auto w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0a0f1a]/95 p-6 shadow-2xl sm:p-8">
        <div className="text-center">
          <h1 className="font-display text-3xl font-bold tracking-wider text-white sm:text-4xl">
            AEGIS ORBIT
          </h1>
          <p className="mt-1.5 text-sm text-slate-300">
            Endless planetary defense typing. Difficulty rises each wave—spare green allied ships.
          </p>
        </div>

        {/* Language Mode Selector */}
        <div className="mt-6">
          <div className="mb-2 text-xs font-medium text-slate-400">Typing Language</div>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-[#060911] p-1">
            {([
              { id: 'english', label: 'English' },
              { id: 'hindi', label: 'हिन्दी' },
              { id: 'bilingual', label: 'Mixed' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeLanguage(opt.id)}
                className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  settings.languageMode === opt.id
                    ? 'bg-sky-400 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Primary Launch Button */}
        <button
          type="button"
          onClick={onStart}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-sm font-bold text-slate-950 hover:bg-amber-300 transition-colors"
        >
          <Play className="h-4 w-4 fill-current" />
          <span>Start Endless Defense</span>
        </button>

        {/* Secondary Controls */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onOpenCustomWords}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2.5 text-xs font-semibold text-slate-200 hover:border-amber-400/70 hover:text-amber-200 transition-colors whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>Words ({customCount})</span>
          </button>

          <button
            type="button"
            onClick={onOpenAnalytics}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2.5 text-xs font-semibold text-slate-200 hover:border-sky-400/70 hover:text-sky-200 transition-colors whitespace-nowrap"
          >
            <BarChart3 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            <span>Progress</span>
          </button>

          <button
            type="button"
            onClick={onToggleKeyboardHint}
            className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              settings.showKeyboardHint
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5 shrink-0" />
            <span>Keys: {settings.showKeyboardHint ? 'On' : 'Off'}</span>
          </button>
        </div>

        {/* Quiet Legend & Controls */}
        <div className="mt-5 border-t border-slate-800/90 pt-4 text-center text-xs text-slate-400">
          <div>
            <span className="text-amber-300">Attack Rockets</span>
            <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
            <span className="text-rose-300">Heavy Bombers</span>
            <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
            <span className="text-emerald-300">Allied Planes (+5% Shield)</span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            Enter Start · Tab Switch Target · Backspace Unlock · F2 Toggle Side Hint
          </div>
        </div>
      </div>
    </div>
  );
};
