import React from 'react';
import { ActiveTarget } from '../types/game';

interface TargetLabelsOverlayProps {
  targets: ActiveTarget[];
  lockedTargetId: string | null;
  playfieldWidth: number;
  playfieldHeight: number;
}

export const TargetLabelsOverlay: React.FC<TargetLabelsOverlayProps> = ({
  targets,
  lockedTargetId,
  playfieldWidth,
  playfieldHeight,
}) => {
  const minX = 96;
  const maxX = Math.max(minX, playfieldWidth - 96);
  const minY = 24;
  const maxY = Math.max(minY + 48, playfieldHeight - 84);

  const sorted = [...targets]
    .filter((t) => t.visible)
    .sort((a, b) => a.screenY - b.screenY);

  const placed: Array<{ x: number; y: number; target: ActiveTarget }> = [];
  for (const t of sorted) {
    const x = Math.min(maxX, Math.max(minX, t.screenX));
    let y = Math.min(maxY, Math.max(minY, t.screenY));
    for (const prev of placed) {
      const minClearX = Math.max(155, Math.min(230, Array.from(t.word).length * 10 + 48));
      if (Math.abs(x - prev.x) < minClearX && Math.abs(y - prev.y) < 42) {
        y = Math.min(maxY, prev.y + 44);
      }
    }
    placed.push({ x, y, target: t });
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {placed.map(({ x, y, target }) => {
        const isLocked = target.id === lockedTargetId || target.isLocked;
        const chars = Array.from(target.word);
        const typedPart = chars.slice(0, target.typedIndex).join('');
        const nextChar = chars[target.typedIndex] ?? '';
        const restPart = chars.slice(target.typedIndex + 1).join('');

        const threatRatio = target.isHostile
          ? Math.max(
              0,
              Math.min(1, 1 - target.distanceToPlanet / Math.max(1, target.maxDistance))
            )
          : 0;

        let borderClass = 'border-pink-500/60';
        if (!target.isHostile) borderClass = 'border-emerald-400/75';
        else if (target.shipClass === 'raider') borderClass = 'border-amber-400/75';
        else if (target.shipClass === 'dreadnought') borderClass = 'border-rose-500/85';

        if (isLocked) {
          borderClass = target.isHostile
            ? 'border-amber-300 ring-1 ring-amber-400/50'
            : 'border-emerald-300 ring-1 ring-emerald-400/50';
        }

        return (
          <div
            key={target.id}
            style={{
              transform: `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, 0)`,
            }}
            className="absolute left-0 top-0"
          >
            <div
              className={`rounded-md border px-2 py-1 shadow-md ${borderClass}`}
              style={{
                backgroundColor: isLocked ? 'rgba(9, 13, 24, 0.96)' : 'rgba(9, 13, 24, 0.86)',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-medium leading-none mb-0.5">
                <span
                  className={
                    !target.isHostile
                      ? 'text-emerald-300'
                      : target.shipClass === 'dreadnought'
                      ? 'text-rose-300'
                      : target.shipClass === 'raider'
                      ? 'text-amber-300'
                      : 'text-pink-300'
                  }
                >
                  {!target.isHostile
                    ? 'Ally · Spare'
                    : target.shipClass === 'dreadnought'
                    ? 'Heavy'
                    : target.shipClass === 'raider'
                    ? 'Fast'
                    : 'Enemy'}
                </span>
                {target.isHostile && (
                  <span className="tabular-nums text-slate-400">
                    {Math.round(threatRatio * 100)}%
                  </span>
                )}
              </div>

              <div className="font-mono-typing whitespace-pre text-[13px] font-semibold leading-tight tracking-wide sm:text-sm">
                <span className="text-amber-400">{typedPart}</span>
                {nextChar && (
                  <span
                    className={`rounded-[2px] px-[2px] underline decoration-2 underline-offset-2 ${
                      target.isHostile
                        ? 'bg-sky-400/20 text-sky-200 decoration-sky-400'
                        : 'bg-emerald-400/20 text-emerald-200 decoration-emerald-400'
                    }`}
                  >
                    {nextChar === ' ' ? '␣' : nextChar}
                  </span>
                )}
                <span className="text-slate-100">{restPart}</span>
              </div>

              {isLocked && target.meaning && (
                <div className="mt-0.5 max-w-[200px] truncate text-[10px] text-slate-400">
                  {target.meaning}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
