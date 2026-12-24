
/* =========================================
   TYPINGPRO - CORE PLATFORM TYPES
   ========================================= */

// USER AND ACCOUNT
export type UserRole = "user" | "admin" | "super_admin";

export type AccountStatus =
  | "active"
  | "suspended"
  | "pending";

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatar?: string;
  role: UserRole;
  status: AccountStatus;
  createdAt: string;
  lastActiveAt?: string;
}

// TYPING LANGUAGES AND KEYBOARDS
export type TypingLanguage = "english" | "hindi";

export type KeyboardLayout =
  | "qwerty"
  | "mangal-inscript"
  | "krutidev-remington"
  | "mangal-remington";

// TYPING MODES
export type TypingMode =
  | "practice"
  | "speed-test"
  | "paragraph"
  | "sentence"
  | "word"
  | "custom"
  | "exam";

// EXAM CONFIGURATION
export interface ExamRules {
  backspaceAllowed: boolean;
  deleteAllowed: boolean;
  arrowKeysAllowed: boolean;
  pasteAllowed: boolean;
  enterAllowed: boolean;
  durationSeconds: number;
  targetWpm?: number;
  maximumErrorPercentage?: number;
  errorCalculation:
    | "standard"
    | "full-half"
    | "exam-specific";
}

export interface ExamProfile {
  id: string;
  name: string;
  organization: string;
  language: TypingLanguage;
  keyboardLayout: KeyboardLayout;
  rules: ExamRules;
  isActive: boolean;
  version: number;
  officialSource?: string;
  verifiedAt?: string;
}

// PASSAGE MANAGEMENT
export type PassageDifficulty =
  | "beginner"
  | "intermediate"
  | "advanced"
  | "expert";

export interface TypingPassage {
  id: string;
  title: string;
  content: string;
  language: TypingLanguage;
  difficulty: PassageDifficulty;
  category: string;
  examIds: string[];
  sourceType:
    | "official"
    | "verified"
    | "editorial"
    | "generated"
    | "custom";
  sourceReference?: string;
  isPublished: boolean;
}

// TYPING SESSION
export interface TypingMetrics {
  grossWpm: number;
  netWpm: number;
  accuracy: number;
  correctCharacters: number;
  incorrectCharacters: number;
  totalCharacters: number;
  errors: number;
}

export interface TypingSession {
  id: string;
  userId: string;
  passageId?: string;
  examId?: string;
  mode: TypingMode;
  language: TypingLanguage;
  keyboardLayout: KeyboardLayout;
  metrics: TypingMetrics;
  durationSeconds: number;
  completedAt: string;
  offlineCreated: boolean;
}

// GAME SYSTEM
export interface GameDefinition {
  id: string;
  name: string;
  description: string;
  entryPoint: string;
  version: string;
  isEnabled: boolean;
  supportsOffline: boolean;
  artworkUrl: string;
}

export interface GameProgress {
  id: string;
  userId: string;
  gameId: string;
  currentLevel: number;
  highestLevel: number;
  totalXP: number;
  bestScore: number;
  completedLevels: number[];
  updatedAt: string;
}

// SUBSCRIPTION
export type SubscriptionStatus =
  | "free"
  | "trial"
  | "active"
  | "expired"
  | "cancelled"
  | "pending";

export interface UserSubscription {
  id: string;
  userId: string;
  planId: string;
  status: SubscriptionStatus;
  startsAt?: string;
  expiresAt?: string;
  paymentReference?: string;
}

// OFFLINE SYNCHRONIZATION
export type SyncStatus =
  | "pending"
  | "syncing"
  | "synced"
  | "failed"
  | "conflict";

export interface SyncRecord {
  id: string;
  userId: string;
  entityType:
    | "typing-session"
    | "game-progress"
    | "achievement";
  entityId: string;
  status: SyncStatus;
  createdAt: string;
  syncedAt?: string;
  retryCount: number;
}

// REWARDS AND ACHIEVEMENTS
export interface UserAchievement {
  id: string;
  userId: string;
  achievementId: string;
  unlockedAt: string;
  xpEarned: number;
}

// PLATFORM FEEDBACK
export interface UserFeedback {
  id: string;
  userId: string;
  category: string;
  message: string;
  createdAt: string;
  status: "open" | "reviewing" | "resolved";
}
