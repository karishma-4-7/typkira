
import { useEffect, useId, useMemo, useRef, useState } from "react";
import "./TypingLessonExercise.css";

interface TypingLessonExerciseProps {
  title?: string;
  text?: string;
  onComplete?: (result: TypingExerciseResult) => void;
}

export interface TypingExerciseResult {
  accuracy: number;
  grossWpm: number;
  netWpm: number;
  errors: number;
  correctCharacters: number;
  typedCharacters: number;
  elapsedSeconds: number;
}

const DEFAULT_TEXT =
  "Practice regularly to improve your typing speed and accuracy.";

function getCharacters(value: string): string[] {
  if (
    typeof Intl !== "undefined" &&
    "Segmenter" in Intl
  ) {
    const SegmenterConstructor = Intl.Segmenter;
    const segmenter = new SegmenterConstructor(undefined, {
      granularity: "grapheme",
    });

    return Array.from(
      segmenter.segment(value),
      (part) => part.segment,
    );
  }

  return Array.from(value);
}

function calculateResult(
  targetText: string,
  typedText: string,
  elapsedSeconds: number,
): TypingExerciseResult {
  const target = getCharacters(targetText);
  const typed = getCharacters(typedText);

  let correctCharacters = 0;
  let errors = 0;

  for (let index = 0; index < typed.length; index += 1) {
    if (
      index < target.length &&
      typed[index] === target[index]
    ) {
      correctCharacters += 1;
    } else {
      errors += 1;
    }
  }

  const accuracy =
    typed.length === 0
      ? 100
      : Math.round((correctCharacters / typed.length) * 100);

  const safeElapsed = Math.max(0, elapsedSeconds);
  const minutes = safeElapsed / 60;

  const grossWpm =
    minutes > 0
      ? Math.round(typed.length / 5 / minutes)
      : 0;

  const netWpm =
    minutes > 0
      ? Math.max(
          0,
          Math.round(correctCharacters / 5 / minutes),
        )
      : 0;

  return {
    accuracy,
    grossWpm,
    netWpm,
    errors,
    correctCharacters,
    typedCharacters: typed.length,
    elapsedSeconds: safeElapsed,
  };
}

