export type SkillTier = 'beginner' | 'intermediate' | 'advanced';

export type LanguageMode = 'en' | 'hi';

export type GameState =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEVEL_COMPLETE'
  | 'GAME_OVER';

export type BiomeId =
  | 'lagoon'
  | 'cliffs'
  | 'ruins'
  | 'chasm'
  | 'archipelago'
  | 'storm'
  | 'summit';

export type NodeKind =
  | 'start'
  | 'word'
  | 'sentence'
  | 'disappearing_bridge'
  | 'precision_rune'
  | 'apple_tree'
  | 'fork'
  | 'goal';

export type TwistTag =
  | 'Simple Hopping'
  | 'Wave Chase'
  | 'Streak Bonus'
  | 'Bonus Words'
  | 'Fading Bridges'
  | 'Two-Way Path'
  | 'Storm Waves'
  | 'Final Island'
  | 'Daily Island'
  | 'Weak Words'
  | 'Custom Island'
  | 'Endless Mode';

export type CollectibleType = 'red_apple' | 'golden_apple' | 'treasure';

export type CustomWordSource = 'custom' | 'builtin' | 'mixed';

export interface CustomDeck {
  words: string[];
  sentences: string[];
  challengeMode: boolean;
  wordSource: CustomWordSource;
  biome: BiomeId;
  difficulty: SkillTier;
  targetWpm: number;
}

export interface BranchOption {
  id: string;
  label: string;
  subtitle: string;
  difficultyLabel: string;
  bonusMultiplier: number;
  nodes: LevelNode[];
}

export interface LevelNode {
  id: string;
  kind: NodeKind;
  prompt: string;
  decaySeconds?: number;
  bonusPoints?: number;
  collectible?: CollectibleType;
  branches?: [BranchOption, BranchOption];
  laneOffset?: number;
}

export interface LevelDefinition {
  id: number;
  name: string;
  subtitle: string;
  biome: BiomeId;
  twist: TwistTag;
  twistDescription: string;
  specialMechanism?: string;
  roundPlan?: string;
  wavePressureSeconds: number;
  targetWpm?: number;
  isEndless?: boolean;
  isDaily?: boolean;
  isWeakPractice?: boolean;
  isCustom?: boolean;
  buildNodes: (
    tier: SkillTier,
    lang: LanguageMode,
    roundNumber?: number,
    adaptiveFactor?: number
  ) => LevelNode[];
}

export interface LevelRecord {
  stars: number;
  bestWpm: number;
  bestAccuracy: number;
  bestConsistency: number;
  bestScore: number;
  bestRound?: number;
}

export type ProgressMap = Record<string, LevelRecord>;

export interface LifetimeStats {
  totalWordsTyped: number;
  totalApplesEaten: number;
  roundsCompleted: number;
  dailyStreak: number;
  lastDailyDate: string | null;
  weakWords: Record<string, number>;
}

export interface RoundStats {
  levelId: number;
  levelName: string;
  roundNumber: number;
  maxRounds: number;
  tier: SkillTier;
  lang: LanguageMode;
  score: number;
  wpm: number;
  targetWpm?: number;
  accuracy: number;
  consistency: number;
  heartsRemaining: number;
  adaptiveSummary?: string;
  totalChars: number;
  correctChars: number;
  errorCount: number;
  maxStreak: number;
  wordsCompleted: number;
  bridgesBuilt: number;
  pureSpellingWords: number;
  applesEaten: number;
  elapsedSeconds: number;
  stars: number;
  mistypedWords: Array<{ word: string; mistakes: number }>;
  branchesTaken: string[];
}
