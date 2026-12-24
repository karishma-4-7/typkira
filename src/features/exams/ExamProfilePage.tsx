import { useEffect, useState } from "react";
import { ArrowLeft, BookOpenText, Clock3, ExternalLink, Info, ShieldAlert, ShieldCheck, Trophy, UsersRound } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../api/client";
import { readOfflineExamPack, saveOfflineExamPack } from "./offlineExamCache";
import "./ExamProfilePage.css";

interface ExamProfile {
  id: string;
  examName: string;
  description: string;
  organization: string;
  organizationUrl?: string | null;
  category?: string | null;
  state: string;
  postName: string;
  recruitmentCycle: string;
  notificationDate?: string | null;
  cycleStatus: string;
  stageName: string;
  language: string;
  typingMode: string;
  verificationStatus: string;
  verified: boolean;
  ruleVersion?: number | null;
  rulesVerifiedAt?: string | null;
  effectiveAt?: string | null;
  expiresAt?: string | null;
  participants: number;
  attempts: number;
  ruleConfiguration: Record<string, unknown> | null;
  source?: { id?: string; title?: string; officialUrl?: string; notificationDate?: string | null; documentSha256?: string | null } | null;
}
interface Passage { id: string; title: string; language: string; difficulty: string; format: string; wordCount: number; sourceType: string; }
interface LeaderboardEntry { rank: number; displayName: string; speedMeasure: string; bestSpeed: number; averageAccuracy: number; attempts: number; }
interface OwnRank extends LeaderboardEntry { leaderboardPublic: boolean; }

const requirementFields: Array<[string, string]> = [
  ["targetSpeed", "Required speed"], ["requiredSpeed", "Required speed"], ["minimumSpeed", "Minimum speed"],
  ["speedUnit", "Speed unit"], ["durationSeconds", "Duration (seconds)"], ["testDurationSeconds", "Test duration (seconds)"],
  ["passageLength", "Passage length"], ["passageMetric", "Passage measurement"], ["fontFamily", "Font"], ["font", "Font"],
  ["keyboardLayout", "Keyboard layout"], ["inputMethod", "Input method"], ["errorCalculation", "Error calculation"],
  ["scoringFormula", "Scoring formula"], ["accuracyRequirement", "Accuracy requirement"], ["maximumErrorPercentage", "Maximum error percentage"],
  ["allowedMistakes", "Allowed mistakes"], ["qualificationThreshold", "Qualification threshold"], ["testStructure", "Test structure"],
];
const keyboardFields: Array<[string, string]> = [
  ["backspaceAllowed", "Backspace"], ["deleteAllowed", "Delete"], ["arrowKeysAllowed", "Arrow keys"],
  ["homeEndAllowed", "Home / End"], ["selectionAllowed", "Text selection"], ["copyAllowed", "Copy"],
  ["pasteAllowed", "Paste"], ["cutAllowed", "Cut"], ["contextMenuAllowed", "Context menu"],
  ["enterAllowed", "Enter"], ["tabAllowed", "Tab"], ["imeAllowed", "IME composition"], ["otherKeyRestrictions", "Other key restrictions"],
];

