import { useEffect, useMemo, useRef, useState } from "react";
import { api, jsonBody, type PlatformUser, type SkillLevel } from "../../api/client";
import { useAuth } from "./useAuth";

const LEVEL_OPTIONS: Array<{ value: SkillLevel; label: string; range: string; hint: string }> = [
  { value: "beginner", label: "Beginner", range: "0 – 25 WPM", hint: "No verification test needed" },
  { value: "intermediate", label: "Intermediate", range: "26 – 45 WPM", hint: "Quick speed check required" },
  { value: "advanced", label: "Advanced", range: "46+ WPM", hint: "Quick speed check required" },
];

const ENGLISH_SAMPLE =
  "Daily typing practice builds steady speed and clean accuracy. Focus on keeping your wrists relaxed and your eyes on the passage while each finger returns naturally to the home row. Consistent rhythm always beats rushing through difficult words.";

const HINDI_SAMPLE =
  "नियमित अभ्यास से आपकी हिंदी टाइपिंग गति और शुद्धता दोनों बेहतर होती हैं। सही उंगली की स्थिति पर ध्यान दें और धीरे-धीरे अपनी लय बढ़ाएं। शांत मन और निरंतर प्रयास से आप हर परीक्षा में अच्छा प्रदर्शन कर सकते हैं।";

const TEST_DURATION_SECONDS = 30;

function computeStats(sample: string, typed: string, elapsedSeconds: number) {
  const safeElapsed = Math.max(1, elapsedSeconds);
  const chars = Array.from(typed);
  const target = Array.from(sample);
  let correct = 0;
  for (let i = 0; i < chars.length; i += 1) {
    if (chars[i] === target[i]) correct += 1;
  }
  const grossWpm = Math.round((chars.length / 5) / (safeElapsed / 60));
  const accuracy = chars.length > 0 ? Math.round((correct / chars.length) * 100) : 100;
  const netWpm = Math.max(0, Math.round((correct / 5) / (safeElapsed / 60)));
  return { netWpm, grossWpm, accuracy, correct, typedCount: chars.length };
}

function classifyWpm(wpm: number): SkillLevel {
  if (wpm >= 46) return "advanced";
  if (wpm >= 26) return "intermediate";
  return "beginner";
}

