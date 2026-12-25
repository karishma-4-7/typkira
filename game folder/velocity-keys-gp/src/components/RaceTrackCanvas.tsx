import React from 'react';
import { motion } from 'motion/react';
import { GameState, RacerProgress, RoundConfig } from '../types/game';
import { RaceCarSprite } from './RaceCarSprite';

interface RaceTrackCanvasProps {
  racers: RacerProgress[];
  round: RoundConfig;
  gameState: GameState;
  countdownStep: number; // 3, 2, 1, 0 (GO)
  roadOffset: number;
  playerStalled: boolean;
}

export const RaceTrackCanvas: React.FC<RaceTrackCanvasProps> = ({
  racers,
  round,
  gameState,
  countdownStep,
  roadOffset,
  playerStalled,
}) => {
  const playerRacer = racers.find((r) => r.isPlayer);
  const playerNitro = Boolean(playerRacer?.nitroActive);

  // Sky / stadium top bar tint per round
  const horizonGradient =
    round.trackTheme === 'dusk'
      ? 'from-[#1B1F38] via-[#131826] to-[#0D111A]'
      : round.trackTheme === 'midnight'
      ? 'from-[#09152B] via-[#0E1624] to-[#0B0F17]'
      : 'from-[#2A141A] via-[#171824] to-[#0B0F17]';

  const kerbPrimary = round.trackTheme === 'midnight' ? '#38BDF8' : '#EF4444';

  return (
    <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-[#0D1119] select-none shadow-2xl">
      {/* Stadium Horizon & Track Header */}
      <div
        className={`relative h-9 sm:h-10 bg-gradient-to-b ${horizonGradient} border-b border-white/10 px-3 sm:px-4 flex items-center justify-between overflow-hidden`}
      >
        {/* Distant stadium floodlights */}
        <div className="absolute inset-x-0 top-1 flex justify-around pointer-events-none opacity-45">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="w-24 h-6 rounded-full blur-md"
              style={{
                background:
                  round.trackTheme === 'grandprix'
                    ? 'rgba(245, 158, 11, 0.35)'
                    : 'rgba(226, 232, 240, 0.28)',
              }}
            />
          ))}
        </div>

        <div className="relative z-10 flex items-center gap-3 text-xs font-medium text-slate-200">
          <span className="font-display text-base font-bold tracking-wide text-amber-400">
            ROUND {round.roundNumber}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-semibold text-white">{round.name}</span>
          <span aria-hidden="true" className="hidden sm:inline text-slate-600">·</span>
          <span
            className={`hidden sm:inline font-mono-tabular font-semibold ${
              round.roundNumber >= 8
                ? 'text-rose-400'
                : round.roundNumber >= 4
                ? 'text-amber-300'
                : 'text-slate-300'
            }`}
          >
            {round.dangerLabel} · {round.targetWpm} WPM PACE
          </span>
        </div>

        <div className="relative z-10 font-mono-tabular text-xs text-slate-300">
          {playerNitro ? (
            <span className="text-sky-400 font-bold tracking-wide">NITRO BOOST ACTIVE</span>
          ) : (
            <span>FINISH LINE 100%</span>
          )}
        </div>
      </div>

      {/* Top Rumble Kerb */}
      <div
        className="h-2 w-full"
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, ${kerbPrimary} 0px, ${kerbPrimary} 26px, #E2E8F0 26px, #E2E8F0 52px)`,
          backgroundPositionX: `${-roadOffset * 1.4}px`,
        }}
      />

      {/* 4-Lane Asphalt Raceway */}
      <div className="relative bg-[#161B25] py-1">
        {/* Distance Markers */}
        <div className="absolute inset-y-0 left-[25%] w-px bg-white/[0.06] pointer-events-none" />
        <div className="absolute inset-y-0 left-[50%] w-px bg-white/[0.06] pointer-events-none" />
        <div className="absolute inset-y-0 left-[75%] w-px bg-white/[0.06] pointer-events-none" />

        {/* Checkered Finish Line on Right */}
        <div
          className="absolute inset-y-0 right-[5%] w-5 pointer-events-none opacity-85"
          style={{
            backgroundImage:
              'repeating-conic-gradient(#F8FAFC 0% 25%, #0F172A 0% 50%)',
            backgroundSize: '10px 10px',
          }}
        />

        {/* Nitro Wind Streaks Overlay */}
        {playerNitro && gameState === 'PLAYING' && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {[15, 38, 62, 84].map((topPct, i) => (
              <div
                key={i}
                className="animate-speed-streak absolute right-10 h-[2px] w-28 bg-gradient-to-l from-sky-400/70 to-transparent"
                style={{ top: `${topPct}%`, animationDelay: `${i * 110}ms` }}
              />
            ))}
          </div>
        )}

        {/* Racing Lanes */}
        <div className="relative divide-y divide-dashed divide-white/15">
          {racers.map((racer) => {
            // Map progress 0..100 cleanly so car nose stays visible from start line to checkered flag
            const leftPct = (racer.progress / 100) * 80;
            const speedRatio = Math.min(1.4, racer.currentWpm / 80);

            return (
              <div
                key={racer.id}
                className={`relative h-[48px] sm:h-[52px] flex items-center ${
                  racer.isPlayer ? 'bg-amber-500/[0.06]' : ''
                }`}
              >
                {/* Moving Asphalt Center Lane Dashes */}
                <div
                  className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] opacity-25 pointer-events-none"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(90deg, #94A3B8 0px, #94A3B8 28px, transparent 28px, transparent 68px)',
                    backgroundPositionX: `${-roadOffset}px`,
                  }}
                />

                {/* Driver Tag on Left */}
                <div className="relative z-10 ml-2.5 w-24 sm:w-32 shrink-0 pointer-events-none">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: racer.car.colorHex }}
                    />
                    <span
                      className={`text-[11px] sm:text-xs font-bold truncate ${
                        racer.isPlayer ? 'text-amber-400' : 'text-slate-200'
                      }`}
                    >
                      {racer.isPlayer ? 'YOU' : racer.name}
                    </span>
                  </div>
                  <div className="font-mono-tabular text-[10px] text-slate-400 leading-tight">
                    {Math.round(racer.currentWpm)} WPM
                    {racer.finishedAtMs !== null && (
                      <span className="ml-1 text-emerald-400 font-semibold">· P{racer.rank}</span>
                    )}
                  </div>
                </div>

                {/* Moving Car Layer */}
                <div className="relative flex-1 h-full mr-8 overflow-visible">
                  <div
                    className="absolute top-1/2 will-change-transform"
                    style={{
                      left: `${leftPct}%`,
                      transform: 'translate(0, -50%)',
                    }}
                  >
                    <RaceCarSprite
                      car={racer.car}
                      speedRatio={gameState === 'PLAYING' ? speedRatio : 0}
                      nitroActive={racer.nitroActive && gameState === 'PLAYING'}
                      isStalled={racer.isPlayer && playerStalled}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Rumble Kerb */}
      <div
        className="h-2 w-full"
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, ${kerbPrimary} 0px, ${kerbPrimary} 26px, #E2E8F0 26px, #E2E8F0 52px)`,
          backgroundPositionX: `${-roadOffset * 1.4}px`,
        }}
      />

      {/* F1 Starting Grid Countdown Overlay */}
      {gameState === 'COUNTDOWN' && (
        <div className="absolute inset-0 z-20 bg-[#0B0F17]/75 backdrop-blur-[2px] flex flex-col items-center justify-center gap-4">
          <div className="flex items-center gap-3 px-5 py-3 rounded-xl bg-[#111622] border border-white/15 shadow-xl">
            {[3, 2, 1].map((light) => {
              const lit = countdownStep <= light && countdownStep > 0;
              const go = countdownStep === 0;
              return (
                <div
                  key={light}
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border transition-all duration-150 ${
                    go
                      ? 'bg-emerald-400 border-emerald-200 shadow-[0_0_18px_rgba(16,185,129,0.9)]'
                      : lit
                      ? 'bg-rose-500 border-rose-300 shadow-[0_0_18px_rgba(244,63,94,0.85)]'
                      : 'bg-slate-800 border-slate-700'
                  }`}
                />
              );
            })}
          </div>
          <motion.div
            key={countdownStep}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.16 }}
            className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white"
          >
            {countdownStep === 0 ? 'GO!' : `LIGHTS ${4 - countdownStep} · READY`}
          </motion.div>
        </div>
      )}

      {/* Paused Overlay */}
      {gameState === 'PAUSED' && (
        <div className="absolute inset-0 z-20 bg-[#0B0F17]/80 backdrop-blur-xs flex items-center justify-center">
          <div className="font-display text-3xl font-extrabold tracking-wide text-amber-400">
            RACE PAUSED
          </div>
        </div>
      )}
    </div>
  );
};
