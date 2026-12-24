import React, { useState } from 'react';
import { BarChart3, RefreshCw, Trash2, TrendingUp, X } from 'lucide-react';
import { AnalyticsSummary, LanguageAnalysisReport } from '../types/game';

interface AnalyticsModalProps {
  open: boolean;
  onClose: () => void;
  summary: AnalyticsSummary | null;
  loading: boolean;
  onRefresh: () => void;
  onReset: () => Promise<void>;
}

const LanguageCard: React.FC<{
  title: string;
  accent: 'sky' | 'amber';
  report: LanguageAnalysisReport;
}> = ({ title, accent, report }) => {
  const isSky = accent === 'sky';
  const maxBarWpm = Math.max(25, ...report.wpmHistory.map((h) => h.wpm));

  return (
    <div className="rounded-xl border border-slate-800 bg-[#060911] p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3
            className={`font-display text-base font-bold ${
              isSky ? 'text-sky-300' : 'text-amber-300'
            }`}
          >
            {title}
          </h3>
          <div className="text-[11px] text-slate-400">
            {report.sessionsCount > 0
              ? `${report.skillTier} Tier · ${report.sessionsCount} session${
                  report.sessionsCount === 1 ? '' : 's'
                }`
              : 'No typing data recorded yet'}
          </div>
        </div>
        <div className="text-right tabular-nums">
          <div className="text-[11px] text-slate-400">Mastery</div>
          <div className="font-mono-typing text-sm font-bold text-white">
            {report.masteryScore}/100
          </div>
        </div>
      </div>

      {/* Mastery progress bar */}
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full transition-all duration-300 ${
            isSky ? 'bg-sky-400' : 'bg-amber-400'
          }`}
          style={{ width: `${report.masteryScore}%` }}
        />
      </div>

      {/* Core metrics grid */}
      <div className="mt-4 grid grid-cols-4 gap-2 text-xs tabular-nums">
        <div className="rounded-lg border border-slate-800/80 bg-[#0b101b] p-2">
          <div className="text-[10px] text-slate-400">Avg Speed</div>
          <div className="font-mono-typing mt-0.5 text-sm font-bold text-white">
            {report.avgWpm} <span className="text-[10px] font-normal text-slate-400">WPM</span>
          </div>
          {report.wpmDelta !== 0 && (
            <div
              className={`mt-0.5 text-[10px] font-semibold ${
                report.wpmDelta > 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {report.wpmDelta > 0 ? `+${report.wpmDelta}` : report.wpmDelta} WPM
            </div>
          )}
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-[#0b101b] p-2">
          <div className="text-[10px] text-slate-400">Peak WPM</div>
          <div className="font-mono-typing mt-0.5 text-sm font-bold text-white">
            {report.peakWpm}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-[#0b101b] p-2">
          <div className="text-[10px] text-slate-400">Accuracy</div>
          <div className="font-mono-typing mt-0.5 text-sm font-bold text-emerald-300">
            {report.sessionsCount > 0 ? `${report.accuracy}%` : '--'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-[#0b101b] p-2">
          <div className="text-[10px] text-slate-400">Words</div>
          <div className="font-mono-typing mt-0.5 text-sm font-bold text-white">
            {report.wordsCompleted}
          </div>
        </div>
      </div>

      {/* WPM Trend bars */}
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
          <span>Speed Progression (Recent Runs)</span>
          <span className="tabular-nums">
            Latest: {report.latestWpm} WPM
          </span>
        </div>
        {report.wpmHistory.length > 0 ? (
          <div className="flex h-20 items-end gap-1.5 rounded-lg border border-slate-800/80 bg-[#0b101b] px-2.5 pb-2 pt-3">
            {report.wpmHistory.map((item) => {
              const heightPct = Math.max(12, Math.round((item.wpm / maxBarWpm) * 100));
              return (
                <div
                  key={item.sessionId}
                  className="flex flex-1 flex-col items-center justify-end h-full min-w-0"
                  title={`${item.label}: ${item.wpm} WPM · ${item.accuracy}% Acc`}
                >
                  <span className="font-mono-typing mb-1 text-[9px] text-slate-300 tabular-nums">
                    {item.wpm}
                  </span>
                  <div
                    className={`w-full max-w-[24px] rounded-t transition-all ${
                      isSky ? 'bg-sky-400/85' : 'bg-amber-400/85'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex h-16 items-center justify-center rounded-lg border border-dashed border-slate-800 text-xs text-slate-500">
            Complete targets in this language to plot speed trend
          </div>
        )}
      </div>

      {/* Complexity Breakdown & Focus Keys */}
      <div className="mt-3.5 grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2">
        <div className="rounded-lg border border-slate-800/70 bg-[#0b101b] px-2.5 py-2">
          <div className="text-slate-400">Difficulty Cleared</div>
          <div className="font-mono-typing mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-slate-200 tabular-nums">
            <span>Easy {report.difficultyCounts.easy}</span>
            <span>Med {report.difficultyCounts.medium}</span>
            <span>Hard {report.difficultyCounts.hard}</span>
            <span className="text-rose-300">Exp {report.difficultyCounts.expert}</span>
            <span className="text-emerald-300">Sent {report.difficultyCounts.sentence}</span>
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/70 bg-[#0b101b] px-2.5 py-2">
          <div className="text-slate-400">Focus Keys (Most Missed)</div>
          <div className="font-mono-typing mt-1 flex flex-wrap gap-2 text-slate-200 tabular-nums">
            {report.topWeakChars.length > 0 ? (
              report.topWeakChars.slice(0, 4).map((w) => (
                <span
                  key={w.char}
                  className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px]"
                >
                  {w.char === ' ' ? 'Space' : w.char} ({w.count})
                </span>
              ))
            ) : (
              <span className="text-slate-500">No weak keys flagged</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const AnalyticsModal: React.FC<AnalyticsModalProps> = ({
  open,
  onClose,
  summary,
  loading,
  onRefresh,
  onReset,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const closeModal = () => {
    setConfirmClear(false);
    onClose();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-700 bg-[#0b101b] shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Typing Progress & Analytics
              </h2>
              <p className="text-xs text-slate-400">
                Backend progress analysis across English &amp; Hindi endless runs
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {summary && (
              <span
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                  summary.storageSource === 'server'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                }`}
              >
                {summary.storageSource === 'server' ? 'Backend Synced' : 'Offline Cached'}
              </span>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Refresh analytics"
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={closeModal}
              aria-label="Close analytics"
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-slate-500 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="modal-scroll flex-1 overflow-y-auto p-5 space-y-5">
          {loading && !summary ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Loading typing analytics...
            </div>
          ) : !summary || summary.totalSessions === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#060911] p-10 text-center">
              <TrendingUp className="mx-auto h-8 w-8 text-sky-400" />
              <h3 className="font-display mt-3 text-base font-bold text-white">
                No Typing Sessions Recorded Yet
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                Start defending the sector in English, Hindi, or Mixed mode. Your live WPM, accuracy,
                difficulty cleared, and language progress are analyzed automatically.
              </p>
              <button
                type="button"
                onClick={closeModal}
                className="mt-5 rounded-lg bg-amber-400 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                Back to Game
              </button>
            </div>
          ) : (
            <>
              {/* Overall KPI Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
                <div className="rounded-xl border border-slate-800 bg-[#060911] p-3.5">
                  <div className="text-[11px] text-slate-400">Highest Stage</div>
                  <div className="font-mono-typing mt-1 text-lg font-bold text-amber-300">
                    S{summary.highestStage} · R{summary.highestRound}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {summary.totalSessions} total run{summary.totalSessions === 1 ? '' : 's'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#060911] p-3.5">
                  <div className="text-[11px] text-slate-400">Overall Speed</div>
                  <div className="font-mono-typing mt-1 text-lg font-bold text-sky-300">
                    {summary.overallAvgWpm} WPM
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Peak {summary.overallPeakWpm} WPM
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#060911] p-3.5">
                  <div className="text-[11px] text-slate-400">Accuracy</div>
                  <div className="font-mono-typing mt-1 text-lg font-bold text-emerald-300">
                    {summary.overallAccuracy}%
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {summary.totalWordsDestroyed} targets stopped
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#060911] p-3.5">
                  <div className="text-[11px] text-slate-400">Best Score</div>
                  <div className="font-mono-typing mt-1 text-lg font-bold text-white">
                    {summary.bestScore.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {Math.max(1, Math.round(summary.totalPlaySeconds / 60))} min practiced
                  </div>
                </div>
              </div>

              {/* Backend Insights */}
              {summary.insights.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#060911] p-3.5">
                  <div className="mb-1.5 text-xs font-semibold text-slate-300">
                    Progress Diagnosis
                  </div>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {summary.insights.map((line, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* English vs Hindi Comparison */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <LanguageCard title="English Progress" accent="sky" report={summary.english} />
                <LanguageCard title="हिन्दी (Hindi) Progress" accent="amber" report={summary.hindi} />
              </div>

              {/* Recent Runs Table */}
              <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#060911]">
                <div className="border-b border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300">
                  Recent Sessions
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-800/80 text-[11px] text-slate-400">
                        <th className="px-3.5 py-2 font-medium">Mode</th>
                        <th className="px-3.5 py-2 font-medium">Stage</th>
                        <th className="px-3.5 py-2 font-medium text-right">English</th>
                        <th className="px-3.5 py-2 font-medium text-right">Hindi</th>
                        <th className="px-3.5 py-2 font-medium text-right">Overall</th>
                        <th className="px-3.5 py-2 font-medium text-right">Acc</th>
                        <th className="px-3.5 py-2 font-medium text-right">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {summary.recentSessions.map((sess) => (
                        <tr key={sess.id} className="hover:bg-slate-900/50">
                          <td className="px-3.5 py-2 font-medium capitalize text-slate-200">
                            {sess.languageMode === 'bilingual' ? 'Mixed' : sess.languageMode}
                          </td>
                          <td className="font-mono-typing px-3.5 py-2 text-amber-300">
                            S{sess.stageReached}·R{sess.roundReached}
                          </td>
                          <td className="font-mono-typing px-3.5 py-2 text-right text-sky-300">
                            {sess.english.totalKeystrokes > 0
                              ? `${sess.english.wpm} WPM (${sess.english.wordsCompleted})`
                              : '--'}
                          </td>
                          <td className="font-mono-typing px-3.5 py-2 text-right text-amber-200">
                            {sess.hindi.totalKeystrokes > 0
                              ? `${sess.hindi.wpm} WPM (${sess.hindi.wordsCompleted})`
                              : '--'}
                          </td>
                          <td className="font-mono-typing px-3.5 py-2 text-right text-white">
                            {sess.overallWpm} WPM
                          </td>
                          <td className="font-mono-typing px-3.5 py-2 text-right text-emerald-300">
                            {sess.overallAccuracy}%
                          </td>
                          <td className="font-mono-typing px-3.5 py-2 text-right font-semibold text-white">
                            {sess.score.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 px-5 py-3">
          <div>
            {summary && summary.totalSessions > 0 && (
              confirmClear ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onReset();
                      setConfirmClear(false);
                    }}
                    className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Reset History</span>
                </button>
              )
            )}
          </div>
          <button
            type="button"
            onClick={closeModal}
            className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500 hover:text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
