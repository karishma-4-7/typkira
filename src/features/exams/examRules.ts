export type ExamBackspaceRule =
  | "allowed"
  | "disabled"
  | "current-word"
  | "last-two-words";

export type ExamLanguage = "english" | "hindi";
export type ExamSpeedMeasure = "wpm" | "kdph";

export interface ExamPreset {
  id: string;
  name: string;
  language: ExamLanguage;
  durationSeconds: number;
  targetSpeed: number;
  measure: ExamSpeedMeasure;
  verified: boolean;
  sourceUrl?: string;
}

export interface ExamPracticeConfig {
  id: string;
  name: string;
  language: ExamLanguage;
  durationSeconds: number;
  targetWpm: number;
  backspaceRule: ExamBackspaceRule;
  sourceLabel: string;
  sourceUrl?: string;
}

export const SSC_CHSL_2026_SOURCE =
  "https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_adv_chsle_2026.pdf";

export const AR_EXAMS_DIRECTORY =
  "https://www.artypingplatform.com/pages-home3/exams";

export const SSC_CHSL_2026_PRESETS: ExamPreset[] = [
  {
    id: "ssc-chsl-2026-ldc-jsa",
    name: "SSC CHSL 2026 · LDC / JSA Typing Test",
    language: "english",
    durationSeconds: 600,
    targetSpeed: 35,
    measure: "wpm",
    verified: true,
    sourceUrl: SSC_CHSL_2026_SOURCE,
  },
  {
    id: "ssc-chsl-2026-deo-a",
    name: "SSC CHSL 2026 · DEO / DEO Grade A · Part A",
    language: "english",
    durationSeconds: 900,
    targetSpeed: 15000,
    measure: "kdph",
    verified: true,
    sourceUrl: SSC_CHSL_2026_SOURCE,
  },
  {
    id: "ssc-chsl-2026-deo-b",
    name: "SSC CHSL 2026 · DEO / DEO Grade A · Part B",
    language: "english",
    durationSeconds: 900,
    targetSpeed: 8000,
    measure: "kdph",
    verified: true,
    sourceUrl: SSC_CHSL_2026_SOURCE,
  },
];

// AR's public directory shows these popular groups, but does not provide a
// public rules feed. Keep them explicitly unverified until an official notice
// and cycle-specific profile have been reviewed by an administrator.
export const AR_POPULAR_EXAM_GROUPS = [
  { id: "ahc", name: "AHC" },
  { id: "aiims", name: "AIIMS" },
  { id: "aphc", name: "APHC" },
  { id: "bsf", name: "BSF & All Forces HCM" },
  { id: "delhi-police", name: "Delhi Police" },
  { id: "dhc", name: "DHC" },
  { id: "mp-cpct", name: "MP CPCT" },
  { id: "mp-police", name: "MP Police" },
  { id: "mphc", name: "MPHC" },
  { id: "phhc", name: "PHHC" },
  { id: "rssb", name: "RSSB" },
  { id: "sci", name: "Supreme Court of India" },
  { id: "ssc-cgl", name: "SSC CGL" },
  { id: "ssc-chsl", name: "SSC CHSL · Other cycles/posts" },
  { id: "up-police", name: "UP Police" },
  { id: "upsssc", name: "UPSSSC" },
] as const;

export function backspaceRuleLabel(rule: ExamBackspaceRule): string {
  switch (rule) {
    case "allowed":
      return "Allowed";
    case "disabled":
      return "Disabled";
    case "current-word":
      return "Current word only";
    case "last-two-words":
      return "Current and previous word";
  }
}