function showValue(value: unknown) {
  if (typeof value === "boolean") return value ? "Allowed" : "Disabled";
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (value && typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function RulesList({ rules, fields }: { rules: Record<string, unknown> | null; fields: Array<[string, string]> }) {
  const items = fields.filter(([key]) => rules && Object.hasOwn(rules, key));
  if (!items.length) return <p className="exam-detail-unspecified">The source does not specify these fields in the published rule record.</p>;
  return <dl className="exam-rule-list">{items.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{showValue(rules?.[key])}</dd></div>)}</dl>;
}

function formatDate(value?: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

export default function ExamProfilePage() {
  const { id = "" } = useParams();
  const [profile, setProfile] = useState<ExamProfile | null>(null);
  const [passages, setPassages] = useState<Passage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myRank, setMyRank] = useState<OwnRank | null>(null);
  const [offlineCacheUsed, setOfflineCacheUsed] = useState(false);
  const [section, setSection] = useState<"overview" | "passages" | "leaderboard">("overview");
  const [loadState, setLoadState] = useState({ id: "", loading: true, problem: "" });
  const loading = loadState.id !== id || loadState.loading;
  const problem = loadState.id === id ? loadState.problem : "";

  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      api<{ exam: ExamProfile }>(`/api/exams/${encodeURIComponent(id)}`),
      api<{ items: Passage[] }>(`/api/exams/${encodeURIComponent(id)}/passages`),
      api<{ entries: LeaderboardEntry[]; myRank: OwnRank | null }>(`/api/exams/${encodeURIComponent(id)}/leaderboard`),
    ]).then(([examResult, passageResult, leaderboardResult]) => {
      if (!alive) return;
      const cached = readOfflineExamPack(id);
      const nextProfile = examResult.status === "fulfilled" ? examResult.value.exam : cached?.profile;
      const nextPassages = passageResult.status === "fulfilled" ? passageResult.value.items : cached?.passages;
      if (!nextProfile || !nextPassages) {
        const failed = examResult.status === "rejected" ? examResult.reason : passageResult.status === "rejected" ? passageResult.reason : null;
        setLoadState({ id, loading: false, problem: failed instanceof Error ? failed.message : "Exam profile could not be loaded." });
        return;
      }
      setProfile(nextProfile as ExamProfile);
      setPassages(nextPassages as Passage[]);
      setLeaderboard(leaderboardResult.status === "fulfilled" ? leaderboardResult.value.entries : []);
      setMyRank(leaderboardResult.status === "fulfilled" ? leaderboardResult.value.myRank : null);
      const nextCache = {
        profile: nextProfile,
        passages: nextPassages,
        passageContent: cached?.passageContent ?? {},
        savedAt: cached?.savedAt ?? new Date().toISOString(),
      };
      saveOfflineExamPack(nextCache);
      setOfflineCacheUsed(examResult.status === "rejected" || passageResult.status === "rejected");
      setLoadState({ id, loading: false, problem: "" });
    });
    return () => { alive = false; };
  }, [id]);

  const rules = profile?.ruleConfiguration ?? null;

  if (loading) return <main className="exam-detail-page"><div className="exam-detail-loading">Loading exam profile…</div></main>;
  if (problem || !profile) return <main className="exam-detail-page"><Link className="exam-detail-back" to="/exams"><ArrowLeft size={15} /> All exams</Link><div className="exam-detail-error" role="alert">{problem || "Exam profile was not found."}</div></main>;

  const readyForExamMode = profile.verified && passages.length > 0;
  return (
    <main className="exam-detail-page">
      <Link className="exam-detail-back" to="/exams"><ArrowLeft size={15} /> All exam profiles</Link>
      <header className="exam-detail-heading">
        <div className="exam-detail-heading-content">
          <div className="exam-directory-eyebrow">{profile.organization} · {profile.recruitmentCycle}</div>
          <h1>{profile.examName}</h1>
          <p>{profile.postName} <span>·</span> {profile.stageName} <span>·</span> {profile.language}</p>
        </div>
        <span className={profile.verified ? "exam-verification verified" : "exam-verification pending"}>{profile.verified ? <><ShieldCheck size={14} /> Official rules verified</> : <><ShieldAlert size={14} /> Rules under verification</>}</span>
      </header>

      {!profile.verified && <section className="exam-detail-warning"><ShieldAlert size={19} /><div><strong>Official exam modes are unavailable for this profile.</strong><p>The active rule version has not passed review and publication. Its data is not presented as an official test configuration.</p></div></section>}
      {offlineCacheUsed && <section className="exam-detail-warning"><Info size={19} /><div><strong>Showing the saved exam profile.</strong><p>This offline copy is for practice. Reconnect and check the source before relying on a rule update.</p></div></section>}
      {profile.verified && !passages.length && <section className="exam-detail-warning"><Info size={19} /><div><strong>Verified rules are available; reviewed practice passages are not published yet.</strong><p>Practice and test modes will become available after content is assigned to this exact profile.</p></div></section>}

      <section className="exam-detail-summary">
        <div><span>Real TypingPro participants</span><strong><UsersRound size={16} /> {profile.participants.toLocaleString()}</strong></div>
        <div><span>Submitted attempts</span><strong>{profile.attempts.toLocaleString()}</strong></div>
        <div><span>Available practice passages</span><strong><BookOpenText size={16} /> {passages.length}</strong></div>
        <div><span>Rules checked</span><strong>{formatDate(profile.rulesVerifiedAt)}</strong></div>
      </section>

      <section className="exam-detail-actions" aria-label="Exam preparation modes">
        {readyForExamMode ? <>
          <Link to={`/exams/${encodeURIComponent(profile.id)}/practice`}><BookOpenText size={17} /><span><strong>Practice</strong><small>Use the reviewed exam configuration</small></span></Link>
          <Link to={`/exams/${encodeURIComponent(profile.id)}/test`}><Clock3 size={17} /><span><strong>Test</strong><small>Timed attempt with the reviewed rules</small></span></Link>
        </> : <>
          <button type="button" disabled><BookOpenText size={17} /><span><strong>Practice</strong><small>Unavailable until rules and passages are ready</small></span></button>
          <button type="button" disabled><Clock3 size={17} /><span><strong>Test</strong><small>Unavailable until rules and passages are ready</small></span></button>
        </>}
      </section>
      {readyForExamMode && <p className="exam-detail-mode-note">Every attempt pins its rule version and assigned passage. Results estimate one TypingPro attempt; they cannot guarantee recruitment-exam qualification.</p>}

      <nav className="exam-detail-tabs" aria-label="Exam profile sections">
        <button className={section === "overview" ? "selected" : ""} onClick={() => setSection("overview")}>Overview & rules</button>
        <button className={section === "passages" ? "selected" : ""} onClick={() => setSection("passages")}>Practice library <span>{passages.length}</span></button>
        <button className={section === "leaderboard" ? "selected" : ""} onClick={() => setSection("leaderboard")}>Leaderboard <Trophy size={13} /></button>
      </nav>

      {section === "overview" && <div className="exam-detail-grid">
        <section className="panel exam-detail-panel">
          <div className="exam-detail-panel-heading"><div className="exam-directory-eyebrow">PROFILE</div><h2>Exam overview</h2></div>
          <dl className="exam-rule-list">
            <div><dt>Organization</dt><dd>{profile.organization}</dd></div><div><dt>Category</dt><dd>{profile.category || "Not classified"}</dd></div>
            <div><dt>State / jurisdiction</dt><dd>{profile.state}</dd></div><div><dt>Post</dt><dd>{profile.postName}</dd></div>
            <div><dt>Recruitment cycle</dt><dd>{profile.recruitmentCycle}</dd></div><div><dt>Typing stage</dt><dd>{profile.stageName}</dd></div>
            <div><dt>Language and mode</dt><dd>{profile.language} · {profile.typingMode}</dd></div><div><dt>Cycle status</dt><dd>{profile.cycleStatus}</dd></div>
            <div><dt>Notification date</dt><dd>{formatDate(profile.notificationDate)}</dd></div><div><dt>Rule version</dt><dd>{profile.ruleVersion ?? "No published version"}</dd></div>
            <div><dt>Effective date</dt><dd>{formatDate(profile.effectiveAt)}</dd></div><div><dt>Expiry / review date</dt><dd>{formatDate(profile.expiresAt)}</dd></div>
          </dl>
          {profile.description && <p className="exam-detail-description">{profile.description}</p>}
        </section>
        <section className="panel exam-detail-panel">
          <div className="exam-detail-panel-heading"><div className="exam-directory-eyebrow">OFFICIAL CONFIGURATION</div><h2>Typing requirements</h2></div>
          {profile.verified ? <RulesList rules={rules} fields={requirementFields} /> : <p className="exam-detail-unspecified">This profile has no approved, published rule version.</p>}
        </section>
        <section className="panel exam-detail-panel">
          <div className="exam-detail-panel-heading"><div className="exam-directory-eyebrow">INPUT RULES</div><h2>Keyboard and editing</h2></div>
          {profile.verified ? <RulesList rules={rules} fields={keyboardFields} /> : <p className="exam-detail-unspecified">Input rules are hidden until an official version has been verified and published.</p>}
        </section>
        <section className="panel exam-detail-panel exam-detail-source-panel">
          <div className="exam-detail-panel-heading"><div className="exam-directory-eyebrow">SOURCE AND REVIEW</div><h2>Official notification</h2></div>
          <dl className="exam-rule-list"><div><dt>Verification status</dt><dd>{profile.verified ? "Verified and published" : "Under verification"}</dd></div><div><dt>Last verification date</dt><dd>{formatDate(profile.rulesVerifiedAt)}</dd></div><div><dt>Official notification date</dt><dd>{formatDate(profile.source?.notificationDate || profile.notificationDate)}</dd></div></dl>
          {profile.source?.officialUrl ? <a className="exam-detail-source-link" href={profile.source.officialUrl} target="_blank" rel="noreferrer">Open official notice <ExternalLink size={14} /></a> : <p className="exam-detail-unspecified">No official source link has been attached to this profile.</p>}
        </section>
      </div>}

      {section === "passages" && <section className="panel exam-detail-panel exam-detail-content-list"><div className="exam-detail-panel-heading"><div className="exam-directory-eyebrow">TYPINGPRO PRACTICE CONTENT</div><h2>Reviewed passages</h2></div>{passages.length ? <div className="exam-passage-list">{passages.map((passage) => <article key={passage.id}><div><strong>{passage.title}</strong><span>{passage.language} · {passage.difficulty} · {passage.format}</span></div><div><span>{passage.wordCount} words</span><small>{titleCase(passage.sourceType)}</small></div></article>)}</div> : <p className="exam-detail-unspecified">No reviewed, published passage is assigned to this profile yet.</p>}</section>}

      {section === "leaderboard" && <section className="panel exam-detail-panel exam-detail-content-list"><div className="exam-detail-panel-heading"><div className="exam-directory-eyebrow">VALIDATED, OPT-IN RESULTS</div><h2>Top 10 for this exam</h2></div>{leaderboard.length ? <div className="exam-leaderboard-list">{leaderboard.slice(0, 10).map((entry) => <article key={`${entry.rank}-${entry.displayName}`}><strong>#{entry.rank} {entry.displayName}</strong><span>{entry.bestSpeed} {entry.speedMeasure.toUpperCase()}</span><span>{entry.averageAccuracy.toFixed(1)}% accuracy</span><span>{entry.attempts} attempts</span></article>)}</div> : <p className="exam-detail-unspecified">No validated, qualified results have been shared for this profile yet.</p>}
        <div className="exam-own-rank"><div><strong>Your current rank</strong><span>{myRank?.leaderboardPublic ? "Your score is visible on the public board." : "Only you can see this private rank."}</span></div>{myRank ? <><b>#{myRank.rank}</b><span>{myRank.bestSpeed} {myRank.speedMeasure.toUpperCase()} · {myRank.averageAccuracy.toFixed(1)}%</span></> : <span>Complete a verified timed test to get a rank.</span>}</div>
      </section>}
    </main>
  );
}

function titleCase(value: string) { return value.replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }
