import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Star, X } from 'lucide-react';
import { WorldConfig } from '../types/game';
import { soundEngine } from '../utils/sound';

interface RoundMapModalProps {
  open: boolean;
  world: WorldConfig;
  unlockedRound: number;
  selectedRound: number;
  roundStars: Record<number, 1 | 2 | 3>;
  onSelectAndBattle: (round: number) => void;
  onClose: () => void;
}

const BATCH_SIZE = 50;

export const RoundMapModal: React.FC<RoundMapModalProps> = ({
  open,
  world,
  unlockedRound,
  selectedRound,
  roundStars,
  onSelectAndBattle,
  onClose,
}) => {
  // Automatically expand in 50-round batches: 50 initially -> 100 after R50 -> 150 after R100...
  const visibleCap = Math.max(BATCH_SIZE, Math.ceil(unlockedRound / BATCH_SIZE) * BATCH_SIZE);
  const totalBatches = Math.ceil(visibleCap / BATCH_SIZE);
  const defaultBatch = Math.min(
    totalBatches - 1,
    Math.floor((Math.max(1, selectedRound) - 1) / BATCH_SIZE)
  );
  const [batchIndex, setBatchIndex] = useState(defaultBatch);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const startRound = batchIndex * BATCH_SIZE + 1;
  const rounds = Array.from({ length: BATCH_SIZE }, (_, i) => startRound + i);
  const totalStarsEarned = Object.values(roundStars).reduce((acc, s) => acc + s, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1120]/85"
      role="dialog"
      aria-modal="true"
      aria-label="Select Round"
    >
      <div className="w-full max-w-2xl rounded-xl bg-[#0F172A] border border-white/15 p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium" style={{ color: world.accentHex }}>
              {world.name}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
              Select Round
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-300 text-xs font-semibold tabular-nums">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              <span>{totalStarsEarned}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close round map"
              className="p-1.5 rounded-lg border border-white/12 bg-white/5 text-slate-300 hover:text-white hover:border-white/25 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 50-Round Batch Tabs appear automatically as the player pushes past Round 50, 100, 150... */}
        {totalBatches > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {Array.from({ length: totalBatches }, (_, bIdx) => {
              const from = bIdx * BATCH_SIZE + 1;
              const to = (bIdx + 1) * BATCH_SIZE;
              const active = batchIndex === bIdx;
              return (
                <button
                  key={bIdx}
                  type="button"
                  onClick={() => setBatchIndex(bIdx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-[#0B1120] border border-white/12 text-slate-300 hover:text-white'
                  }`}
                >
                  {from}–{to}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-[58vh] overflow-y-auto pr-1">
          {rounds.map((r) => {
            const stars = roundStars[r] || 0;
            const isCleared = stars > 0;
            const isUnlocked = r <= unlockedRound;
            const isFrontier = r === unlockedRound && !isCleared;
            const isSelected = r === selectedRound;

            return (
              <button
                key={r}
                type="button"
                disabled={!isUnlocked}
                onClick={() => {
                  if (!isUnlocked) return;
                  soundEngine.unlock();
                  onSelectAndBattle(r);
                }}
                className={`group rounded-xl p-2.5 text-left border transition-all flex flex-col justify-between gap-2 ${
                  !isUnlocked
                    ? 'bg-[#0B1120]/55 border-white/8 text-slate-500 cursor-not-allowed opacity-65'
                    : isFrontier || isSelected
                      ? 'bg-amber-400/15 border-amber-400 text-white shadow-md hover:bg-amber-400/22'
                      : 'bg-[#0B1120]/95 border-emerald-400/40 text-slate-100 hover:border-emerald-300 hover:bg-emerald-500/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold tracking-tight tabular-nums">R{r}</span>
                  {!isUnlocked ? (
                    <Lock className="w-3 h-3 text-slate-500" />
                  ) : isCleared ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : null}
                </div>

                {/* 3 Stars Display */}
                <div className="flex items-center gap-0.5" aria-label={`${stars} of 3 stars`}>
                  {[1, 2, 3].map((idx) => (
                    <Star
                      key={idx}
                      className={`w-3.5 h-3.5 ${
                        idx <= stars
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
