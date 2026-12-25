import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { ArrowLeft, CheckCircle2, Clock3, Download, Keyboard, ShieldCheck } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { api, jsonBody } from "../../api/client";
import { analyzeTyping, calculateGrossWpm, calculateWpm, splitCharacters } from "../typing/engine/typingEngine";
import { useAuth } from "../account/useAuth";
import { useAppStore } from "../../app/store";
import { enqueueAccountSyncOperation } from "../../app/offlineSyncQueue";
import { AuthGate } from "../../components/AuthGate";
import { readOfflineExamPack, saveOfflineExamPack, type OfflineExamPack, type OfflineExamPassageContent, type OfflineExamProfile } from "./offlineExamCache";
import "./ExamAttemptPage.css";

interface StartedAttempt {
  attempt: { id: string; token: string; mode: "practice" | "test"; startedAt: string; expiresAt: string; durationSeconds: number };
  profile: { id: string; examName: string; postName: string; cycle: string; stage: string; language: string };
  rules: { versionId: string; version: number; speedMeasure: "wpm" | "kdph"; durationSeconds: number; configuration: Record<string, unknown> };
  passage: { id: string; title: string; content: string; language: string; fontFamily?: string | null; keyboardLayout?: string | null; contentSha256: string };
}
interface AttemptResult {
  attemptId: string;
  status: string;
  speedMeasure: string;
  grossSpeed: number;
  netSpeed: number;
  accuracy: number;
  correctCount: number;
  incorrectCount: number;
  missingCount: number;
  extraCount: number;
  elapsedSeconds: number;
  qualificationStatus: string;
  validationStatus: string;
  scoringNote: string | null;
}
interface PassageOption { id: string; title: string; language: string; difficulty: string; wordCount: number; }

function timeLabel(value: number) {
  const seconds = Math.max(0, value);
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;
}

