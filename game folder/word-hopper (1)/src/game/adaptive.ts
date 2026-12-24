import { RoundStats, SkillTier } from './types';

export interface AdaptiveAdjustment {
  paceFactor: number; // 0.78 (easier) -> 1.0 (base) -> 1.75 (high rounds)
  summary: string;
  direction: 'up' | 'steady' | 'ease';
}

const EXPECTED_WPM_BY_TIER: Record<SkillTier, number> = {
  beginner: 18,
  intermediate: 30,
  advanced: 44,
};

/**
 * Dynamic Round-by-Round Adaptive Difficulty:
 * Adjusts speed and word selection smoothly after every round based on accuracy,
 * speed (WPM), and hearts left — supporting continuous round-by-round play.
 */
export function computeAdaptiveAdjustment(
  stats: RoundStats,
  currentPaceFactor: number,
  maxHearts: number
): AdaptiveAdjustment {
  const benchmarkWpm = EXPECTED_WPM_BY_TIER[stats.tier];
  const speedRatio = stats.wpm / Math.max(10, benchmarkWpm);

  if (
    stats.accuracy >= 94 &&
    stats.heartsRemaining >= maxHearts &&
    speedRatio >= 0.92
  ) {
    const next = Math.min(1.75, Number((currentPaceFactor + 0.14).toFixed(2)));
    return {
      paceFactor: next,
      direction: 'up',
      summary: `Great typing (${stats.accuracy}% accuracy, ${stats.wpm} WPM)! Round ${
        stats.roundNumber + 1
      } will move a little faster.`,
    };
  }

  if (stats.accuracy >= 85 && stats.heartsRemaining >= 2) {
    const next = Math.min(1.65, Number((currentPaceFactor + 0.08).toFixed(2)));
    return {
      paceFactor: next,
      direction: 'steady',
      summary: `Nice run (${stats.accuracy}% accuracy)! Round ${
        stats.roundNumber + 1
      } steps up smoothly.`,
    };
  }

  const eased = Math.max(0.78, Number((currentPaceFactor - 0.12).toFixed(2)));
  return {
    paceFactor: eased,
    direction: 'ease',
    summary: `Helpful pace: Round ${
      stats.roundNumber + 1
    } slows the wave down and adds extra apples to heal hearts.`,
  };
}
