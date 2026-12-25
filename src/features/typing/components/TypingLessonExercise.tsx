import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Hand, RotateCcw } from "lucide-react";
import KeyboardHands from "./KeyboardHands";
import type { KeyboardLayoutMode } from "./keyboardLayouts";
import "./TypingLessonExercise.css";

interface TypingLessonExerciseProps {
  title?: string;
  text?: string;
  language?: KeyboardLayoutMode;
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

const DEFAULT_TEXT = "asdf jkl; asdf jkl;";

function getCharacters(value: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(value), (part) => part.segment);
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
    if (index < target.length && typed[index] === target[index]) {
      correctCharacters += 1;
    } else {
      errors += 1;
    }
  }

  const accuracy = typed.length === 0 ? 100 : Math.round((correctCharacters / typed.length) * 100);
  const safeElapsed = Math.max(0, elapsedSeconds);
  const minutes = safeElapsed / 60;
  const grossWpm = minutes > 0 ? Math.round(typed.length / 5 / minutes) : 0;
  const netWpm = minutes > 0 ? Math.max(0, Math.round(correctCharacters / 5 / minutes)) : 0;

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
  text = DEFAULT_TEXT,
  language = "english",
  onComplete,
}: TypingLessonExerciseProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const startTimeRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const [typedText, setTypedText] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [showHands, setShowHands] = useState(true);

  const targetCharacters = useMemo(() => getCharacters(text), [text]);
  const typedCharacters = useMemo(() => getCharacters(typedText), [typedText]);
  const result = useMemo(() => calculateResult(text, typedText, elapsedSeconds), [text, typedText, elapsedSeconds]);

  const progress =
    targetCharacters.length === 0
      ? 0
      : Math.min(100, Math.round((typedCharacters.length / targetCharacters.length) * 100));

  const nextChar = !finished ? targetCharacters[typedCharacters.length] : undefined;
  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = elapsedSeconds % 60;

  useEffect(() => {
    if (!started || finished) return;
    const timerId = window.setInterval(() => {
      if (startTimeRef.current === null) return;
      setElapsedSeconds(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 250);
    return () => window.clearInterval(timerId);
  }, [started, finished]);

  function completeExercise(value: string) {
    if (completedRef.current) return;
    completedRef.current = true;
    const elapsed =
      startTimeRef.current === null ? 0 : Math.max(0, Math.floor((Date.now() - startTimeRef.current) / 1000));
    const finalResult = calculateResult(text, value, elapsed);
    setTypedText(value);
    setElapsedSeconds(elapsed);
    setStarted(false);
    setFinished(true);
    onComplete?.(finalResult);
  }

  function handleTyping(value: string) {
    if (completedRef.current) return;
    const limitedValue = getCharacters(value).slice(0, targetCharacters.length).join("");
    if (startTimeRef.current === null && limitedValue.length > 0) {
      startTimeRef.current = Date.now();
      setStarted(true);
    }
    setTypedText(limitedValue);
    if (targetCharacters.length > 0 && getCharacters(limitedValue).length >= targetCharacters.length) {
      completeExercise(limitedValue);
    }
  }

  function resetExercise() {
    completedRef.current = false;
    startTimeRef.current = null;
    setTypedText("");
    setElapsedSeconds(0);
    setStarted(false);
    setFinished(false);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  return (
    <div className="le-root">
      {/* Slim inline metrics strip — zero nested cards */}
      <div className="le-stats" aria-live="polite">
        <div className="le-stat">
          <strong>{result.accuracy}%</strong>
          <span>Accuracy</span>
        </div>
        <div className="le-stat">
          <strong>{result.netWpm}</strong>
          <span>WPM</span>
        </div>
        <div className="le-stat">
          <strong className={result.errors > 0 ? "is-err" : ""}>{result.errors}</strong>
          <span>Errors</span>
        </div>
        <div className="le-stat">
          <strong>{minutes}:{String(seconds).padStart(2, "0")}</strong>
          <span>Time</span>
        </div>

        <div className="le-stat-actions">
          <button
            type="button"
            className={`le-chip-btn ${showHands ? "is-active" : ""}`}
            onClick={() => setShowHands((v) => !v)}
            aria-pressed={showHands}
          >
            <Hand size={14} />
            <span>Hands</span>
          </button>
          <button type="button" className="le-chip-btn" onClick={resetExercise}>
            <RotateCcw size={14} />
            <span>Restart</span>
          </button>
        </div>
      </div>

      <div className="le-progress" role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <div style={{ width: `${progress}%` }} />
      </div>

      {/* Large TypingClub-style target prompt */}
      <div
        className="le-prompt"
        aria-label="Text to type"
        onClick={() => inputRef.current?.focus()}
      >
        {targetCharacters.map((character, index) => {
          let cls = "pending";
          if (index < typedCharacters.length) {
            cls = typedCharacters[index] === character ? "correct" : "incorrect";
          } else if (index === typedCharacters.length && !finished) {
            cls = "current";
          }
          return (
            <span key={`${index}-${character}`} className={`le-ch ${cls}`}>
              {character === " " ? "\u00a0" : character}
            </span>
          );
        })}
      </div>

      <label htmlFor={inputId} className="sr-only">
        Type the prompt above
      </label>
      <textarea
        ref={inputRef}
        id={inputId}
        className="le-input"
        rows={1}
        value={typedText}
        onChange={(event) => handleTyping(event.target.value)}
        placeholder={finished ? "Lesson complete!" : "Start typing here…"}
        disabled={finished || targetCharacters.length === 0}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        autoFocus
      />

      {finished && (
        <div className="le-done" role="status">
          <div className="le-done-icon"><Check size={18} /></div>
          <div className="le-done-copy">
            <strong>Lesson complete</strong>
            <span>{result.accuracy}% accuracy · {result.netWpm} WPM · {result.errors} errors</span>
          </div>
          <button type="button" className="primary-button" onClick={resetExercise}>
            Practice again
          </button>
        </div>
      )}

      {/* Live interactive keyboard with translucent hands synced to the next letter */}
      <KeyboardHands
        layout={language}
        targetChar={nextChar}
        showHands={showHands}
      />
    </div>
  );
}
