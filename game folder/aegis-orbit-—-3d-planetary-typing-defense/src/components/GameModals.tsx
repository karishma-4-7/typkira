import React from 'react';
import { ArrowRight, BarChart3, BookOpen, Keyboard, Play, RotateCcw } from 'lucide-react';
import { getStageConfig } from '../data/wordBank';
import { GamePhase, GameSettings, HudSnapshot } from '../types/game';
import { PWAInstallButton } from './PWAInstallButton';

interface GameModalsProps {
  phase: GamePhase;
  hud: HudSnapshot;
  settings: GameSettings;
  highScore: number;
  learnedWords: Array<{ word: string; meaning?: string }>;
  onResume: () => void;
  onNextStage: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onToggleKeyboardHint: () => void;
  onOpenCustomWords: () => void;
  onOpenAnalytics: () => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  phase,
  hud,
  settings,
  highScore,
  learnedWords,
  onResume,
  onNextStage,
  onRestart,
  onReturnTitle,
  onToggleKeyboardHint,
  onOpenCustomWords,
  onOpenAnalytics,
}) => {
  if (phase !== 'paused' && phase !== 'stageClear' && phase !== 'victory' && phase !== 'gameOver') {
    return null;
  }

  const stageCfg = getStageConfig(hud.stage);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0b101b] p-6 shadow-2xl">
        {phase === 'paused' && (
          <>
            <h2 className="font-display text-2xl font-bold text-amber-300">
              Game Paused
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Stage {hud.stage} · {stageCfg.name} · Round {hud.round}/{hud.totalRoundsInStage}
            </p>

            <div className="my-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-xs tabular-nums">
              <div>
                <div className="text-slate-400">Current Score</div>
                <div className="font-mono-typing mt-0.5 text-lg font-bold text-white">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Speed &amp; Accuracy</div>
                <div className="font-mono-typing mt-0.5 text-lg font-bold text-amber-300">
                  {hud.wpm} WPM · {hud.accuracy}%
                </div>
              </div>
              <div>
                <div className="text-slate-400">English</div>
                <div className="font-mono-typing mt-0.5 text-sm font-semibold text-sky-300">
                  {hud.englishWpm} WPM · {hud.englishAccuracy}% ({hud.englishWords})
                </div>
              </div>
              <div>
                <div className="text-slate-400">हिन्दी (Hindi)</div>
                <div className="font-mono-typing mt-0.5 text-sm font-semibold text-amber-200">
                  {hud.hindiWpm} WPM · {hud.hindiAccuracy}% ({hud.hindiWords})
                </div>
              </div>
            </div>

            <div className="mb-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onToggleKeyboardHint}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-amber-400/60"
              >
                <Keyboard className="h-3.5 w-3.5 text-amber-400" />
                <span>Side Hint: {settings.showKeyboardHint ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenCustomWords}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-400/60"
              >
                <BookOpen className="h-3.5 w-3.5 text-sky-400" />
                <span>Custom Words</span>
              </button>
              <button
                type="button"
                onClick={onOpenAnalytics}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-sky-300 hover:border-sky-400/60"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Progress</span>
              </button>
              <PWAInstallButton compact />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onResume}
                className="flex items-center gap-2 rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:border-slate-500"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="ml-auto text-xs font-semibold text-slate-400 hover:text-white"
              >
                Save &amp; Exit
              </button>
            </div>
          </>
        )}

        {phase === 'stageClear' && (
          <>
            <div className="text-xs font-semibold text-emerald-400">Sector Secured</div>
            <h2 className="font-display mt-1 text-2xl font-bold text-white">
              {stageCfg.name} Complete
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              All incoming threats stopped. Shield restored by +20% for the next stage.
            </p>

            <div className="my-5 grid grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-xs tabular-nums">
              <div>
                <div className="text-slate-400">Score</div>
                <div className="font-mono-typing mt-0.5 text-base font-bold text-white">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-400">WPM / Acc</div>
                <div className="font-mono-typing mt-0.5 text-base font-bold text-sky-300">
                  {hud.wpm} · {hud.accuracy}%
                </div>
              </div>
              <div>
                <div className="text-slate-400">Best Streak</div>
                <div className="font-mono-typing mt-0.5 text-base font-bold text-amber-300">
                  {hud.bestCombo}x
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onNextStage}
              className="flex items-center gap-2 rounded-lg bg-amber-400 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
            >
              <span>Advance to Stage {hud.stage + 1}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </>
        )}

        {(phase === 'victory' || phase === 'gameOver') && (
          <>
            <div className="text-xs font-semibold text-rose-400">
              Perimeter Breached · Stage {hud.stage} Round {hud.round}
            </div>
            <h2 className="font-display mt-1 text-2xl font-bold text-white">
              Run Complete
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Best Score: {Math.max(highScore, hud.score).toLocaleString()}
            </p>

            <div className="my-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs tabular-nums sm:grid-cols-4">
              <div>
                <div className="text-slate-400">Final Score</div>
                <div className="font-mono-typing mt-0.5 text-base font-bold text-white">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Speed</div>
                <div className="font-mono-typing mt-0.5 text-base font-bold text-sky-300">
                  {hud.wpm} WPM
                </div>
              </div>
              <div>
                <div className="text-slate-400">Accuracy</div>
                <div className="font-mono-typing mt-0.5 text-base font-bold text-emerald-300">
                  {hud.accuracy}%
                </div>
              </div>
              <div>
                <div className="text-slate-400">Best Streak</div>
                <div className="font-mono-typing mt-0.5 text-base font-bold text-amber-300">
                  {hud.bestCombo}x
                </div>
              </div>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-[#060911] p-3 text-xs tabular-nums">
              <div>
                <div className="text-slate-400">English Progress</div>
                <div className="font-mono-typing mt-0.5 font-semibold text-sky-300">
                  {hud.englishWpm} WPM · {hud.englishAccuracy}% ({hud.englishWords} words)
                </div>
              </div>
              <div>
                <div className="text-slate-400">हिन्दी (Hindi) Progress</div>
                <div className="font-mono-typing mt-0.5 font-semibold text-amber-200">
                  {hud.hindiWpm} WPM · {hud.hindiAccuracy}% ({hud.hindiWords} words)
                </div>
              </div>
            </div>

            {learnedWords.length > 0 && (
              <div className="mb-5 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3">
                <div className="mb-1.5 text-xs font-medium text-slate-400">
                  Words &amp; Phrases Completed ({hud.wordsDestroyed})
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-200">
                  {learnedWords.slice(0, 8).map((item, idx) => (
                    <span key={idx} className="font-mono-typing">
                      {item.word}
                      {item.meaning ? (
                        <span className="font-sans text-slate-400"> ({item.meaning})</span>
                      ) : null}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className="flex items-center gap-2 rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={onOpenAnalytics}
                className="flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/10 px-4 py-2.5 text-sm font-semibold text-sky-300 hover:bg-sky-500/20"
              >
                <BarChart3 className="h-4 w-4" />
                <span>Full Analytics</span>
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="ml-auto rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:border-slate-500"
              >
                Title Screen
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
