import type { GameProgressState } from "../../app/store";
import type { GameSkillSnapshot } from "./gameRegistry";

export interface AdaptiveGameChallenge {
  level: number;
  tier: "Starter" | "Precision" | "Steady" | "Advanced" | "Expert";
  focus: string;
}

export function recommendNextGameChallenge(
  skill: GameSkillSnapshot,
  progress?: GameProgressState,
): AdaptiveGameChallenge {
  const level = Math.max(1, progress?.currentLevel ?? 1, (progress?.highestLevel ?? 0) + 1);
  if (skill.sessions <= 0) return { level, tier: "Starter", focus: "Finish a run to personalise your next challenge." };
  if (skill.averageAccuracy < 90) return { level, tier: "Precision", focus: "Slow down and keep your keystrokes accurate." };
  if (skill.averageAccuracy < 96) return { level, tier: "Steady", focus: "Build consistency before increasing speed." };
  if (skill.averageWpm >= 65 && skill.averageAccuracy >= 98) return { level, tier: "Expert", focus: "Your recent runs support a faster challenge." };
  if (skill.averageWpm >= 40) return { level, tier: "Advanced", focus: "Raise the pace while keeping accuracy high." };
  return { level, tier: "Steady", focus: "Keep practising at a controlled pace." };
}
