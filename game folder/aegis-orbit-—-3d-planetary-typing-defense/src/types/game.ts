export type LanguageMode = 'english' | 'hindi' | 'bilingual';

export type HindiInputMode = 'inscript' | 'ime';

export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'stageClear'
  | 'victory'
  | 'gameOver';

export type ShipClass = 'raider' | 'striker' | 'dreadnought' | 'ally';

export type WordDifficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'sentence';

export interface WordEntry {
  id: string;
  text: string;
  language: 'english' | 'hindi';
  difficulty: WordDifficulty;
  meaning?: string; // quick-learning gloss or translation
  isCustom?: boolean;
}

export interface StageConfig {
  stage: number;
  name: string;
  planetName: string;
  subtitle: string;
  palette: {
    ocean: string;
    land: string;
    atmosphere: string;
    accent: string;
    fog: string;
  };
  rounds: number;
  baseSpeed: number;
  spawnIntervalSec: number;
  maxConcurrent: number;
  allyChance: number;
  raiderChance: number;
  dreadnoughtChance: number;
}

export interface ActiveTarget {
  id: string;
  word: string;
  meaning?: string;
  language: 'english' | 'hindi';
  difficulty?: WordDifficulty;
  shipClass: ShipClass;
  typedIndex: number;
  isLocked: boolean;
  isHostile: boolean; // true = enemy trying to destroy planet; false = friendly orbital probe
  speed: number;
  maxHp: number;
  hp: number;
  hitFlash: number;
  // Screen projection updated by 2D Canvas loop
  screenX: number;
  screenY: number;
  visible: boolean;
  distanceToPlanet: number;
  maxDistance: number;
}

export interface HudSnapshot {
  score: number;
  planetHp: number;
  maxPlanetHp: number;
  stage: number;
  round: number;
  totalRoundsInStage: number;
  roundProgress: number;
  roundTargetCount: number;
  combo: number;
  bestCombo: number;
  wpm: number;
  accuracy: number;
  englishWpm: number;
  englishAccuracy: number;
  englishWords: number;
  hindiWpm: number;
  hindiAccuracy: number;
  hindiWords: number;
  wordsDestroyed: number;
  friendlyFireCount: number;
  lockedTargetId: string | null;
  activePromptText: string;
  activeTypedCount: number;
  activeMeaning?: string;
  activeLanguage?: 'english' | 'hindi';
}

export interface GameSettings {
  languageMode: LanguageMode;
  hindiInputMode: HindiInputMode;
  showKeyboardHint: boolean;
  muted: boolean;
  customWordsMixMode: 'mix' | 'customOnly';
}

export interface KeyDef {
  code: string;
  en: string;
  enShift: string;
  hi: string;
  hiShift: string;
  u: number; // proportional keyboard width in standard 1u units (15u per row)
  isModifier?: boolean;
}

export interface KeyHintTarget {
  code: string;
  shift: boolean;
  label: string;
}

export interface DifficultyCounts {
  easy: number;
  medium: number;
  hard: number;
  expert: number;
  sentence: number;
}

export interface LanguagePerformance {
  correctChars: number;
  totalKeystrokes: number;
  wordsCompleted: number;
  activeSeconds: number;
  wpm: number;
  accuracy: number;
  difficultyCounts: DifficultyCounts;
  weakChars: Record<string, number>;
}

export interface SessionRecord {
  id: string;
  startedAt: string;
  updatedAt: string;
  languageMode: LanguageMode;
  stageReached: number;
  roundReached: number;
  score: number;
  bestCombo: number;
  durationSec: number;
  overallWpm: number;
  overallAccuracy: number;
  wordsDestroyed: number;
  english: LanguagePerformance;
  hindi: LanguagePerformance;
}

export type SkillTier = 'Cadet' | 'Pilot' | 'Ace' | 'Vanguard' | 'Grandmaster';

export interface LanguageAnalysisReport {
  sessionsCount: number;
  wordsCompleted: number;
  correctChars: number;
  totalKeystrokes: number;
  activeSeconds: number;
  avgWpm: number;
  peakWpm: number;
  latestWpm: number;
  accuracy: number;
  wpmDelta: number;
  skillTier: SkillTier;
  masteryScore: number;
  difficultyCounts: DifficultyCounts;
  topWeakChars: Array<{ char: string; count: number }>;
  wpmHistory: Array<{
    sessionId: string;
    label: string;
    wpm: number;
    accuracy: number;
    stageReached: number;
  }>;
}

export interface AnalyticsSummary {
  totalSessions: number;
  totalPlaySeconds: number;
  totalWordsDestroyed: number;
  highestStage: number;
  highestRound: number;
  bestScore: number;
  overallAvgWpm: number;
  overallPeakWpm: number;
  overallAccuracy: number;
  english: LanguageAnalysisReport;
  hindi: LanguageAnalysisReport;
  recentSessions: SessionRecord[];
  insights: string[];
  storageSource: 'server' | 'local';
}
