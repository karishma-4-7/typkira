import { useEffect, useMemo, useState } from "react";
import { ArrowDownWideNarrow, ArrowRight, Bookmark, BookmarkCheck, Search, ShieldCheck, UsersRound } from "lucide-react";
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

const ALL_INDIAN_STATES = [
  "All India / Central",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu & Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

function inferStateForExam(exam: (typeof EXAMS_CATALOG)[number]): string {
  const hay = `${exam.name} ${exam.shortName} ${exam.conductingBody}`.toLowerCase();
  if (/\b(uttar pradesh|up\b|upsssc|uppsc|allahabad|uppcl|up police)\b/.test(hay)) return "Uttar Pradesh";
  if (/\b(madhya pradesh|mp\b|mpcpct|cpct|mppsc|mpesb|vyapam)\b/.test(hay)) return "Madhya Pradesh";
  if (/\b(bihar|bssc|bpsc|patna|beltron)\b/.test(hay)) return "Bihar";
  if (/\b(rajasthan|rsmssb|rssb|rpsc|jodhpur|high court rajasthan)\b/.test(hay)) return "Rajasthan";
  if (/\b(delhi|dsssb|dhs|ddc)\b/.test(hay)) return "Delhi";
  if (/\b(haryana|hssc|hpsc|hartron|punjab & haryana)\b/.test(hay)) return "Haryana";
  if (/\b(punjab|psssb|ppsc|chandigarh)\b/.test(hay)) return "Punjab";
  if (/\b(maharashtra|mpsc|bombay|mumbai|pune|nagpur)\b/.test(hay)) return "Maharashtra";
  if (/\b(gujarat|gsssb|gpsc|ahmedabad)\b/.test(hay)) return "Gujarat";
  if (/\b(uttarakhand|uksssc|ukpsc|nainital)\b/.test(hay)) return "Uttarakhand";
  if (/\b(jharkhand|jssc|jpsc|ranchi)\b/.test(hay)) return "Jharkhand";
  if (/\b(chhattisgarh|cgvyapam|cgpsc|bilaspur|raipur)\b/.test(hay)) return "Chhattisgarh";
  if (/\b(west bengal|wbpsc|wbss|calcutta|kolkata)\b/.test(hay)) return "West Bengal";
  if (/\b(odisha|osssc|ossc|opsc|cuttack)\b/.test(hay)) return "Odisha";
  if (/\b(assam|apsc|gauhati|guwahati)\b/.test(hay)) return "Assam";
  if (/\b(himachal|hpssc|hppsc|shimla)\b/.test(hay)) return "Himachal Pradesh";
  if (/\b(jammu|kashmir|jkssb|jkpsc|srinagar)\b/.test(hay)) return "Jammu & Kashmir";
  if (/\b(karnataka|kpsc|kea|bengaluru|bangalore)\b/.test(hay)) return "Karnataka";
  if (/\b(kerala|kerala psc|ernakulam)\b/.test(hay)) return "Kerala";
  if (/\b(tamil nadu|tnpsc|madras|chennai)\b/.test(hay)) return "Tamil Nadu";
  if (/\b(telangana|tspsc|tgpsc|hyderabad)\b/.test(hay)) return "Telangana";
  if (/\b(andhra|appsc|amaravati)\b/.test(hay)) return "Andhra Pradesh";
  if (/\b(goa)\b/.test(hay)) return "Goa";
  if (/\b(manipur|imphal)\b/.test(hay)) return "Manipur";
  if (/\b(meghalaya|shillong)\b/.test(hay)) return "Meghalaya";
  if (/\b(tripura|agartala)\b/.test(hay)) return "Tripura";
  if (/\b(sikkim|gangtok)\b/.test(hay)) return "Sikkim";
  if (/\b(arunachal|itanagar)\b/.test(hay)) return "Arunachal Pradesh";
  if (/\b(nagaland|kohima)\b/.test(hay)) return "Nagaland";
  if (/\b(mizoram|aizawl)\b/.test(hay)) return "Mizoram";
  return "All India / Central";
}

const sortOptions = [
  ["popular", "Most popular"],
  ["participants", "Most participants"],
  ["attempted", "Most attempted"],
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

export default function ExamDirectory() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [result, setResult] = useState<ExamListResponse | null>(null);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [category, setCategory] = useState("All Exams");
  const [language, setLanguage] = useState("");
  const [sort, setSort] = useState("popular");
  const [page, setPage] = useState(1);
  const [presetPage, setPresetPage] = useState(1);
  const [bookmarkIds, setBookmarkIds] = useState<string[]>([]);
  const [bookmarkOwner, setBookmarkOwner] = useState("");
  const [bookmarksOnly, setBookmarksOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState("");
  const [ruleOverrides, setRuleOverrides] = useState<Record<string, {
    examName?: string;
    targetSpeedWpm?: number;
    hindiTargetWpm?: number | null;
    durationMinutes?: number;
    minAccuracyPercent?: number | null;
    backspacePolicy?: string;
    errorRuleLabel?: string;
    verificationStatus?: string;
  }>>(() => {
    try {
      const raw = window.localStorage.getItem("typkira_cached_rule_overrides_v1");
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    let alive = true;
    const loadOverrides = () => {
      if (!navigator.onLine) return;
      api<{ overrides?: Array<{ presetId: string; examName: string; targetSpeedWpm: number; hindiTargetWpm: number | null; durationMinutes: number; minAccuracyPercent: number | null; backspacePolicy: string; errorRuleLabel: string; verificationStatus: string }> }>("/api/exams/rule-overrides")
        .then((res) => {
          if (!alive || !Array.isArray(res?.overrides)) return;
          const map: Record<string, (typeof res.overrides)[number]> = {};
          for (const item of res.overrides) map[item.presetId] = item;
          setRuleOverrides(map);
          try {
            window.localStorage.setItem("typkira_cached_rule_overrides_v1", JSON.stringify(map));
          } catch { /* ignore storage quota */ }
        })
        .catch(() => { /* keep last online cached overrides */ });
    };
    loadOverrides();
    window.addEventListener("online", loadOverrides);
    return () => {
      alive = false;
      window.removeEventListener("online", loadOverrides);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ page: String(page), limit: "12", sort });
      if (query.trim()) params.set("q", query.trim());
      if (state && state !== "All India / Central") params.set("state", state.toLowerCase());
      if (category && category !== "All Exams") params.set("category", category.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
      if (language) params.set("language", language);
      setLoading(true);
      setProblem("");
      api<ExamListResponse>(`/api/exams?${params}`)
        .then((payload) => { if (alive) setResult(payload); })
        .catch(() => { if (alive) setResult(null); })
        .finally(() => { if (alive) setLoading(false); });
    }, query ? 200 : 0);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [query, state, category, language, sort, page]);

  useEffect(() => {
    let alive = true;
    const ownerId = user?.id;
    if (!ownerId) return;
    api<{ presetIds: string[] }>("/api/bookmarks")
      .then((payload) => { if (alive) { setBookmarkIds(payload.presetIds); setBookmarkOwner(ownerId); } })
      .catch(() => { if (alive) { setBookmarkIds([]); setBookmarkOwner(ownerId); } });
    return () => { alive = false; };
  }, [user?.id]);

  const visibleBookmarkIds = useMemo(
    () => (bookmarkOwner === user?.id ? bookmarkIds : []),
    [bookmarkOwner, user?.id, bookmarkIds],
  );
  const showSavedOnly = Boolean(user && bookmarksOnly);

  const enrichedCatalog = useMemo(
    () => EXAMS_CATALOG.map((exam) => ({ exam, inferredState: inferStateForExam(exam) })),
    [],
  );

  const stateOptions = useMemo(() => {
    const apiStates = (result?.filters.states ?? []).map((item) => titleCase(item.value));
    return [...new Set([...ALL_INDIAN_STATES, ...apiStates])].sort((a, b) => {
      if (a === "All India / Central") return -1;
      if (b === "All India / Central") return 1;
      return a.localeCompare(b);
    });
  }, [result?.filters.states]);

  const filteredPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedCatalog.filter(({ exam, inferredState }) => {
      const matchesCategory = category === "All Exams" || exam.category === category;
      const matchesState = !state || inferredState.toLowerCase() === state.toLowerCase();
      const matchesLang = !language || exam.supportedLayouts.some((layout) => (
        language === "english" ? layout === "english" : layout !== "english"
      ));
      const matchesBookmark = !showSavedOnly || visibleBookmarkIds.includes(exam.id);
      const searchText = `${exam.name} ${exam.shortName} ${exam.conductingBody} ${exam.category} ${inferredState}`.toLowerCase();
      return matchesCategory && matchesState && matchesLang && matchesBookmark && (!q || searchText.includes(q));
    });
  }, [enrichedCatalog, category, state, language, showSavedOnly, visibleBookmarkIds, query]);

  const presetPageCount = Math.max(1, Math.ceil(filteredPresets.length / 18));
  const visiblePresets = filteredPresets.slice((presetPage - 1) * 18, presetPage * 18);

  const showVerifiedSsc = useMemo(() => {
    if (showSavedOnly) return false;
    if (state && state !== "All India / Central") return false;
    if (language && language !== "english") return false;
    if (category !== "All Exams" && !category.toLowerCase().includes("ssc")) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return "ssc chsl ldc jsa deo staff selection commission".includes(q)
      || SSC_CHSL_2026_PRESETS.some((p) => p.name.toLowerCase().includes(q));
  }, [showSavedOnly, state, language, category, query]);

  async function toggleBookmark(presetId: string) {
    if (!user) { navigate("/login"); return; }
    try {
      const res = await api<{ presetIds: string[] }>("/api/bookmarks/toggle", { method: "POST", body: JSON.stringify({ presetId }) });
      setBookmarkIds(res.presetIds);
      setBookmarkOwner(user.id);
      setPresetPage(1);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not update saved exams.");
    }
  }

  return (
    <main className="exam-directory">
      <header className="exam-directory-header">
        <div>
          <h1>Typing Exams</h1>
          <p>Search verified SSC, Railway, High Court, Police, and State typing exams. Click any exam to start immediately.</p>
        </div>
      </header>

      <section className="exam-directory-controls" aria-label="Search and filter exams">
        <label className="exam-directory-search">
          <Search size={17} />
          <span className="sr-only">Search exams</span>
          <input
            value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(1); setPresetPage(1); }}
            placeholder="Search SSC, RRB, CPCT, High Court, CRPF…"
          />
        </label>
        <label>
          <span className="sr-only">Filter by state</span>
          <select value={state} onChange={(event) => { setState(event.target.value); setPage(1); setPresetPage(1); }}>
            <option value="">All states</option>
            {stateOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Filter by category</span>
          <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); setPresetPage(1); }}>
            <option value="All Exams">All categories</option>
            {EXAM_CATEGORIES.filter((item) => item !== "All Exams").map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Filter by language</span>
          <select value={language} onChange={(event) => { setLanguage(event.target.value); setPage(1); setPresetPage(1); }}>
            <option value="">All languages</option>
            <option value="english">English</option>
            <option value="hindi">Hindi (Mangal / Kruti Dev)</option>
          </select>
        </label>
        <label className="exam-directory-sort">
          <ArrowDownWideNarrow size={15} />
          <span className="sr-only">Sort exams</span>
          <select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
            {sortOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button
          type="button"
          className={showSavedOnly ? "practice-bookmark-filter selected" : "practice-bookmark-filter"}
          onClick={() => { if (!user) { navigate("/login"); return; } setBookmarksOnly((value) => !value); setPresetPage(1); }}
        >
          <BookmarkCheck size={14} /> {showSavedOnly ? "All exams" : "Saved"}
        </button>
      </section>

      {problem && <div className="exam-directory-error" role="alert">{problem}</div>}

      <div className="exam-directory-results">
        <span>
          {(showVerifiedSsc ? SSC_CHSL_2026_PRESETS.length : 0) + filteredPresets.length + (result?.total ?? 0)} exams available
        </span>
      </div>

      <div className="exam-profile-grid">
        {result?.items.map((profile) => {
          const speed = speedLabel(profile);
          const duration = durationLabel(profile);
          return (
            <article className="exam-profile-card" key={profile.id}>
              <div className="exam-profile-card-top">
                <span className="exam-profile-category">{profile.category || profile.organization}</span>
                <span className={profile.verificationStatus === "verified" ? "exam-verification verified" : "exam-verification pending"}>
                  {profile.verificationStatus === "verified" ? <><ShieldCheck size={13} /> Verified</> : "Custom"}
                </span>
              </div>
              <h2>{profile.examName}</h2>
              <div className="exam-profile-post">{profile.organization} · {profile.postName}</div>
              <div className="exam-profile-tags">
                <span>{titleCase(profile.state)}</span>
                <span>{titleCase(profile.language)}</span>
                <span>{titleCase(profile.typingMode)}</span>
              </div>
              <div className="exam-profile-metrics">
                <div><strong>{speed || "—"}</strong><span>Target</span></div>
                <div><strong>{duration || "—"}</strong><span>Duration</span></div>
                <div><strong><UsersRound size={14} /> {profile.participants.toLocaleString()}</strong><span>Attempts</span></div>
              </div>
              <div className="exam-profile-footer">
                <span>{profile.recruitmentCycle}</span>
                <Link to={`/exams/${encodeURIComponent(profile.id)}`}>Open exam <ArrowRight size={14} /></Link>
              </div>
            </article>
          );
        })}

        {showVerifiedSsc && SSC_CHSL_2026_PRESETS.map((preset) => (
          <article className="exam-profile-card verified-practice-card" key={preset.id}>
            <div className="exam-profile-card-top">
              <span className="exam-profile-category">SSC CHSL 2026</span>
              <span className="exam-verification verified"><ShieldCheck size={13} /> Verified</span>
            </div>
            <h2>{preset.name.split(" ").slice(4).join(" ") || preset.name}</h2>
            <div className="exam-profile-post">Staff Selection Commission · All India</div>
            <div className="exam-profile-metrics">
              <div><strong>{preset.durationSeconds / 60} min</strong><span>Time</span></div>
              <div><strong>{preset.targetSpeed.toLocaleString()} {preset.measure.toUpperCase()}</strong><span>Target</span></div>
              <div><strong>{longEnglishPracticePassageWords}w</strong><span>Passage</span></div>
            </div>
            <div className="exam-profile-footer">
              <span>Backspace allowed</span>
              <Link to={`/exams/simulator?verified=${encodeURIComponent(preset.id)}&autostart=1`}>
                Start practice <ArrowRight size={14} />
              </Link>
            </div>
          </article>
        ))}

        {visiblePresets.map(({ exam, inferredState }) => {
          const override = ruleOverrides[exam.id];
          const displayName = override?.examName || exam.name;
          const engSpeed = override?.targetSpeedWpm ?? exam.targetSpeedWpm;
          const hiSpeed = override?.hindiTargetWpm ?? exam.hindiTargetWpm;
          const targetSpeed = exam.defaultLayout === "english" ? engSpeed : (hiSpeed ?? engSpeed);
          const durationMinutes = override?.durationMinutes ?? exam.durationMinutes;
          const minAccuracy = override?.minAccuracyPercent ?? exam.minAccuracyPercent;
          const backspacePolicy = override?.backspacePolicy || exam.backspacePolicy;
          const errorRuleLabel = override?.errorRuleLabel || exam.errorRuleLabel;
          const languageLabel = exam.supportedLayouts
            .map((layout) => layout === "english" ? "English" : layout === "mangal-inscript" ? "Mangal" : "Kruti Dev")
            .join(" / ");
          const isCheckedVerified = override?.verificationStatus === "verified" || [
            "ssc-chsl",
            "ssc-cgl",
            "rrb-ntpc",
            "up-police-si-asi",
            "up-police-co",
            "ahc-ro-aro",
            "mp-cpct",
          ].includes(exam.id);
          return (
            <article className="exam-profile-card practice-preset-card" key={exam.id}>
              <div className="exam-profile-card-top">
                <span className="exam-profile-category">{exam.category} · {inferredState}</span>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <span className={isCheckedVerified ? "exam-verification verified" : "exam-verification pending"}>
                    {isCheckedVerified ? <><ShieldCheck size={13} /> Verified</> : "Standard"}
                  </span>
                  <button
                    type="button"
                    className={visibleBookmarkIds.includes(exam.id) ? "practice-bookmark saved" : "practice-bookmark"}
                    aria-label={visibleBookmarkIds.includes(exam.id) ? `Remove ${exam.shortName} from saved` : `Save ${exam.shortName}`}
                    onClick={() => void toggleBookmark(exam.id)}
                  >
                    {visibleBookmarkIds.includes(exam.id) ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                  </button>
                </div>
              </div>
              <h2>{displayName}</h2>
              <div className="exam-profile-post">{exam.conductingBody}</div>
              <div className="exam-profile-metrics">
                <div><strong>{targetSpeed} WPM</strong><span>Target</span></div>
                <div><strong>{durationMinutes} min</strong><span>Time</span></div>
                <div><strong>{minAccuracy}%</strong><span>Accuracy</span></div>
              </div>
              <div className="practice-preset-details">
                <span>{languageLabel}</span>
                <span>Backspace {backspacePolicy.toLowerCase()}</span>
                <span>{errorRuleLabel}</span>
              </div>
              <div className="exam-profile-footer">
                <span>{exam.shortName}</span>
                <Link to={`/exams/simulator?preset=${encodeURIComponent(exam.id)}&autostart=1`}>
                  Start practice <ArrowRight size={14} />
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      {!loading && !showVerifiedSsc && !filteredPresets.length && !(result?.items.length) && (
        <div className="exam-directory-empty">
          <div className="exam-directory-empty-icon"><Search size={23} /></div>
          <h2>No matching exams</h2>
          <p>Try clearing a filter or searching with another exam name.</p>
        </div>
      )}

      {filteredPresets.length > 18 && (
        <nav className="exam-directory-pagination" aria-label="Exam pages">
          <button type="button" disabled={presetPage <= 1} onClick={() => setPresetPage((current) => current - 1)}>Previous</button>
          <span>Page {presetPage} of {presetPageCount}</span>
          <button type="button" disabled={presetPage >= presetPageCount} onClick={() => setPresetPage((current) => current + 1)}>Next</button>
        </nav>
      )}
    </main>
  );
}