export function OnboardingModal({
  open,
  onComplete,
  onSkip,
  initialUser,
}: {
  open: boolean;
  onComplete: (user: PlatformUser) => void;
  onSkip?: () => void;
  initialUser: PlatformUser;
}) {
  const { refresh } = useAuth();
  const [step, setStep] = useState<"languages" | "levels" | "test">("languages");
  const [languages, setLanguages] = useState<Array<"english" | "hindi">>(
    initialUser.preferredLanguages?.length ? initialUser.preferredLanguages : ["english"],
  );
  const [englishLevel, setEnglishLevel] = useState<SkillLevel>(initialUser.englishLevel || "beginner");
  const [hindiLevel, setHindiLevel] = useState<SkillLevel>(initialUser.hindiLevel || "beginner");

  const [testResults, setTestResults] = useState<{ english?: { wpm: number; accuracy: number }; hindi?: { wpm: number; accuracy: number } }>({
    english: initialUser.englishBaselineWpm ? { wpm: initialUser.englishBaselineWpm, accuracy: 95 } : undefined,
    hindi: initialUser.hindiBaselineWpm ? { wpm: initialUser.hindiBaselineWpm, accuracy: 95 } : undefined,
  });

  const [activeTestLang, setActiveTestLang] = useState<"english" | "hindi">("english");
  const [typed, setTyped] = useState("");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(TEST_DURATION_SECONDS);
  const [testFinished, setTestFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const requiredTests = useMemo(() => {
    const queue: Array<"english" | "hindi"> = [];
    if (languages.includes("english") && englishLevel !== "beginner") queue.push("english");
    if (languages.includes("hindi") && hindiLevel !== "beginner") queue.push("hindi");
    return queue;
  }, [languages, englishLevel, hindiLevel]);

  const missingTests = useMemo(
    () => requiredTests.filter((lang) => !testResults[lang]),
    [requiredTests, testResults],
  );

  const activeSample = activeTestLang === "english" ? ENGLISH_SAMPLE : HINDI_SAMPLE;

  useEffect(() => {
    if (!open || step !== "test" || !startedAt || testFinished) return;
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const remaining = Math.max(0, TEST_DURATION_SECONDS - elapsed);
      setSecondsLeft(remaining);
      if (remaining === 0) {
        setTestFinished(true);
        const stats = computeStats(activeSample, typed, TEST_DURATION_SECONDS);
        const measuredWpm = Math.max(1, stats.netWpm);
        setTestResults((prev) => ({
          ...prev,
          [activeTestLang]: { wpm: measuredWpm, accuracy: stats.accuracy },
        }));
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [open, step, startedAt, testFinished, activeSample, typed, activeTestLang]);

  if (!open) return null;

  function toggleLanguage(lang: "english" | "hindi") {
    setError("");
    setLanguages((prev) => {
      if (prev.includes(lang)) {
        return prev.length > 1 ? prev.filter((item) => item !== lang) : prev;
      }
      return [...prev, lang];
    });
  }

  function resetCurrentTest(lang: "english" | "hindi") {
    setActiveTestLang(lang);
    setTyped("");
    setStartedAt(null);
    setSecondsLeft(TEST_DURATION_SECONDS);
    setTestFinished(false);
    setError("");
    window.setTimeout(() => inputRef.current?.focus(), 60);
  }

  function handleTypedChange(nextValue: string) {
    if (testFinished) return;
    if (!startedAt && nextValue.length > 0) setStartedAt(Date.now());
    setTyped(nextValue);
    if (nextValue.length >= activeSample.length) {
      const elapsed = startedAt ? Math.max(1, (Date.now() - startedAt) / 1000) : 1;
      const stats = computeStats(activeSample, nextValue, elapsed);
      setTestFinished(true);
      setSecondsLeft(0);
      setTestResults((prev) => ({
        ...prev,
        [activeTestLang]: { wpm: Math.max(1, stats.netWpm), accuracy: stats.accuracy },
      }));
    }
  }

  function finishTestEarly() {
    if (!startedAt || typed.trim().length < 8) {
      setError("Type a few words first to measure your actual speed.");
      return;
    }
    const elapsed = Math.max(1, (Date.now() - startedAt) / 1000);
    const stats = computeStats(activeSample, typed, elapsed);
    setTestFinished(true);
    setTestResults((prev) => ({
      ...prev,
      [activeTestLang]: { wpm: Math.max(1, stats.netWpm), accuracy: stats.accuracy },
    }));
  }

  async function saveOnboarding(overrideResults = testResults) {
    setSaving(true);
    setError("");
    try {
      const englishVerified = languages.includes("english") && overrideResults.english
        ? overrideResults.english.wpm
        : null;
      const hindiVerified = languages.includes("hindi") && overrideResults.hindi
        ? overrideResults.hindi.wpm
        : null;

      const finalEnglishLevel = languages.includes("english")
        ? (englishLevel !== "beginner" && englishVerified ? classifyWpm(englishVerified) : englishLevel)
        : null;
      const finalHindiLevel = languages.includes("hindi")
        ? (hindiLevel !== "beginner" && hindiVerified ? classifyWpm(hindiVerified) : hindiLevel)
        : null;

      const response = await api<{ user: PlatformUser }>("/api/account/onboarding", {
        method: "POST",
        body: jsonBody({
          languages,
          englishLevel: finalEnglishLevel,
          hindiLevel: finalHindiLevel,
          englishBaselineWpm: englishVerified,
          hindiBaselineWpm: hindiVerified,
        }),
      });
      await refresh();
      onComplete(response.user);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your preferences.");
    } finally {
      setSaving(false);
    }
  }

  const elapsedDisplay = Math.max(1, TEST_DURATION_SECONDS - secondsLeft);
  const liveStats = startedAt
    ? computeStats(activeSample, typed, elapsedDisplay)
    : { netWpm: 0, grossWpm: 0, accuracy: 100 };

  return (
    <div className="tf-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
      <div className="tf-onboarding-card">
        <div className="tf-onboarding-head">
          <div>
            <h2 id="onboarding-title">Set up your typing profile</h2>
            <p>
              {step === "languages" && "Choose the language(s) you want to practice."}
              {step === "levels" && "Pick your level using the WPM ranges below."}
              {step === "test" && `Quick 30-second ${activeTestLang === "english" ? "English" : "Hindi"} speed check.`}
            </p>
          </div>
          {onSkip && (
            <button type="button" className="account-ghost" onClick={onSkip}>Close</button>
          )}
        </div>

        <div className="tf-onboarding-steps" aria-label="Setup steps">
          <span className={step === "languages" ? "active" : "done"}>1. Languages</span>
          <span className={step === "levels" ? "active" : step === "test" ? "done" : ""}>2. Skill level</span>
          {requiredTests.length > 0 && <span className={step === "test" ? "active" : ""}>3. Speed check</span>}
        </div>

        {step === "languages" && (
          <div className="tf-onboarding-body">
            <div className="tf-lang-grid">
              <button
                type="button"
                className={`tf-choice-card ${languages.includes("english") ? "selected" : ""}`}
                onClick={() => toggleLanguage("english")}
              >
                <strong>English</strong>
                <span>QWERTY · SSC, RRB, Courts & speed practice</span>
              </button>
              <button
                type="button"
                className={`tf-choice-card ${languages.includes("hindi") ? "selected" : ""}`}
                onClick={() => toggleLanguage("hindi")}
              >
                <strong>Hindi (हिन्दी)</strong>
                <span>Mangal InScript & Kruti Dev 010</span>
              </button>
            </div>
            <p className="tf-onboarding-hint">You can select both English and Hindi together.</p>
            <div className="tf-onboarding-actions">
              <button type="button" className="account-primary" onClick={() => setStep("levels")}>
                Continue
              </button>
            </div>
          </div>
        )}

        {step === "levels" && (
          <div className="tf-onboarding-body">
            {languages.includes("english") && (
              <section className="tf-level-section">
                <h3>English level</h3>
                <div className="tf-level-grid">
                  {LEVEL_OPTIONS.map((opt) => (
                    <button
                      key={`en-${opt.value}`}
                      type="button"
                      className={`tf-level-card ${englishLevel === opt.value ? "selected" : ""}`}
                      onClick={() => setEnglishLevel(opt.value)}
                    >
                      <strong>{opt.label}</strong>
                      <span className="tf-wpm-range">{opt.range}</span>
                      <small>{opt.hint}</small>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {languages.includes("hindi") && (
              <section className="tf-level-section">
                <h3>Hindi level</h3>
                <div className="tf-level-grid">
                  {LEVEL_OPTIONS.map((opt) => (
                    <button
                      key={`hi-${opt.value}`}
                      type="button"
                      className={`tf-level-card ${hindiLevel === opt.value ? "selected" : ""}`}
                      onClick={() => setHindiLevel(opt.value)}
                    >
                      <strong>{opt.label}</strong>
                      <span className="tf-wpm-range">{opt.range}</span>
                      <small>{opt.hint}</small>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {error && <p className="account-error">{error}</p>}
            <div className="tf-onboarding-actions">
              <button type="button" className="account-ghost" onClick={() => setStep("languages")}>Back</button>
              {requiredTests.length === 0 ? (
                <button type="button" className="account-primary" disabled={saving} onClick={() => void saveOnboarding({})}>
                  {saving ? "Saving…" : "Finish setup"}
                </button>
              ) : (
                <button
                  type="button"
                  className="account-primary"
                  onClick={() => {
                    const nextLang = missingTests[0] || requiredTests[0];
                    setStep("test");
                    resetCurrentTest(nextLang);
                  }}
                >
                  Start {missingTests.length || requiredTests.length} quick speed {requiredTests.length > 1 ? "checks" : "check"}
                </button>
              )}
            </div>
          </div>
        )}

        {step === "test" && (
          <div className="tf-onboarding-body">
            {requiredTests.length > 1 && (
              <div className="tf-test-switcher">
                {requiredTests.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    className={`tf-test-tab ${activeTestLang === lang ? "active" : ""}`}
                    onClick={() => resetCurrentTest(lang)}
                  >
                    {lang === "english" ? "English" : "Hindi"}
                    {testResults[lang] ? ` · ${testResults[lang]?.wpm} WPM` : " · Pending"}
                  </button>
                ))}
              </div>
            )}

            <div className="tf-test-metrics">
              <div><span>Time left</span><strong>{secondsLeft}s</strong></div>
              <div><span>Net WPM</span><strong>{testResults[activeTestLang] && testFinished ? testResults[activeTestLang]?.wpm : liveStats.netWpm}</strong></div>
              <div><span>Accuracy</span><strong>{testResults[activeTestLang] && testFinished ? testResults[activeTestLang]?.accuracy : liveStats.accuracy}%</strong></div>
            </div>

            <div className={`tf-test-sample ${activeTestLang === "hindi" ? "hindi-text" : ""}`}>
              {Array.from(activeSample).map((char, index) => {
                const typedChar = Array.from(typed)[index];
                const state = typedChar === undefined ? "" : typedChar === char ? "ok" : "bad";
                return (
                  <span key={index} className={state}>{char}</span>
                );
              })}
            </div>

            <textarea
              ref={inputRef}
              className={`tf-test-input ${activeTestLang === "hindi" ? "hindi-text" : ""}`}
              rows={3}
              value={typed}
              disabled={testFinished}
              onChange={(event) => handleTypedChange(event.target.value)}
              placeholder={activeTestLang === "english" ? "Start typing the passage above…" : "ऊपर दिए गए अनुच्छेद को टाइप करना शुरू करें…"}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
            />

            {testFinished && testResults[activeTestLang] && (
              <div className="tf-test-done">
                Measured <strong>{testResults[activeTestLang]?.wpm} WPM</strong> at <strong>{testResults[activeTestLang]?.accuracy}%</strong> accuracy
                {" · "}assigned level: <strong>{classifyWpm(testResults[activeTestLang]!.wpm)}</strong>
              </div>
            )}

            {error && <p className="account-error">{error}</p>}

            <div className="tf-onboarding-actions">
              <button type="button" className="account-ghost" onClick={() => setStep("levels")}>Back</button>
              <button type="button" className="account-ghost" onClick={() => resetCurrentTest(activeTestLang)}>Retake</button>
              {!testFinished ? (
                <button type="button" className="account-primary" onClick={finishTestEarly}>
                  Complete check
                </button>
              ) : missingTests.length > 0 ? (
                <button type="button" className="account-primary" onClick={() => resetCurrentTest(missingTests[0])}>
                  Next: {missingTests[0] === "english" ? "English" : "Hindi"} check
                </button>
              ) : (
                <button type="button" className="account-primary" disabled={saving} onClick={() => void saveOnboarding(testResults)}>
                  {saving ? "Saving…" : "Save & start practicing"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
