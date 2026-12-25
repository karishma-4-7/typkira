import React from 'react';
import { Pause, Play, RotateCcw, Zap } from 'lucide-react';
import { GameState, SkillTierConfig } from '../types/game';

interface RaceHudProps {
  tierConfig: SkillTierConfig;
  roundNumber: number;
  targetWpm: number;
  isCustomRace: boolean;
  playerRank: number;
  wpm: number;
  elapsedSeconds: number;
  accuracy: number;
  streak: number;
  nitroActive: boolean;
  nitroProgressPct: number;
  cupPoints: number;
  gameState: GameState;
  onTogglePause: () => void;
  onRestartRound: () => void;
}

export const RaceHud: React.FC<RaceHudProps> = ({
  tierConfig,
  roundNumber,
  targetWpm,
  isCustomRace,
  playerRank,
  wpm,
  elapsedSeconds,
  accuracy,
  streak,
  nitroActive,
  nitroProgressPct,
  cupPoints,
  gameState,
  onTogglePause,
  onRestartRound,
}) => {
  const rankSuffix = playerRank === 1 ? 'st' : playerRank === 2 ? 'nd' : playerRank === 3 ? 'rd' : 'th';

  const mins = Math.floor(elapsedSeconds / 60);
  const secs = Math.floor(elapsedSeconds % 60);
  const tenths = Math.floor((elapsedSeconds * 10) % 10);
  const timeFormatted = `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;

  return (
    <div className="rounded-xl bg-[#131924] border border-white/10 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-4 sm:gap-6">
        <div>
          <div className="text-[10px] text-slate-400">Position</div>
          <div
            className={`font-mono-tabular text-lg sm:text-xl font-extrabold leading-tight ${
              playerRank === 1 ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {playerRank}
            <span className="text-xs font-semibold">{rankSuffix}</span>
            <span className="text-[11px] text-slate-500 font-normal"> / 4</span>
          </div>
        </div>

        <div>
          <div className="text-[10px] text-slate-400">Speed · Pace</div>
          <div className="font-mono-tabular text-lg sm:text-xl font-extrabold leading-tight text-white">
            {wpm}{' '}
            <span className="text-[11px] font-medium text-slate-400">
              / {targetWpm} WPM
            </span>
          </div>
        </div>

        <div>
          <div className="text-[10px] text-slate-400">Timer</div>
          <div className="font-mono-tabular text-lg sm:text-xl font-extrabold leading-tight text-sky-400">
            {timeFormatted}
          </div>
        </div>

        <div>
          <div className="text-[10px] text-slate-400">Accuracy</div>
          <div className="font-mono-tabular text-lg sm:text-xl font-extrabold leading-tight text-white">
            {accuracy}
            <span className="text-[11px] font-medium text-slate-400">%</span>
          </div>
        </div>

        <div className="hidden md:block">
          <div className="text-[10px] text-slate-400">Round · Score</div>
          <div className="font-mono-tabular text-xs font-bold text-slate-200 mt-0.5">
            {tierConfig.label} {isCustomRace ? 'Custom' : `R${roundNumber}`}
            <span className="text-slate-600 mx-1">·</span>
            {streak} streak
            <span className="text-slate-600 mx-1">·</span>
            {cupPoints} pts
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4 flex-1 sm:flex-initial justify-end min-w-[230px]">
        <div className="flex-1 sm:w-40 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-200">
              <Zap className={`w-3.5 h-3.5 ${nitroActive ? 'text-sky-400' : 'text-amber-400'}`} />
              <span>{nitroActive ? 'NITRO' : 'Nitro'}</span>
            </span>
            <span className="font-mono-tabular text-[11px] text-slate-400">
              {nitroActive ? 'MAX' : `${Math.round(nitroProgressPct)}%`}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#0B0F17] overflow-hidden border border-white/10">
            <div
              className={`h-full transition-all duration-150 ${
                nitroActive
                  ? 'bg-gradient-to-r from-sky-400 to-blue-500'
                  : 'bg-gradient-to-r from-amber-500 to-orange-500'
              }`}
              style={{ width: `${nitroActive ? 100 : Math.min(100, nitroProgressPct)}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
            <button
              type="button"
              onClick={onTogglePause}
              className="h-10 px-3 rounded-lg bg-[#1A2232] border border-white/10 text-xs font-semibold text-slate-200 hover:bg-[#232E42] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              {gameState === 'PAUSED' ? (
                <>
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onRestartRound}
            title="Restart Round"
            className="h-10 w-10 rounded-lg bg-[#1A2232] border border-white/10 text-slate-300 hover:text-white hover:bg-[#232E42] transition-colors flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