export default function TypingLessonExercise({
  title = "Typing Practice",
  text = DEFAULT_TEXT,
  onComplete,
}: TypingLessonExerciseProps) {
  const inputId = useId();

  const [typedText, setTypedText] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);

  const startTimeRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const targetCharacters = useMemo(
    () => getCharacters(text),
    [text],
  );

  const typedCharacters = useMemo(
    () => getCharacters(typedText),
    [typedText],
  );

  const result = useMemo(
    () => calculateResult(text, typedText, elapsedSeconds),
    [text, typedText, elapsedSeconds],
  );

  const progress =
    targetCharacters.length === 0
      ? 0
      : Math.min(
          100,
          Math.round(
            (typedCharacters.length / targetCharacters.length) * 100,
          ),
        );

  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = elapsedSeconds % 60;

  // Timer uses the real start time to avoid interval drift.
  useEffect(() => {
    if (!started || finished) {
      return;
    }

    const timerId = window.setInterval(() => {
      const startTime = startTimeRef.current;

      if (startTime === null) {
        return;
      }

      setElapsedSeconds(
        Math.floor((Date.now() - startTime) / 1000),
      );
    }, 250);

    return () => window.clearInterval(timerId);
  }, [started, finished]);

  function completeExercise(value: string) {
    if (completedRef.current) {
      return;
    }

    completedRef.current = true;

    const elapsed =
      startTimeRef.current === null
        ? 0
        : Math.max(
            0,
            Math.floor(
              (Date.now() - startTimeRef.current) / 1000,
            ),
          );

    const finalResult = calculateResult(text, value, elapsed);

    setTypedText(value);
    setElapsedSeconds(elapsed);
    setStarted(false);
    setFinished(true);

    onComplete?.(finalResult);
  }

  function handleTyping(value: string) {
    if (completedRef.current) {
      return;
    }

    const characters = getCharacters(value);

    const limitedValue = characters
      .slice(0, targetCharacters.length)
      .join("");

    if (
      startTimeRef.current === null &&
      limitedValue.length > 0
    ) {
      startTimeRef.current = Date.now();
      setStarted(true);
    }

    setTypedText(limitedValue);

    if (
      targetCharacters.length > 0 &&
      getCharacters(limitedValue).length >= targetCharacters.length
    ) {
      completeExercise(limitedValue);
    }
  }

  function finishExercise() {
    if (completedRef.current || typedCharacters.length === 0) {
      return;
    }

    completeExercise(typedText);
  }

  function resetExercise() {
    completedRef.current = false;
    startTimeRef.current = null;

    setTypedText("");
    setElapsedSeconds(0);
    setStarted(false);
    setFinished(false);
  }

  return (
    <section className="typing-lesson-exercise">
      <header className="typing-exercise-heading">
        <div className="typing-exercise-title-group">
          <span className="typing-exercise-eyebrow">
            LESSON PRACTICE
          </span>

          <h2>{title}</h2>

          <p>
            Type the passage below and focus on accuracy first.
          </p>
        </div>

        <div
          className="typing-exercise-timer"
          role="timer"
          aria-label={`Elapsed time: ${minutes} minutes and ${seconds} seconds`}
        >
          <span className="typing-exercise-timer-dot" />
          <span>{String(minutes).padStart(2, "0")}</span>
          <span className="typing-exercise-timer-colon">:</span>
          <span>{String(seconds).padStart(2, "0")}</span>
        </div>
      </header>

      <div className="typing-exercise-stats">
        <div className="typing-exercise-stat">
          <span className="typing-exercise-stat-label">
            Accuracy
          </span>
          <strong>{result.accuracy}%</strong>
          <span className="typing-exercise-stat-note">
            Correct characters
          </span>
        </div>

        <div className="typing-exercise-stat">
          <span className="typing-exercise-stat-label">
            Net WPM
          </span>
          <strong>{result.netWpm}</strong>
          <span className="typing-exercise-stat-note">
            Effective speed
          </span>
        </div>

        <div className="typing-exercise-stat">
          <span className="typing-exercise-stat-label">
            Gross WPM
          </span>
          <strong>{result.grossWpm}</strong>
          <span className="typing-exercise-stat-note">
            Overall speed
          </span>
        </div>

        <div className="typing-exercise-stat">
          <span className="typing-exercise-stat-label">
            Errors
          </span>
          <strong className={result.errors > 0 ? "has-errors" : ""}>
            {result.errors}
          </strong>
          <span className="typing-exercise-stat-note">
            Incorrect characters
          </span>
        </div>
      </div>

      <div className="typing-exercise-progress">
        <div className="typing-exercise-progress-heading">
          <span>Passage progress</span>
          <strong>{progress}%</strong>
        </div>

        <div
          className="typing-exercise-progress-track"
          role="progressbar"
          aria-label="Passage progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <div
            className="typing-exercise-progress-fill"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="typing-target-text" aria-label="Text to type">
        {targetCharacters.map((character, index) => {
          let className = "pending";

          if (index < typedCharacters.length) {
            className =
              typedCharacters[index] === character
                ? "correct"
                : "incorrect";
          } else if (
            index === typedCharacters.length &&
            !finished
          ) {
            className = "current";
          }

          return (
            <span
              key={`${index}-${character}`}
              className={`typing-target-character ${className}`}
            >
              {character}
            </span>
          );
        })}
      </div>

      <label
        className="typing-exercise-input-label"
        htmlFor={inputId}
      >
        Your typing
      </label>

      <textarea
        id={inputId}
        className="typing-exercise-input"
        value={typedText}
        onChange={(event) => handleTyping(event.target.value)}
        placeholder="Start typing the displayed passage here..."
        disabled={finished || targetCharacters.length === 0}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-describedby={`${inputId}-hint`}
      />

      <p
        id={`${inputId}-hint`}
        className="typing-exercise-hint"
      >
        The timer starts with your first character. Green means
        correct, red means incorrect. You can finish early at any time.
      </p>

      <div className="typing-exercise-actions">
        <button
          type="button"
          className="typing-exercise-button primary"
          onClick={finishExercise}
          disabled={finished || typedCharacters.length === 0}
        >
          Finish exercise
        </button>

        <button
          type="button"
          className="typing-exercise-button secondary"
          onClick={resetExercise}
        >
          <span aria-hidden="true">↻</span>
          Restart
        </button>
      </div>

      {finished && (
        <div className="typing-exercise-result" role="status">
          <div
            className="typing-exercise-result-icon"
            aria-hidden="true"
          >
            ✓
          </div>

          <div className="typing-exercise-result-content">
            <h3>Exercise complete!</h3>

            <p>
              Accuracy: {result.accuracy}% · Net speed:{" "}
              {result.netWpm} WPM · Errors: {result.errors}
            </p>

            <p className="typing-exercise-result-note">
              Time: {minutes}m {seconds}s. Review the highlighted
              characters and practise again to improve.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
