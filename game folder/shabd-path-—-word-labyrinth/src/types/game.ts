export type GameState =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'WAVE_CLEAR'
  | 'GAME_OVER';

export type LanguageMode = 'bilingual' | 'english' | 'hindi';

export type HindiKeyboardLayout = 'krutidev' | 'inscript' | 'phonetic';

export type WordFocus = 'all' | 'home_row' | 'top_row' | 'easy' | 'hard';

export type ZombieKind = 'shambler' | 'runner' | 'brute' | 'boss';

export type GiftType = 'door_heal' | 'lane_freeze' | 'all_freeze' | 'nuke_clear';

export type GamePlayMode = 'rounds' | 'endless';

export type DifficultyLevel = 'easy' | 'normal' | 'hard';

export type WorldId = 'meadow' | 'canyon' | 'deadwood';

export interface WorldConfig {
  id: WorldId;
  name: string;
  hindiName: string;
  twistTitle: string;
  speedScale: number;
  damageScale: number;
  accentHex: string;
  badgeClass: string;
}

export const WORLDS: WorldConfig[] = [
  {
    id: 'meadow',
    name: 'Sunlit Meadow',
    hindiName: 'हरा मैदान',
    twistTitle: 'Tailwind Surge',
    speedScale: 1.0,
    damageScale: 1.0,
    accentHex: '#34D399',
    badgeClass: 'text-emerald-300 border-emerald-400/50 bg-emerald-500/15',
  },
  {
    id: 'canyon',
    name: 'Autumn Canyon',
    hindiName: 'पतझड़ घाटी',
    twistTitle: 'Lane Hoppers',
    speedScale: 1.14,
    damageScale: 1.12,
    accentHex: '#FBBF24',
    badgeClass: 'text-amber-300 border-amber-400/50 bg-amber-500/15',
  },
  {
    id: 'deadwood',
    name: 'Haunted Deadwood',
    hindiName: 'भूतिया जंगल',
    twistTitle: 'Cursed Phantoms',
    speedScale: 1.28,
    damageScale: 1.25,
    accentHex: '#A78BFA',
    badgeClass: 'text-violet-300 border-violet-400/50 bg-violet-500/15',
  },
];

export interface KeyStep {
  /** Allowed key values (e.g. ['d', 'क'] for Kruti Dev, ['k', 'क'] for InScript, ['a', 'A'] for English) */
  expectedKeys: string[];
  /** Case-sensitive check needed for Kruti Dev & InScript Shift keys */
  caseSensitive: boolean;
  /** Key label shown if Key Hints are enabled (e.g. 'd', 'F', 'k') */
  keyHint: string;
  /** Visual character/unit in the word */
  displayChar: string;
}

export interface SkillProfile {
  avgWpm: number;
  avgAccuracy: number;
  recentClears: number;
  consecutiveFailsOnRound: Record<string, number>;
}

export interface HudSnapshot {
  worldId: WorldId;
  difficulty: DifficultyLevel;
  wave: number;
  playMode: GamePlayMode;
  score: number;
  lives: number;
  maxLives: number;
  leftBoundaryHp: number;
  rightBoundaryHp: number;
  leftLaneWalls: [number, number, number, number];
  rightLaneWalls: [number, number, number, number];
  maxBoundaryHp: number;
  combo: number;
  bestCombo: number;
  zombiesRemainingInWave: number;
  zombiesDefeatedTotal: number;
  wpm: number;
  accuracy: number;
  roundDurationSec: number;
  lockedZombieWord: string | null;
  lockedZombieNextKey: string | null;
  lockedZombieLang: 'en' | 'hi' | null;
  boostTimeLeft?: number;
}

export interface SavedProgress {
  bestScore: number;
  highestWave: number;
  totalZombiesDefeated: number;
  unlockedWorlds: WorldId[];
  unlockedRoundByWorld: Record<WorldId, number>;
  roundStarsByWorld: Record<WorldId, Record<number, 1 | 2 | 3>>;
  skillProfile: SkillProfile;
}
