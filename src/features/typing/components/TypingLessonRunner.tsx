
import { useState } from "react";
import TypingLessonExercise, {
  type TypingExerciseResult,
} from "./TypingLessonExercise";
import "./TypingLessonRunner.css";

interface TypingLessonRunnerProps {
  lessonId: string;
  title: string;
  onExit?: () => void;
  onComplete?: (result: TypingExerciseResult) => void;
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

const RESULT_STORAGE_KEY =
  "typing-platform-lesson-exercise-results-v1";

const EXERCISES: Record<string, ExerciseContent> = {
  posture: {
    text: "Sit comfortably and keep your hands relaxed while typing.",
    instruction:
      "Practise a comfortable posture and relaxed finger movements.",
  },
  "english-home-row": {
    text: "ask dad fall sad lass",
    instruction:
      "Focus on the English home row and use the correct fingers.",
  },
  "english-top-row": {
    text: "the quick brown fox jumps over",
    instruction:
      "Practise reaching the upper row while maintaining control.",
  },
  "english-bottom-row": {
    text: "zoo mix cave box name",
    instruction:
      "Practise lower-row letters slowly and accurately.",
  },
  "english-words": {
    text: "learn practice improve focus progress",
    instruction:
      "Type each word carefully before moving to the next.",
  },
  "english-sentences": {
    text: "Practice every day to improve your typing skills.",
    instruction:
      "Focus on spaces, capitalization and punctuation.",
  },
  "speed-accuracy": {
    text: "Steady practice builds speed and accuracy over time.",
    instruction:
      "Maintain a comfortable rhythm without rushing.",
  },
  "english-paragraph": {
    text:
      "Typing is a useful skill for learning and work. " +
      "Regular practice helps develop accuracy, rhythm and confidence. " +
      "Start at a comfortable pace and gradually improve your performance.",
    instruction:
      "Maintain accuracy throughout a longer passage.",
  },
  "hindi-keyboard": {
    text: "मेरा भारत महान है।",
    instruction:
      "Select the Hindi input method you want to practise with and type the displayed text.",
  },
  "hindi-words": {
    text: "भारत मेरा देश है।",
    instruction:
      "Choose a compatible Hindi input method and practise the displayed text.",
  },
  "hindi-sentences": {
    text: "नियमित अभ्यास से टाइपिंग में सुधार होता है।",
    instruction:
      "Pay attention to matras, spaces and combined characters.",
  },
  "exam-readiness": {
    text:
      "Computer skills are useful in many areas of modern education and work.",
    instruction:
      "This is a general practice passage, not an official exam passage. Follow your target exam's official requirements.",
  },
};

const DEFAULT_EXERCISE: ExerciseContent = {
  text: "Practice regularly to improve your typing speed and accuracy.",
  instruction:
    "Follow the lesson instructions and type carefully.",
};

function isValidResult(value: unknown): value is TypingExerciseResult {
  if (typeof value !== "object" || value === null) {
    return false;
  }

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
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(RESULT_STORAGE_KEY);

    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter((item): item is SavedLessonResult => {
      if (typeof item !== "object" || item === null) {
        return false;
      }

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

function saveLessonResult(
  lessonId: string,
  result: TypingExerciseResult,
): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    const record: SavedLessonResult = {
      lessonId,
      result,
      completedAt: new Date().toISOString(),
    };

    const previous = readSavedResults();

    window.localStorage.setItem(
      RESULT_STORAGE_KEY,
      JSON.stringify([...previous, record].slice(-200)),
    );

    return true;
  } catch {
    return false;
  }
}

export default function TypingLessonRunner({
  lessonId,
  title,
  onExit,
  onComplete,
}: TypingLessonRunnerProps) {
  const [lessonState, setLessonState] = useState<{
    lessonId: string;
    saved: boolean | null;
    latestResult: TypingExerciseResult | null;
  }>({ lessonId, saved: null, latestResult: null });
  const saved = lessonState.lessonId === lessonId ? lessonState.saved : null;
  const latestResult = lessonState.lessonId === lessonId
    ? lessonState.latestResult
    : null;

  const exercise = EXERCISES[lessonId] ?? DEFAULT_EXERCISE;

  function handleComplete(result: TypingExerciseResult) {
    const wasSaved = saveLessonResult(lessonId, result);
    setLessonState({ lessonId, saved: wasSaved, latestResult: result });

    onComplete?.(result);
  }

  return (
    <section className="typing-lesson-runner">
      <header className="lesson-runner-header">
        <div className="lesson-runner-heading">
          <span className="lesson-runner-eyebrow">
            LESSON PRACTICE
          </span>

          <h2>{title}</h2>

          <p>{exercise.instruction}</p>
        </div>

        {onExit && (
          <button
            type="button"
            className="lesson-runner-exit"
            onClick={onExit}
          >
            Back to lessons
          </button>
        )}
      </header>

      <div className="lesson-runner-exercise">
        <TypingLessonExercise
          key={`${lessonId}:${exercise.text}`}
          title={title}
          text={exercise.text}
          onComplete={handleComplete}
        />
      </div>

      {latestResult && (
        <div
          className={`lesson-runner-status ${
            saved ? "success" : "warning"
          }`}
          role="status"
          aria-live="polite"
        >
          {saved
            ? "Your exercise result has been saved on this device."
            : "Your result is available for this session, but browser storage could not save it."}
        </div>
      )}
    </section>
  );
}
