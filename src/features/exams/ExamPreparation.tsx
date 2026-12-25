import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock3, Download, GraduationCap, RotateCcw, ShieldCheck } from "lucide-react";
import { api, jsonBody } from "../../api/client";
import { useAppStore } from "../../app/store";
import { enqueueAccountSyncOperation } from "../../app/offlineSyncQueue";
import { useAuth } from "../account/useAuth";
import { AuthGate } from "../../components/AuthGate";
import { navigateBackOrFallback } from "../../components/backNavigation";
import { analyzeTyping, calculateGrossWpm, calculateWpm, splitCharacters } from "../typing/engine/typingEngine";
import { saveTypingSession } from "../typing/history/typingHistory";
import { EXAMS_CATALOG } from "./archiveExamCatalog";
import passageSeedBank from "./passageBank.json";
import { EXAM_PASSAGE_CATEGORIES, inferExamPassageCategory, passageWordCount, type ExamPracticePassage, type ExamPassageCategory } from "./passageCategories";
import { readAttemptedPassageIds, saveAttemptedPassageIds } from "./passageHistory";
import { AR_EXAMS_DIRECTORY, AR_POPULAR_EXAM_GROUPS, backspaceRuleLabel, SSC_CHSL_2026_PRESETS, type ExamBackspaceRule, type ExamLanguage, type ExamSpeedMeasure } from "./examRules";
import "./ExamPreparation.css";

type Screen = "setup" | "test" | "results";
type PassageAttribution = { source: string; sourceUrl?: string | null };

const DURATIONS = [300, 600, 900];
const BACKSPACE_RULES: ExamBackspaceRule[] = ["allowed", "disabled", "current-word", "last-two-words"];
type InputRule = "allowed" | "blocked" | "";

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function backspaceBoundary(text: string, caret: number, allowedWords: number): number {
  let index = Math.min(text.length, Math.max(0, caret));
  const isSpace = (character: string | undefined) => Boolean(character && /\s/u.test(character));

  // In a current-word-only profile, a trailing space belongs to the previous
  // word boundary and must not let Backspace erase that word.
  if (allowedWords === 1 && isSpace(text[index - 1])) return index;

  while (index > 0 && isSpace(text[index - 1])) index--;
  let wordsSeen = 0;

  while (index > 0) {
    while (index > 0 && !isSpace(text[index - 1])) index--;
    wordsSeen++;
    if (wordsSeen >= allowedWords) return index;
    while (index > 0 && isSpace(text[index - 1])) index--;
  }

  return 0;
}

