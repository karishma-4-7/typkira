
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BookOpen, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

import {
  analyzeTyping,
  calculateGrossWpm,
  calculateWpm,
  splitCharacters,
} from "./engine/typingEngine";

import {
  buildTimedPracticeText,
  getPracticePassages,
  type PassageDifficulty,
  type PracticeMode,
  type TypingLanguage,
} from "./data/passages";

import {
  getPersonalBest,
  getTypingHistory,
  getTypingStatistics,
  saveTypingSession,
  type TypingSessionRecord,
} from "./history/typingHistory";

import "./TypingPractice.css";
import TypingDailyGoal from "./components/TypingDailyGoal";
import { useAppStore } from "../../app/store";
import { enqueueAccountSyncOperation } from "../../app/offlineSyncQueue";
import { useAuth } from "../account/useAuth";
import { api, jsonBody } from "../../api/client";
import {
  isPracticeInputAllowed,
  shouldBlockDeletionInputType,
  shouldBlockDeletionKey,
  type PracticeFocus,
  type PracticeRules,
} from "./practiceRules";
type Duration = number;

const DURATIONS: Duration[] = [30, 60, 120, 180, 300];

const DIFFICULTIES: {
  value: PassageDifficulty;
  label: string;
}[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

const PRACTICE_SOURCE_COLLECTIONS = [
  "General Knowledge",
  "Science & Nature",
  "Technology & Society",
  "History & Culture",
  "Work & Society",
] as const;

type PracticeSourceCollection = (typeof PRACTICE_SOURCE_COLLECTIONS)[number];

interface ExternalPracticePassage {
  title: string;
  language: TypingLanguage;
  content: string;
  source: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
}

export default function TypingPractice() {
  const { user } = useAuth();
  const [language, setLanguage] =
    useState<TypingLanguage>("english");

  const [difficulty, setDifficulty] =
    useState<PassageDifficulty>("beginner");
  const [practiceMode, setPracticeMode] = useState<PracticeMode>("mixed");
  const [customText, setCustomText] = useState("");
  const [sourceCollection, setSourceCollection] = useState<PracticeSourceCollection>("General Knowledge");
  const [sourceTopic, setSourceTopic] = useState("");
  const [externalPassages, setExternalPassages] = useState<ExternalPracticePassage[]>([]);
  const [fetchingExternalPassage, setFetchingExternalPassage] = useState(false);
  const [externalPassageMessage, setExternalPassageMessage] = useState("");

  const [duration, setDuration] = useState<Duration>(60);
  const [customDuration, setCustomDuration] = useState("60");
  const [practiceRules, setPracticeRules] = useState<PracticeRules>({
    allowBackspace: true,
    allowDelete: true,
    highlightErrors: true,
    focus: "balanced",
  });
  const [passageIndex, setPassageIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [continuation, setContinuation] = useState({ key: "", text: "", nextIndex: 0 });

  const [history, setHistory] = useState<TypingSessionRecord[]>(
    () => getTypingHistory()
  );

  const [personalBest, setPersonalBest] =
    useState<TypingSessionRecord | null>(
      () => getPersonalBest()
    );

  const [statistics, setStatistics] = useState(
    () => getTypingStatistics()
  );
  const [sessionSaved, setSessionSaved] = useState(false);
  const recordAppSession = useAppStore((state) => state.recordSession);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastAcceptedTypedRef = useRef("");
  const startedAtRef = useRef<number | null>(null);
  const savedSessionRef = useRef(false);

  const passages = useMemo(() => {
    const localPassages = getPracticePassages(language, difficulty, practiceMode);
    const supportsExternalPassages = ["mixed", "paragraphs", "sentences", "exam"].includes(practiceMode);
    if (!supportsExternalPassages) return localPassages;
    const externalCategory = practiceMode === "exam" ? "exam" : practiceMode === "sentences" ? "sentences" : "paragraphs";
    const freshPassages = externalPassages
      .filter((passage) => passage.language === language)
      .map((passage) => ({
        id: `external-${passage.sourceUrl}`,
        title: passage.title,
        language,
        difficulty,
        category: externalCategory as "exam" | "sentences" | "paragraphs",
        text: passage.content,
        targetWpm: difficulty === "beginner" ? 20 : difficulty === "intermediate" ? 35 : 50,
        estimatedMinutes: 2,
        tags: ["external-source", "wikipedia"],
        source: passage.source,
        sourceUrl: passage.sourceUrl,
        license: passage.license,
        licenseUrl: passage.licenseUrl,
      }));
    return [...localPassages, ...freshPassages];
  }, [language, difficulty, practiceMode, externalPassages]);

  const selectedPassage = useMemo(
    () => practiceMode === "custom"
      ? {
          id: "custom-practice-text",
          title: "Your Custom Text",
          language,
          difficulty,
          category: "paragraphs" as const,
          text: customText,
          targetWpm: 0,
          estimatedMinutes: 0,
          tags: ["custom"],
        }
      : passages[passageIndex],
    [practiceMode, language, difficulty, customText, passages, passageIndex],
  );
  const languageHistory = history.filter((session) => session.language === language);
  const measuredWpm = languageHistory.length
    ? languageHistory.reduce((sum, session) => sum + session.netWpm, 0) / languageHistory.length
    : selectedPassage?.targetWpm ?? 20;
  const timedPassagePlan = useMemo(
    () => buildTimedPracticeText(
      passages,
      passageIndex,
      duration,
      measuredWpm,
      practiceMode === "custom" ? customText : "",
    ),
    [passages, passageIndex, duration, measuredWpm, practiceMode, customText],
  );
  const continuationKey = `${duration}:${passageIndex}:${practiceMode}:${language}:${difficulty}:${timedPassagePlan.text}`;
  const continuationText = continuation.key === continuationKey ? continuation.text : "";
  const passage = selectedPassage
    ? `${timedPassagePlan.text}${continuationText ? `\n\n${continuationText}` : ""}`
    : "";
  const customTextReady = practiceMode !== "custom" || splitCharacters(customText.trim()).length >= 20;

  const expectedCharacters = useMemo(
    () => splitCharacters(passage),
    [passage]
  );

  const typedCharacters = useMemo(
    () => splitCharacters(typed),
    [typed]
  );

  const analysis = useMemo(
    () => analyzeTyping(passage, typed),
    [passage, typed]
  );

  const liveNetWpm = calculateWpm(
    analysis.correctCharacters,
    elapsedSeconds
  );

  const liveGrossWpm = calculateGrossWpm(
    analysis.totalTypedCharacters,
    elapsedSeconds
  );

  useEffect(() => {
    history
      .slice()
      .reverse()
      .forEach((session) => {
        recordAppSession({
          id: session.id,
          date: session.completedAt,
          wpm: session.netWpm,
          accuracy: session.accuracy,
          duration: session.elapsedSeconds,
        });
      });
  }, [history, recordAppSession]);

  useEffect(() => {
    const refreshFromStorage = (event: Event) => {
      setHistory(getTypingHistory());
      setPersonalBest(getPersonalBest());
      setStatistics(getTypingStatistics());
      const detail = (event as CustomEvent<{ passageId: string; saved?: boolean }>).detail;
      if (detail) {
        setSessionSaved(detail.saved ?? detail.passageId === selectedPassage?.id);
      }
    };

    window.addEventListener("typing-platform-history-updated", refreshFromStorage);
    window.addEventListener("typeforge-account-scope-changed", refreshFromStorage);
    window.addEventListener("storage", refreshFromStorage);
    return () => {
      window.removeEventListener("typing-platform-history-updated", refreshFromStorage);
      window.removeEventListener("typeforge-account-scope-changed", refreshFromStorage);
      window.removeEventListener("storage", refreshFromStorage);
    };
  }, [selectedPassage?.id]);

  const resetTest = useCallback(
    (nextDuration: Duration = duration) => {
      setDuration(nextDuration);
      setSecondsLeft(nextDuration);
      setElapsedSeconds(0);
      setTyped("");
      lastAcceptedTypedRef.current = "";
      setStarted(false);
      setFinished(false);
      setContinuation({ key: "", text: "", nextIndex: 0 });
      setSessionSaved(false);
      startedAtRef.current = null;
      savedSessionRef.current = false;
    },
    [duration]
  );

  const changeLanguage = (nextLanguage: TypingLanguage) => {
    setLanguage(nextLanguage);
    setDifficulty("beginner");
    setPassageIndex(0);
    resetTest();
  };

  const changeDifficulty = (
    nextDifficulty: PassageDifficulty
  ) => {
    setDifficulty(nextDifficulty);
    setPassageIndex(0);
    resetTest();
  };

  const changePracticeMode = (nextMode: PracticeMode) => {
    setPracticeMode(nextMode);
    setPassageIndex(0);
    if (nextMode === "code" && language !== "english") {
      setLanguage("english");
    }
    resetTest();
  };

  const fetchExternalPassage = async () => {
    if (fetchingExternalPassage || started || finished) return;
    setFetchingExternalPassage(true);
    setExternalPassageMessage("");
    try {
      const result = await api<{ passage: ExternalPracticePassage }>("/api/practice/passages/fetch-topic", {
        method: "POST",
        body: jsonBody({
          language,
          collection: sourceCollection,
          topic: sourceTopic.trim(),
          excludeSourceUrls: externalPassages
            .filter((passage) => passage.language === language)
            .slice(-100)
            .map((passage) => passage.sourceUrl),
        }),
      });
      setExternalPassages((current) => [...current, result.passage]);
      setPassageIndex(getPracticePassages(language, difficulty, practiceMode).length + externalPassages.filter((passage) => passage.language === language).length);
      resetTest();
    } catch (cause) {
      setExternalPassageMessage(cause instanceof Error ? cause.message : "Could not load a fresh passage. Try again or choose a built-in passage.");
    } finally {
      setFetchingExternalPassage(false);
    }
  };

  const nextPassage = () => {
    if (passages.length <= 1) {
      resetTest();
      return;
    }

    setPassageIndex(
      (current) => (current + 1) % passages.length
    );

    resetTest();
  };

  useEffect(() => {
    if (!started || finished) return;

    const timer = window.setInterval(() => {
      const start = startedAtRef.current;

      if (start === null) return;

      const elapsed = Math.min(
        duration,
        (Date.now() - start) / 1000
      );

      setElapsedSeconds(elapsed);

      const remaining = Math.max(
        0,
        duration - Math.floor(elapsed)
      );

      setSecondsLeft(remaining);

      if (elapsed >= duration) {
        setElapsedSeconds(duration);
        setSecondsLeft(0);
        setStarted(false);
        setFinished(true);
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [started, finished, duration]);

  // Save each completed session once.
  useEffect(() => {
    if (
      !finished ||
      savedSessionRef.current ||
      !selectedPassage ||
      startedAtRef.current === null
    ) {
      return;
    }

    savedSessionRef.current = true;

    const saved = saveTypingSession({
      language,
      difficulty,
      passageId: selectedPassage.id,
      passageTitle: selectedPassage.title,
      durationSeconds: duration,
      elapsedSeconds: Math.min(
        duration,
        Math.max(0, elapsedSeconds)
      ),
      netWpm: calculateWpm(
        analysis.correctCharacters,
        elapsedSeconds
      ),
      grossWpm: calculateGrossWpm(
        analysis.totalTypedCharacters,
        elapsedSeconds
      ),
      accuracy: analysis.accuracy,
      correctCharacters: analysis.correctCharacters,
      incorrectCharacters: analysis.incorrectCharacters,
      totalTypedCharacters: analysis.totalTypedCharacters,
      mode: "practice",
    });

    if (saved) {
      recordAppSession({ id: saved.id, date: saved.completedAt, wpm: saved.netWpm, accuracy: saved.accuracy, duration: Math.max(1, Math.floor(saved.elapsedSeconds)) });
      if (user?.id) {
        void enqueueAccountSyncOperation(user.id, "typing-session", saved as unknown as Record<string, unknown>, saved.id);
      }
    }

    if (!saved) {
      window.dispatchEvent(
        new CustomEvent("typing-platform-history-updated", {
          detail: { passageId: selectedPassage.id, saved: false },
        })
      );
    }
  }, [
    finished,
    selectedPassage,
    language,
    difficulty,
    duration,
    elapsedSeconds,
    analysis,
    user?.id,
    recordAppSession,
  ]);

  const handleTyping = (value: string, composing = false) => {
    if (finished) return;

    const characters = splitCharacters(value);

    if (!composing && characters.length > expectedCharacters.length) {
      setTyped(lastAcceptedTypedRef.current);
      return;
    }
    if (!composing && !isPracticeInputAllowed(value, passage, practiceRules.focus)) {
      setTyped(lastAcceptedTypedRef.current);
      return;
    }

    if (!started && characters.length > 0) {
      startedAtRef.current = Date.now();
      setStarted(true);
    }

    setTyped(value);
    if (!composing) lastAcceptedTypedRef.current = value;
    if (!composing && characters.length === expectedCharacters.length && expectedCharacters.length > 0) {
      const continuationIndex = continuation.key === continuationKey
        ? continuation.nextIndex
        : timedPassagePlan.nextIndex;
      const nextText = buildTimedPracticeText(
        passages,
        continuationIndex,
        duration,
        measuredWpm,
        practiceMode === "custom" ? customText : "",
      );
      if (nextText.text) {
        const currentText = continuation.key === continuationKey ? continuation.text : "";
        setContinuation({
          key: continuationKey,
          text: currentText ? `${currentText}\n\n${nextText.text}` : nextText.text,
          nextIndex: nextText.nextIndex,
        });
      }
    }
  };

  const resultNetWpm = calculateWpm(
    analysis.correctCharacters,
    elapsedSeconds
  );

  const resultGrossWpm = calculateGrossWpm(
    analysis.totalTypedCharacters,
    elapsedSeconds
  );

  const displayedNetWpm = finished
    ? resultNetWpm
    : liveNetWpm;

  const displayedGrossWpm = finished
    ? resultGrossWpm
    : liveGrossWpm;
  const canFetchExternalPassage = ["mixed", "paragraphs", "sentences", "exam"].includes(practiceMode);

  return (
    <main className="typing-practice">
      <header className="typing-header">
        <div>
          <p className="typing-eyebrow">TRAINING STUDIO</p>
          <h1>Typing Practice</h1>
          <p className="typing-subtitle">
            Build accuracy first. Speed follows with consistent
            practice.
          </p>
        </div>

        <div className="typing-header-actions">
          <Link className="typing-lesson-link" to="/lessons">
            <BookOpen size={16} />
            <span>New to typing? Start with lessons</span>
            <ArrowUpRight size={15} />
          </Link>
          <div className="typing-live-pill">
            <span className="typing-live-dot" />
            {language === "english" ? "English practice" : "हिंदी अभ्यास"}
          </div>
        </div>
      </header>

      <section className="typing-mode-panel">
        <div>
          <label
            htmlFor="typing-mode"
            className="typing-section-label"
          >
            PRACTICE MODE
          </label>

          <select
            className="typing-select"
            id="typing-mode"
            value={practiceMode}
            disabled={started || finished}
            onChange={(event) => changePracticeMode(event.target.value as PracticeMode)}
          >
            <option value="mixed">Mixed practice</option>
            <option value="paragraphs">Paragraphs</option>
            <option value="sentences">Sentences</option>
            <option value="words">Word drills</option>
            <option value="numbers">Numbers & data entry</option>
            <option value="exam">Exam-style practice</option>
            <option value="code">Code typing · English</option>
            <option value="custom">Custom text</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="typing-language"
            className="typing-section-label"
          >
            LANGUAGE
          </label>

          <select
            className="typing-select"
            id="typing-language"
            value={language}
            disabled={started || finished || practiceMode === "code"}
            onChange={(event) =>
              changeLanguage(
                event.target.value as TypingLanguage
              )
            }
          >
            <option value="english">English</option>
            <option value="hindi">हिंदी</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="typing-difficulty"
            className="typing-section-label"
          >
            DIFFICULTY
          </label>

          <select
            className="typing-select"
            id="typing-difficulty"
            value={difficulty}
            disabled={started || finished}
            onChange={(event) =>
              changeDifficulty(
                event.target.value as PassageDifficulty
              )
            }
          >
            {DIFFICULTIES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="typing-section-label">
            TEST DURATION
          </span>

          <div className="typing-duration-options">
            {DURATIONS.map((value) => (
              <button
                key={value}
                type="button"
                className={
                  duration === value
                    ? "duration-btn active"
                    : "duration-btn"
                }
                disabled={started || finished}
                onClick={() => { setCustomDuration(String(value)); resetTest(value); }}
              >
                {value === 30 ? "30s" : `${value / 60}m`}
              </button>
            ))}
          </div>
          <label className="typing-custom-duration" htmlFor="custom-duration">
            <span>Custom seconds</span>
            <input
              id="custom-duration"
              type="number"
              inputMode="numeric"
              min={30}
              max={1800}
              step={15}
              value={customDuration}
              disabled={started || finished}
              onChange={(event) => {
                const value = event.target.value;
                setCustomDuration(value);
                const seconds = Number(value);
                if (/^\d+$/u.test(value) && seconds >= 30 && seconds <= 1800) {
                  resetTest(seconds);
                }
              }}
              aria-describedby="custom-duration-help"
            />
            <small id="custom-duration-help">30 to 1,800 seconds</small>
          </label>
        </div>

        <div className="typing-mode-note">
          {started
            ? "Test in progress"
            : finished
              ? "Test completed"
              : "Ready when you are"}
        </div>
      </section>

      <section className="typing-rules-panel" aria-labelledby="typing-rules-title">
        <div className="typing-rules-heading">
          <div>
            <span className="typing-section-label">PRACTICE PREFERENCES</span>
            <h2 id="typing-rules-title">Typing rules</h2>
          </div>
          <p>These choices apply to practice only. Official-style exam attempts use their published rules.</p>
        </div>
        <div className="typing-rules-controls">
          <label className="typing-rule-toggle">
            <input type="checkbox" checked={practiceRules.allowBackspace} disabled={started || finished} onChange={(event) => setPracticeRules((current) => ({ ...current, allowBackspace: event.target.checked }))} />
            <span><strong>Allow Backspace</strong><small>Move back and correct earlier typing.</small></span>
          </label>
          <label className="typing-rule-toggle">
            <input type="checkbox" checked={practiceRules.allowDelete} disabled={started || finished} onChange={(event) => setPracticeRules((current) => ({ ...current, allowDelete: event.target.checked }))} />
            <span><strong>Allow Delete</strong><small>Remove text ahead of the cursor.</small></span>
          </label>
          <label className="typing-rule-toggle">
            <input type="checkbox" checked={practiceRules.highlightErrors} disabled={started || finished} onChange={(event) => setPracticeRules((current) => ({ ...current, highlightErrors: event.target.checked }))} />
            <span><strong>Highlight errors</strong><small>Mark mismatched characters in the passage.</small></span>
          </label>
          <label className="typing-focus-select" htmlFor="typing-focus">
            <span><strong>Practice focus</strong><small>Choose how mistakes affect your typing.</small></span>
            <select id="typing-focus" className="typing-select" value={practiceRules.focus} disabled={started || finished} onChange={(event) => setPracticeRules((current) => ({ ...current, focus: event.target.value as PracticeFocus }))}>
              <option value="balanced">Balanced · errors are allowed and counted</option>
              <option value="accuracy">Accuracy · incorrect input is rejected</option>
              <option value="speed">Speed · keep typing and watch your pace</option>
            </select>
          </label>
        </div>
      </section>

      <section
        className="typing-stats-grid"
        aria-live="polite"
      >
        <article className="typing-stat-card">
          <span>{practiceRules.focus === "speed" ? "GROSS WPM" : "NET WPM"}</span>
          <strong>{practiceRules.focus === "speed" ? displayedGrossWpm : displayedNetWpm}</strong>
          <small>{practiceRules.focus === "speed" ? "Raw typing pace" : "Correct characters"}</small>
        </article>

        <article className="typing-stat-card">
          <span>ACCURACY</span>
          <strong>{analysis.accuracy}%</strong>
          <small>Character accuracy</small>
        </article>

        <article className="typing-stat-card">
          <span>ERRORS</span>
          <strong>{analysis.incorrectCharacters}</strong>
          <small>Incorrect characters</small>
        </article>

        <article className="typing-stat-card">
          <span>TIME LEFT</span>
          <strong>{secondsLeft}s</strong>
          <small>{duration}-second test</small>
        </article>
      </section>

      <section className="typing-workspace">
        {practiceMode === "custom" && (
          <label className="typing-custom-field">
            <span className="typing-section-label">YOUR PRACTICE TEXT · AT LEAST 20 CHARACTERS</span>
            <textarea
              className="typing-input"
              value={customText}
              maxLength={5000}
              disabled={started || finished}
              onChange={(event) => setCustomText(event.target.value)}
              spellCheck={false}
              placeholder="Paste or type text you want to practise..."
            />
          </label>
        )}

        {canFetchExternalPassage && (
          <div className="typing-source-tools">
            <label htmlFor="typing-source-collection">
              <span className="typing-section-label">TOPIC COLLECTION</span>
              <select
                id="typing-source-collection"
                className="typing-select"
                value={sourceCollection}
                disabled={started || finished || fetchingExternalPassage}
                onChange={(event) => setSourceCollection(event.target.value as PracticeSourceCollection)}
              >
                {PRACTICE_SOURCE_COLLECTIONS.map((collection) => <option key={collection} value={collection}>{collection}</option>)}
              </select>
            </label>
            <label htmlFor="typing-source-topic">
              <span className="typing-section-label">SEARCH A TOPIC</span>
              <input
                id="typing-source-topic"
                className="typing-select"
                type="search"
                maxLength={120}
                value={sourceTopic}
                disabled={started || finished || fetchingExternalPassage}
                onChange={(event) => setSourceTopic(event.target.value)}
                placeholder="e.g. space, Indian history, renewable energy"
              />
            </label>
            <button
              type="button"
              className="typing-secondary-btn typing-fetch-source-btn"
              disabled={started || finished || fetchingExternalPassage}
              onClick={() => void fetchExternalPassage()}
            >
                {fetchingExternalPassage ? "Finding passage…" : "Add another fresh passage"}
            </button>
            {externalPassageMessage && <p className="typing-source-message" role="status">{externalPassageMessage}</p>}
          </div>
        )}

        <div className="typing-passage-top">
          <div>
            <span className="typing-section-label">
            {selectedPassage?.title ?? "PRACTICE PASSAGE"}
            </span>
            {practiceMode === "exam" && <p className="typing-practice-source-note">Exam-style practice material, not an official examination paper.</p>}
            {selectedPassage?.sourceUrl && (
              <p className="typing-passage-attribution">
                Source: <a href={selectedPassage.sourceUrl} target="_blank" rel="noreferrer">{selectedPassage.title}</a>
                {" · "}<a href={selectedPassage.licenseUrl || "https://creativecommons.org/licenses/by-sa/4.0/"} target="_blank" rel="noreferrer">{selectedPassage.license || "CC BY-SA"}</a>
              </p>
            )}
            <p>
              Type the text below as accurately as possible.
            </p>
          </div>

          <div className="typing-passage-status">
            {practiceMode !== "custom" && <span className="typing-passage-count">Passage {passageIndex + 1} of {passages.length}</span>}
            <span className="typing-progress-label">{analysis.progress}% complete</span>
          </div>
        </div>

        <div
          className="typing-progress-track"
          role="progressbar"
          aria-label="Passage progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={analysis.progress}
        >
          <div
            className="typing-progress-fill"
            style={{ width: `${analysis.progress}%` }}
          />
        </div>

        <div
          className="typing-passage"
          aria-label="Text to type"
          onClick={() => inputRef.current?.focus()}
        >
          {expectedCharacters.map((character, index) => {
            let state = "pending";

            if (index < typedCharacters.length) {
              state =
                typedCharacters[index] === character
                  ? "correct"
                  : practiceRules.highlightErrors ? "incorrect" : "entered";
            } else if (
              index === typedCharacters.length &&
              !finished
            ) {
              state = "current";
            }

            return (
              <span
                className={`typing-character ${state}`}
                key={`${index}-${character}`}
              >
                {character === " " ? "\u00a0" : character}
              </span>
            );
          })}
        </div>

        <label
          className="typing-input-label"
          htmlFor="typing-input"
        >
          YOUR TYPING AREA
        </label>

        <textarea
          ref={inputRef}
          id="typing-input"
          className="typing-input"
          value={typed}
          onChange={(event) => handleTyping(event.target.value, (event.nativeEvent as InputEvent).isComposing)}
          onCompositionEnd={(event) => handleTyping(event.currentTarget.value)}
          onBeforeInput={(event) => {
            const inputType = (event.nativeEvent as InputEvent).inputType;
            if (shouldBlockDeletionInputType(inputType, practiceRules)) event.preventDefault();
          }}
          onKeyDown={(event) => {
            if (shouldBlockDeletionKey(event.key, practiceRules)) event.preventDefault();
          }}
          disabled={finished || !customTextReady}
          placeholder={
            finished
              ? "Test complete. Start a new test to continue."
              : !customTextReady
                ? "Add at least 20 characters to your custom text first."
                : "Click here and start typing the passage..."
          }
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          aria-describedby="typing-input-help"
        />

        <p
          id="typing-input-help"
          className="typing-input-help"
        >
          {analysis.remainingCharacters} characters remaining
          {" · "}Spaces count as characters.
        </p>

        {finished && (
          <div className="typing-result-panel" role="status">
            <div>
              <span className="typing-section-label">
                TEST SUMMARY
              </span>

              <h2>Practice complete!</h2>

              <p>
                You typed {analysis.totalTypedCharacters} characters
                with {analysis.incorrectCharacters} errors.
              </p>
            </div>

            <div className="typing-result-numbers">
              <div>
                <strong>{resultNetWpm}</strong>
                <span>Net WPM</span>
              </div>

              <div>
                <strong>{resultGrossWpm}</strong>
                <span>Gross WPM</span>
              </div>

              <div>
                <strong>{analysis.accuracy}%</strong>
                <span>Accuracy</span>
              </div>
            </div>

            <p>
              {sessionSaved
                ? "Your session has been saved in this browser."
                : "This session could not be saved. Check browser storage availability."}
            </p>
          </div>
        )}

        <div className="typing-actions">
          <button
            type="button"
            className="typing-primary-btn"
            onClick={() => {
              resetTest();
              window.setTimeout(
                () => inputRef.current?.focus(),
                0
              );
            }}
          >
            {finished ? "Try Again" : "Restart Test"}
          </button>

          <button
            type="button"
            className="typing-secondary-btn"
            onClick={() => {
              nextPassage();
              window.setTimeout(
                () => inputRef.current?.focus(),
                0
              );
            }}
          >
            New Passage
          </button>

          <span className="typing-action-hint">
            Gross WPM: {displayedGrossWpm}
          </span>
        </div>
      </section>

      <section className="typing-history-summary">
        <h2>Your Practice Statistics</h2>

        <div className="typing-stats-grid">
          <article className="typing-stat-card">
            <span>SAVED SESSIONS</span>
            <strong>{statistics.totalSessions}</strong>
          </article>

          <article className="typing-stat-card">
            <span>AVERAGE NET WPM</span>
            <strong>{statistics.averageNetWpm}</strong>
          </article>

          <article className="typing-stat-card">
            <span>AVERAGE ACCURACY</span>
            <strong>{statistics.averageAccuracy}%</strong>
          </article>

          <article className="typing-stat-card">
            <span>PERSONAL BEST</span>
            <strong>
              {personalBest?.netWpm ?? 0} WPM
            </strong>
          </article>
        </div>

        <h3>Recent Sessions</h3>

        {history.length === 0 ? (
          <p>
            No saved sessions yet. Complete your first typing test
            to start tracking progress.
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th align="left">Passage</th>
                  <th align="left">Language</th>
                  <th align="left">Net WPM</th>
                  <th align="left">Accuracy</th>
                  <th align="left">Date</th>
                </tr>
              </thead>

              <tbody>
                {history.slice(0, 10).map((session) => (
                  <tr key={session.id}>
                    <td>{session.passageTitle}</td>
                    <td>
                      {session.language === "english"
                        ? "English"
                        : "हिंदी"}
                    </td>
                    <td>{session.netWpm}</td>
                    <td>{session.accuracy}%</td>
                    <td>
                      {new Date(
                        session.completedAt
                      ).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <footer className="typing-footer-note">
        <strong>Training tip</strong>
        <span>
          Keep your hands relaxed and focus on accuracy before
          increasing speed.
        </span>
      </footer>
      <TypingDailyGoal elapsedSeconds={elapsedSeconds} />
    </main>
  );
}
