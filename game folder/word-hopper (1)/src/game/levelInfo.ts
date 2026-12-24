import type { LevelDefinition } from './types';

export function getLevelInfoDetails(
  level: Pick<LevelDefinition, 'id' | 'name' | 'twistDescription' | 'wavePressureSeconds'> & {
    twist: string;
    specialMechanism?: string;
    roundPlan?: string;
  }
) {
  return {
    id: level.id,
    name: level.name,
    twist: level.twist,
    twistDescription: level.twistDescription,
    wavePressureSeconds: level.wavePressureSeconds,
    specialMechanism: level.specialMechanism || level.twistDescription,
    roundPlan: level.roundPlan || 'Play as many rounds as you want! Each new round adjusts speed based on your accuracy and typing pace.',
    heartRules: 'You lose 1 Heart if: (1) The wave bar hits 100%, (2) You hit 3 wrong keys on one stone, (3) Total mistakes in the round reach the limit, or (4) A Fading Bridge breaks. Apples heal +1 Heart and give a Shield.',
  };
}
