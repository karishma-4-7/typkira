import {
  DifficultyLevel,
  GamePlayMode,
  SkillProfile,
  WORLDS,
  WorldId,
} from '../types/game';

export const DEFAULT_SKILL_PROFILE: SkillProfile = {
  avgWpm: 20,
  avgAccuracy: 88,
  recentClears: 0,
  consecutiveFailsOnRound: {},
};

export interface RoundPacingConfig {
  targetKills: number;
  maxConcurrent: number;
  spawnInterval: number;
  speedMultiplier: number;
  damageMultiplier: number;
  runnerChance: number;
  bruteChance: number;
  preferHardChance: number;
  bossAtEnd: boolean;
  midBossInterval: number;
}

function roundKey(worldId: WorldId, round: number): string {
  return `${worldId}:${round}`;
}

export function updateSkillProfileOnClear(
  profile: SkillProfile,
  params: { worldId: WorldId; round: number; wpm: number; accuracy: number }
): SkillProfile {
  const { worldId, round, wpm, accuracy } = params;
  const safeWpm = Math.max(6, Math.min(130, wpm || profile.avgWpm));
  const safeAcc = Math.max(40, Math.min(100, accuracy || profile.avgAccuracy));
  const weight = profile.recentClears === 0 ? 0.55 : 0.3;

  const nextConsecutive = { ...profile.consecutiveFailsOnRound };
  delete nextConsecutive[roundKey(worldId, round)];

  return {
    avgWpm: Math.round((profile.avgWpm * (1 - weight) + safeWpm * weight) * 10) / 10,
    avgAccuracy: Math.round((profile.avgAccuracy * (1 - weight) + safeAcc * weight) * 10) / 10,
    recentClears: profile.recentClears + 1,
    consecutiveFailsOnRound: nextConsecutive,
  };
}

export function updateSkillProfileOnFail(
  profile: SkillProfile,
  params: { worldId: WorldId; round: number }
): SkillProfile {
  const key = roundKey(params.worldId, params.round);
  const currentFails = profile.consecutiveFailsOnRound[key] || 0;
  return {
    ...profile,
    consecutiveFailsOnRound: {
      ...profile.consecutiveFailsOnRound,
      [key]: Math.min(6, currentFails + 1),
    },
  };
}

/**
 * Hidden Performance-Adaptive Round Director:
 * - Every Round R+1 is strictly harder than Round R (kills, pace, enemy density).
 * - Deep rounds scale into genuine endurance challenges without turning physically unfair.
 * - If a player struggles repeatedly on a specific round despite practice, a subtle Flow Cushion
 *   eases speed & spawn pressure slightly so persistence always pays off.
 */
export function computeRoundConfig(params: {
  worldId: WorldId;
  difficulty: DifficultyLevel;
  round: number;
  playMode: GamePlayMode;
  skillProfile: SkillProfile;
}): RoundPacingConfig {
  const { worldId, difficulty, round, playMode, skillProfile } = params;
  const world = WORLDS.find((w) => w.id === worldId) || WORLDS[0];
  const r = Math.max(1, round);
  const rp = r - 1;

  // Monotonic target kills per round (R1: ~8, R5: ~19, R10: ~28, R25: ~51, R50: ~87, R100: ~154)
  const diffKillOffset = difficulty === 'hard' ? 2 : difficulty === 'easy' ? -1 : 0;
  const rawTargetKills = Math.round(
    8 + rp * 1.15 + Math.sqrt(rp) * 3.1 + diffKillOffset
  );
  const targetKills = playMode === 'endless' ? 999999 : Math.max(6, rawTargetKills);

  // Hidden retry cushion: helps a player who keeps practicing the same stuck round
  const failsOnRound =
    playMode === 'rounds'
      ? skillProfile.consecutiveFailsOnRound[roundKey(worldId, r)] || 0
      : 0;
  const failCushion = failsOnRound > 0 ? Math.max(0.76, 1 - failsOnRound * 0.065) : 1.0;

  // Hidden baseline skill pacing: slight challenge boost for fast typists, gentle grace for beginners
  const baselineWpm = difficulty === 'hard' ? 32 : difficulty === 'normal' ? 22 : 14;
  const wpmRatio =
    skillProfile.recentClears >= 2
      ? Math.max(0.88, Math.min(1.12, 0.96 + (skillProfile.avgWpm - baselineWpm) * 0.004))
      : 1.0;
  const accPenalty =
    skillProfile.recentClears >= 2 && skillProfile.avgAccuracy < 76 ? 0.93 : 1.0;

  const adaptivePace = failCushion * wpmRatio * accPenalty;

  // Monotonic speed curve: always climbs with round, asymptoting smoothly so high rounds stay intense
  const roundSpeedCurve = 1 + 1.45 * (1 - Math.exp(-rp * 0.048)) + rp * 0.0022;
  const diffSpeedBase = difficulty === 'easy' ? 0.74 : difficulty === 'hard' ? 1.24 : 1.0;
  const speedMultiplier = diffSpeedBase * world.speedScale * roundSpeedCurve * adaptivePace;

  // Monotonic damage curve
  const roundDamageCurve = 1 + Math.min(0.85, rp * 0.018);
  const diffDmgBase = difficulty === 'easy' ? 0.66 : difficulty === 'hard' ? 1.24 : 1.0;
  const damageMultiplier = diffDmgBase * world.damageScale * roundDamageCurve * (failsOnRound > 0 ? Math.max(0.8, failCushion) : 1.0);

  // Monotonic spawn cadence (strictly shorter gap each round)
  const baseInterval = 0.44 + 2.15 / (1 + rp * 0.085);
  const diffIntervalMult = difficulty === 'easy' ? 1.22 : difficulty === 'hard' ? 0.84 : 1.0;
  const failSpacingMult = failsOnRound > 0 ? 1 / Math.max(0.82, failCushion) : 1.0;
  const spawnInterval = Math.max(0.38, baseInterval * diffIntervalMult * failSpacingMult);

  // Concurrent cap grows steadily from 2-3 early up to crowded waves of 16+
  const diffCapBoost = difficulty === 'hard' ? 1 : difficulty === 'easy' ? -1 : 0;
  const maxConcurrent = Math.max(
    2,
    Math.min(18, Math.round(2.6 + Math.sqrt(rp) * 1.65 + diffCapBoost))
  );

  // Enemy composition & word complexity
  const runnerChance =
    r < (difficulty === 'hard' ? 1 : 2)
      ? 0
      : Math.min(0.42, (difficulty === 'hard' ? 0.24 : 0.18) + rp * 0.006);
  const bruteChance =
    r < (difficulty === 'hard' ? 2 : difficulty === 'easy' ? 4 : 3)
      ? 0
      : Math.min(0.32, 0.14 + rp * 0.004);

  const preferHardChance =
    difficulty === 'hard'
      ? Math.min(0.85, 0.25 + rp * 0.02)
      : difficulty === 'easy'
        ? Math.min(0.45, Math.max(0, rp - 3) * 0.015)
        : Math.min(0.7, 0.1 + rp * 0.018);

  const bossAtEnd =
    playMode === 'rounds' && r >= (difficulty === 'hard' ? 2 : 3);
  const midBossInterval = r >= 12 ? 22 : 0;

  return {
    targetKills,
    maxConcurrent,
    spawnInterval,
    speedMultiplier,
    damageMultiplier,
    runnerChance,
    bruteChance,
    preferHardChance,
    bossAtEnd,
    midBossInterval,
  };
}
