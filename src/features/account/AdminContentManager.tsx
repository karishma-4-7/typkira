import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { CalendarClock, FilePlus2, RefreshCw, Sparkles, Upload } from "lucide-react";
import { api, jsonBody } from "../../api/client";
import { InlineNotice } from "./AccountPages";
import { EXAM_PASSAGE_CATEGORIES, type ExamPassageDifficulty } from "../exams/passageCategories";
import "./AdminContentManager.css";

interface AdminProfile {
  profile_id: string;
  exam_id: string;
  exam_name: string;
  post_name: string;
  cycle_label: string;
  language: string;
  verification_status: string;
  rule_publication_status: string | null;
  publication_status: string;
}
interface Passage {
  id: string; title: string; language: string; examCategory: string; difficulty: string; examDifficulty: string; sourceType: string; source?: string; sourceUrl?: string | null;
  usageRights: string; reviewStatus: string; publicationStatus: string; wordCount: number; uses: number;
}
interface DailyTest {
  id: string; testDate: string; testType: string; language: string; difficulty: string;
  publicationStatus: string; examName?: string | null; postName?: string | null; passageCount: number;
}
interface CommunitySubmission {
  id: string; title: string; content: string; language: string; source_url: string | null;
  rights_confirmation: number; status: string; moderation_note: string; display_name: string; email: string;
  created_at: string; passage_id: string | null;
}

function indiaToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export default function AdminContentManager({ limitedAdmin = false }: { limitedAdmin?: boolean }) {
  const [profiles, setProfiles] = useState<AdminProfile[]>([]);
  const [passages, setPassages] = useState<Passage[]>([]);
  const [dailyTests, setDailyTests] = useState<DailyTest[]>([]);
  const [submissions, setSubmissions] = useState<CommunitySubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [language, setLanguage] = useState("english");
  const [examCategory, setExamCategory] = useState<(typeof EXAM_PASSAGE_CATEGORIES)[number]>(EXAM_PASSAGE_CATEGORIES[0]);
  const [examDifficulty, setExamDifficulty] = useState<ExamPassageDifficulty>("Exam Standard");
  const [sourceType, setSourceType] = useState("admin-created");
  const [usageRights, setUsageRights] = useState("original");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceLabel, setSourceLabel] = useState("Original admin content");
  const [fetchTopic, setFetchTopic] = useState("");
  const [bulkImportText, setBulkImportText] = useState("");
  const [bulkRightsConfirmed, setBulkRightsConfirmed] = useState(false);
  const [keyboardLayout, setKeyboardLayout] = useState("");
  const [fontFamily, setFontFamily] = useState("");
  const [profileIds, setProfileIds] = useState<string[]>([]);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);

  const [dailyDate, setDailyDate] = useState(indiaToday());
  const [dailyType, setDailyType] = useState("general");
  const [dailyProfileId, setDailyProfileId] = useState("");
  const [dailyLanguage, setDailyLanguage] = useState("english");
  const [dailyDifficulty, setDailyDifficulty] = useState("intermediate");
  const [dailyPassages, setDailyPassages] = useState<string[]>([]);
  const [dailyPublishAt, setDailyPublishAt] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true); setProblem("");
    try {
      const [profileResult, passageResult] = await Promise.all([
        api<{ profiles: AdminProfile[] }>("/api/admin/exams"),
        api<{ passages: Passage[] }>("/api/admin/passages"),
      ]);
      setProfiles(profileResult.profiles);
      setPassages(passageResult.passages);
      if (limitedAdmin) {
        setDailyTests([]);
        setSubmissions([]);
      } else {
        const [dailyResult, submissionResult] = await Promise.all([
          api<{ tests: DailyTest[] }>("/api/admin/daily-tests"),
          api<{ submissions: CommunitySubmission[] }>("/api/admin/community-passages"),
        ]);
        setDailyTests(dailyResult.tests);
        setSubmissions(submissionResult.submissions);
      }
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Content data could not be loaded."); }
    finally { setLoading(false); }
  }, [limitedAdmin]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const validExamProfiles = profiles.filter((item) => item.publication_status === "published"
    && item.verification_status === "verified" && item.rule_publication_status === "published");
  const dailyCandidates = passages.filter((item) => item.publicationStatus === "published" && item.reviewStatus === "approved");

  function toggle(setter: (value: string[]) => void, current: string[], value: string) {
    setter(current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
  }

  async function createPassage(event: FormEvent) {
    event.preventDefault(); setBusy(true); setProblem(""); setNotice("");
    try {
      const result = await api<{ id: string }>("/api/admin/passages", {
        method: "POST",
        body: jsonBody({
          title, content, language, examCategory, examDifficulty, sourceType, usageRights, sourceLabel,
          sourceUrl: sourceUrl || undefined, keyboardLayout: keyboardLayout || undefined,
          fontFamily: fontFamily || undefined, profileIds, rightsConfirmed,
        }),
      });
      setTitle(""); setContent("");
      setNotice(`Passage draft created (${result.id}). Review its source and rights, then publish it to make it selectable.`);
      await refresh();
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Passage could not be created."); }
    finally { setBusy(false); }
  }

  async function fetchFreePassage() {
    setBusy(true); setProblem(""); setNotice("");
    try {
      const result = await api<{ passage: Passage & { content: string; sourceUrl?: string | null }; fallback: boolean; message: string }>("/api/admin/passages/fetch-free", {
        method: "POST", body: jsonBody({ language, examCategory, topic: fetchTopic }),
      });
      if (!result.fallback) await refresh();
      else {
        setTitle(result.passage.title);
        setContent(result.passage.content);
        setExamDifficulty((result.passage.examDifficulty || result.passage.difficulty || "Exam Standard") as ExamPassageDifficulty);
        setSourceLabel(result.passage.source || "Original curated Typkira practice material");
      }
      setNotice(result.message);
    } catch (cause) {
      setProblem(cause instanceof Error ? `${cause.message} The exam setup still has the offline local passage bank.` : "Wikipedia is unavailable. The local passage bank is still available for practice.");
    } finally { setBusy(false); }
  }

  async function importBulkPassages(event: FormEvent) {
    event.preventDefault(); setProblem(""); setNotice("");
    if (!bulkRightsConfirmed) { setProblem("Confirm that you wrote these passages or have checked suitable usage rights before importing."); return; }
    setBusy(true);
    let rows: Array<{ title?: string; content?: string; language?: string; examCategory?: string; difficulty?: string; examDifficulty?: string }>;
    try {
      const parsed: unknown = JSON.parse(bulkImportText);
      if (!Array.isArray(parsed)) throw new Error("Paste a JSON array or use --- separators between text blocks.");
      rows = parsed as typeof rows;
    } catch (cause) {
      if (cause instanceof SyntaxError) {
        rows = bulkImportText.split(/^\s*---\s*$/mu).map((block, index) => {
          const lines = block.trim().split(/\r?\n/u);
          const titleLine = lines[0]?.match(/^title\s*:\s*(.+)$/iu);
          const contentLines = titleLine ? lines.slice(1) : lines;
          return { title: titleLine?.[1]?.trim() || `Imported passage ${index + 1}`, content: contentLines.join(" ").trim(), language, examCategory, difficulty: examDifficulty };
        }).filter((item) => item.content);
      } else {
        setProblem(cause instanceof Error ? cause.message : "Bulk passage data is invalid.");
        setBusy(false);
        return;
      }
    }
    if (!rows.length || rows.length > 100 || rows.some((item) => typeof item.content !== "string" || item.content.trim().length < 50)) {
      setProblem("Import 1–100 passages. Each passage needs at least 50 characters."); setBusy(false); return;
    }
    let imported = 0;
    try {
      for (const [index, row] of rows.entries()) {
        await api("/api/admin/passages", { method: "POST", body: jsonBody({
          title: row.title?.trim() || `Imported passage ${index + 1}`,
          content: row.content,
          language: row.language === "hindi" ? "hindi" : row.language === "english" ? "english" : language,
          examCategory: EXAM_PASSAGE_CATEGORIES.includes(row.examCategory as (typeof EXAM_PASSAGE_CATEGORIES)[number]) ? row.examCategory : examCategory,
          examDifficulty: ["Moderate", "Exam Standard", "Hard"].includes(row.examDifficulty || row.difficulty || "") ? (row.examDifficulty || row.difficulty) : examDifficulty,
          sourceType: "admin-created", sourceLabel: "Admin bulk import", usageRights: "original", rightsConfirmed: bulkRightsConfirmed,
        }) });
        imported++;
      }
      setBulkImportText(""); setBulkRightsConfirmed(false);
      setNotice(`${imported} passage draft${imported === 1 ? "" : "s"} imported. Review and publish them from the passage library.`);
      await refresh();
    } catch (cause) {
      setProblem(`${imported} of ${rows.length} passage drafts imported. ${cause instanceof Error ? cause.message : "Import stopped."}`);
      await refresh();
    } finally { setBusy(false); }
  }

  const [confirmActionKey, setConfirmActionKey] = useState<string | null>(null);

  async function publishPassage(passage: Passage) {
    const key = `passage:${passage.id}`;
    if (confirmActionKey !== key) { setConfirmActionKey(key); return; }
    setConfirmActionKey(null);
    setBusy(true); setProblem(""); setNotice("");
    try {
      await api(`/api/admin/passages/${passage.id}/publish`, { method: "POST", body: jsonBody({ rightsConfirmed: true, note: "Source and usage rights checked by an administrator." }) });
      setNotice(`“${passage.title}” is published and available for practice.`);
      await refresh();
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Passage could not be published."); }
    finally { setBusy(false); }
  }

  async function createDailyTest(event: FormEvent) {
    event.preventDefault(); setBusy(true); setProblem(""); setNotice("");
    try {
      const result = await api<{ id: string; publicationStatus: string }>("/api/admin/daily-tests", {
        method: "POST",
        body: jsonBody({
          testDate: dailyDate, testType: dailyType,
          profileId: dailyType === "exam" ? dailyProfileId : undefined,
          language: dailyLanguage, difficulty: dailyDifficulty, passageIds: dailyPassages,
          publishAt: dailyPublishAt ? new Date(dailyPublishAt).toISOString() : undefined,
        }),
      });
      setDailyPassages([]);
      setNotice(`Daily test draft created (${result.id}). Publish it when the date and passages are final.`);
      await refresh();
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Daily test could not be created."); }
    finally { setBusy(false); }
  }

  async function publishDailyTest(test: DailyTest) {
    const key = `daily:${test.id}`;
    if (confirmActionKey !== key) { setConfirmActionKey(key); return; }
    setConfirmActionKey(null);
    setBusy(true); setProblem(""); setNotice("");
    try {
      const result = await api<{ publicationStatus: string }>(`/api/admin/daily-tests/${test.id}/publish`, { method: "POST", body: jsonBody({}) });
      setNotice(result.publicationStatus === "scheduled" ? "Daily test scheduled." : "Daily test published.");
      await refresh();
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Daily test could not be published."); }
    finally { setBusy(false); }
  }

  async function reviewSubmission(submission: CommunitySubmission, status: "in-review" | "approved" | "rejected" | "needs-correction") {
    const key = `sub:${submission.id}:${status}`;
    if (confirmActionKey !== key) { setConfirmActionKey(key); return; }
    setConfirmActionKey(null);
    setBusy(true); setProblem(""); setNotice("");
    try {
      const result = await api<{ passageId?: string }>(`/api/admin/community-passages/${submission.id}`, {
        method: "PATCH", body: jsonBody({ status, moderationNote: status === "approved" ? "Admin reviewed the submission and contributor rights confirmation." : "Reviewed by an administrator." }),
      });
      setNotice(status === "approved" ? `Community passage approved and published${result.passageId ? ` (${result.passageId})` : ""}.` : `Community submission marked ${status}.`);
      await refresh();
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Community submission could not be reviewed."); }
    finally { setBusy(false); }
  }

  const languagePassages = dailyCandidates.filter((item) => item.language === dailyLanguage);
  return <div className="admin-content-manager">
    {problem && <InlineNotice tone="error">{problem}</InlineNotice>}{notice && <InlineNotice tone="success">{notice}</InlineNotice>}
    <div className="admin-exam-explainer"><FilePlus2 size={17} /><span>{limitedAdmin ? "Passages start as drafts. Confirm source and usage rights before publishing." : "Passages start as drafts. Rights need an explicit admin confirmation. Daily tests use only published passages and verified exam profiles."}</span></div>
    <section className="panel admin-panel"><h2>Create passage</h2>
      <div className="admin-free-passage-fetch"><div><strong>Fetch a free exam passage</strong><span>Wikipedia, no API key. If it is offline, the matching local passage is offered.</span></div><ContentInput label="Optional topic search" value={fetchTopic} onChange={setFetchTopic} /><button className="secondary-button" type="button" disabled={busy} onClick={() => void fetchFreePassage()}><Sparkles size={14} /> Fetch free exam passage</button></div>
      <form className="admin-form" onSubmit={createPassage}>
      <div className="admin-field-row"><ContentInput label="Passage title" value={title} onChange={setTitle} required /><label className="admin-field">Language<select value={language} onChange={(event) => setLanguage(event.target.value)}><option value="english">English</option><option value="hindi">Hindi</option></select></label><label className="admin-field">Exam category<select value={examCategory} onChange={(event) => setExamCategory(event.target.value as (typeof EXAM_PASSAGE_CATEGORIES)[number])}>{EXAM_PASSAGE_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}</select></label></div>
      <label className="admin-field">Passage text<textarea rows={8} value={content} onChange={(event) => setContent(event.target.value)} minLength={50} maxLength={20000} required /></label>
      <div className="admin-field-row"><label className="admin-field">Difficulty<select value={examDifficulty} onChange={(event) => setExamDifficulty(event.target.value as ExamPassageDifficulty)}>{["Moderate", "Exam Standard", "Hard"].map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label className="admin-field">Source type<select value={sourceType} onChange={(event) => setSourceType(event.target.value)}><option value="admin-created">Original admin content</option><option value="editorial">Editorial</option><option value="learning">Learning exercise</option><option value="official-previous-year">Official previous year</option><option value="official-sample">Official sample</option></select></label></div>
      <div className="admin-field-row"><label className="admin-field">Usage rights<select value={usageRights} onChange={(event) => setUsageRights(event.target.value)}><option value="original">Original content</option><option value="permission">Permission granted</option><option value="public-domain">Public domain</option><option value="licensed">Licensed</option><option value="unknown">Unknown — draft only</option></select></label><ContentInput label="Source URL" value={sourceUrl} onChange={setSourceUrl} type="url" /><ContentInput label="Source attribution" value={sourceLabel} onChange={setSourceLabel} /></div>
      <div className="admin-field-row"><ContentInput label="Keyboard layout (optional)" value={keyboardLayout} onChange={setKeyboardLayout} /><ContentInput label="Font family (optional)" value={fontFamily} onChange={setFontFamily} /></div>
      <fieldset className="admin-content-assignments"><legend>Assign to exam profiles (optional)</legend>{profiles.length === 0 ? <span>No exam profiles yet.</span> : profiles.filter((item) => item.language === language).map((profile) => <label key={profile.profile_id}><input type="checkbox" checked={profileIds.includes(profile.profile_id)} onChange={() => toggle(setProfileIds, profileIds, profile.profile_id)} />{profile.exam_name} · {profile.post_name} · {profile.cycle_label} · {profile.language} <small>{profile.publication_status} / {profile.verification_status}</small></label>)}</fieldset>
      <label className="admin-rights-confirm"><input type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)} /> This passage is original or I have confirmed a source and permission suitable for publication.</label>
      <button className="primary-button" disabled={busy || content.trim().length < 50 || usageRights === "unknown" || !rightsConfirmed}><FilePlus2 size={14} /> Save draft passage</button>
      </form>
    </section>

    <section className="panel admin-panel admin-bulk-import"><h2>Bulk import passages</h2><p>Paste a JSON array with title, content, language, examCategory, and difficulty, or separate plain text blocks with a line containing <code>---</code>. Plain text blocks can start with <code>Title: ...</code>.</p><form className="admin-form" onSubmit={importBulkPassages}><label className="admin-field">JSON array or passage blocks<textarea rows={8} value={bulkImportText} onChange={(event) => setBulkImportText(event.target.value)} placeholder={'Title: Public records\nPassage text...\n---\nTitle: Community services\nPassage text...'} /></label><label className="admin-rights-confirm"><input type="checkbox" checked={bulkRightsConfirmed} onChange={(event) => setBulkRightsConfirmed(event.target.checked)} /> I wrote these passages or confirmed they can be used under the listed rights.</label><button className="secondary-button" disabled={busy || !bulkImportText.trim() || !bulkRightsConfirmed}><Upload size={14} /> Import as draft passages</button></form></section>

    <section className="panel admin-panel"><div className="admin-section-head"><h2>Passage library</h2><button className="secondary-button" disabled={loading} onClick={() => void refresh()}><RefreshCw size={14} /> Refresh</button></div>{loading ? <div className="account-empty">Loading passage library…</div> : passages.length === 0 ? <div className="account-empty">No passages have been created.</div> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>PASSAGE</th><th>CATEGORY / SOURCE</th><th>REVIEW</th><th>USES</th><th></th></tr></thead><tbody>{passages.map((passage) => <tr key={passage.id}><td><strong>{passage.title}</strong><br />{passage.language} · {passage.examDifficulty || passage.difficulty} · {passage.wordCount} words</td><td>{passage.examCategory}<br />{passage.usageRights} / {passage.sourceType}{passage.sourceUrl && <><br /><a href={passage.sourceUrl} target="_blank" rel="noreferrer">Open source</a></>}</td><td>{passage.reviewStatus} / {passage.publicationStatus}</td><td>{passage.uses}</td><td>{passage.publicationStatus !== "published" && <button disabled={busy} onClick={() => void publishPassage(passage)}>{confirmActionKey === `passage:${passage.id}` ? "Confirm publish?" : "Review & publish"}</button>}</td></tr>)}</tbody></table></div>}</section>

    {!limitedAdmin && <section className="panel admin-panel"><div className="admin-section-head"><h2>Community passage review</h2><button className="secondary-button" disabled={loading} onClick={() => void refresh()}><RefreshCw size={14} /> Refresh</button></div>{loading ? <div className="account-empty">Loading community submissions…</div> : submissions.length === 0 ? <div className="account-empty">No community submissions yet.</div> : <div className="admin-community-queue">{submissions.map((submission) => <article key={submission.id}><div className="admin-community-queue-top"><div><strong>{submission.title}</strong><span>{submission.display_name} · {submission.email} · {submission.language}</span></div><span className={`admin-community-status ${submission.status}`}>{submission.status}</span></div><p>{submission.content}</p><div className="admin-community-queue-foot"><span>{submission.rights_confirmation ? "Rights confirmed" : "Rights not confirmed"}{submission.source_url && <> · <a href={submission.source_url} target="_blank" rel="noreferrer">Source</a></>}</span>{submission.passage_id && <span>Published passage: {submission.passage_id}</span>}</div>{!["approved", "rejected", "needs-correction", "withdrawn"].includes(submission.status) && <div className="admin-community-actions"><button disabled={busy} onClick={() => void reviewSubmission(submission, "in-review")}>{confirmActionKey === `sub:${submission.id}:in-review` ? "Confirm review?" : "Start review"}</button><button disabled={busy || !submission.rights_confirmation} onClick={() => void reviewSubmission(submission, "approved")}>{confirmActionKey === `sub:${submission.id}:approved` ? "Confirm approve?" : "Approve & publish"}</button><button disabled={busy} onClick={() => void reviewSubmission(submission, "needs-correction")}>{confirmActionKey === `sub:${submission.id}:needs-correction` ? "Confirm request?" : "Request changes"}</button><button disabled={busy} onClick={() => void reviewSubmission(submission, "rejected")}>{confirmActionKey === `sub:${submission.id}:rejected` ? "Confirm reject?" : "Reject"}</button></div>}</article>)}</div>}</section>}

    {!limitedAdmin && <section className="panel admin-panel"><h2>Schedule a daily typing test</h2><form className="admin-form" onSubmit={createDailyTest}>
      <div className="admin-field-row"><ContentInput label="Test date" type="date" value={dailyDate} onChange={setDailyDate} required /><label className="admin-field">Test type<select value={dailyType} onChange={(event) => { setDailyType(event.target.value); if (event.target.value !== "exam") setDailyProfileId(""); }}><option value="general">General</option><option value="language">Language</option><option value="exam">Exam specific</option></select></label></div>
      {dailyType === "exam" && <label className="admin-field">Verified profile<select value={dailyProfileId} onChange={(event) => { setDailyProfileId(event.target.value); const profile = validExamProfiles.find((item) => item.profile_id === event.target.value); if (profile) setDailyLanguage(profile.language); }} required><option value="">Choose a profile</option>{validExamProfiles.map((profile) => <option key={profile.profile_id} value={profile.profile_id}>{profile.exam_name} · {profile.post_name} · {profile.cycle_label}</option>)}</select></label>}
      <div className="admin-field-row"><label className="admin-field">Language<select value={dailyLanguage} onChange={(event) => { setDailyLanguage(event.target.value); setDailyPassages([]); }}><option value="english">English</option><option value="hindi">Hindi</option></select></label><label className="admin-field">Difficulty<select value={dailyDifficulty} onChange={(event) => setDailyDifficulty(event.target.value)}>{["beginner", "intermediate", "advanced", "expert"].map((item) => <option key={item} value={item}>{item}</option>)}</select></label></div>
      <label className="admin-field">Publish at (optional)<input type="datetime-local" value={dailyPublishAt} onChange={(event) => setDailyPublishAt(event.target.value)} /></label>
      <fieldset className="admin-content-assignments"><legend>Choose published passages</legend>{languagePassages.length === 0 ? <span>Publish a {dailyLanguage} passage first.</span> : languagePassages.map((passage) => <label key={passage.id}><input type="checkbox" checked={dailyPassages.includes(passage.id)} onChange={() => toggle(setDailyPassages, dailyPassages, passage.id)} />{passage.title} <small>{passage.difficulty} · {passage.sourceType}</small></label>)}</fieldset>
      <button className="primary-button" disabled={busy || !dailyPassages.length || (dailyType === "exam" && !dailyProfileId)}><CalendarClock size={14} /> Save daily test draft</button>
    </form></section>}

    {!limitedAdmin && <section className="panel admin-panel"><div className="admin-section-head"><h2>Daily tests</h2><button className="secondary-button" disabled={loading} onClick={() => void refresh()}><RefreshCw size={14} /> Refresh</button></div>{loading ? <div className="account-empty">Loading daily tests…</div> : dailyTests.length === 0 ? <div className="account-empty">No daily tests are scheduled.</div> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>DATE / TYPE</th><th>EXAM</th><th>LANGUAGE / LEVEL</th><th>PASSAGES</th><th>STATUS</th><th></th></tr></thead><tbody>{dailyTests.map((test) => <tr key={test.id}><td>{test.testDate}<br />{test.testType}</td><td>{test.examName ? `${test.examName} · ${test.postName}` : "General"}</td><td>{test.language} · {test.difficulty}</td><td>{test.passageCount}</td><td>{test.publicationStatus}</td><td>{test.publicationStatus !== "published" && <button disabled={busy} onClick={() => void publishDailyTest(test)}>{confirmActionKey === `daily:${test.id}` ? "Confirm publish?" : "Publish / schedule"}</button>}</td></tr>)}</tbody></table></div>}</section>}
  </div>;
}

function ContentInput({ label, value, onChange, type = "text", required = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean }) {
  return <label className="admin-field">{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} required={required} maxLength={type === "url" ? 500 : 160} /></label>;
}
