import React from 'react';
import { Heart, Info, Play, Sparkles, Timer, X } from 'lucide-react';

interface IslandInfoModalProps {
  level: {
    id: number;
    name: string;
    twist: string;
    twistDescription: string;
    specialMechanism: string;
    roundPlan: string;
    heartRules: string;
    wavePressureSeconds: number;
  };
  onClose: () => void;
  onStart?: () => void;
}

export const IslandInfoModal: React.FC<IslandInfoModalProps> = ({
  level,
  onClose,
  onStart,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#091e2b] border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-cyan-300 inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" />
              <span>
                {level.id < 100 ? `Island ${level.id}` : 'Special Mode'} ·{' '}
                {level.twist}
              </span>
            </div>
            <h2
              className="text-2xl font-bold text-white mt-1"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {level.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close island info"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-slate-200 leading-relaxed">
          {level.twistDescription}
        </p>

        <div className="space-y-2.5 text-xs">
          <div className="bg-slate-900/85 border border-slate-800 rounded-xl p-3 space-y-1">
            <div className="font-semibold text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>What Makes This Island Special</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              {level.specialMechanism}
            </p>
          </div>

          <div className="bg-slate-900/85 border border-slate-800 rounded-xl p-3 space-y-1">
            <div className="font-semibold text-cyan-300 flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5" />
              <span>Round-by-Round Challenge</span>
            </div>
            <p className="text-slate-300 leading-relaxed">{level.roundPlan}</p>
          </div>

          <div className="bg-slate-900/85 border border-slate-800 rounded-xl p-3 space-y-1">
            <div className="font-semibold text-rose-300 flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5" />
              <span>How Hearts Work</span>
            </div>
            <p className="text-slate-300 leading-relaxed">{level.heartRules}</p>
          </div>
        </div>

        <div className="flex gap-2.5 pt-1">
          {onStart && (
            <button
              type="button"
              onClick={onStart}
              className="flex-1 py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>Start</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
