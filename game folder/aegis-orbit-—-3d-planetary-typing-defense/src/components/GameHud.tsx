import React from 'react';
import { BarChart3, Keyboard, Pause, Volume2, VolumeX } from 'lucide-react';
import { getStageConfig } from '../data/wordBank';
import { HindiInputMode, HudSnapshot, LanguageMode } from '../types/game';

interface GameHudProps {
  hud: HudSnapshot;
  showKeyboardHint: boolean;
  onToggleKeyboardHint: () => void;
  muted: boolean;
  onToggleMute: () => void;
  languageMode: LanguageMode;
  hindiInputMode: HindiInputMode;
  onToggleHindiInputMode: () => void;
  onPause: () => void;
  onOpenAnalytics: () => void;
  capsLockOn: boolean;
  toastMessage: { text: string; tone: 'good' | 'warn' | 'bad' } | null;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  showKeyboardHint,
  onToggleKeyboardHint,
  muted,
  onToggleMute,
  languageMode,
  hindiInputMode,
  onToggleHindiInputMode,
  onPause,
  onOpenAnalytics,
  capsLockOn,
  toastMessage,
}) => {
  const stageCfg = getStageConfig(hud.stage);
  const hpPct = Math.max(0, Math.min(100, Math.round((hud.planetHp / hud.maxPlanetHp) * 100)));

  return (
    <header className="relative z-20 shrink-0 border-b border-slate-800 bg-[#0b101b] px-3 py-2 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Sector + Shield Health Bar */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-display font-bold text-amber-300 whitespace-nowrap">
              {stageCfg.name}
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-300 whitespace-nowrap tabular-nums">
              S{hud.stage} R{hud.round}/{hud.totalRoundsInStage}
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-400 tabular-nums whitespace-nowrap">
              {hud.roundProgress}/{hud.roundTargetCount}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">Shield</span>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-800 sm:w-28">
              <div
                className={`h-full transition-all duration-200 ${
                  hpPct > 55 ? 'bg-sky-400' : hpPct > 30 ? 'bg-amber-400' : 'bg-rose-500'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <span className="font-mono-typing text-xs font-bold tabular-nums text-white">
              {hpPct}%
            </span>
          </div>
        </div>

        {/* Center: Tabular Score & Live Speed / Language Telemetry */}
        <div className="flex items-center gap-3 text-xs tabular-nums">
          <div>
            <span className="text-slate-400">Score </span>
            <span className="font-mono-typing font-bold text-white">{hud.score.toLocaleString()}</span>
          </div>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <div>
            <span className="text-slate-400">WPM </span>
            <span className="font-mono-typing font-bold text-amber-300">{hud.wpm}</span>
          </div>
          {languageMode === 'bilingual' && (
            <>
              <span className="hidden text-slate-700 lg:inline" aria-hidden="true">·</span>
              <div className="hidden items-center gap-2 lg:flex">
                <span className="font-mono-typing font-semibold text-sky-300">
                  EN {hud.englishWpm}
                </span>
                <span className="text-slate-600">/</span>
                <span className="font-mono-typing font-semibold text-amber-200">
                  HI {hud.hindiWpm}
                </span>
              </div>
            </>
          )}
          <span className="text-slate-700" aria-hidden="true">·</span>
          <div>
            <span className="text-slate-400">Acc </span>
            <span className="font-mono-typing font-bold text-emerald-300">{hud.accuracy}%</span>
          </div>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <div>
            <span className="text-slate-400">Streak </span>
            <span className="font-mono-typing font-bold text-sky-300">{hud.combo}x</span>
          </div>
        </div>

        {/* Right: Clean Single-Line Controls */}
        <div className="flex items-center gap-2">
          {languageMode !== 'english' && (
            <button
              type="button"
              onClick={onToggleHindiInputMode}
              title="Switch Hindi keyboard input method"
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-400/70 hover:text-amber-200 transition-colors whitespace-nowrap shrink-0"
            >
              हिन्दी: {hindiInputMode === 'inscript' ? 'InScript' : 'IME'}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleKeyboardHint}
            title="Toggle Side Keyboard Hint (F2)"
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              showKeyboardHint
                ? 'border-amber-400 bg-amber-400 text-slate-950'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>{showKeyboardHint ? 'Keys On' : 'Keys Off'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAnalytics}
            title="View Typing Progress & Analytics"
            aria-label="Open progress analytics"
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-sky-300 hover:border-sky-400/70 hover:text-sky-200 transition-colors whitespace-nowrap shrink-0"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Progress</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500 hover:text-white transition-colors shrink-0"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Pause className="h-3.5 w-3.5" />
            <span>Pause</span>
          </button>
        </div>
      </div>

      {/* Non-overlapping Notification Banner */}
      {(capsLockOn || toastMessage) && (
        <div className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 -translate-x-1/2">
          <div
            className={`rounded-lg border px-3.5 py-1 text-xs font-semibold shadow-lg ${
              capsLockOn
                ? 'border-amber-400/80 bg-[#0b101b] text-amber-200'
                : toastMessage?.tone === 'bad'
                ? 'border-rose-500/80 bg-[#0b101b] text-rose-200'
                : toastMessage?.tone === 'good'
                ? 'border-emerald-400/80 bg-[#0b101b] text-emerald-200'
                : 'border-amber-400/80 bg-[#0b101b] text-amber-200'
            }`}
          >
            {capsLockOn
              ? 'Caps Lock is ON — turn it off for lowercase & Shift capitals'
              : toastMessage?.text}
          </div>
        </div>
      )}
    </header>
  );
};
