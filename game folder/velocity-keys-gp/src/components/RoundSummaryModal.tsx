import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, RotateCcw, Home } from 'lucide-react';
import { RoundResult, SkillTierConfig } from '../types/game';

interface RoundSummaryModalProps {
  tierConfig: SkillTierConfig;
  isCustomRace: boolean;
  lastResult: RoundResult;
  nextTargetWpm: number;
  totalCupPoints: number;
  onNextRound: () => void;
  onRetryRound: () => void;
  onReturnToGarage: () => void;
}

export const RoundSummaryModal: React.FC<RoundSummaryModalProps> = ({
  tierConfig,
  isCustomRace,
  lastResult,
  nextTargetWpm,
  totalCupPoints,
  onNextRound,
  onRetryRound,
  onReturnToGarage,
}) => {
  const rankLabel =
    lastResult.rank === 1
      ? '1st Place Victory'
      : lastResult.rank === 2
      ? '2nd Place'
      : lastResult.rank === 3
      ? '3rd Place'
      : '4th Place';

  const beatTarget = lastResult.wpm >= lastResult.targetWpm;

  return (
    <div className="fixed inset-0 z-40 bg-[#070A10]/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-2xl rounded-2xl bg-[#131924] border border-white/15 shadow-2xl overflow-hidden my-auto"
      >
        <div className="p-6 sm:p-7 border-b border-white/10 bg-[#172030] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-amber-400">
              {tierConfig.label} · {isCustomRace ? 'Custom Track' : `Round ${lastResult.roundNumber} (Endless)`} · {lastResult.roundName}
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
              {rankLabel}
            </h2>
            <p className="text-sm text-slate-300">
              {lastResult.wpm} real WPM vs {lastResult.targetWpm} WPM bots
              <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
              <span className={beatTarget ? 'text-emerald-400 font-semibold' : 'text-amber-300'}>
                {lastResult.rank === 1 ? 'P1 Cleared!' : 'Keep pushing speed!'}
              </span>
            </p>
          </div>

          <div className="px-4 py-2.5 rounded-xl bg-[#0E1420] border border-white/10 text-center shrink-0">
            <div className="text-[11px] text-slate-400">Total Points</div>
            <div className="font-mono-tabular text-2xl font-extrabold text-amber-400">
              {totalCupPoints}
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-7 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-[#0E131D] border border-white/10">
              <div className="text-xs text-slate-400">Real Net Speed</div>
              <div className="font-mono-tabular text-2xl font-bold text-white mt-0.5">
                {lastResult.wpm} <span className="text-xs font-normal text-slate-400">WPM</span>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0E131D] border border-white/10">
              <div className="text-xs text-slate-400">Time</div>
              <div className="font-mono-tabular text-2xl font-bold text-sky-400 mt-0.5">
                {lastResult.timeSeconds.toFixed(1)}
                <span className="text-xs font-normal text-slate-400">s</span>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0E131D] border border-white/10">
              <div className="text-xs text-slate-400">Accuracy</div>
              <div className="font-mono-tabular text-2xl font-bold text-emerald-400 mt-0.5">
                {lastResult.accuracy}%
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0E131D] border border-white/10">
              <div className="text-xs text-slate-400">Best Streak</div>
              <div className="font-mono-tabular text-2xl font-bold text-amber-400 mt-0.5">
                {lastResult.longestStreak}{' '}
                <span className="text-xs font-normal text-slate-400">keys</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0E131D] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/10 text-xs font-semibold text-slate-400 flex items-center justify-between">
              <span>Round {lastResult.roundNumber} Standings</span>
              <span>Time · Speed</span>
            </div>
            <div className="divide-y divide-white/10">
              {lastResult.standings.map((racer) => (
                <div
                  key={racer.id}
                  className={`px-4 py-2.5 flex items-center justify-between text-sm ${
                    racer.isPlayer ? 'bg-amber-500/10' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`font-mono-tabular w-6 font-bold ${
                        racer.rank === 1 ? 'text-amber-400' : 'text-slate-400'
                      }`}
                    >
                      P{racer.rank}
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: racer.car.colorHex }}
                    />
                    <span className={`font-semibold truncate ${racer.isPlayer ? 'text-amber-300' : 'text-white'}`}>
                      {racer.isPlayer ? 'YOU' : racer.name}
                    </span>
                  </div>

                  <div className="font-mono-tabular text-xs sm:text-sm text-slate-300 shrink-0">
                    {racer.finishedAtMs !== null
                      ? `${(racer.finishedAtMs / 1000).toFixed(1)}s`
                      : `${Math.round(racer.progress)}%`}
                    <span className="text-slate-600 mx-1.5">·</span>
                    <span className="text-white font-semibold">{Math.round(racer.currentWpm)} WPM</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={onReturnToGarage}
              className="px-4 py-2.5 rounded-xl bg-[#1A2232] border border-white/10 text-sm font-semibold text-slate-300 hover:text-white hover:bg-[#232E42] transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>Save & Exit</span>
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onRetryRound}
                className="px-4 py-2.5 rounded-xl bg-[#1A2232] border border-white/10 text-sm font-semibold text-slate-200 hover:bg-[#232E42] transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retry R{lastResult.roundNumber}</span>
              </button>

              {!isCustomRace && (
                <button
                  type="button"
                  onClick={onNextRound}
                  className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>
                    Next: Round {lastResult.roundNumber + 1} ({nextTargetWpm} WPM)
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