export default function ExamPreparation() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialArchivePreset = EXAMS_CATALOG.find((preset) => preset.id === searchParams.get("preset"));
  const initialVerifiedPreset = SSC_CHSL_2026_PRESETS.find((preset) => preset.id === searchParams.get("verified"));
  const initialLanguage: ExamLanguage = initialArchivePreset ? (initialArchivePreset.defaultLayout === "english" ? "english" : "hindi") : initialVerifiedPreset?.language ?? "english";
  const initialExamName = initialArchivePreset?.name ?? initialVerifiedPreset?.name ?? SSC_CHSL_2026_PRESETS[0].name;
  const initialCategory = inferExamPassageCategory(initialExamName);
  const initialPassage = (passageSeedBank as ExamPracticePassage[]).find((item) => item.language === initialLanguage && item.examCategory === initialCategory) ?? (passageSeedBank as ExamPracticePassage[])[0];
  const shouldAutoStart = searchParams.get("autostart") === "1" && Boolean(initialArchivePreset || initialVerifiedPreset);
  const [screen, setScreen] = useState<Screen>(shouldAutoStart ? "test" : "setup");
  const [examKind, setExamKind] = useState(initialArchivePreset?.id ?? initialVerifiedPreset?.id ?? SSC_CHSL_2026_PRESETS[0].id);
  const [language, setLanguage] = useState<ExamLanguage>(initialLanguage);
  const [examName, setExamName] = useState(initialExamName);
  const [targetSpeed, setTargetSpeed] = useState(initialArchivePreset ? (initialLanguage === "english" ? initialArchivePreset.targetSpeedWpm : (initialArchivePreset.hindiTargetWpm ?? initialArchivePreset.targetSpeedWpm)) : initialVerifiedPreset?.targetSpeed ?? 35);
  const [durationSeconds, setDurationSeconds] = useState(initialArchivePreset ? initialArchivePreset.durationMinutes * 60 : initialVerifiedPreset?.durationSeconds ?? 600);
  const [minAccuracyPercent, setMinAccuracyPercent] = useState<number | null>(initialArchivePreset?.minAccuracyPercent ?? null);
  const [targetKeystrokes, setTargetKeystrokes] = useState<number | null>(initialArchivePreset?.targetKeystrokes ?? null);
  const [wordHighlightAllowed, setWordHighlightAllowed] = useState<boolean>(initialArchivePreset ? Boolean(initialArchivePreset.wordHighlightAllowed) : true);
  const [errorRuleLabel, setErrorRuleLabel] = useState<string>(initialArchivePreset?.errorRuleLabel ?? "");
  const [backspaceRule, setBackspaceRule] = useState<ExamBackspaceRule | "">(initialArchivePreset?.backspacePolicy === "Disabled" ? "disabled" : initialArchivePreset?.backspacePolicy === "Limited (Counted)" ? "current-word" : "allowed");
  const [deleteRule, setDeleteRule] = useState<InputRule>(initialArchivePreset?.backspacePolicy === "Disabled" ? "blocked" : "allowed");
  const [arrowRule, setArrowRule] = useState<InputRule>(initialArchivePreset?.backspacePolicy === "Disabled" ? "blocked" : "allowed");
  const [pasteRule, setPasteRule] = useState<InputRule>(shouldAutoStart ? "blocked" : "allowed");
  const [enterRule, setEnterRule] = useState<InputRule>("allowed");
  const [examCategory, setExamCategory] = useState<ExamPassageCategory>(initialCategory);
  const [passageBank, setPassageBank] = useState<ExamPracticePassage[]>(passageSeedBank as ExamPracticePassage[]);
  const [selectedPassageId, setSelectedPassageId] = useState(initialPassage.id);
  const [selectedPassageIds, setSelectedPassageIds] = useState<string[]>([initialPassage.id]);
  const [passage, setPassage] = useState(initialPassage.content);
  const [passageTitle, setPassageTitle] = useState(initialPassage.title);
  const [passageSource, setPassageSource] = useState(initialPassage.source);
  const [passageAttributions, setPassageAttributions] = useState<PassageAttribution[]>([{ source: initialPassage.source, sourceUrl: initialPassage.sourceUrl }]);
  const [fetchingPassage, setFetchingPassage] = useState(false);
  const [passageProblem, setPassageProblem] = useState("");
  const [attemptedIds, setAttemptedIds] = useState<Set<string>>(() => readAttemptedPassageIds(user?.id));
  const [autoSelectToken, setAutoSelectToken] = useState(0);
  const [customDraftTitle, setCustomDraftTitle] = useState("");
  const [customDraftContent, setCustomDraftContent] = useState("");
  const [passageTopic, setPassageTopic] = useState("");
  const [typed, setTyped] = useState("");
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [backspaceCount, setBackspaceCount] = useState(0);
  const [saved, setSaved] = useState(false);
  const savedOnceRef = useRef(false);
  const handledAutoSelectTokenRef = useRef(0);
  const autoFetchKeyRef = useRef("");
  const startedAtRef = useRef<number | null>(null);
  const attemptIdRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recordSession = useAppStore((state) => state.recordSession);
  const selectedPreset = SSC_CHSL_2026_PRESETS.find((preset) => preset.id === examKind);
  const selectedArGroup = AR_POPULAR_EXAM_GROUPS.find((group) => `ar-${group.id}` === examKind);
  const selectedArchivePreset = EXAMS_CATALOG.find((preset) => preset.id === examKind);

  useEffect(() => {
    if (!examKind || examKind === "custom") return;
    let alive = true;
    api<{ overrides?: Array<{ presetId: string; examName: string; targetSpeedWpm: number; hindiTargetWpm: number | null; durationMinutes: number; targetKeystrokes?: number | null; minAccuracyPercent?: number | null; backspacePolicy: string; wordHighlightAllowed?: boolean; errorRuleLabel?: string }> }>("/api/exams/rule-overrides")
      .then((res) => {
        if (!alive || !Array.isArray(res?.overrides)) return;
        const match = res.overrides.find((item) => item.presetId === examKind);
        if (!match) return;
        setExamName(match.examName);
        setTargetSpeed(language === "hindi" ? (match.hindiTargetWpm ?? match.targetSpeedWpm) : match.targetSpeedWpm);
        setDurationSeconds(match.durationMinutes * 60);
        if (typeof match.minAccuracyPercent === "number") setMinAccuracyPercent(match.minAccuracyPercent);
        if (typeof match.targetKeystrokes === "number") setTargetKeystrokes(match.targetKeystrokes);
        if (typeof match.wordHighlightAllowed === "boolean") setWordHighlightAllowed(match.wordHighlightAllowed);
        if (typeof match.errorRuleLabel === "string" && match.errorRuleLabel.trim()) setErrorRuleLabel(match.errorRuleLabel);
        const bsRule: ExamBackspaceRule = match.backspacePolicy === "Disabled" ? "disabled" : match.backspacePolicy === "Limited (Counted)" ? "current-word" : "allowed";
        setBackspaceRule(bsRule);
        if (bsRule === "disabled") {
          setDeleteRule("blocked");
          setArrowRule("blocked");
        }
      })
      .catch(() => { /* fall back to catalog defaults */ });
    return () => { alive = false; };
  }, [examKind, language]);
  const matchingPassages = passageBank.filter((item) => item.language === language && item.examCategory === examCategory);
  const otherPassages = passageBank.filter((item) => item.language === language && item.examCategory !== examCategory);
  const isVerifiedProfile = Boolean(selectedPreset);
  const isDataEntryProfile = selectedPreset?.measure === "kdph";
  const measure: ExamSpeedMeasure = selectedPreset?.measure ?? "wpm";

  const expected = useMemo(() => splitCharacters(passage), [passage]);
  const actual = useMemo(() => splitCharacters(typed), [typed]);
  const analysis = useMemo(() => analyzeTyping(passage, typed), [passage, typed]);
  const wordReview = useMemo(() => {
    const expectedWords = passage.trim() ? passage.trim().split(/\s+/u) : [];
    const typedWords = typed.trim() ? typed.trim().split(/\s+/u) : [];
    const length = Math.max(expectedWords.length, typedWords.length);
    return Array.from({ length }, (_, index) => ({
      index: index + 1,
      expected: expectedWords[index] ?? "",
      typed: typedWords[index] ?? "",
      status: !expectedWords[index] ? "extra" : !typedWords[index] ? "missing" : expectedWords[index] === typedWords[index] ? "correct" : "different",
    }));
  }, [passage, typed]);
  const wordDifferences = wordReview.filter((item) => item.status !== "correct");
  const elapsedForScore = Math.max(1, elapsedSeconds);
  const netWpm = calculateWpm(analysis.correctCharacters, elapsedForScore);
  const grossWpm = calculateGrossWpm(analysis.totalTypedCharacters, elapsedForScore);
  const correctKdph = Math.round((analysis.correctCharacters / elapsedForScore) * 3600);
  const displayedSpeed = measure === "kdph" ? correctKdph : netWpm;
  const remaining = Math.max(0, durationSeconds - Math.floor(elapsedSeconds));
  const wordCount = passage.trim() ? passage.trim().split(/\s+/u).length : 0;
  const estimatedWordsNeeded = measure === "kdph"
    ? Math.ceil((targetSpeed * durationSeconds) / 18000)
    : Math.ceil((targetSpeed * durationSeconds) / 60);
  const enoughPassage = wordCount >= estimatedWordsNeeded;

  const applyLibraryPassage = useCallback((item: ExamPracticePassage, append = false) => {
    setSelectedPassageId(item.id);
    setSelectedPassageIds((current) => append ? [...current, item.id] : [item.id]);
    setPassage((current) => append && current.trim() ? `${current.trim()}\n\n${item.content}` : item.content);
    setPassageTitle((current) => append && current ? `${examCategory} exam passage set` : item.title);
    setPassageSource((current) => append && current ? `${current} + ${item.source}` : item.source);
    setPassageAttributions((current) => append ? [...current, { source: item.source, sourceUrl: item.sourceUrl }] : [{ source: item.source, sourceUrl: item.sourceUrl }]);
    setPassageProblem("");
  }, [examCategory]);

  const fetchFreshPassage = useCallback(async (): Promise<ExamPracticePassage | null> => {
    if (fetchingPassage) return null;
    setFetchingPassage(true);
    setPassageProblem("");
    try {
      const result = await api<{ passage: ExamPracticePassage; external: boolean; message?: string }>("/api/practice/passages/fetch-free", {
        method: "POST",
        body: jsonBody({
          language,
          examCategory,
          topic: passageTopic.trim() || undefined,
          excludeIds: [...new Set([...attemptedIds, ...selectedPassageIds])],
        }),
      });
      const fetched = { ...result.passage, wordCount: result.passage.wordCount || passageWordCount(result.passage.content) };
      setPassageBank((current) => current.some((item) => item.id === fetched.id)
        ? current.map((item) => item.id === fetched.id ? fetched : item)
        : [fetched, ...current]);
      if (!result.external && result.message) setPassageProblem(result.message);
      return fetched;
    } catch (cause) {
      setPassageProblem(cause instanceof Error ? cause.message : "The free passage source could not be reached. Your local passages are still available.");
      return null;
    } finally {
      setFetchingPassage(false);
    }
  }, [fetchingPassage, language, examCategory, passageTopic, attemptedIds, selectedPassageIds]);

  useEffect(() => {
    let alive = true;
    void api<{ passages: ExamPracticePassage[] }>("/api/practice/passages")
      .then((result) => { if (alive && result.passages?.length) setPassageBank(result.passages); })
      .catch(() => { /* Keep the bundled passage bank available offline. */ });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const localIds = readAttemptedPassageIds(user?.id);
    let alive = true;
    const refreshLocal = window.setTimeout(() => { if (alive) setAttemptedIds(localIds); }, 0);
    if (!user?.id) return () => { alive = false; window.clearTimeout(refreshLocal); };
    void api<{ passageIds: string[] }>("/api/practice/passages/attempted")
      .then((result) => {
        if (!alive) return;
        const merged = new Set([...localIds, ...(result.passageIds ?? [])]);
        setAttemptedIds(merged);
        saveAttemptedPassageIds(merged, user.id);
      })
      .catch(() => { /* Local attempt history still works when signed out or offline. */ });
    return () => { alive = false; window.clearTimeout(refreshLocal); };
  }, [user?.id]);

  useEffect(() => {
    if (screen !== "setup") return;
    const explicitSelection = autoSelectToken !== handledAutoSelectTokenRef.current;
    if (explicitSelection) handledAutoSelectTokenRef.current = autoSelectToken;
    const currentlySelected = passageBank.find((item) => item.id === selectedPassageId);
    if (!explicitSelection && ((currentlySelected?.language === language && !attemptedIds.has(currentlySelected.id)) || selectedPassageId === "custom")) return;
    const candidates = passageBank.filter((item) => item.language === language && item.examCategory === examCategory);
    const matchingUnseen = candidates.find((item) => !attemptedIds.has(item.id));
    if (matchingUnseen) {
      autoFetchKeyRef.current = "";
      const timer = window.setTimeout(() => applyLibraryPassage(matchingUnseen), 0);
      return () => window.clearTimeout(timer);
    }

    const fetchKey = `${language}:${examCategory}:${attemptedIds.size}`;
    if (autoFetchKeyRef.current !== fetchKey && !fetchingPassage) {
      autoFetchKeyRef.current = fetchKey;
      void fetchFreshPassage().then((fresh) => {
        if (fresh) applyLibraryPassage(fresh);
        else {
          const fallback = passageBank.find((item) => item.language === language && !attemptedIds.has(item.id));
          if (fallback) applyLibraryPassage(fallback);
        }
      });
    }
  }, [language, examCategory, passageBank, attemptedIds, screen, autoSelectToken, selectedPassageId, fetchingPassage, applyLibraryPassage, fetchFreshPassage]);

  useEffect(() => {
    if (!started || finished) return;

    const timer = window.setInterval(() => {
      const startedAt = startedAtRef.current;
      if (startedAt === null) return;
      const elapsed = Math.min(durationSeconds, (Date.now() - startedAt) / 1000);
      setElapsedSeconds(elapsed);

      if (elapsed >= durationSeconds) {
        setElapsedSeconds(durationSeconds);
        setStarted(false);
        setFinished(true);
        setScreen("results");
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [started, finished, durationSeconds]);

  useEffect(() => {
    if (!finished || saved || savedOnceRef.current) return;
    savedOnceRef.current = true;

    const completed = saveTypingSession({
      language,
      difficulty: "advanced",
      passageId: `exam-${examKind}-${attemptIdRef.current ?? "unavailable"}`,
      passageTitle: `${examName}: ${passageTitle}`,
      durationSeconds,
      elapsedSeconds: Math.min(durationSeconds, Math.max(1, elapsedSeconds)),
      netWpm,
      grossWpm,
      accuracy: analysis.accuracy,
      correctCharacters: analysis.correctCharacters,
      incorrectCharacters: analysis.incorrectCharacters,
      totalTypedCharacters: analysis.totalTypedCharacters,
      mode: "exam",
      examProfileId: examKind,
      targetWpm: measure === "wpm" ? targetSpeed : undefined,
      backspaceCount,
    });

    setSaved(Boolean(completed));
    if (completed) {
      recordSession({
        id: completed.id,
        date: completed.completedAt,
        wpm: completed.netWpm,
        accuracy: completed.accuracy,
        duration: completed.elapsedSeconds,
      });
      if (user?.id) {
        void enqueueAccountSyncOperation(user.id, "typing-session", completed as unknown as Record<string, unknown>, completed.id);
      }
    }
  }, [finished, saved, language, examKind, examName, passageTitle, durationSeconds, elapsedSeconds, netWpm, grossWpm, analysis, measure, targetSpeed, backspaceCount, recordSession, user?.id]);

  const addFreshPassage = async () => {
    const fresh = await fetchFreshPassage();
    if (fresh) applyLibraryPassage(fresh, wordCount < estimatedWordsNeeded);
  };

  const nextUnseenPassage = async () => {
    const append = wordCount < estimatedWordsNeeded;
    const matchingUnseen = matchingPassages.find((item) => !attemptedIds.has(item.id) && !selectedPassageIds.includes(item.id));
    if (matchingUnseen) {
      applyLibraryPassage(matchingUnseen, append);
      return;
    }
    if (append) {
      const fresh = await fetchFreshPassage();
      if (fresh) applyLibraryPassage(fresh, true);
      else {
        const localFallback = otherPassages.find((item) => !attemptedIds.has(item.id) && !selectedPassageIds.includes(item.id));
        if (localFallback) applyLibraryPassage(localFallback, true);
      }
      return;
    }
    const otherUnseen = otherPassages.find((item) => !attemptedIds.has(item.id) && !selectedPassageIds.includes(item.id));
    if (otherUnseen) { applyLibraryPassage(otherUnseen); return; }
    const fresh = await fetchFreshPassage();
    if (fresh) applyLibraryPassage(fresh);
  };

  const resetTest = () => {
    setTyped("");
    setStarted(false);
    setFinished(false);
    setElapsedSeconds(0);
    setSaved(false);
    setBackspaceCount(0);
    startedAtRef.current = null;
    attemptIdRef.current = crypto.randomUUID();
    savedOnceRef.current = false;
    setScreen("test");
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const chooseLanguage = (nextLanguage: ExamLanguage) => {
    if (isDataEntryProfile) return;
    setLanguage(nextLanguage);
    setSelectedPassageId("");
    setAutoSelectToken((token) => token + 1);
    if (selectedPreset?.id === "ssc-chsl-2026-ldc-jsa") {
      setTargetSpeed(nextLanguage === "english" ? 35 : 30);
    }
    if (selectedArchivePreset) {
      setTargetSpeed(nextLanguage === "english" ? selectedArchivePreset.targetSpeedWpm : (selectedArchivePreset.hindiTargetWpm ?? selectedArchivePreset.targetSpeedWpm));
    }
  };

  const changeExamKind = (kind: string) => {
    setExamKind(kind);
    setSelectedPassageId("");
    setAutoSelectToken((token) => token + 1);
    setBackspaceRule("allowed");
    setDeleteRule("allowed");
    setArrowRule("allowed");
    setPasteRule("allowed");
    setEnterRule("allowed");
    const preset = SSC_CHSL_2026_PRESETS.find((item) => item.id === kind);
    const group = AR_POPULAR_EXAM_GROUPS.find((item) => `ar-${item.id}` === kind);
    const archivePreset = EXAMS_CATALOG.find((item) => item.id === kind);
    if (preset) {
      setExamName(preset.name);
      setDurationSeconds(preset.durationSeconds);
      setTargetSpeed(preset.targetSpeed);
      setLanguage(preset.language);
      setExamCategory(inferExamPassageCategory(preset.name));
      setSelectedPassageId("");
      setMinAccuracyPercent(null);
      setTargetKeystrokes(null);
      setWordHighlightAllowed(true);
      setErrorRuleLabel("");
    } else if (archivePreset) {
      const nextLanguage: ExamLanguage = archivePreset.defaultLayout === "english" ? "english" : "hindi";
      setExamName(archivePreset.name);
      setDurationSeconds(archivePreset.durationMinutes * 60);
      setTargetSpeed(nextLanguage === "english" ? archivePreset.targetSpeedWpm : (archivePreset.hindiTargetWpm ?? archivePreset.targetSpeedWpm));
      setLanguage(nextLanguage);
      setExamCategory(inferExamPassageCategory(archivePreset.name));
      setSelectedPassageId("");
      setMinAccuracyPercent(archivePreset.minAccuracyPercent ?? null);
      setTargetKeystrokes(archivePreset.targetKeystrokes ?? null);
      setWordHighlightAllowed(Boolean(archivePreset.wordHighlightAllowed));
      setErrorRuleLabel(archivePreset.errorRuleLabel || "");
      const bsRule: ExamBackspaceRule = archivePreset.backspacePolicy === "Disabled" ? "disabled" : archivePreset.backspacePolicy === "Limited (Counted)" ? "current-word" : "allowed";
      setBackspaceRule(bsRule);
      if (bsRule === "disabled") {
        setDeleteRule("blocked");
        setArrowRule("blocked");
      }
      setPasteRule("blocked");
    } else if (group) {
      setExamName(group.name);
      setDurationSeconds(600);
      setTargetSpeed(30);
      setExamCategory(inferExamPassageCategory(group.name));
      setSelectedPassageId("");
      setMinAccuracyPercent(null);
      setTargetKeystrokes(null);
      setWordHighlightAllowed(true);
      setErrorRuleLabel("");
    } else {
      setExamName("My target exam");
      setDurationSeconds(600);
      setTargetSpeed(30);
      setExamCategory("SSC & Central");
      setSelectedPassageId("");
      setMinAccuracyPercent(null);
      setTargetKeystrokes(null);
      setWordHighlightAllowed(true);
      setErrorRuleLabel("");
    }
  };

  const applyCustomPassage = () => {
    const content = customDraftContent.trim();
    if (passageWordCount(content) < 10) return;
    setSelectedPassageId("custom");
    setSelectedPassageIds([]);
    setPassage(content);
    setPassageTitle(customDraftTitle.trim() || "Custom practice passage");
    setPassageSource("User supplied text");
    setPassageAttributions([]);
    setPassageProblem("");
  };

  const startTest = () => {
    if (!user) { setScreen("test"); return; }
    if (passage.trim().length < 50 || !enoughPassage || !examName.trim()) return;
    const passageIds = selectedPassageIds.filter((id) => passageBank.some((item) => item.id === id));
    if (passageIds.length) {
      const nextAttempted = new Set([...attemptedIds, ...passageIds]);
      setAttemptedIds(nextAttempted);
      saveAttemptedPassageIds(nextAttempted, user?.id);
      if (user?.id) {
        for (const id of passageIds) {
          void api(`/api/practice/passages/${encodeURIComponent(id)}/attempted`, { method: "POST", body: jsonBody({}) }).catch(() => {
            // Local history has already recorded the attempt and is merged on the next sync.
          });
        }
      }
    }
    setScreen("test");
    setTyped("");
    setElapsedSeconds(0);
    setStarted(false);
    setFinished(false);
    setSaved(false);
    setBackspaceCount(0);
    startedAtRef.current = null;
    attemptIdRef.current = crypto.randomUUID();
    savedOnceRef.current = false;
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleTyping = (value: string) => {
    if (finished) return;
    const nextValue = splitCharacters(value).slice(0, expected.length).join("");
    if (!started && nextValue.length > 0) {
      startedAtRef.current = Date.now();
      setStarted(true);
    }
    setTyped(nextValue);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Backspace") setBackspaceCount((count) => count + 1);
    const key = event.key.toLowerCase();
    const modifier = event.ctrlKey || event.metaKey;
    const protectedShortcut = modifier && ["x", "z", "y"].includes(key);
    const selectionShortcutBlocked = modifier && key === "a" && (arrowRule === "blocked" || backspaceRule !== "allowed" || deleteRule === "blocked");
    const pasteShortcutBlocked = (modifier && key === "v" || event.shiftKey && event.key === "Insert") && pasteRule !== "allowed";
    if (protectedShortcut || selectionShortcutBlocked || pasteShortcutBlocked || event.key === "Tab") {
      event.preventDefault();
      return;
    }

    const input = event.currentTarget;
    const hasSelection = input.selectionStart !== input.selectionEnd;
    const isPrintable = event.key.length === 1 && !modifier && !event.altKey;
    if (hasSelection && isPrintable && (backspaceRule !== "allowed" || deleteRule === "blocked")) {
      event.preventDefault();
      return;
    }

    if (event.key === "Enter" && enterRule === "blocked") {
      event.preventDefault();
      return;
    }

    if (event.key === "Delete" && deleteRule === "blocked") {
      event.preventDefault();
      return;
    }

    const navigationKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
    if (navigationKeys.includes(event.key) && arrowRule === "blocked") {
      event.preventDefault();
      return;
    }

    if (event.key !== "Backspace" || backspaceRule === "allowed") return;
    const caret = input.selectionStart;
    const selectionEnd = input.selectionEnd;
    if (backspaceRule === "disabled" || caret !== selectionEnd) {
      event.preventDefault();
      return;
    }

    if (backspaceRule === "current-word") {
      if (caret <= backspaceBoundary(typed, caret, 1)) event.preventDefault();
    }

    if (backspaceRule === "last-two-words" && caret <= backspaceBoundary(typed, caret, 2)) {
      event.preventDefault();
    }
  };

  const selectPassage = (value: string) => {
    setSelectedPassageId("custom");
    setSelectedPassageIds([]);
    setPassage(value);
    setPassageTitle("Custom practice passage");
    setPassageSource("User supplied text");
    setPassageAttributions([]);
  };

  return (
    <main className="exam-prep">
      <header className="exam-page-heading">
        <div>
          <p className="typing-eyebrow">EXAM READINESS</p>
          <h1>Exam Preparation</h1>
          <p>Practise with a timed screen-to-screen test and the correction rule you select.</p>
        </div>
        <div className="exam-page-icon"><GraduationCap size={25} /></div>
      </header>

      {screen === "setup" && (
        <>
          <section className="exam-trust-note" role="note">
            <ShieldCheck size={21} />
            <div>
              <strong>Practice estimate, not an official result</strong>
              <p>Exam rules can change by recruitment cycle and post. Compare the settings and passage with your current notice. This simulator will report whether you reached the speed target; it cannot certify that you qualify.</p>
            </div>
          </section>

          <div className="exam-config-grid">
            <section className="panel exam-config-panel">
              <div className="panel-title">TEST SETTINGS</div>
              <label className="exam-field">
                <span>Exam profile</span>
                <select value={examKind} onChange={(event) => changeExamKind(event.target.value)}>
                  <optgroup label="Verified SSC CHSL 2026 profiles">
                    {SSC_CHSL_2026_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
                  </optgroup>
                  <optgroup label="AR popular exam groups · unverified templates">
                    {AR_POPULAR_EXAM_GROUPS.map((group) => <option key={group.id} value={`ar-${group.id}`}>{group.name}</option>)}
                  </optgroup>
                  <optgroup label="Exam profiles from uploaded catalogue">
                    {EXAMS_CATALOG.map((preset) => <option key={preset.id} value={preset.id}>{preset.shortName} · {preset.durationMinutes} min</option>)}
                  </optgroup>
                  <option value="custom">Custom exam profile</option>
                </select>
              </label>

              {(examKind === "custom" || selectedArGroup || selectedArchivePreset) && (
                <label className="exam-field">
                  <span>Exam or post name</span>
                  <input value={examName} maxLength={80} onChange={(event) => setExamName(event.target.value)} />
                </label>
              )}

              <div className="exam-field-row">
                <label className="exam-field">
                  <span>Language</span>
                  <select value={language} disabled={isDataEntryProfile} onChange={(event) => chooseLanguage(event.target.value as ExamLanguage)}>
                    <option value="english">English</option>
                    <option value="hindi">हिंदी</option>
                  </select>
                </label>
                <label className="exam-field">
                  <span>Target speed ({measure === "kdph" ? "key depressions/hour" : "WPM"})</span>
                  <input type="number" min={1} max={measure === "kdph" ? 50000 : 200} value={targetSpeed} disabled={isVerifiedProfile} onChange={(event) => setTargetSpeed(Math.min(measure === "kdph" ? 50000 : 200, Math.max(1, Number(event.target.value) || 1)))} />
                </label>
              </div>

              <div className="exam-field-row">
                <label className="exam-field">
                  <span>Test duration</span>
                  <select value={durationSeconds} disabled={isVerifiedProfile} onChange={(event) => setDurationSeconds(Number(event.target.value))}>
                    {Array.from(new Set([...DURATIONS, durationSeconds])).sort((a, b) => a - b).map((seconds) => <option key={seconds} value={seconds}>{seconds / 60} minutes</option>)}
                  </select>
                </label>
              </div>

              <details className="exam-advanced-settings">
                <summary>Keyboard correction settings</summary>
                <div className="exam-field-row">
                <label className="exam-field">
                  <span>Backspace rule</span>
                  <select value={backspaceRule} onChange={(event) => setBackspaceRule(event.target.value as ExamBackspaceRule | "")}>
                    {BACKSPACE_RULES.map((rule) => <option key={rule} value={rule}>{backspaceRuleLabel(rule)}</option>)}
                  </select>
                </label>
              </div>

              <div className="exam-field-row">
                <label className="exam-field">
                  <span>Delete key</span>
                  <select value={deleteRule} onChange={(event) => setDeleteRule(event.target.value as InputRule)}>
                    <option value="allowed">Allowed</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </label>
                <label className="exam-field">
                  <span>Arrow and cursor keys</span>
                  <select value={arrowRule} onChange={(event) => setArrowRule(event.target.value as InputRule)}>
                    <option value="allowed">Allowed</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </label>
              </div>

              <div className="exam-field-row">
                <label className="exam-field">
                  <span>Paste text</span>
                  <select value={pasteRule} onChange={(event) => setPasteRule(event.target.value as InputRule)}>
                    <option value="allowed">Allowed</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </label>
                <label className="exam-field">
                  <span>Enter key</span>
                  <select value={enterRule} onChange={(event) => setEnterRule(event.target.value as InputRule)}>
                    <option value="allowed">Allowed</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </label>
              </div>

              <div className="exam-rule-summary">
                <CheckCircle2 size={17} />
                <span>Practice defaults allow correction keys. Change them here if your current exam notice says otherwise.</span>
              </div>
              </details>

              <details className="exam-advanced-settings exam-profile-details">
                <summary>Profile source and notes</summary>
              {selectedPreset?.verified && (
                <div className="exam-source-card">
                  <strong>SSC CHSL 2026 profile</strong>
                  <p>Speed and duration follow the current notice. Check the linked notice and adjust correction keys above if needed.</p>
                  <a href={selectedPreset.sourceUrl} target="_blank" rel="noreferrer">Open official SSC notice <ArrowRight size={14} /></a>
                </div>
              )}

              {selectedArGroup && (
                <div className="exam-source-card exam-template-card">
                  <strong>Popular exam group template · verify before testing</strong>
                  <p>Starter template only. Check your current official recruitment notice before relying on these values.</p>
                  <a href={AR_EXAMS_DIRECTORY} target="_blank" rel="noreferrer">Browse AR's public exam directory <ArrowRight size={14} /></a>
                </div>
              )}

              {selectedArchivePreset && (
                <div className="exam-source-card exam-template-card">
                  <strong>Profile from the uploaded exam catalogue</strong>
                  <p>{selectedArchivePreset.conductingBody} · {selectedArchivePreset.errorRuleLabel}. The listed settings and source name are preserved from the uploaded exam bank. Recruitment-cycle details can change, so compare them with the latest notice for the post.</p>
                </div>
              )}
              </details>

            </section>

            <section className="panel exam-passage-panel">
              <div className="exam-passage-heading">
                <div>
                  <div className="panel-title">PRACTICE TEXT</div>
                  <h2>{passageTitle}</h2>
                </div>
                <span className="exam-original-badge">{selectedPassageId === "custom" ? "Custom" : passageSource.includes("Wikipedia") ? "Wikipedia" : "Curated"}</span>
              </div>
              <p className="small-muted">Passages match your exam and language. When you need more text, add another unseen passage or fetch a free Wikipedia source; no AI key is needed.</p>
              <div className="exam-passage-selector-row">
                <label className="exam-field">
                  <span>Exam category</span>
                  <select value={examCategory} onChange={(event) => { setExamCategory(event.target.value as ExamPassageCategory); setSelectedPassageId(""); setAutoSelectToken((token) => token + 1); }}>
                    {EXAM_PASSAGE_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                  </select>
                </label>
                <label className="exam-field">
                  <span>Passage library · {language === "english" ? "English" : "Hindi"}</span>
                  <select value={selectedPassageId} onChange={(event) => {
                    const selected = passageBank.find((item) => item.id === event.target.value);
                    if (selected) applyLibraryPassage(selected);
                  }}>
                    <option value="">Choose a passage</option>
                    <optgroup label={`Matching ${examCategory}`}>
                      {matchingPassages.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.wordCount || passageWordCount(item.content)} words{attemptedIds.has(item.id) ? " · practised" : ""}</option>)}
                    </optgroup>
                    <optgroup label="Other Categories">
                      {otherPassages.map((item) => <option key={item.id} value={item.id}>{item.examCategory}: {item.title} · {item.wordCount || passageWordCount(item.content)} words{attemptedIds.has(item.id) ? " · practised" : ""}</option>)}
                    </optgroup>
                    {selectedPassageId === "custom" && <option value="custom">Custom passage</option>}
                  </select>
                </label>
                <button type="button" className="secondary-button exam-next-unseen" disabled={fetchingPassage} onClick={() => void nextUnseenPassage()}>{wordCount < estimatedWordsNeeded ? "Add Unseen Passage" : "Next Unseen"} <ArrowRight size={15} /></button>
              </div>
              <button type="button" className="secondary-button exam-fetch-passage" disabled={fetchingPassage} onClick={() => void addFreshPassage()}>
                <ArrowRight size={14} /> {fetchingPassage ? "Fetching a free passage…" : "Fetch free exam passage"}
              </button>
              <details className="exam-advanced-settings exam-passage-tools">
                <summary>Search a topic or paste your own text</summary>
                <label className="exam-field">
                  <span>Wikipedia topic (optional)</span>
                  <input value={passageTopic} maxLength={120} onChange={(event) => setPassageTopic(event.target.value)} placeholder="Example: railway recruitment in India" />
                </label>
                <label className="exam-field">
                  <span>Passage title (optional)</span>
                  <input value={customDraftTitle} maxLength={120} onChange={(event) => setCustomDraftTitle(event.target.value)} placeholder="My practice passage" />
                </label>
                <label className="exam-field">
                  <span>Paste passage text</span>
                  <textarea className="exam-custom-passage-editor" value={customDraftContent} onChange={(event) => setCustomDraftContent(event.target.value)} placeholder="Paste English or Hindi passage here…" />
                </label>
                <button type="button" className="secondary-button" disabled={passageWordCount(customDraftContent) < 10} onClick={applyCustomPassage}>Use this passage</button>
              </details>
              <label className="exam-field">
                <span>Passage text</span>
                <textarea className="exam-passage-editor" value={passage} onChange={(event) => selectPassage(event.target.value)} spellCheck={false} />
              </label>
              {passageAttributions.length > 0 && <div className="exam-passage-attribution"><span>Source</span>{passageAttributions.map((item, index) => <span key={`${item.source}-${index}`}>{item.sourceUrl ? <a href={item.sourceUrl} target="_blank" rel="noreferrer">{item.source}</a> : item.source}</span>)}</div>}
              {passageProblem && <div className="exam-passage-error" role="status">{passageProblem}</div>}
              <div className={`exam-passage-count ${enoughPassage ? "" : "exam-passage-short"}`}>
                {wordCount} words · about {estimatedWordsNeeded} are needed for the full session. {enoughPassage ? "Ready to start." : "Add unseen passages to reach the full test length."}
              </div>
              <button type="button" className="primary-button exam-start-button" disabled={!enoughPassage || passage.trim().length < 50 || !examName.trim()} onClick={startTest}>
                {user ? "Start exam practice" : "Sign in to start test"} <ArrowRight size={16} />
              </button>
            </section>
          </div>
        </>
      )}

      {screen === "test" && !authLoading && !user && (
        <AuthGate
          title={`Sign in to start ${examName}`}
          description="Sign in or create a free account to take timed exam tests and save your speed and accuracy history."
          backTo="/exams"
          backLabel="Back to exams"
        />
      )}

      {screen === "test" && authLoading && (
        <div className="panel exam-detail-loading">Checking your account…</div>
      )}

      {screen === "test" && Boolean(user) && (
        <>
          <div className="exam-live-toolbar">
            <button
              type="button"
              className="exam-back-button"
              onClick={() => {
                if (shouldAutoStart) navigateBackOrFallback(navigate, "/exams");
                else setScreen("setup");
              }}
            >
              <ArrowLeft size={16} /> {shouldAutoStart ? "Back" : "Change settings"}
            </button>
            <div className="exam-live-details">
              <span>{examName}</span>
              <span>{language === "english" ? "English" : "हिंदी"}</span>
              <span>Backspace: {backspaceRule ? backspaceRuleLabel(backspaceRule) : "Allowed"}</span>
              <span>Highlight: {wordHighlightAllowed ? "On" : "Off (exam rule)"}</span>
              {minAccuracyPercent !== null && <span>Min accuracy: {minAccuracyPercent}%</span>}
              {targetKeystrokes !== null && <span>Target: {targetKeystrokes.toLocaleString("en-IN")} keystrokes</span>}
              <span>Paste: {pasteRule === "allowed" ? "Allowed" : "Blocked"}</span>
            </div>
          </div>
          {errorRuleLabel && (
            <div className="exam-rule-summary" role="note" style={{ marginTop: 0 }}>
              <ShieldCheck size={16} />
              <span><strong>Enforced rule:</strong> {errorRuleLabel}</span>
            </div>
          )}
          <section className="exam-live-stats" aria-live="polite">
            <div><span>TIME LEFT</span><strong>{formatTime(remaining)}</strong></div>
            <div><span>CHARACTERS</span><strong>{analysis.totalTypedCharacters}</strong></div>
            <div><span>TARGET</span><strong>{targetSpeed} {measure === "kdph" ? "KDPH" : "WPM"}</strong></div>
            <div><span>BACKSPACE</span><strong>{backspaceCount}</strong></div>
          </section>

          <section className="panel exam-test-panel">
            <div className="exam-passage-heading">
              <div><div className="panel-title">PASSAGE · {passageTitle}</div><p>Type the text exactly as shown. The timer starts with your first character.</p></div>
              <span className="exam-remaining-label">{analysis.progress}% complete</span>
            </div>
            <div className="exam-passage-display" aria-label="Passage to type">
              {splitCharacters(passage).map((character, index) => {
                let state = "pending";
                if (finished && index < actual.length) state = actual[index] === character ? "correct" : "incorrect";
                else if (!finished && wordHighlightAllowed && index < actual.length) state = actual[index] === character ? "correct" : "incorrect";
                else if (!finished && index === actual.length) state = "current";
                return <span key={`${index}-${character}`} className={`exam-passage-character ${state}`}>{character === " " ? "\u00a0" : character}</span>;
              })}
            </div>
            <label htmlFor="exam-typing-input" className="exam-field exam-input-label"><span>YOUR TYPING AREA</span></label>
            <textarea
              ref={inputRef}
              id="exam-typing-input"
              className="exam-typing-input"
              value={typed}
              onChange={(event) => handleTyping(event.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={(event) => {
                if (pasteRule !== "allowed") event.preventDefault();
              }}
              onDrop={(event) => {
                if (pasteRule !== "allowed") event.preventDefault();
              }}
              onCut={(event) => {
                if (backspaceRule !== "allowed" || deleteRule === "blocked") event.preventDefault();
              }}
              onBeforeInput={(event) => {
                const inputType = (event.nativeEvent as InputEvent).inputType;
                if (inputType === "deleteContentBackward" && backspaceRule === "disabled") event.preventDefault();
                if (inputType === "deleteContentForward" && deleteRule === "blocked") event.preventDefault();
                if (inputType.startsWith("insert") && event.currentTarget.selectionStart !== event.currentTarget.selectionEnd && (backspaceRule !== "allowed" || deleteRule === "blocked")) event.preventDefault();
              }}
              onSelect={(event) => {
                const input = event.currentTarget;
                if (arrowRule === "blocked" && input.selectionStart !== input.selectionEnd) {
                  input.setSelectionRange(typed.length, typed.length);
                }
              }}
              onClick={(event) => {
                if (arrowRule === "blocked") {
                  const input = event.currentTarget;
                  window.setTimeout(() => input.setSelectionRange(typed.length, typed.length), 0);
                }
              }}
              disabled={finished}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              placeholder="Click here and begin typing..."
              aria-describedby="exam-typing-help"
            />
            <div className="exam-test-footer">
              <p id="exam-typing-help">{analysis.remainingCharacters} characters remaining · Paste {pasteRule === "allowed" ? "is allowed" : "is blocked"}.</p>
              <button type="button" className="primary-button" disabled={!started} onClick={() => { setElapsedSeconds(Math.max(1, (Date.now() - (startedAtRef.current ?? Date.now())) / 1000)); setStarted(false); setFinished(true); setScreen("results"); }}>
                Submit test <ArrowRight size={15} />
              </button>
            </div>
          </section>
          <p className="exam-live-note"><Clock3 size={15} /> Your test is saved on this device when you submit. You can stop the test at any time.</p>
        </>
      )}

      {screen === "results" && (
        <section className="panel exam-result-panel" role="status">
          <div className="exam-result-icon"><GraduationCap size={28} /></div>
          <div className="panel-title">PRACTICE RESULT · {examName}</div>
          <h2>
            {displayedSpeed >= targetSpeed && (minAccuracyPercent === null || analysis.accuracy >= minAccuracyPercent)
              ? "Practice speed & accuracy target reached"
              : "Keep practising toward your target"}
          </h2>
          <p>This is a practice estimate from this passage and the enforced exam settings. It is not an official pass or qualification decision.</p>
          <div className="exam-result-stats">
            <div><strong>{netWpm}</strong><span>Net WPM</span></div>
            <div><strong>{correctKdph.toLocaleString("en-IN")}</strong><span>Correct KDPH estimate</span></div>
            <div><strong>{grossWpm}</strong><span>Gross WPM</span></div>
            <div><strong>{analysis.accuracy}%</strong><span>Character accuracy{minAccuracyPercent !== null ? ` (min ${minAccuracyPercent}%)` : ""}</span></div>
            <div><strong>{analysis.incorrectCharacters}</strong><span>Character errors</span></div>
            <div><strong>{backspaceCount}</strong><span>Backspace presses</span></div>
            <div><strong>{formatTime(Math.floor(elapsedSeconds))}</strong><span>Time used</span></div>
            <div><strong>{targetSpeed.toLocaleString("en-IN")}</strong><span>Target {measure === "kdph" ? "KDPH" : "WPM"}</span></div>
          </div>
          <div className="exam-result-explanation">
            <ShieldCheck size={18} />
            <span>{measure === "kdph" ? "KDPH estimate: correctly matched characters ÷ elapsed seconds × 3,600. SSC's formal DEO evaluation rules may include additional mistake calculations." : "Practice WPM: correctly matched characters ÷ 5 ÷ minutes. Real exams may use word-level, full/half mistake, exemption, or other rules. Confirm the applicable notice and evaluation instructions."}</span>
          </div>
          <div className="exam-result-review">
            <div className="exam-result-review-heading"><h3>Word-by-word review</h3><span>{wordDifferences.length} differences</span></div>
            {wordDifferences.length ? <div className="exam-result-word-list">{wordDifferences.slice(0, 100).map((item) => <div className={`exam-result-word ${item.status}`} key={`${item.index}-${item.expected}`}><span>Word {item.index}</span><strong>{item.expected || "No source word"}</strong><span>{item.status === "missing" ? "Missing" : item.status === "extra" ? `Extra: ${item.typed}` : `Typed: ${item.typed}`}</span></div>)}</div> : <p className="exam-result-no-errors">No word-level differences in the submitted text.</p>}
          </div>
          <p className="exam-saved-note">{saved ? "Saved to this device's practice history." : "The result could not be saved in browser storage."}</p>
          <div className="exam-result-actions">
            <button type="button" className="secondary-button" onClick={() => window.print()}><Download size={15} /> Save as PDF</button>
            <button type="button" className="primary-button" onClick={resetTest}><RotateCcw size={15} /> Retry this passage</button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                if (shouldAutoStart) navigateBackOrFallback(navigate, "/exams");
                else setScreen("setup");
              }}
            >
              <ArrowLeft size={15} /> {shouldAutoStart ? "Back" : "Back to settings"}
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
