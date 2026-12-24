export type LanguageLayout = "english" | "mangal-inscript" | "krutidev-010";

export type ExamCategory =
  | "SSC & Central"
  | "Police & Defense"
  | "High Courts"
  | "Railways & State"
  | "Teaching & Boards";

export type BackspacePolicy = "Allowed" | "Disabled" | "Limited (Counted)";
export type ErrorRuleType = "ssc-5-percent" | "full-half-mistake" | "strict-95-accuracy" | "net-word-deduction";

export interface ExamConfig {
  id: string;
  name: string;
  shortName: string;
  conductingBody: string;
  category: ExamCategory;
  supportedLayouts: LanguageLayout[];
  defaultLayout: LanguageLayout;
  durationMinutes: number;
  targetSpeedWpm: number;
  hindiTargetWpm?: number;
  targetKeystrokes?: number;
  minAccuracyPercent: number;
  backspacePolicy: BackspacePolicy;
  wordHighlightAllowed: boolean;
  errorRule: ErrorRuleType;
  errorRuleLabel: string;
  interfaceStyle: "tcs-ion" | "nta" | "court-classic";
  popular?: boolean;
  description: string;
}

export interface LiveArenaRoom {
  id: string;
  title: string;
  examId: string;
  examName: string;
  layout: LanguageLayout;
  durationMinutes: number;
  passageId: string;
  difficulty: "Moderate" | "Exam Standard" | "Hard";
  isPrivate?: boolean;
  createdBy?: string;
}
