export type SkillTierId = 'beginner' | 'intermediate' | 'expert';

export type LanguageMode = 'en' | 'hi';

export type GameState =
  | 'TITLE_MENU'
  | 'COUNTDOWN'
  | 'PLAYING'
  | 'PAUSED'
  | 'ROUND_SUMMARY';

export type ActiveTab = 'garage' | 'custom' | 'records';

export interface CarModel {
  id: string;
  name: string;
  code: string;
  colorHex: string;
  accentHex: string;
  imagePath: string;
  topSpeedLabel: string;
  svgType: 'gt' | 'lmp' | 'hyper' | 'coupe';
}

export interface RoundConfig {
  roundNumber: number;
  name: string;
  dangerLabel: string;
  targetWpm: number;
  trackTheme: 'dusk' | 'midnight' | 'grandprix';
  passage: string;
}

export interface RivalProfile {
  id: string;
  name: string;
  carId: string;
  offsetMultiplier: number; // relative to round targetWpm (e.g. 0.94, 1.0, 1.06)
  burstAmplitude: number; // dynamic surge % so leads swap back and forth
  phaseOffset: number;
  style: 'steady' | 'fast-starter' | 'late-charger';
}

export interface SkillTierConfig {
  id: SkillTierId;
  label: string;
  startWpmEn: number;
  wpmStepEn: number;
  startWpmHi: number;
  wpmStepHi: number;
  nitroComboThreshold: number;
  nitroDurationMs: number;
  errorPenaltyMs: number;
  showKeyboardGuideDefault: boolean;
  rivals: RivalProfile[];
}

export interface CustomTrack {
  id: string;
  title: string;
  language: LanguageMode;
  text: string;
  createdAt: string;
}

export interface RacerProgress {
  id: string;
  name: string;
  isPlayer: boolean;
  car: CarModel;
  progress: number;
  currentWpm: number;
  finishedAtMs: number | null;
  rank: number;
  nitroActive: boolean;
}

export interface RoundResult {
  roundNumber: number;
  roundName: string;
  targetWpm: number;
  language: LanguageMode;
  rank: number;
  pointsEarned: number;
  wpm: number;
  peakWpm: number;
  accuracy: number;
  timeSeconds: number;
  nitroCount: number;
  longestStreak: number;
  standings: RacerProgress[];
}

export interface PersonalRecord {
  id: string;
  tier: SkillTierId;
  language: LanguageMode;
  carName: string;
  highestRound: number;
  bestWpm: number;
  accuracy: number;
  totalPoints: number;
  dateIso: string;
}
