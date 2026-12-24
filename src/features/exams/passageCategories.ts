export const EXAM_PASSAGE_CATEGORIES = [
  "SSC & Central",
  "High Courts",
  "Railways & State",
  "Police & Defense",
  "Teaching & Boards",
] as const;

export type ExamPassageCategory = (typeof EXAM_PASSAGE_CATEGORIES)[number];
export type ExamPassageLanguage = "english" | "hindi";
export type ExamPassageDifficulty = "Moderate" | "Exam Standard" | "Hard";

export function inferExamPassageCategory(value: string): ExamPassageCategory {
  const text = value.toLowerCase();
  if (/police|defen[cs]e|force|bsf|crpf|cisf|army|constable|si\b/.test(text)) return "Police & Defense";
  if (/teach|teacher|ctet|tgt|pgt|board|school|education/.test(text)) return "Teaching & Boards";
  if (/high court|judicial|court|ahc|dhc|mphc|phhc|sci|judgement|steno/.test(text)) return "High Courts";
  if (/rail|rrb|ntpc|group d|state|cpct|rssb|upsssc|mppsc|state service/.test(text)) return "Railways & State";
  return "SSC & Central";
}

export interface ExamPracticePassage {
  id: string;
  title: string;
  language: ExamPassageLanguage;
  examCategory: ExamPassageCategory | "Other Categories";
  difficulty: ExamPassageDifficulty;
  wordCount: number;
  content: string;
  source: string;
  sourceUrl?: string | null;
}

export function passageWordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/u).length : 0;
}
