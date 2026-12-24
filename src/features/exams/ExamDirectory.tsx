import { useEffect, useState } from "react";
import { ArrowDownWideNarrow, ArrowRight, Bookmark, BookmarkCheck, RefreshCw, Search, ShieldCheck, UsersRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import { useAuth } from "../account/useAuth";
import { SSC_CHSL_2026_PRESETS } from "./examRules";
import { EXAM_CATEGORIES, EXAMS_CATALOG } from "./archiveExamCatalog";
import { EXAM_PRACTICE_PASSAGES } from "./passages";
import "./ExamDirectory.css";

interface FilterOption { value: string; label?: string }
interface ExamProfile {
  id: string;
  examName: string;
  organization: string;
  category?: string | null;
  state: string;
  postName: string;
  recruitmentCycle: string;
  stageName: string;
  language: string;
  typingMode: string;
  verificationStatus: string;
  activeRuleVersion: number | null;
  sourceUrl?: string | null;
  rules: Record<string, unknown> | null;
  participants: number;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  rulesVerifiedAt?: string | null;
}
interface ExamListResponse {
  items: ExamProfile[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  filters: {
    states: FilterOption[];
    organizations: FilterOption[];
    categories: FilterOption[];
    languages: FilterOption[];
    testTypes: FilterOption[];
  };
}

interface UploadedExamCheck {
  presetId: string;
  examName: string;
  category: string;
  status: "checked" | "unavailable";
  summary: string;
  sources: Array<{ title: string; url: string }>;
  checkedAt: string | null;
}

const sortOptions = [
  ["popular", "Most popular"],
  ["participants", "Most participants"],
  ["attempted", "Most attempted"],
  ["added", "Recently added"],
  ["updated", "Recently updated"],
  ["alphabetical", "Alphabetical"],
];

const longEnglishPracticePassageWords = EXAM_PRACTICE_PASSAGES.english.text.trim().split(/\s+/u).length;

function titleCase(value: string) {
  return value.replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function requirement(rules: Record<string, unknown> | null, names: string[]) {
  if (!rules) return undefined;
  for (const name of names) {
    const value = rules[name];
    if (typeof value === "number" || typeof value === "string") return value;
  }
  return undefined;
}

function speedLabel(profile: ExamProfile) {
  const speed = requirement(profile.rules, ["targetSpeed", "requiredSpeed", "minimumSpeed"]);
  const unit = requirement(profile.rules, ["speedUnit", "speedMeasure"]);
  return speed === undefined ? null : `${speed} ${String(unit || (profile.typingMode === "kdph" ? "KDPH" : "WPM")).toUpperCase()}`;
}

function durationLabel(profile: ExamProfile) {
  const seconds = requirement(profile.rules, ["durationSeconds", "testDurationSeconds"]);
  if (seconds === undefined || Number(seconds) <= 0) return null;
  const minutes = Number(seconds) / 60;
  return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)} min`;
}

function DateLabel({ value }: { value?: string | null }) {
  if (!value) return <span>Not recorded</span>;
  const date = new Date(value);
  return <span>{Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()}</span>;
}

export default function ExamDirectory() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [result, setResult] = useState<ExamListResponse | null>(null);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [organization, setOrganization] = useState("");
  const [category, setCategory] = useState("");
  const [language, setLanguage] = useState("");
  const [testType, setTestType] = useState("");
  const [sort, setSort] = useState("popular");
  const [page, setPage] = useState(1);
  const [presetQuery, setPresetQuery] = useState("");
  const [presetCategory, setPresetCategory] = useState("All Exams");
  const [presetPage, setPresetPage] = useState(1);
  const [bookmarkIds, setBookmarkIds] = useState<string[]>([]);
  const [bookmarkOwner, setBookmarkOwner] = useState("");
  const [uploadedChecks, setUploadedChecks] = useState<Record<string, UploadedExamCheck>>({});
  const [checkingPresetId, setCheckingPresetId] = useState("");
  const [catalogCheckMessage, setCatalogCheckMessage] = useState("");
  const [bookmarksOnly, setBookmarksOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ page: String(page), limit: "12", sort });
      if (query.trim()) params.set("q", query.trim());
      if (state) params.set("state", state);
      if (organization) params.set("organization", organization);
      if (category) params.set("category", category);
      if (language) params.set("language", language);
      if (testType) params.set("testType", testType);
      setLoading(true);
      setProblem("");
      api<ExamListResponse>(`/api/exams?${params}`)
        .then((payload) => { if (alive) setResult(payload); })
        .catch((cause) => { if (alive) setProblem(cause instanceof Error ? cause.message : "Exam profiles could not be loaded."); })
        .finally(() => { if (alive) setLoading(false); });
    }, query ? 220 : 0);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [query, state, organization, category, language, testType, sort, page]);

  useEffect(() => {
    let alive = true;
    const ownerId = user?.id;
    if (!ownerId) return;
    api<{ presetIds: string[] }>("/api/bookmarks")
      .then((payload) => { if (alive) { setBookmarkIds(payload.presetIds); setBookmarkOwner(ownerId); } })
      .catch(() => { if (alive) { setBookmarkIds([]); setBookmarkOwner(ownerId); } });
    return () => { alive = false; };
  }, [user?.id]);

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      api<{ checks: UploadedExamCheck[] }>("/api/exams/catalog-checks")
        .then(({ checks }) => { if (alive) setUploadedChecks(Object.fromEntries(checks.map((item) => [item.presetId, item]))); })
        .catch(() => { if (alive) setUploadedChecks({}); });
    }, 0);
    return () => { alive = false; window.clearTimeout(timer); };
  }, []);

  function updateFilter(setter: (value: string) => void, value: string) {
    setter(value);
    setPage(1);
  }

  const visibleBookmarkIds = bookmarkOwner === user?.id ? bookmarkIds : [];
  const showSavedOnly = Boolean(user && bookmarksOnly);
  const hasActiveProfileFilters = Boolean(query.trim() || state || organization || category || language || testType);
  const practicePresets = EXAMS_CATALOG.filter((exam) => {
    const matchesCategory = presetCategory === "All Exams" || exam.category === presetCategory;
    const searchText = `${exam.name} ${exam.shortName} ${exam.conductingBody} ${exam.category}`.toLowerCase();
    const matchesBookmark = !showSavedOnly || visibleBookmarkIds.includes(exam.id);
    return matchesCategory && matchesBookmark && (!presetQuery.trim() || searchText.includes(presetQuery.trim().toLowerCase()));
  });
  const presetPageCount = Math.max(1, Math.ceil(practicePresets.length / 12));
  const visiblePresets = practicePresets.slice((presetPage - 1) * 12, presetPage * 12);

  async function toggleBookmark(presetId: string) {
    if (!user) { navigate("/login"); return; }
    try {
      const result = await api<{ presetIds: string[] }>("/api/bookmarks/toggle", { method: "POST", body: JSON.stringify({ presetId }) });
      setBookmarkIds(result.presetIds);
      setBookmarkOwner(user.id);
      setPresetPage(1);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Saved exam presets could not be updated.");
    }
  }

  async function verifyUploadedExam(exam: typeof EXAMS_CATALOG[number]) {
    if (!user) { navigate(`/login?returnTo=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`); return; }
    setCheckingPresetId(exam.id);
    setCatalogCheckMessage("");
    try {
      const { check } = await api<{ check: UploadedExamCheck }>("/api/exams/catalog-verify", {
        method: "POST",
        body: JSON.stringify({ preset: exam }),
      });
      setUploadedChecks((current) => ({ ...current, [check.presetId]: check }));
      setCatalogCheckMessage(`${exam.shortName}: notice check saved.`);
    } catch (cause) {
      setCatalogCheckMessage(cause instanceof Error ? cause.message : "The current notice check could not be completed.");
    } finally { setCheckingPresetId(""); }
  }

  return (
    <main className="exam-directory">
      <header className="exam-directory-header">
        <div>
          <div className="exam-directory-eyebrow">EXAM PREP</div>
          <h1>Typing exams</h1>
          <p>Exam profiles and practice presets.</p>
        </div>
        <div className="exam-directory-header-note"><ShieldCheck size={17} /><span>Verified rules only</span></div>
      </header>

      <section className="exam-directory-controls" aria-label="Search and filter exams">
        <label className="exam-directory-search"><Search size={17} /><span className="sr-only">Search exams</span><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search exam, organization, post, cycle" /></label>
        <label><span className="sr-only">Filter by state</span><select value={state} onChange={(event) => updateFilter(setState, event.target.value)}><option value="">All states</option>{(result?.filters.states ?? []).map((item) => <option key={item.value} value={item.value}>{titleCase(item.value)}</option>)}</select></label>
        <label><span className="sr-only">Filter by organization</span><select value={organization} onChange={(event) => updateFilter(setOrganization, event.target.value)}><option value="">All organizations</option>{(result?.filters.organizations ?? []).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label><span className="sr-only">Filter by category</span><select value={category} onChange={(event) => updateFilter(setCategory, event.target.value)}><option value="">All categories</option>{(result?.filters.categories ?? []).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label><span className="sr-only">Filter by language</span><select value={language} onChange={(event) => updateFilter(setLanguage, event.target.value)}><option value="">All languages</option>{(result?.filters.languages ?? []).map((item) => <option key={item.value} value={item.value}>{titleCase(item.value)}</option>)}</select></label>
        <label><span className="sr-only">Filter by test type</span><select value={testType} onChange={(event) => updateFilter(setTestType, event.target.value)}><option value="">All test types</option>{(result?.filters.testTypes ?? []).map((item) => <option key={item.value} value={item.value}>{titleCase(item.value)}</option>)}</select></label>
        <label className="exam-directory-sort"><ArrowDownWideNarrow size={15} /><span className="sr-only">Sort exams</span><select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>{sortOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </section>

      <div className="exam-directory-results"><span>{loading ? "Loading exams…" : hasActiveProfileFilters ? (result?.total ? `${result.total} matching published profiles` : "No published profiles match these filters") : result?.total ? `${result.total} published exam profiles` : "No published profiles yet · SSC CHSL practice is ready below"}</span></div>
      {problem && <div className="exam-directory-error" role="alert">{problem}</div>}
      {loading && !result ? <div className="exam-directory-skeleton" aria-label="Loading" /> : null}

      {!!result?.items.length && <div className="exam-profile-grid">
        {result.items.map((profile) => {
          const speed = speedLabel(profile);
          const duration = durationLabel(profile);
          return <article className="exam-profile-card" key={profile.id}>
            <div className="exam-profile-card-top"><span className="exam-profile-category">{profile.category || profile.organization}</span><span className={profile.verificationStatus === "verified" ? "exam-verification verified" : "exam-verification pending"}>{profile.verificationStatus === "verified" ? <><ShieldCheck size={13} /> Verified</> : <>Under verification</>}</span></div>
            <h2>{profile.examName}</h2>
            <div className="exam-profile-post">{profile.organization} <span>·</span> {profile.postName}</div>
            <div className="exam-profile-tags"><span>{titleCase(profile.state)}</span><span>{titleCase(profile.language)}</span><span>{titleCase(profile.typingMode)}</span><span>{profile.recruitmentCycle}</span></div>
            <div className="exam-profile-metrics">
              <div><strong>{speed || "—"}</strong><span>Required speed</span></div>
              <div><strong>{duration || "—"}</strong><span>Test duration</span></div>
              <div><strong><UsersRound size={14} /> {profile.participants.toLocaleString()}</strong><span>TypingPro participants</span></div>
            </div>
            <div className="exam-profile-footer"><div><span>Rules verified</span><DateLabel value={profile.rulesVerifiedAt} /></div><div><span>Updated</span><DateLabel value={profile.updatedAt} /></div><Link to={`/exams/${encodeURIComponent(profile.id)}`} aria-label={`View ${profile.examName}, ${profile.postName}`}>View details <ArrowRight size={14} /></Link></div>
          </article>;
        })}
      </div>}

      <section className="practice-catalog-section">
        <div className="practice-catalog-heading">
          <div><div className="exam-directory-eyebrow">EXAM PRACTICE LIBRARY · {SSC_CHSL_2026_PRESETS.length + EXAMS_CATALOG.length} OPTIONS</div><h2>All exam practice</h2><p>The 3 verified SSC patterns and {EXAMS_CATALOG.length} searchable presets are available together below. Unverified presets are labelled as starting settings.</p></div>
        </div>
        <div className="practice-catalog-controls">
          <label className="exam-directory-search"><Search size={16} /><span className="sr-only">Search practice presets</span><input value={presetQuery} onChange={(event) => { setPresetQuery(event.target.value); setPresetPage(1); }} placeholder="Search exam or recruiting body" /></label>
          <label><span className="sr-only">Filter practice presets</span><select value={presetCategory} onChange={(event) => { setPresetCategory(event.target.value); setPresetPage(1); }}><option value="All Exams">All categories</option>{EXAM_CATEGORIES.filter((item) => item !== "All Exams").map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          <button type="button" className={showSavedOnly ? "practice-bookmark-filter selected" : "practice-bookmark-filter"} onClick={() => { if (!user) { navigate("/login"); return; } setBookmarksOnly((value) => !value); setPresetPage(1); }}><BookmarkCheck size={14} />{showSavedOnly ? "All presets" : "Saved presets"}</button>
          <span className="practice-catalog-count">{practicePresets.length} presets</span>
        </div>
        {catalogCheckMessage && <div className="exam-directory-error uploaded-exam-check-feedback" role="status">{catalogCheckMessage}</div>}
        <div className="exam-profile-grid practice-preset-grid">
          {SSC_CHSL_2026_PRESETS.map((preset) => <article className="exam-profile-card verified-practice-card" key={preset.id}>
            <div className="exam-profile-card-top"><span className="exam-profile-category">SSC CHSL 2026</span><span className="exam-verification verified"><ShieldCheck size={13} /> Official source</span></div>
            <h2>{preset.name.split(" ").slice(4).join(" ")}</h2>
            <div className="exam-profile-post">Staff Selection Commission</div>
            <div className="exam-profile-metrics">
              <div><strong>{preset.durationSeconds / 60} min</strong><span>Test time</span></div>
              <div><strong>{preset.targetSpeed.toLocaleString()} {preset.measure.toUpperCase()}</strong><span>Required speed</span></div>
              <div><strong>{longEnglishPracticePassageWords} words</strong><span>English practice text</span></div>
            </div>
            <div className="exam-profile-footer"><span>Practice pattern</span><Link to={`/exams/simulator?verified=${encodeURIComponent(preset.id)}`}>Start practice <ArrowRight size={14} /></Link></div>
          </article>)}
          {visiblePresets.map((exam) => {
            const targetSpeed = exam.defaultLayout === "english" ? exam.targetSpeedWpm : (exam.hindiTargetWpm ?? exam.targetSpeedWpm);
            const languageLabel = exam.supportedLayouts.map((layout) => layout === "english" ? "English" : layout === "mangal-inscript" ? "Hindi · Mangal" : "Hindi · Kruti Dev").join(" / ");
            const latestCheck = uploadedChecks[exam.id];
            return <article className="exam-profile-card practice-preset-card" key={exam.id}>
              <div className="exam-profile-card-top"><span className="exam-profile-category">{exam.category}</span><button type="button" className={visibleBookmarkIds.includes(exam.id) ? "practice-bookmark saved" : "practice-bookmark"} aria-label={visibleBookmarkIds.includes(exam.id) ? `Remove ${exam.shortName} from saved presets` : `Save ${exam.shortName}`} onClick={() => void toggleBookmark(exam.id)}>{visibleBookmarkIds.includes(exam.id) ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}</button></div>
              <h2>{exam.name}</h2>
              <div className="exam-profile-post">{exam.conductingBody}</div>
              <div className="exam-profile-metrics"><div><strong>{targetSpeed} WPM</strong><span>Template speed</span></div><div><strong>{exam.durationMinutes} min</strong><span>Template duration</span></div><div><strong>{exam.minAccuracyPercent}%</strong><span>Suggested accuracy</span></div></div>
              <div className="practice-preset-details"><span>{languageLabel}</span><span>Backspace {exam.backspacePolicy.toLowerCase()}</span><span>{exam.errorRuleLabel}</span></div>
              <div className="uploaded-exam-public-check"><span>{latestCheck?.checkedAt ? `Latest rule check · ${new Date(latestCheck.checkedAt).toLocaleDateString()}` : "No current web check recorded"}</span>{latestCheck && <><p>{latestCheck.summary}</p>{latestCheck.sources.length > 0 && <nav aria-label={`Sources for ${exam.shortName}`}>{latestCheck.sources.slice(0, 2).map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.title} <ArrowRight size={11} /></a>)}</nav>}</>}<button type="button" disabled={checkingPresetId === exam.id} onClick={() => void verifyUploadedExam(exam)}><RefreshCw size={12} className={checkingPresetId === exam.id ? "is-checking" : ""} />{checkingPresetId === exam.id ? "Checking latest notice…" : "Verify latest rules"}</button></div>
              <div className="exam-profile-footer"><span>{exam.shortName}</span><Link to={`/exams/simulator?preset=${encodeURIComponent(exam.id)}`}>Use this preset <ArrowRight size={14} /></Link></div>
            </article>;
          })}
        </div>
        {!practicePresets.length && <div className="exam-directory-empty practice-catalog-empty"><div className="exam-directory-empty-icon"><Search size={23} /></div><h2>No matching practice presets</h2><p>Try a different exam name or category.</p></div>}
        {practicePresets.length > 12 && <nav className="exam-directory-pagination" aria-label="Practice preset pages"><button type="button" disabled={presetPage <= 1} onClick={() => setPresetPage((current) => current - 1)}>Previous</button><span>Page {presetPage} of {presetPageCount}</span><button type="button" disabled={presetPage >= presetPageCount} onClick={() => setPresetPage((current) => current + 1)}>Next</button></nav>}
      </section>

      {result && result.totalPages > 1 && <nav className="exam-directory-pagination" aria-label="Exam pages"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page {page} of {result.totalPages}</span><button type="button" disabled={page >= result.totalPages || loading} onClick={() => setPage((current) => current + 1)}>Next</button></nav>}
    </main>
  );
}
