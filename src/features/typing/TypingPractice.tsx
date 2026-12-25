import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowRight,
  BookOpen,
  FilePlus2,
  RotateCcw,
  Search,
  SkipForward,
  SlidersHorizontal,
} from "lucide-react";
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

const DIFFICULTIES: { value: PassageDifficulty; label: string }[] = [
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
  const [language, setLanguage] = useState<TypingLanguage>("english");
  const [difficulty, setDifficulty] = useState<PassageDifficulty>("beginner");
  const [practiceMode, setPracticeMode] = useState<PracticeMode>("mixed");
  const [customText, setCustomText] = useState("");
  const [sourceCollection, setSourceCollection] = useState<PracticeSourceCollection>("General Knowledge");
  const [sourceTopic, setSourceTopic] = useState("");
  const [externalPassages, setExternalPassages] = useState<ExternalPracticePassage[]>([]);
  const [fetchingExternalPassage, setFetchingExternalPassage] = useState(false);
  const [externalPassageMessage, setExternalPassageMessage] = useState("");

  const [rulesOpen, setRulesOpen] = useState(false);
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState("");
  const [customError, setCustomError] = useState("");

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

  const [history, setHistory] = useState<TypingSessionRecord[]>(() => getTypingHistory());
  const [personalBest, setPersonalBest] = useState<TypingSessionRecord | null>(() => getPersonalBest());
  const [statistics, setStatistics] = useState(() => getTypingStatistics());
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
    () =>
      practiceMode === "custom"
        ? {
            id: "custom-practice-text",
            title: "Custom Text",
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
    () =>
      buildTimedPracticeText(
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

  const expectedCharacters = useMemo(() => splitCharacters(passage), [passage]);
  const typedCharacters = useMemo(() => splitCharacters(typed), [typed]);
  const analysis = useMemo(() => analyzeTyping(passage, typed), [passage, typed]);

  const liveNetWpm = calculateWpm(analysis.correctCharacters, elapsedSeconds);
  const liveGrossWpm = calculateGrossWpm(analysis.totalTypedCharacters, elapsedSeconds);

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
    [duration],
  );

  const changeLanguage = (nextLanguage: TypingLanguage) => {
    setLanguage(nextLanguage);
    setDifficulty("beginner");
    setPassageIndex(0);
    resetTest();
  };

  const changeDifficulty = (nextDifficulty: PassageDifficulty) => {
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
            .filter((item) => item.language === language)
            .slice(-100)
            .map((item) => item.sourceUrl),
        }),
      });
      setExternalPassages((current) => [...current, result.passage]);
      setPassageIndex(
        getPracticePassages(language, difficulty, practiceMode).length +
          externalPassages.filter((item) => item.language === language).length,
      );
      resetTest();
      setTopicsOpen(false);
    } catch (cause) {
      setExternalPassageMessage(
        cause instanceof Error ? cause.message : "Could not load a passage. Try another topic or use built-in passages.",
      );
    } finally {
      setFetchingExternalPassage(false);
    }
  };

  const nextPassage = () => {
    if (passages.length <= 1) {
      resetTest();
      return;
    }
    setPassageIndex((current) => (current + 1) % passages.length);
    resetTest();
  };

  useEffect(() => {
    if (!started || finished) return;

    const timer = window.setInterval(() => {
      const start = startedAtRef.current;
      if (start === null) return;

      const elapsed = Math.min(duration, (Date.now() - start) / 1000);
      setElapsedSeconds(elapsed);
      setSecondsLeft(Math.max(0, duration - Math.floor(elapsed)));

      if (elapsed >= duration) {
        setElapsedSeconds(duration);
        setSecondsLeft(0);
        setStarted(false);
        setFinished(true);
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [started, finished, duration]);

  useEffect(() => {
    if (!finished || savedSessionRef.current || !selectedPassage || startedAtRef.current === null) {
      return;
    }

    savedSessionRef.current = true;
    const saved = saveTypingSession({
      language,
      difficulty,
      passageId: selectedPassage.id,
      passageTitle: selectedPassage.title,
      durationSeconds: duration,
      elapsedSeconds: Math.min(duration, Math.max(0, elapsedSeconds)),
      netWpm: calculateWpm(analysis.correctCharacters, elapsedSeconds),
      grossWpm: calculateGrossWpm(analysis.totalTypedCharacters, elapsedSeconds),
      accuracy: analysis.accuracy,
      correctCharacters: analysis.correctCharacters,
      incorrectCharacters: analysis.incorrectCharacters,
      totalTypedCharacters: analysis.totalTypedCharacters,
      mode: "practice",
    });

    if (saved) {
      recordAppSession({
        id: saved.id,
        date: saved.completedAt,
        wpm: saved.netWpm,
        accuracy: saved.accuracy,
        duration: Math.max(1, Math.floor(saved.elapsedSeconds)),
      });
      if (user?.id) {
        void enqueueAccountSyncOperation(user.id, "typing-session", saved as unknown as Record<string, unknown>, saved.id);
      }
    } else {
      window.dispatchEvent(
        new CustomEvent("typing-platform-history-updated", {
          detail: { passageId: selectedPassage.id, saved: false },
        }),
      );
    }
  }, [finished, selectedPassage, language, difficulty, duration, elapsedSeconds, analysis, user?.id, recordAppSession]);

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
      setRulesOpen(false);
    }

    setTyped(value);
    if (!composing) lastAcceptedTypedRef.current = value;
    if (!composing && characters.length === expectedCharacters.length && expectedCharacters.length > 0) {
      const continuationIndex = continuation.key === continuationKey ? continuation.nextIndex : timedPassagePlan.nextIndex;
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

  const resultNetWpm = calculateWpm(analysis.correctCharacters, elapsedSeconds);
  const resultGrossWpm = calculateGrossWpm(analysis.totalTypedCharacters, elapsedSeconds);
  const displayedNetWpm = finished ? resultNetWpm : liveNetWpm;
  const displayedGrossWpm = finished ? resultGrossWpm : liveGrossWpm;
  const canFetchExternalPassage = ["mixed", "paragraphs", "sentences", "exam"].includes(practiceMode);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return m > 0 ? `${m}:${String(s).padStart(2, "0")}` : `${s}s`;
  };

  return (
    <main className="tp-page">
      <header className="tp-top">
        <h1>Typing Practice</h1>
        <Link className="tp-learn-link" to="/lessons">
          <BookOpen size={15} />
          <span>Lessons</span>
          <ArrowRight size={14} />
        </Link>
      </header>

      {/* Single compact Monkeytype-style config bar */}
      <section className="tp-toolbar" aria-label="Practice settings">
        <div className="tp-seg" role="group" aria-label="Language">
          <button
            type="button"
            className={language === "english" ? "is-active" : ""}
            disabled={started || finished}
            onClick={() => changeLanguage("english")}
          >
            EN
          </button>
          <button
            type="button"
            className={language === "hindi" ? "is-active" : ""}
            disabled={started || finished || practiceMode === "code"}
            onClick={() => changeLanguage("hindi")}
          >
            हिंदी
          </button>
        </div>

        <span className="tp-sep" aria-hidden="true" />

        <select
          className="tp-select"
          aria-label="Practice mode"
          value={practiceMode}
          disabled={started || finished}
          onChange={(event) => changePracticeMode(event.target.value as PracticeMode)}
        >
          <option value="mixed">Mixed</option>
          <option value="paragraphs">Paragraphs</option>
          <option value="sentences">Sentences</option>
          <option value="words">Words</option>
          <option value="numbers">Numbers</option>
          <option value="exam">Exam style</option>
          <option value="code">Code (EN)</option>
          <option value="custom">Custom text</option>
        </select>

        <select
          className="tp-select"
          aria-label="Difficulty"
          value={difficulty}
          disabled={started || finished}
          onChange={(event) => changeDifficulty(event.target.value as PassageDifficulty)}
        >
          {DIFFICULTIES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>

        <span className="tp-sep" aria-hidden="true" />

        <div className="tp-seg" role="group" aria-label="Duration">
          {DURATIONS.map((value) => (
            <button
              key={value}
              type="button"
              className={duration === value ? "is-active" : ""}
              disabled={started || finished}
              onClick={() => {
                setCustomDuration(String(value));
                resetTest(value);
              }}
            >
              {value === 30 ? "30s" : `${value / 60}m`}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`tp-tool-btn ${rulesOpen ? "is-active" : ""}`}
          aria-expanded={rulesOpen}
          onClick={() => setRulesOpen((open) => !open)}
        >
          <SlidersHorizontal size={14} />
          <span>Rules</span>
        </button>

        <button
          type="button"
          className={`tp-tool-btn ${customOpen || practiceMode === "custom" ? "is-active" : ""}`}
          aria-expanded={customOpen}
          disabled={started || finished}
          onClick={() => {
            setCustomDraft((cur) => cur || customText);
            setCustomError("");
            setTopicsOpen(false);
            setRulesOpen(false);
            setCustomOpen((open) => !open);
          }}
        >
          <FilePlus2 size={14} />
          <span>Custom passage</span>
        </button>

        {canFetchExternalPassage && (
          <button
            type="button"
            className={`tp-tool-btn ${topicsOpen ? "is-active" : ""}`}
            aria-expanded={topicsOpen}
            disabled={started || finished}
            onClick={() => {
              setCustomOpen(false);
              setRulesOpen(false);
              setTopicsOpen((open) => !open);
            }}
          >
            <Search size={14} />
            <span>Topic</span>
          </button>
        )}
      </section>

      {/* Expandable custom passage insert drawer */}
      {customOpen && (
        <section className="tp-drawer tp-drawer--custom" aria-label="Insert custom passage">
          <textarea
            className="tp-custom-drawer-input"
            value={customDraft}
            maxLength={5000}
            disabled={started || finished}
            onChange={(event) => {
              setCustomDraft(event.target.value);
              if (customError) setCustomError("");
            }}
            spellCheck={false}
            placeholder="Paste or type your own English or Hindi passage here (at least 20 characters)…"
            rows={4}
          />
          <div className="tp-custom-drawer-footer">
            <span className="tp-custom-count">
              {customDraft.trim() ? customDraft.trim().split(/\s+/u).length : 0} words · {splitCharacters(customDraft.trim()).length} chars
            </span>
            <div className="tp-custom-drawer-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={!customDraft}
                onClick={() => { setCustomDraft(""); setCustomError(""); }}
              >
                Clear
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  const cleaned = customDraft.trim();
                  if (splitCharacters(cleaned).length < 20) {
                    setCustomError("Please enter at least 20 characters.");
                    return;
                  }
                  setCustomText(cleaned);
                  setPracticeMode("custom");
                  setPassageIndex(0);
                  resetTest();
                  setCustomOpen(false);
                  setCustomError("");
                  window.setTimeout(() => inputRef.current?.focus(), 0);
                }}
              >
                Use this passage
              </button>
            </div>
          </div>
          {customError && <p className="tp-drawer-msg" role="alert">{customError}</p>}
        </section>
      )}

      {/* Expandable compact rules drawer */}
      {rulesOpen && (
        <section className="tp-drawer" aria-label="Typing rules">
          <label className="tp-check">
            <input
              type="checkbox"
              checked={practiceRules.allowBackspace}
              disabled={started || finished}
              onChange={(event) => setPracticeRules((cur) => ({ ...cur, allowBackspace: event.target.checked }))}
            />
            <span>Allow Backspace</span>
          </label>
          <label className="tp-check">
            <input
              type="checkbox"
              checked={practiceRules.allowDelete}
              disabled={started || finished}
              onChange={(event) => setPracticeRules((cur) => ({ ...cur, allowDelete: event.target.checked }))}
            />
            <span>Allow Delete</span>
          </label>
          <label className="tp-check">
            <input
              type="checkbox"
              checked={practiceRules.highlightErrors}
              disabled={started || finished}
              onChange={(event) => setPracticeRules((cur) => ({ ...cur, highlightErrors: event.target.checked }))}
            />
            <span>Highlight errors</span>
          </label>
          <label className="tp-inline-field">
            <span>Focus</span>
            <select
              className="tp-select"
              value={practiceRules.focus}
              disabled={started || finished}
              onChange={(event) => setPracticeRules((cur) => ({ ...cur, focus: event.target.value as PracticeFocus }))}
            >
              <option value="balanced">Balanced</option>
              <option value="accuracy">Strict accuracy</option>
              <option value="speed">Speed</option>
            </select>
          </label>
          <label className="tp-inline-field">
            <span>Seconds</span>
            <input
              className="tp-num-input"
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
                const secs = Number(value);
                if (/^\d+$/u.test(value) && secs >= 30 && secs <= 1800) {
                  resetTest(secs);
                }
              }}
            />
          </label>
        </section>
      )}

      {/* Expandable topic loader drawer */}
      {topicsOpen && canFetchExternalPassage && (
        <section className="tp-drawer tp-drawer--topic" aria-label="Load fresh passage by topic">
          <select
            className="tp-select"
            aria-label="Topic collection"
            value={sourceCollection}
            disabled={started || finished || fetchingExternalPassage}
            onChange={(event) => setSourceCollection(event.target.value as PracticeSourceCollection)}
          >
            {PRACTICE_SOURCE_COLLECTIONS.map((col) => (
              <option key={col} value={col}>{col}</option>
            ))}
          </select>
          <input
            className="tp-topic-input"
            type="search"
            maxLength={120}
            value={sourceTopic}
            disabled={started || finished || fetchingExternalPassage}
            onChange={(event) => setSourceTopic(event.target.value)}
            placeholder="Topic (e.g. space, Indian history, climate)"
          />
          <button
            type="button"
            className="primary-button tp-fetch-btn"
            disabled={started || finished || fetchingExternalPassage}
            onClick={() => void fetchExternalPassage()}
          >
            {fetchingExternalPassage ? "Loading…" : "Load passage"}
          </button>
          {externalPassageMessage && <p className="tp-drawer-msg" role="status">{externalPassageMessage}</p>}
        </section>
      )}

      {/* Compact inline live stats bar */}
      <section className="tp-metrics" aria-live="polite">
        <div className="tp-metric">
          <strong>{practiceRules.focus === "speed" ? displayedGrossWpm : displayedNetWpm}</strong>
          <span>{practiceRules.focus === "speed" ? "Gross WPM" : "Net WPM"}</span>
        </div>
        <div className="tp-metric">
          <strong>{analysis.accuracy}%</strong>
          <span>Accuracy</span>
        </div>
        <div className="tp-metric">
          <strong className={analysis.incorrectCharacters > 0 ? "is-error" : ""}>{analysis.incorrectCharacters}</strong>
          <span>Errors</span>
        </div>
        <div className="tp-metric">
          <strong>{formatTimer(secondsLeft)}</strong>
          <span>Time left</span>
        </div>
        <div className="tp-metric tp-metric--right">
          <span>
            {selectedPassage?.title ?? "Practice"}
            {practiceMode !== "custom" && ` · ${passageIndex + 1}/${passages.length}`}
          </span>
        </div>
      </section>

      <div
        className="tp-progress"
        role="progressbar"
        aria-label="Passage progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={analysis.progress}
      >
        <div style={{ width: `${analysis.progress}%` }} />
      </div>

      {/* Main distraction-free typing stage */}
      <section className="tp-stage">
        {practiceMode === "custom" && !customOpen && !customTextReady && (
          <textarea
            className="tp-custom-box"
            value={customText}
            maxLength={5000}
            disabled={started || finished}
            onChange={(event) => setCustomText(event.target.value)}
            spellCheck={false}
            placeholder="Paste or type your custom passage (at least 20 characters)…"
          />
        )}

        <div
          className="tp-passage"
          aria-label="Text to type"
          onClick={() => inputRef.current?.focus()}
        >
          {expectedCharacters.map((character, index) => {
            let state = "pending";
            if (index < typedCharacters.length) {
              state =
                typedCharacters[index] === character
                  ? "correct"
                  : practiceRules.highlightErrors
                    ? "incorrect"
                    : "entered";
            } else if (index === typedCharacters.length && !finished) {
              state = "current";
            }
            return (
              <span className={`tp-ch ${state}`} key={`${index}-${character}`}>
                {character === " " ? "\u00a0" : character}
              </span>
            );
          })}
        </div>

        <textarea
          ref={inputRef}
          id="typing-input"
          className="tp-input"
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
              ? "Session complete — click Try again to start fresh."
              : !customTextReady
                ? "Enter at least 20 characters of custom text above."
                : "Start typing here… Timer starts on your first keystroke."
          }
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          rows={3}
        />

        {finished && (
          <div className="tp-result" role="status">
            <div>
              <strong>{resultNetWpm} WPM</strong>
              <span>Net speed</span>
            </div>
            <div>
              <strong>{resultGrossWpm} WPM</strong>
              <span>Gross speed</span>
            </div>
            <div>
              <strong>{analysis.accuracy}%</strong>
              <span>Accuracy</span>
            </div>
            <div>
              <strong>{analysis.incorrectCharacters}</strong>
              <span>Errors</span>
            </div>
            <p className="tp-result-note">
              {sessionSaved ? "Result saved." : "Completed."}
            </p>
          </div>
        )}

        <div className="tp-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              resetTest();
              window.setTimeout(() => inputRef.current?.focus(), 0);
            }}
          >
            <RotateCcw size={15} />
            {finished ? "Try again" : "Restart"}
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              nextPassage();
              window.setTimeout(() => inputRef.current?.focus(), 0);
            }}
          >
            <SkipForward size={15} />
            New passage
          </button>
          <span className="tp-hint">
            {analysis.remainingCharacters} chars left · Gross {displayedGrossWpm} WPM
            {selectedPassage?.sourceUrl && (
              <>
                {" · "}
                <a href={selectedPassage.sourceUrl} target="_blank" rel="noreferrer">
                  Source
                </a>
              </>
            )}
          </span>
        </div>
      </section>

      <TypingDailyGoal elapsedSeconds={elapsedSeconds} />

      {/* Clean hairline-separated summary & recent history */}
      <section className="tp-history">
        <div className="tp-history-summary">
          <div><span>Sessions</span><strong>{statistics.totalSessions}</strong></div>
          <div><span>Avg WPM</span><strong>{statistics.averageNetWpm}</strong></div>
          <div><span>Avg Accuracy</span><strong>{statistics.averageAccuracy}%</strong></div>
          <div><span>Personal Best</span><strong>{personalBest?.netWpm ?? 0} WPM</strong></div>
        </div>

        {history.length > 0 && (
          <div className="tp-table-wrap">
            <table className="tp-table">
              <thead>
                <tr>
                  <th>Passage</th>
                  <th>Language</th>
                  <th>Net WPM</th>
                  <th>Accuracy</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 8).map((session) => (
                  <tr key={session.id}>
                    <td>{session.passageTitle}</td>
                    <td>{session.language === "english" ? "English" : "हिंदी"}</td>
                    <td>{session.netWpm}</td>
                    <td>{session.accuracy}%</td>
                    <td>{new Date(session.completedAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