export default function ExamAttemptPage() {
  const { id = "", mode: routeMode = "" } = useParams();
  const mode = routeMode === "practice" || routeMode === "test" ? routeMode : "";
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;
  const recordSession = useAppStore((state) => state.recordSession);
  const [attempt, setAttempt] = useState<StartedAttempt | null>(null);
  const [typedText, setTypedText] = useState("");
  const [remaining, setRemaining] = useState(0);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [passages, setPassages] = useState<PassageOption[]>([]);
  const [attemptedPassageIds, setAttemptedPassageIds] = useState<string[]>([]);
  const [selectedPassageId, setSelectedPassageId] = useState("");
  const [passagesLoading, setPassagesLoading] = useState(true);
  const [passagesLoadedForId, setPassagesLoadedForId] = useState("");
  const [localPractice, setLocalPractice] = useState(false);
  const [offlineCacheUsed, setOfflineCacheUsed] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const submittedRef = useRef(false);
  const autoSubmitTriggeredRef = useRef(false);
  const ruleConfig = attempt?.rules.configuration ?? null;
  const targetCharacters = useMemo(() => splitCharacters(attempt?.passage.content ?? ""), [attempt?.passage.content]);
  const typedCharacters = useMemo(() => splitCharacters(typedText), [typedText]);

  useEffect(() => {
    const update = () => setBrowserOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  useEffect(() => {
    let alive = true;
    const cached = readOfflineExamPack(id);
    Promise.allSettled([
      api<{ exam: OfflineExamProfile }>(`/api/exams/${encodeURIComponent(id)}`),
      api<{ items: PassageOption[]; attemptedIds?: string[] }>(`/api/exams/${encodeURIComponent(id)}/passages?limit=100`),
    ]).then(([examResult, passageResult]) => {
      if (!alive) return;
      const profile = examResult.status === "fulfilled" ? examResult.value.exam : cached?.profile;
      const onlinePassages = passageResult.status === "fulfilled" ? passageResult.value.items : cached?.passages;
      if (!profile || !onlinePassages) {
        const cause = examResult.status === "rejected" ? examResult.reason : passageResult.status === "rejected" ? passageResult.reason : null;
        setProblem(cause instanceof Error ? cause.message : "Exam passages could not be loaded.");
        setPassages([]);
        setPassagesLoadedForId(id);
        setPassagesLoading(false);
        return;
      }
      const attemptedIds = passageResult.status === "fulfilled" ? passageResult.value.attemptedIds ?? [] : [];
      const offlineOnly = examResult.status === "rejected" || passageResult.status === "rejected";
      const availablePassages = offlineOnly
        ? onlinePassages.filter((passage) => Boolean(cached?.passageContent[passage.id]))
        : onlinePassages;
      setPassages(availablePassages);
      setAttemptedPassageIds(attemptedIds);
      setSelectedPassageId(availablePassages.find((item) => !attemptedIds.includes(item.id))?.id ?? availablePassages[0]?.id ?? "");
      setOfflineCacheUsed(offlineOnly);
      setProblem("");
      saveOfflineExamPack({
        profile,
        passages: onlinePassages,
        passageContent: cached?.passageContent ?? {},
        savedAt: cached?.savedAt ?? new Date().toISOString(),
      });
      if (offlineOnly && availablePassages.length === 0) setProblem("No exam passage has been saved on this device yet. Open this exam online once to prepare its offline practice pack.");
      setPassagesLoadedForId(id);
      setPassagesLoading(false);
    });
    return () => { alive = false; };
  }, [id]);

  const startFromSavedPack = useCallback((pack: OfflineExamPack | null, selectedId: string) => {
    const profile = pack?.profile;
    const passage = pack?.passageContent[selectedId];
    const rules = profile?.ruleConfiguration;
    if (!profile?.verified || !rules || !passage) return false;
    const durationSeconds = Number(rules.durationSeconds ?? rules.testDurationSeconds ?? 600);
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return false;
    const startedAt = new Date();
    const speedMeasure = String(rules.speedMeasure ?? rules.speedUnit ?? "").toLowerCase().includes("kdph") || profile.typingMode === "kdph" ? "kdph" : "wpm";
    const started: StartedAttempt = {
      attempt: {
        id: `offline-${startedAt.getTime()}`,
        token: "",
        mode: "practice",
        startedAt: startedAt.toISOString(),
        expiresAt: new Date(startedAt.getTime() + durationSeconds * 1000).toISOString(),
        durationSeconds,
      },
      profile: { id: profile.id, examName: profile.examName, postName: profile.postName, cycle: profile.recruitmentCycle, stage: profile.stageName, language: profile.language },
      rules: { versionId: `offline-${profile.ruleVersion ?? "saved"}`, version: profile.ruleVersion ?? 1, speedMeasure, durationSeconds, configuration: rules },
      passage: { ...passage, contentSha256: "" },
    };
    submittedRef.current = false;
    autoSubmitTriggeredRef.current = false;
    setTypedText("");
    setResult(null);
    setAttempt(started);
    setLocalPractice(true);
    setRemaining(durationSeconds);
    setOfflineCacheUsed(true);
    setProblem("");
    return true;
  }, []);

  const start = useCallback(async () => {
    if (!id || !mode || !user || busy) return;
    if (mode === "test" && !navigator.onLine) {
      setProblem("A server-scored exam test needs an internet connection. You can run the saved passage in Practice mode offline.");
      return;
    }
    setBusy(true); setProblem("");
    try {
      if (mode === "practice" && !navigator.onLine && startFromSavedPack(readOfflineExamPack(id), selectedPassageId)) return;
      if (navigator.onLine) {
        try {
          const { passage } = await api<{ passage: OfflineExamPassageContent }>(`/api/exams/${encodeURIComponent(id)}/passages/${encodeURIComponent(selectedPassageId)}`);
          const pack = readOfflineExamPack(id);
          if (pack) saveOfflineExamPack({ ...pack, passageContent: { ...pack.passageContent, [passage.id]: passage } });
        } catch {
          if (mode === "practice" && startFromSavedPack(readOfflineExamPack(id), selectedPassageId)) return;
        }
      }
      const started = await api<StartedAttempt>("/api/exam-attempts/start", { method: "POST", body: jsonBody({ profileId: id, mode, passageId: selectedPassageId }) });
      submittedRef.current = false;
      autoSubmitTriggeredRef.current = false;
      setTypedText("");
      setResult(null);
      setAttempt(started);
      setLocalPractice(false);
      setRemaining(started.attempt.durationSeconds);
      const pack = readOfflineExamPack(id);
      if (pack) {
        const passageInfo = pack.passages.find((item) => item.id === started.passage.id);
        const cachedPassage: OfflineExamPassageContent = {
          id: started.passage.id,
          title: started.passage.title,
          language: started.passage.language,
          difficulty: passageInfo?.difficulty ?? "intermediate",
          wordCount: passageInfo?.wordCount ?? started.passage.content.trim().split(/\s+/u).filter(Boolean).length,
          content: started.passage.content,
          fontFamily: started.passage.fontFamily,
          keyboardLayout: started.passage.keyboardLayout,
        };
        saveOfflineExamPack({ ...pack, passageContent: { ...pack.passageContent, [cachedPassage.id]: cachedPassage } });
      }
    } catch (cause) {
      if (mode === "practice" && startFromSavedPack(readOfflineExamPack(id), selectedPassageId)) return;
      setProblem(cause instanceof Error ? cause.message : "Exam attempt could not be started.");
    } finally { setBusy(false); }
  }, [id, mode, user, busy, selectedPassageId, startFromSavedPack]);

  const finishOfflinePractice = useCallback((currentAttempt: StartedAttempt, text: string) => {
    const analysis = analyzeTyping(currentAttempt.passage.content, text);
    const elapsedSeconds = Math.max(1, Math.min(currentAttempt.attempt.durationSeconds, Math.floor((Date.now() - Date.parse(currentAttempt.attempt.startedAt)) / 1000)));
    const wpm = calculateWpm(analysis.correctCharacters, elapsedSeconds);
    const grossWpm = calculateGrossWpm(analysis.totalTypedCharacters, elapsedSeconds);
    const netSpeed = currentAttempt.rules.speedMeasure === "kdph" ? Math.round((analysis.correctCharacters * 3600) / elapsedSeconds) : wpm;
    const grossSpeed = currentAttempt.rules.speedMeasure === "kdph" ? Math.round((analysis.totalTypedCharacters * 3600) / elapsedSeconds) : grossWpm;
    const localResult: AttemptResult = {
      attemptId: currentAttempt.attempt.id,
      status: "submitted",
      speedMeasure: currentAttempt.rules.speedMeasure,
      grossSpeed,
      netSpeed,
      accuracy: analysis.accuracy,
      correctCount: analysis.correctCharacters,
      incorrectCount: analysis.incorrectCharacters,
      missingCount: Math.max(0, splitCharacters(currentAttempt.passage.content).length - splitCharacters(text).length),
      extraCount: analysis.extraCharacters,
      elapsedSeconds,
      qualificationStatus: "not-verified",
      validationStatus: "local",
      scoringNote: "Offline practice. Results sync automatically when back online and are not ranked on the live exam leaderboard.",
    };
    setResult(localResult);
    const sessionId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `offline-exam-${Date.now()}`;
    const completedAt = new Date().toISOString();
    recordSession({ id: sessionId, date: completedAt, wpm, accuracy: analysis.accuracy, duration: elapsedSeconds });
    if (userId) {
      void enqueueAccountSyncOperation(userId, "typing-session", {
        id: sessionId,
        netWpm: wpm,
        accuracy: analysis.accuracy,
        elapsedSeconds,
        completedAt,
      }, sessionId);
    }
  }, [recordSession, userId]);

  const submit = useCallback(async () => {
    if (!attempt || result || submittedRef.current || busy) return;
    if (localPractice || (mode === "practice" && !navigator.onLine)) {
      submittedRef.current = true;
      finishOfflinePractice(attempt, typedText);
      return;
    }
    submittedRef.current = true;
    setBusy(true); setProblem("");
    try {
      const response = await api<{ result: AttemptResult }>(`/api/exam-attempts/${attempt.attempt.id}/submit`, {
        method: "POST",
        body: jsonBody({ attemptToken: attempt.attempt.token, typedText }),
      });
      setResult(response.result);
    } catch (cause) {
      submittedRef.current = false;
      setProblem(cause instanceof Error ? cause.message : "Exam result could not be submitted.");
    } finally { setBusy(false); }
  }, [attempt, result, busy, typedText, localPractice, mode, finishOfflinePractice]);

  useEffect(() => {
    if (!attempt || result) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((Date.parse(attempt.attempt.expiresAt) - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0 && !autoSubmitTriggeredRef.current) {
        autoSubmitTriggeredRef.current = true;
        void submit();
      }
    };
    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [attempt, result, submit]);

  useEffect(() => {
    if (attempt && !result) inputRef.current?.focus();
  }, [attempt, result]);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const key = event.key;
    const config = ruleConfig;
    const noBackspace = config?.backspaceAllowed === false && key === "Backspace";
    const noDelete = config?.deleteAllowed === false && key === "Delete";
    const noArrow = config?.arrowKeysAllowed === false && key.startsWith("Arrow");
    const noHomeEnd = config?.homeEndAllowed === false && ["Home", "End"].includes(key);
    const noTab = config?.tabAllowed === false && key === "Tab";
    const noEnter = config?.enterAllowed === false && key === "Enter";
    const shortcut = event.ctrlKey || event.metaKey;
    const noCopy = config?.copyAllowed === false && shortcut && key.toLowerCase() === "c";
    const noCut = config?.cutAllowed === false && shortcut && key.toLowerCase() === "x";
    const noPaste = config?.pasteAllowed === false && ((shortcut && key.toLowerCase() === "v") || (event.shiftKey && key === "Insert"));
    const noSelectAll = config?.selectionAllowed === false && shortcut && key.toLowerCase() === "a";
    if (noBackspace || noDelete || noArrow || noHomeEnd || noTab || noEnter || noCopy || noCut || noPaste || noSelectAll) event.preventDefault();
  }

  if (authLoading) return <main className="exam-attempt-page"><div className="exam-detail-loading">Checking your account…</div></main>;
  if (!user) return (
    <main className="exam-attempt-page">
      <AuthGate
        title="Sign in to take this exam test"
        description="Sign in or create a free account to start exam tests, record accuracy and speed, and track your qualification progress."
        backTo="/exams"
        backLabel="Back to exams"
      />
    </main>
  );
  if (!mode) return <main className="exam-attempt-page"><div className="exam-detail-error">Choose either practice or test mode.</div></main>;
  const loadingPassages = passagesLoadedForId !== id || passagesLoading;

  return <main className="exam-attempt-page">
    <Link className="exam-detail-back" to={`/exams/${encodeURIComponent(id)}`}><ArrowLeft size={15} /> Back to exam profile</Link>
    {!attempt && <section className="panel exam-attempt-start">
      <div className="exam-directory-eyebrow">{mode === "practice" ? "EXAM PRACTICE" : "TIMED EXAM TEST"}</div>
      <h1>{mode === "practice" ? "Start rule-based practice" : "Start a timed test"}</h1>
      <p>Choose your passage first. The profile’s published rules and timer load with it automatically.</p>
      {mode === "test" && !browserOnline && <div className="exam-attempt-offline-note" role="status">Timed exam results need the server. Reconnect to start a test, or switch to Practice for an offline run.</div>}
      {offlineCacheUsed && <div className="exam-attempt-offline-note" role="status">Using the saved rule and passage pack from this device. Offline practice will stay private and won’t appear on the leaderboard.</div>}
      <label className="exam-attempt-passage-select-label" htmlFor="exam-practice-passage">Passage</label>
      <select id="exam-practice-passage" className="exam-attempt-passage-select" value={selectedPassageId} disabled={loadingPassages || passages.length === 0} onChange={(event) => setSelectedPassageId(event.target.value)}>
        {loadingPassages && <option value="">Loading passages…</option>}
        {!loadingPassages && passages.length === 0 && <option value="">No reviewed passages available</option>}
        {passages.map((passage) => <option key={passage.id} value={passage.id}>{passage.title} · {passage.wordCount} words{attemptedPassageIds.includes(passage.id) ? " · Attempted recently" : " · New"}</option>)}
      </select>
      <button className="primary-button" disabled={busy || loadingPassages || !selectedPassageId || (mode === "test" && !browserOnline)} onClick={() => void start()}>{busy ? "Preparing…" : mode === "practice" ? (offlineCacheUsed ? "Start offline practice" : "Start practice") : "Start test"}</button>
      <div className="exam-attempt-trust"><ShieldCheck size={16} /><span>{mode === "test" ? "The server pins the rule version and calculates test results. Unsupported scoring stays outside qualification rankings." : "Practice remains available offline after this profile and its passages have been saved on this device."}</span></div>
    </section>}

    {attempt && !result && <>
      <header className="exam-attempt-header"><div><div className="exam-directory-eyebrow">{attempt.profile.cycle} · {attempt.profile.stage}</div><h1>{attempt.profile.examName}</h1><p>{attempt.profile.postName} · {attempt.profile.language} · Rule version {attempt.rules.version}</p></div><div className="exam-attempt-timer"><Clock3 size={17} /><span>{timeLabel(remaining)}</span></div></header>
      <div className="exam-attempt-rule-note"><Keyboard size={16} /><span>{localPractice ? "Offline practice · saved locally" : attempt.passage.keyboardLayout ? `Keyboard: ${attempt.passage.keyboardLayout}` : "Use the keyboard layout specified by the linked official notice."}{typeof ruleConfig?.fontFamily === "string" ? ` · Font: ${ruleConfig.fontFamily}` : ""} · Backspace {ruleConfig?.backspaceAllowed === false ? "disabled" : ruleConfig?.backspaceAllowed === true ? "allowed" : "not specified"} · Paste {ruleConfig?.pasteAllowed === false ? "disabled" : ruleConfig?.pasteAllowed === true ? "allowed" : "not specified"}</span></div>
      <section className="panel exam-attempt-workspace">
        <div className="exam-attempt-passage-heading"><div><div className="exam-directory-eyebrow">ASSIGNED PASSAGE</div><h2>{attempt.passage.title}</h2></div><span>{attempt.passage.language}</span></div>
        <div className="exam-attempt-passage" aria-label="Assigned typing passage" style={typeof ruleConfig?.fontFamily === "string" ? { fontFamily: ruleConfig.fontFamily } : undefined}>{targetCharacters.map((character, index) => {
          const typed = typedCharacters[index];
          const state = typed === undefined ? (index === typedCharacters.length ? "current" : "") : typed === character ? "correct" : "incorrect";
          return <span key={`${index}-${character}`} className={`exam-attempt-char ${state}`}>{character === " " ? "\u00a0" : character}</span>;
        })}</div>
        <label className="exam-attempt-input-label" htmlFor="exam-attempt-input">TYPE HERE</label>
        <textarea ref={inputRef} id="exam-attempt-input" className="exam-attempt-input" value={typedText} onChange={(event) => setTypedText(event.target.value)} onKeyDown={onKeyDown} onPaste={(event) => { if (ruleConfig?.pasteAllowed === false) event.preventDefault(); }} onCopy={(event) => { if (ruleConfig?.copyAllowed === false) event.preventDefault(); }} onCut={(event) => { if (ruleConfig?.cutAllowed === false) event.preventDefault(); }} onContextMenu={(event) => { if (ruleConfig?.contextMenuAllowed === false) event.preventDefault(); }} onDrop={(event) => { if (ruleConfig?.pasteAllowed === false) event.preventDefault(); }} onCompositionStart={(event) => { if (ruleConfig?.imeAllowed === false) event.preventDefault(); }} disabled={busy} autoCapitalize="off" autoCorrect="off" spellCheck={false} style={ruleConfig?.selectionAllowed === false ? { userSelect: "none" } : undefined} aria-label="Type the assigned passage" />
        <div className="exam-attempt-footer"><span>{typedCharacters.length} / {targetCharacters.length} graphemes · {attempt.rules.speedMeasure.toUpperCase()}</span><button className="primary-button" disabled={busy} onClick={() => void submit()}>{busy ? "Submitting…" : mode === "test" ? "Submit test" : "Finish practice"}</button></div>
      </section>
    </>}

    {problem && <div className="exam-attempt-problem" role="alert">{problem}</div>}
    {result && <section className="panel exam-attempt-result" role="status">
      <div className="exam-attempt-result-icon"><CheckCircle2 size={24} /></div><div className="exam-directory-eyebrow">{result.validationStatus === "local" ? "OFFLINE PRACTICE RESULT" : "SERVER-CALCULATED RESULT"}</div>
      <h1>{result.qualificationStatus === "qualified" ? "Meets the configured threshold" : result.qualificationStatus === "not-qualified" ? "Below the configured threshold" : result.qualificationStatus === "incomplete" ? "Attempt incomplete" : "Qualification not verified"}</h1>
      <div className="exam-attempt-result-grid"><div><strong>{result.netSpeed.toFixed(1)}</strong><span>Net {result.speedMeasure.toUpperCase()}</span></div><div><strong>{result.accuracy.toFixed(1)}%</strong><span>Accuracy</span></div><div><strong>{result.correctCount}</strong><span>Correct graphemes</span></div><div><strong>{result.incorrectCount + result.missingCount + result.extraCount}</strong><span>Mismatch count</span></div></div>
      <p className="exam-attempt-result-disclaimer">This result measures one TypingPro passage against the profile’s published configuration. It cannot guarantee selection or qualification in the recruitment exam.</p>
      {result.validationStatus === "pending" && <p className="exam-attempt-result-pending">This score is held for review because the submission speed was outside the platform’s automatic validation range.</p>}
      {result.scoringNote && <p className="exam-attempt-result-pending">{result.scoringNote}</p>}
      <div className="exam-attempt-result-actions"><button className="secondary-button" onClick={() => window.print()}><Download size={14} /> Save as PDF</button><Link className="secondary-button" to={`/exams/${encodeURIComponent(id)}`}>Exam profile</Link><button className="primary-button" onClick={() => { setAttempt(null); setResult(null); setTypedText(""); setProblem(""); submittedRef.current = false; }}>Start another</button></div>
    </section>}
  </main>;
}
