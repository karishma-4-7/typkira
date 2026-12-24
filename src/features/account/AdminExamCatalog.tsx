import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Check, ExternalLink, FilePlus2, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { api, jsonBody } from "../../api/client";
import { EXAM_CATEGORIES, EXAMS_CATALOG } from "../exams/archiveExamCatalog";
import { InlineNotice } from "./AccountPages";
import "./AdminExamCatalog.css";

interface AdminExamProfile {
  profile_id: string;
  exam_id: string;
  stage_name: string;
  language: string;
  typing_mode: string;
  verification_status: string;
  active_version: number | null;
  slug: string;
  exam_name: string;
  state: string;
  publication_status: string;
  organization: string;
  post_name: string;
  cycle_label: string;
  rule_publication_status: string | null;
  rule_verification_status: string | null;
  source_url: string | null;
  version: number | null;
  rule_version_id: string | null;
}

interface UploadedExamCheck {
  id?: string;
  presetId: string;
  examName: string;
  category: string;
  status: "checked" | "unavailable";
  summary: string;
  sources: Array<{ title: string; url: string }>;
  checkedAt: string | null;
}

const initialConfiguration = "{}";

function slugify(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function AdminExamCatalog() {
  const [profiles, setProfiles] = useState<AdminExamProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [organization, setOrganization] = useState("");
  const [organizationSlug, setOrganizationSlug] = useState("");
  const [organizationUrl, setOrganizationUrl] = useState("");
  const [examName, setExamName] = useState("");
  const [examSlug, setExamSlug] = useState("");
  const [state, setState] = useState("all-india");
  const [category, setCategory] = useState("");
  const [postName, setPostName] = useState("");
  const [cycle, setCycle] = useState("");
  const [notificationDate, setNotificationDate] = useState("");
  const [stage, setStage] = useState("Typing test");
  const [language, setLanguage] = useState("english");
  const [typingMode, setTypingMode] = useState("wpm");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [configuration, setConfiguration] = useState(initialConfiguration);
  const [uploadedChecks, setUploadedChecks] = useState<UploadedExamCheck[]>([]);
  const [checkCategory, setCheckCategory] = useState("All Exams");
  const [checkingCatalog, setCheckingCatalog] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setProblem("");
    try { setProfiles((await api<{ profiles: AdminExamProfile[] }>("/api/admin/exams")).profiles); }
    catch (cause) { setProblem(cause instanceof Error ? cause.message : "Exam profiles could not be loaded."); }
    finally { setLoading(false); }
  }, []);

  const refreshUploadedChecks = useCallback(async () => {
    try { setUploadedChecks((await api<{ checks: UploadedExamCheck[] }>("/api/exams/catalog-checks")).checks); }
    catch (cause) { setProblem(cause instanceof Error ? cause.message : "Uploaded exam checks could not be loaded."); }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refreshUploadedChecks(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshUploadedChecks]);

  function setExamNameAndSlug(value: string) { setExamName(value); setExamSlug(slugify(value)); }
  function setOrgNameAndSlug(value: string) { setOrganization(value); setOrganizationSlug(slugify(value)); }

  async function createProfile(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setProblem(""); setNotice("");
    let ruleConfiguration: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(configuration);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Rules must be a JSON object.");
      ruleConfiguration = parsed as Record<string, unknown>;
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Enter a valid JSON rule object.");
      setBusy(false);
      return;
    }
    try {
      const created = await api<{ examId: string; profileId: string; ruleVersionId: string }>("/api/admin/exams", {
        method: "POST",
        body: jsonBody({
          organization: { name: organization, slug: organizationSlug, homepageUrl: organizationUrl || undefined },
          exam: { name: examName, slug: examSlug, state, category: category || undefined },
          post: { name: postName },
          cycle: { label: cycle, notificationDate: notificationDate || undefined },
          profile: { stageName: stage, language, typingMode },
          rule: { sourceTitle: sourceTitle || undefined, sourceUrl, configuration: ruleConfiguration },
        }),
      });
      setNotice(`Draft profile created (${created.profileId}). Approve the source-backed rules, publish that rule version, then publish the directory entry.`);
      await refresh();
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Exam profile could not be created."); }
    finally { setBusy(false); }
  }

  async function approveRule(profile: AdminExamProfile) {
    if (!profile.rule_version_id || !window.confirm(`Mark rule version ${profile.version} for ${profile.exam_name} as verified after checking its official notice?`)) return;
    setBusy(true); setProblem(""); setNotice("");
    try {
      await api(`/api/admin/rules/${profile.rule_version_id}/approve`, { method: "POST", body: jsonBody({ note: "Verified against the linked official notice in the admin review." }) });
      setNotice(`Rule version ${profile.version} approved. Publish it when ready.`);
      await refresh();
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Rule version could not be approved."); }
    finally { setBusy(false); }
  }

  async function publishRule(profile: AdminExamProfile) {
    if (!profile.rule_version_id || !window.confirm(`Publish rule version ${profile.version} as the active rule set for this profile?`)) return;
    setBusy(true); setProblem(""); setNotice("");
    try {
      await api(`/api/admin/rules/${profile.rule_version_id}/publish`, { method: "POST", body: jsonBody({}) });
      setNotice(`Rule version ${profile.version} is now active. Publish the directory entry to make this profile visible.`);
      await refresh();
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Rule version could not be published."); }
    finally { setBusy(false); }
  }

  async function publishExam(profile: AdminExamProfile) {
    const publicationStatus = profile.publication_status === "published" ? "draft" : "published";
    if (publicationStatus === "published" && !window.confirm(`Show ${profile.exam_name} · ${profile.post_name} in the public exam directory?`)) return;
    setBusy(true); setProblem(""); setNotice("");
    try {
      await api(`/api/admin/exams/${profile.exam_id}`, { method: "PATCH", body: jsonBody({ publicationStatus }) });
      setNotice(publicationStatus === "published" ? "Profile is visible in the directory. Its rule status remains clearly marked." : "Profile moved back to draft.");
      await refresh();
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Directory status could not be updated."); }
    finally { setBusy(false); }
  }

  async function verifyUploadedExamBatch() {
    setCheckingCatalog(true); setProblem(""); setNotice("");
    const presets = EXAMS_CATALOG.filter((exam) => checkCategory === "All Exams" || exam.category === checkCategory);
    try {
      const result = await api<{ checks: UploadedExamCheck[]; checkedCount: number; batchSize: number }>("/api/admin/exams/catalog-verify-batch", {
        method: "POST",
        body: jsonBody({ category: checkCategory, presets }),
      });
      setUploadedChecks((current) => {
        const updated = new Map(current.map((item) => [item.presetId, item]));
        result.checks.filter((item) => item.status === "checked").forEach((item) => updated.set(item.presetId, item));
        return [...updated.values()].sort((a, b) => (b.checkedAt || "").localeCompare(a.checkedAt || ""));
      });
      setNotice(`${result.checkedCount} of ${result.batchSize} profiles checked against current web results. Review notes and sources below; catalog rule values were not changed automatically.`);
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Uploaded exam profiles could not be checked."); }
    finally { setCheckingCatalog(false); }
  }

  return <div className="admin-exam-catalog">
    {problem && <InlineNotice tone="error">{problem}</InlineNotice>}{notice && <InlineNotice tone="success">{notice}</InlineNotice>}
    <div className="admin-exam-explainer"><ShieldCheck size={17} /><span>New profiles start as drafts. A linked official source is required, rules need explicit review, and counts come only from stored attempts.</span></div>
    <section className="panel admin-panel uploaded-exam-check-panel">
      <div className="admin-section-head"><div><h2>Uploaded exam catalog updates</h2><p>Run the ZIP site's Gemini + Google Search check on the next five least recently checked profiles. Notes and source links are saved for the directory.</p></div></div>
      <div className="uploaded-exam-check-controls">
        <label className="admin-field">Catalog category<select value={checkCategory} onChange={(event) => setCheckCategory(event.target.value)}><option>All Exams</option>{EXAM_CATEGORIES.filter((item) => item !== "All Exams").map((item) => <option key={item}>{item}</option>)}</select></label>
        <button type="button" className="primary-button" disabled={checkingCatalog} onClick={() => void verifyUploadedExamBatch()}><Search size={15} />{checkingCatalog ? "Checking current notices…" : "Check next five profiles"}</button>
      </div>
      <p className="uploaded-exam-check-note">A web check records a dated research note. It does not replace official rule values until an administrator reviews and edits them.</p>
      {uploadedChecks.length > 0 && <div className="uploaded-exam-check-list">{uploadedChecks.slice(0, 8).map((item) => <article key={item.presetId}><div><strong>{item.examName}</strong><span>{item.category} · {item.checkedAt ? new Date(item.checkedAt).toLocaleString() : "Check unavailable"}</span></div><p>{item.summary}</p>{item.sources.length > 0 && <nav aria-label={`Sources for ${item.examName}`}>{item.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.title} <ExternalLink size={11} /></a>)}</nav>}</article>)}</div>}
    </section>
    <div className="admin-two-column admin-exam-layout">
      <section className="panel admin-panel"><h2>Add an exam profile</h2><form className="admin-form" onSubmit={createProfile}>
        <div className="admin-field-row"><AdminInput label="Organization" value={organization} onChange={setOrgNameAndSlug} required /><AdminInput label="Organization slug" value={organizationSlug} onChange={setOrganizationSlug} required /></div>
        <AdminInput label="Official organization site" value={organizationUrl} onChange={setOrganizationUrl} type="url" />
        <div className="admin-field-row"><AdminInput label="Exam" value={examName} onChange={setExamNameAndSlug} required /><AdminInput label="Exam slug" value={examSlug} onChange={setExamSlug} required /></div>
        <div className="admin-field-row"><AdminInput label="Jurisdiction / state" value={state} onChange={setState} required /><AdminInput label="Category (optional)" value={category} onChange={setCategory} /></div>
        <div className="admin-field-row"><AdminInput label="Post" value={postName} onChange={setPostName} required /><AdminInput label="Recruitment cycle" value={cycle} onChange={setCycle} required /></div>
        <div className="admin-field-row"><AdminInput label="Notification date" value={notificationDate} onChange={setNotificationDate} type="date" /><AdminInput label="Typing stage" value={stage} onChange={setStage} required /></div>
        <div className="admin-field-row"><label className="admin-field">Language<select value={language} onChange={(event) => setLanguage(event.target.value)}><option value="english">English</option><option value="hindi">Hindi</option><option value="other">Other language</option></select></label><label className="admin-field">Test type<select value={typingMode} onChange={(event) => setTypingMode(event.target.value)}><option value="wpm">WPM typing</option><option value="kdph">KDPH data entry</option><option value="transcription">Transcription</option><option value="other">Other</option></select></label></div>
        <AdminInput label="Notification title" value={sourceTitle} onChange={setSourceTitle} />
        <AdminInput label="Official notice URL" value={sourceUrl} onChange={setSourceUrl} type="url" required />
        <label className="admin-field">Rule configuration (JSON)<textarea rows={13} value={configuration} onChange={(event) => setConfiguration(event.target.value)} spellCheck={false} required /></label>
        <button className="primary-button" disabled={busy}><FilePlus2 size={15} /> Create draft profile</button>
      </form></section>

      <section className="panel admin-panel admin-exam-list-panel"><div className="admin-section-head"><h2>Exam profiles</h2><button className="secondary-button" disabled={loading} onClick={() => void refresh()}><RefreshCw size={14} /> Refresh</button></div>
        {loading ? <div className="account-empty">Loading exam profiles…</div> : profiles.length === 0 ? <div className="account-empty"><strong>No admin-managed exam profiles yet.</strong><span>Use the form to create the first profile. Built-in practice presets are listed separately in the learner directory.</span></div> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>PROFILE</th><th>RULE</th><th>DIRECTORY</th><th>ACTIONS</th></tr></thead><tbody>{profiles.map((profile) => <tr key={profile.profile_id}><td><strong>{profile.exam_name}</strong><br />{profile.organization} · {profile.post_name}<br />{profile.cycle_label} · {profile.stage_name} · {profile.language}</td><td>v{profile.version ?? "—"} · {profile.rule_publication_status || "missing"}<br />{profile.rule_verification_status || "unverified"}<br />{profile.source_url && <a href={profile.source_url} target="_blank" rel="noreferrer">Official notice <ExternalLink size={11} /></a>}</td><td>{profile.publication_status}</td><td className="admin-exam-actions">
          {profile.rule_publication_status === "pending-review" && <button disabled={busy} onClick={() => void approveRule(profile)}><Check size={13} /> Approve rules</button>}
          {profile.rule_publication_status === "approved" && <button disabled={busy} onClick={() => void publishRule(profile)}><ShieldCheck size={13} /> Publish rules</button>}
          <button disabled={busy} onClick={() => void publishExam(profile)}>{profile.publication_status === "published" ? "Unpublish listing" : "Publish listing"}</button>
        </td></tr>)}</tbody></table></div>}
      </section>
    </div>
  </div>;
}

function AdminInput({ label, value, onChange, type = "text", required = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean }) {
  return <label className="admin-field">{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} required={required} maxLength={type === "url" ? 500 : 160} /></label>;
}
