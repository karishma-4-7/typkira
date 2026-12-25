import { useState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import TypingLessonExercise, {
  type TypingExerciseResult,
} from "./TypingLessonExercise";
import type { KeyboardLayoutMode } from "./keyboardLayouts";
import "./TypingLessonRunner.css";

interface TypingLessonRunnerProps {
  lessonId: string;
  title: string;
  language?: KeyboardLayoutMode;
  steps?: string[];
  completed?: boolean;
  onExit?: () => void;
  onComplete?: (result: TypingExerciseResult) => void;
  onMarkComplete?: () => void;
}

interface ExerciseContent {
  text: string;
  instruction: string;
}

interface SavedLessonResult {
  lessonId: string;
  result: TypingExerciseResult;
  completedAt: string;
}

const RESULT_STORAGE_KEY = "typing-platform-lesson-exercise-results-v1";

const EXERCISES: Record<string, ExerciseContent> = {
  posture: {
    text: "asdf jkl; asdf jkl; fjdk slal",
    instruction: "Rest fingers on A S D F and J K L ; with thumbs on Space.",
  },
  "english-home-row": {
    text: "ask dad fall sad lass flask glad half",
    instruction: "Return every finger back to the home row after each key.",
  },
  "english-top-row": {
    text: "quit were top you pipe type write rope",
    instruction: "Reach gently to the top row while keeping wrists relaxed.",
  },
  "english-bottom-row": {
    text: "zoo mix cave box name calm next van",
    instruction: "Curl downward cleanly for each bottom-row letter.",
  },
  "english-words": {
    text: "learn focus skill steady habit clean rhythm speed",
    instruction: "Type each word evenly without looking down at the keys.",
  },
  "english-sentences": {
    text: "Practice every day to build clean speed and accuracy.",
    instruction: "Use the opposite Shift key for capital letters.",
  },
  "speed-accuracy": {
    text: "Steady practice builds reliable speed and lasting accuracy over time.",
    instruction: "Keep a calm, consistent rhythm across the whole line.",
  },
  "english-paragraph": {
    text: "Typing is a useful skill for learning and work. Regular practice builds accuracy, rhythm, and confidence. Start at a comfortable pace and improve steadily.",
    instruction: "Look slightly ahead as you type to keep a smooth flow.",
  },
  "hindi-keyboard": {
    text: "मेरा भारत महान है।",
    instruction: "Switch your keyboard to Hindi (InScript / Mangal) and follow the key guide below.",
  },
  "hindi-words": {
    text: "भारत मेरा देश है।",
    instruction: "Type the consonant first, then the matra in Mangal InScript.",
  },
  "hindi-sentences": {
    text: "नियमित अभ्यास से टाइपिंग में सुधार होता है।",
    instruction: "Use Shift + . for Purna Viram (।).",
  },
  "exam-readiness": {
    text: "Consistent accuracy matters more than rushing through a timed typing examination.",
    instruction: "Keep errors low before pushing speed.",
  },
};

const DEFAULT_EXERCISE: ExerciseContent = {
  text: "Practice regularly to improve your typing speed and accuracy.",
  instruction: "Keep your eyes on the prompt and follow the finger guide.",
};

function isValidResult(value: unknown): value is TypingExerciseResult {
  if (typeof value !== "object" || value === null) return false;
  const result = value as Record<string, unknown>;
  const numericFields = [
    "accuracy",
    "grossWpm",
    "netWpm",
    "errors",
    "correctCharacters",
    "typedCharacters",
    "elapsedSeconds",
  ] as const;
  return numericFields.every(
    (field) =>
      typeof result[field] === "number" &&
      Number.isFinite(result[field]) &&
      (result[field] as number) >= 0,
  );
}

function readSavedResults(): SavedLessonResult[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RESULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SavedLessonResult => {
      if (typeof item !== "object" || item === null) return false;
      const record = item as Record<string, unknown>;
      return (
        typeof record.lessonId === "string" &&
        typeof record.completedAt === "string" &&
        !Number.isNaN(Date.parse(record.completedAt)) &&
        isValidResult(record.result)
      );
    });
  } catch {
    return [];
  }
}

function saveLessonResult(lessonId: string, result: TypingExerciseResult): boolean {
  if (typeof window === "undefined") return false;
  try {
    const record: SavedLessonResult = {
      lessonId,
      result,
      completedAt: new Date().toISOString(),
    };
    const previous = readSavedResults();
    window.localStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify([...previous, record].slice(-200)));
    return true;
  } catch {
    return false;
  }
}

export default function TypingLessonRunner({
  lessonId,
  title,
  language = "english",
  steps = [],
  completed = false,
  onExit,
  onComplete,
  onMarkComplete,
}: TypingLessonRunnerProps) {
  const [showTips, setShowTips] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const exercise = EXERCISES[lessonId] ?? DEFAULT_EXERCISE;

  function handleComplete(result: TypingExerciseResult) {
    const saved = saveLessonResult(lessonId, result);
    setSavedNotice(saved ? "Saved to your lesson progress." : "Completed.");
    onComplete?.(result);
  }

  return (
    <section className="lr-shell">
      <header className="lr-top">
        <div className="lr-top-left">
          {onExit && (
            <button type="button" className="lr-back" onClick={onExit}>
              <ArrowLeft size={16} />
              <span>Lessons</span>
            </button>
          )}
          <h1>{title}</h1>
          {completed && <CheckCircle2 size={17} className="lr-done-badge" aria-label="Completed" />}
        </div>

        <div className="lr-top-actions">
          {steps.length > 0 && (
            <button
              type="button"
              className={`lr-btn ${showTips ? "is-active" : ""}`}
              onClick={() => setShowTips((v) => !v)}
              aria-expanded={showTips}
            >
              Tips
            </button>
          )}
          {!completed && onMarkComplete && (
            <button type="button" className="lr-btn" onClick={onMarkComplete}>
              Mark done
            </button>
          )}
        </div>
      </header>

      <p className="lr-instruction">{exercise.instruction}</p>

      {showTips && steps.length > 0 && (
        <ol className="lr-tips">
          {steps.map((step, i) => (
            <li key={`${lessonId}-tip-${i}`}>{step}</li>
          ))}
        </ol>
      )}

      <TypingLessonExercise
        key={`${lessonId}:${exercise.text}`}
        text={exercise.text}
        language={language}
        onComplete={handleComplete}
      />

      {savedNotice && (
        <p className="lr-saved" role="status" aria-live="polite">
          {savedNotice}
        </p>
      )}
    </section>
  );
}
