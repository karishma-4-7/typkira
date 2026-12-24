import { DifficultyLevel, WorldId } from '../types/game';

export interface RoundRatingResult {
  stars: 1 | 2 | 3;
  headline: string;
  subline: string;
}

/**
 * Internal hidden difficulty-scaled star evaluation engine for unlimited rounds (1..N).
 * Numeric cutoffs stay private — players only see their final 1, 2, or 3 star award.
 */
export function evaluateRoundStars(params: {
  worldId: WorldId;
  difficulty: DifficultyLevel;
  round: number;
  targetKills?: number;
  durationSec: number;
  wpm: number;
  accuracy: number;
  minWallHp: number;
}): RoundRatingResult {
  const { worldId, difficulty, round, targetKills, durationSec, wpm, accuracy, minWallHp } = params;

  const worldFactor = worldId === 'deadwood' ? 1.14 : worldId === 'canyon' ? 1.07 : 1.0;
  const diffTimeFactor = difficulty === 'hard' ? 0.9 : difficulty === 'easy' ? 1.18 : 1.0;

  const rp = Math.max(0, round - 1);
  const expectedKills =
    targetKills && targetKills > 0
      ? targetKills
      : Math.round(8 + rp * 1.15 + Math.sqrt(rp) * 3.1);

  // Hidden expected clear-time benchmarks scale smoothly with unlimited rounds
  const secPerKillThree = Math.max(1.25, 2.5 - rp * 0.015);
  const secPerKillTwo = Math.max(2.0, 3.8 - rp * 0.018);
  const threeStarMaxSec = (12 + expectedKills * secPerKillThree) * worldFactor * diffTimeFactor;
  const twoStarMaxSec = (22 + expectedKills * secPerKillTwo) * worldFactor * diffTimeFactor;

  // Hidden WPM & accuracy benchmarks by difficulty (gradually rises up to a fair ceiling)
  const roundWpmBoost = Math.min(12, Math.floor(rp * 0.35));
  const threeStarMinWpm =
    (difficulty === 'hard' ? 30 : difficulty === 'normal' ? 22 : 15) + roundWpmBoost;
  const twoStarMinWpm =
    (difficulty === 'hard' ? 19 : difficulty === 'normal' ? 14 : 9) + Math.floor(roundWpmBoost * 0.6);

  const threeStarMinAcc = difficulty === 'hard' ? 91 : difficulty === 'normal' ? 87 : 81;
  const twoStarMinAcc = difficulty === 'hard' ? 80 : difficulty === 'normal' ? 75 : 68;

  let points = 0;

  if (durationSec <= threeStarMaxSec) points += 2;
  else if (durationSec <= twoStarMaxSec) points += 1;

  if (wpm >= threeStarMinWpm) points += 2;
  else if (wpm >= twoStarMinWpm) points += 1;

  if (accuracy >= threeStarMinAcc) points += 2;
  else if (accuracy >= twoStarMinAcc) points += 1;

  if (minWallHp >= 80) points += 1;

  if (points >= 6 && durationSec <= twoStarMaxSec && accuracy >= twoStarMinAcc) {
    return {
      stars: 3,
      headline: 'Blazing Fast Clear!',
      subline: 'इतनी तेज़ी और सटीकता से राउंड पूरा करने पर 3 Stars!',
    };
  }

  if (points >= 3) {
    return {
      stars: 2,
      headline: 'Strong Defense!',
      subline: 'अच्छी स्पीड और कंट्रोल के लिए 2 Stars!',
    };
  }

  return {
    stars: 1,
    headline: 'Round Cleared!',
    subline: 'राउंड पार करने पर 1 Star — अगली बार और तेज़ टाइप करें!',
  };
}
