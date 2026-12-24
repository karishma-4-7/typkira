import React from 'react';
import { ArrowRight, Map, Play, RotateCcw, Star } from 'lucide-react';
import { RoundStats } from '../game/types';

interface PauseModalProps {
  levelName: string;
  onResume: () => void;
  onRestart: () => void;
  onExitToMap: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  levelName,
  onResume,
  onRestart,
  onExitToMap,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-md bg-[#091e2b] border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-5">
        <div>
          <div className="text-xs font-medium text-amber-300">
            Game Paused
          </div>
          <h2
            className="text-2xl font-bold text-white mt-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {levelName}
          </h2>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Resume</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Round</span>
          </button>
          <button
            type="button"
            onClick={onExitToMap}
            className="w-full py-2.5 px-4 rounded-lg bg-transparent border border-slate-700 hover:border-slate-500 text-slate-300 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Map className="w-4 h-4" />
            <span>Island Map</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface LevelCompleteModalProps {
  stats: RoundStats;
  onNextRound: () => void;
  onNextIsland: () => void;
  onReplay: () => void;
  onExitToMap: () => void;
}

export const LevelCompleteModal: React.FC<LevelCompleteModalProps> = ({
  stats,
  onNextRound,
  onNextIsland,
  onReplay,
  onExitToMap,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 overflow-y-auto">
      <div className="w-full max-w-xl bg-[#091e2b] border border-slate-700 rounded-2xl p-6 md:p-7 shadow-2xl space-y-5 my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-emerald-300">
              Round {stats.roundNumber} Complete
            </div>
            <h2
              className="text-2xl md:text-3xl font-bold text-white mt-1"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {stats.levelName}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {stats.lang === 'hi' ? 'Hindi' : 'English'} ·{' '}
              {stats.elapsedSeconds.toFixed(1)}s
              {stats.targetWpm && stats.targetWpm > 0
                ? ` · Goal ${stats.targetWpm}+ WPM Done`
                : ''}
            </p>
          </div>

          <div className="flex items-center gap-1.5 pt-1">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`w-7 h-7 ${
                  stats.stars >= s
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        {stats.adaptiveSummary && (
          <div className="bg-slate-900/85 border border-cyan-700/45 rounded-xl px-3.5 py-2.5 text-xs text-cyan-200 leading-relaxed">
            {stats.adaptiveSummary}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
            <div className="text-xs text-slate-400">Accuracy</div>
            <div className="text-2xl font-bold text-emerald-400 tabular-nums mt-0.5">
              {stats.accuracy}%
            </div>
          </div>
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
            <div className="text-xs text-slate-400">Steady Pace</div>
            <div className="text-2xl font-bold text-cyan-300 tabular-nums mt-0.5">
              {stats.consistency}%
            </div>
          </div>
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
            <div className="text-xs text-slate-400">Speed</div>
            <div className="text-2xl font-bold text-amber-300 tabular-nums mt-0.5">
              {stats.wpm} <span className="text-xs font-medium">WPM</span>
            </div>
          </div>
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
            <div className="text-xs text-slate-400">Mistakes</div>
            <div
              className={`text-2xl font-bold tabular-nums mt-0.5 ${
                stats.errorCount === 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {stats.errorCount}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-300 border-t border-b border-slate-800 py-3 tabular-nums">
          <span>Score: {stats.score.toLocaleString()}</span>
          <span>Best Streak: {stats.maxStreak}</span>
          <span>Apples: {stats.applesEaten}</span>
          <span>Bridges: {stats.bridgesBuilt}</span>
          <span>Perfect Words: {stats.pureSpellingWords}</span>
        </div>

        {stats.mistypedWords.length > 0 ? (
          <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-3.5">
            <div className="text-xs font-semibold text-slate-200 mb-2">
              Words to Practice
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
              {stats.mistypedWords.slice(0, 6).map((item) => (
                <span
                  key={item.word}
                  className="text-slate-300 tabular-nums"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  <span className="text-rose-300">{item.word}</span>
                  <span className="text-xs text-slate-500 ml-1">
                    ({item.mistakes}x)
                  </span>
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-emerald-950/35 border border-emerald-800/50 rounded-xl p-3.5 text-xs font-medium text-emerald-200">
            Zero mistakes in this round!
          </div>
        )}

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={onNextRound}
            className="flex-1 py-3 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Start Round {stats.roundNumber + 1}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNextIsland}
            className="py-3 px-4 rounded-lg bg-cyan-500/15 border border-cyan-400/50 hover:bg-cyan-500/25 text-cyan-200 font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Next Island</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onReplay}
            className="py-3 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Replay</span>
          </button>
          <button
            type="button"
            onClick={onExitToMap}
            className="py-3 px-4 rounded-lg bg-transparent border border-slate-700 hover:border-slate-500 text-slate-300 font-medium text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Map className="w-4 h-4" />
            <span>Map</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  levelName: string;
  titleLabel?: string;
  reason: string;
  accuracy: number;
  wpm: number;
  onRetry: () => void;
  onExitToMap: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  levelName,
  titleLabel = 'Out of Hearts',
  reason,
  accuracy,
  wpm,
  onRetry,
  onExitToMap,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4">
      <div className="w-full max-w-md bg-[#091e2b] border border-rose-900/60 rounded-2xl p-6 shadow-2xl space-y-5">
        <div>
          <div className="text-xs font-semibold text-rose-300">
            {titleLabel}
          </div>
          <h2
            className="text-2xl font-bold text-white mt-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {levelName}
          </h2>
          <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
            {reason}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 tabular-nums">
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
            <div className="text-xs text-slate-400">Accuracy</div>
            <div className="text-xl font-bold text-slate-100 mt-0.5">
              {accuracy}%
            </div>
          </div>
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
            <div className="text-xs text-slate-400">Speed</div>
            <div className="text-xl font-bold text-amber-300 mt-0.5">
              {wpm} WPM
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onRetry}
            className="flex-1 py-3 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Try Again</span>
          </button>
          <button
            type="button"
            onClick={onExitToMap}
            className="py-3 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Map className="w-4 h-4" />
            <span>Island Map</span>
          </button>
        </div>
      </div>
    </div>
  );
};
