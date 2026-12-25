import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FilePlus2,
  Globe,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api, jsonBody } from "../../api/client";
import { EXAM_CATEGORIES, EXAMS_CATALOG } from "../exams/archiveExamCatalog";
import { InlineNotice } from "./AccountPages";
import { ExamRuleEditorDrawer, VerificationBadge, type RuleEditorValues } from "./ExamRuleEditorDrawer";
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

type CatalogSubTab = "rules" | "custom";

function slugify(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function presetToRuleValues(
  exam: (typeof EXAMS_CATALOG)[number],
  override?: RuleEditorValues,
): RuleEditorValues {
  if (override) return override;
  const backspace: RuleEditorValues["backspacePolicy"] =
    exam.backspacePolicy === "Disabled"
      ? "Disabled"
      : exam.backspacePolicy === "Limited (Counted)"
        ? "Limited (Counted)"
        : "Allowed";
  return {
    presetId: exam.id,
    examName: exam.name,
    conductingBody: exam.conductingBody,
    category: exam.category,
    state: "All India / State",
    language: exam.defaultLayout,
    targetSpeedWpm: exam.targetSpeedWpm,
    hindiTargetWpm: exam.hindiTargetWpm ?? null,
    durationMinutes: exam.durationMinutes,
    targetKeystrokes: exam.targetKeystrokes ?? null,
    minAccuracyPercent: exam.minAccuracyPercent ?? null,
    backspacePolicy: backspace,
    wordHighlightAllowed: Boolean(exam.wordHighlightAllowed),
    errorRuleLabel: exam.errorRuleLabel || "",
    sourceUrl: "",
    notes: "",
    verificationStatus: "under-verification",
    aiVerdict: null,
    aiConfidence: null,
    aiSummary: null,
    aiCheckedAt: null,
  };
}

const PAGE_SIZE = 30;

export default function AdminExamCatalog({ initialStatusFilter = "all" }: { initialStatusFilter?: "all" | "edited" | "verified" | "unverified" | "needs-update" }) {
  const [subTab, setSubTab] = useState<CatalogSubTab>("rules");
  const [overrides, setOverrides] = useState<Record<string, RuleEditorValues>>({});
  const [catalogChecks, setCatalogChecks] = useState<Record<string, { summary: string; checkedAt: string; sources?: Array<{ title: string; url: string }> }>>({});
  const [aiConfigured, setAiConfigured] = useState(false);
  const [loadingRules, setLoadingRules] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All Exams");
  const [statusFilter, setStatusFilter] = useState<"all" | "edited" | "verified" | "unverified" | "needs-update">(initialStatusFilter);
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);
  const [editorTarget, setEditorTarget] = useState<RuleEditorValues | null>(null);
  const [verifyingId, setVerifyingId] = useState("");
  const [batchVerifying, setBatchVerifying] = useState(false);
  const [confirmArchiveId, setConfirmArchiveId] = useState("");
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");

  // Custom DB profiles
  const [profiles, setProfiles] = useState<AdminExamProfile[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showAdvancedJson, setShowAdvancedJson] = useState(false);
  const [organization, setOrganization] = useState("");
  const [examName, setExamName] = useState("");
  const [state, setState] = useState("all-india");
  const [category, setCategory] = useState("SSC & Central");
  const [postName, setPostName] = useState("");
  const [cycle, setCycle] = useState("2026");
  const [language, setLanguage] = useState("english");
  const [typingMode, setTypingMode] = useState("wpm");
  const [targetSpeed, setTargetSpeed] = useState("35");
  const [durationMinutes, setDurationMinutes] = useState("10");
  const [minAccuracy, setMinAccuracy] = useState("95");
  const [backspaceRule, setBackspaceRule] = useState("allowed");
  const [sourceUrl, setSourceUrl] = useState("");
  const [rawJson, setRawJson] = useState("");

  const loadRules = useCallback(async () => {
    setLoadingRules(true);
    setProblem("");
    try {
      const [res, checksRes] = await Promise.all([
        api<{ overrides: RuleEditorValues[]; aiConfigured: boolean }>("/api/admin/exams/rule-overrides"),
        api<{ checks?: Array<{ presetId: string; summary: string; checkedAt: string; sources?: Array<{ title: string; url: string }> }> }>("/api/exams/catalog-checks").catch(() => ({ checks: [] })),
      ]);
      const map: Record<string, RuleEditorValues> = {};
      for (const item of res.overrides ?? []) map[item.presetId] = item;
      setOverrides(map);
      setAiConfigured(Boolean(res.aiConfigured));
      const checkMap: Record<string, { summary: string; checkedAt: string; sources?: Array<{ title: string; url: string }> }> = {};
      for (const check of checksRes.checks ?? []) {
        checkMap[check.presetId] = { summary: check.summary, checkedAt: check.checkedAt, sources: check.sources };
      }
      setCatalogChecks(checkMap);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not load exam rules.");
    } finally {
      setLoadingRules(false);
    }
  }, []);

  const loadProfiles = useCallback(async () => {
    setLoadingProfiles(true);
    try {
      const res = await api<{ profiles: AdminExamProfile[] }>("/api/admin/exams");
      setProfiles(res.profiles ?? []);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not load custom profiles.");
    } finally {
      setLoadingProfiles(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => { void loadRules(); }, 0);
    return () => window.clearTimeout(t);
  }, [loadRules]);

  useEffect(() => {
    if (subTab !== "custom") return;
    const t = window.setTimeout(() => { void loadProfiles(); }, 0);
    return () => window.clearTimeout(t);
  }, [subTab, loadProfiles]);

  const filteredExams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXAMS_CATALOG.filter((exam) => {
      const ov = overrides[exam.id];
      const name = ov?.examName || exam.name;
      const status = ov?.aiVerdict === "mismatch" ? "needs-update" : (ov?.verificationStatus || "under-verification");
      if (categoryFilter !== "All Exams" && exam.category !== categoryFilter) return false;
      if (statusFilter === "edited" && !ov) return false;
      if (statusFilter === "verified" && status !== "verified") return false;
      if (statusFilter === "unverified" && status !== "under-verification") return false;
      if (statusFilter === "needs-update" && status !== "needs-update") return false;
      if (!q) return true;
      return `${name} ${exam.shortName} ${exam.conductingBody} ${exam.category}`.toLowerCase().includes(q);
    });
  }, [search, categoryFilter, statusFilter, overrides]);

  const totalPages = Math.max(1, Math.ceil(filteredExams.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleExams = useMemo(
    () => (showAll ? filteredExams : filteredExams.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)),
    [filteredExams, showAll, safePage],
  );

  async function runBatchOfficialCheck() {
    if (!filteredExams.length) return;
    setBatchVerifying(true);
    setProblem("");
    setNotice("");
    try {
      const res = await api<{ checks?: Array<{ presetId: string; status?: string; summary: string; checkedAt: string; sources?: Array<{ title: string; url: string }> }>; message?: string }>(
        "/api/admin/exams/catalog-verify-batch",
        {
          method: "POST",
          body: jsonBody({
            category: categoryFilter,
            presets: filteredExams.map((exam) => ({
              id: exam.id,
              name: overrides[exam.id]?.examName || exam.name,
              conductingBody: exam.conductingBody,
              category: exam.category,
              targetSpeedWpm: overrides[exam.id]?.targetSpeedWpm ?? exam.targetSpeedWpm,
              durationMinutes: overrides[exam.id]?.durationMinutes ?? exam.durationMinutes,
              backspacePolicy: overrides[exam.id]?.backspacePolicy || exam.backspacePolicy,
              errorRuleLabel: overrides[exam.id]?.errorRuleLabel || exam.errorRuleLabel,
            })),
          }),
        },
      );
      const updates = res.checks ?? [];
      if (updates.length) {
        setCatalogChecks((cur) => {
          const next = { ...cur };
          for (const check of updates) {
            if (check.presetId && check.summary) {
              next[check.presetId] = { summary: check.summary, checkedAt: check.checkedAt, sources: check.sources };
            }
          }
          return next;
        });
      }
      setNotice(`Checked ${updates.length} exam notice${updates.length === 1 ? "" : "s"} against live web sources. Review findings below before publishing.`);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Batch official web verification failed. Make sure GEMINI_API_KEY is configured in server secrets.");
    } finally {
      setBatchVerifying(false);
    }
  }

  async function quickAiVerify(exam: (typeof EXAMS_CATALOG)[number]) {
    const values = presetToRuleValues(exam, overrides[exam.id]);
    setVerifyingId(exam.id);
    setProblem("");
    setNotice("");
    try {
      const res = await api<{ verification: { verdict: "accurate" | "needs_review" | "mismatch"; confidence: number; summary: string; checkedAt: string } }>(
        "/api/admin/exams/rules/ai-verify",
        { method: "POST", body: jsonBody(values) },
      );
      const v = res.verification;
      const savedRes = await api<{ override: RuleEditorValues }>(
        `/api/admin/exams/rule-overrides/${encodeURIComponent(exam.id)}`,
        {
          method: "PUT",
          body: jsonBody({
            ...values,
            aiVerdict: v.verdict,
            aiConfidence: v.confidence,
            aiSummary: v.summary,
            aiCheckedAt: v.checkedAt,
            verificationStatus: v.verdict === "accurate" && v.confidence >= 75 ? "verified" : values.verificationStatus,
          }),
        },
      );
      setOverrides((cur) => ({ ...cur, [exam.id]: savedRes.override }));
      setNotice(`AI checked "${exam.shortName}": ${v.verdict.replace("_", " ")} (${v.confidence}% confidence).`);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "AI verification failed.");
    } finally {
      setVerifyingId("");
    }
  }

  async function markManuallyVerified(exam: (typeof EXAMS_CATALOG)[number]) {
    const values = presetToRuleValues(exam, overrides[exam.id]);
    setVerifyingId(exam.id);
    setProblem("");
    setNotice("");
    try {
      const savedRes = await api<{ override: RuleEditorValues }>(
        `/api/admin/exams/rule-overrides/${encodeURIComponent(exam.id)}`,
        {
          method: "PUT",
          body: jsonBody({
            ...values,
            verificationStatus: "verified",
            notes: values.notes || "Manually reviewed and marked verified by admin.",
          }),
        },
      );
      setOverrides((cur) => ({ ...cur, [exam.id]: savedRes.override }));
      setNotice(`Marked "${exam.shortName}" as verified.`);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not mark exam as verified.");
    } finally {
      setVerifyingId("");
    }
  }

  async function createCustomProfile(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    setNotice("");
    let configuration: Record<string, unknown> = {
      targetSpeed: Number(targetSpeed) || 35,
      speedUnit: typingMode,
      durationSeconds: (Number(durationMinutes) || 10) * 60,
      accuracyRequirement: Number(minAccuracy) || 95,
      backspaceAllowed: backspaceRule !== "disabled",
      backspaceRule,
    };
    if (showAdvancedJson && rawJson.trim()) {
      try {
        const parsed: unknown = JSON.parse(rawJson);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("JSON must be an object.");
        configuration = parsed as Record<string, unknown>;
      } catch (cause) {
        setProblem(cause instanceof Error ? cause.message : "Invalid rule JSON.");
        setBusy(false);
        return;
      }
    }
    try {
      await api("/api/admin/exams", {
        method: "POST",
        body: jsonBody({
          organization: { name: organization.trim(), slug: slugify(organization) || "org" },
          exam: { name: examName.trim(), slug: slugify(examName) || "exam", state: state.trim(), category },
          post: { name: postName.trim() },
          cycle: { label: cycle.trim() || "2026" },
          profile: { stageName: "Typing test", language, typingMode },
          rule: { sourceUrl: sourceUrl.trim(), configuration },
        }),
      });
      setNotice(`Created custom profile "${examName.trim()}" as draft.`);
      setExamName(""); setPostName(""); setSourceUrl(""); setRawJson("");
      await loadProfiles();
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not create exam profile.");
    } finally {
      setBusy(false);
    }
  }

  async function profileAction(url: string, label: string, body: Record<string, unknown> = {}, method: "POST" | "PATCH" | "DELETE" = "POST") {
    setBusy(true);
    setProblem("");
    setNotice("");
    try {
      await api(url, method === "DELETE" ? { method } : { method, body: jsonBody(body) });
      setNotice(label);
      await loadProfiles();
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  const editedCount = Object.keys(overrides).length;
  const verifiedCount = Object.values(overrides).filter((o) => o.verificationStatus === "verified" && o.aiVerdict !== "mismatch").length;
  const needsUpdateCount = Object.values(overrides).filter((o) => o.aiVerdict === "mismatch" || o.verificationStatus === "needs-update").length;
  const unverifiedCount = Math.max(0, EXAMS_CATALOG.length - verifiedCount - needsUpdateCount);

  return (
    <div className="adm-catalog">
      <div className="adm-subtabs" role="tablist" aria-label="Exam management views">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "rules"}
          className={subTab === "rules" ? "is-active" : ""}
          onClick={() => setSubTab("rules")}
        >
          All Exam Rules ({EXAMS_CATALOG.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "custom"}
          className={subTab === "custom" ? "is-active" : ""}
          onClick={() => setSubTab("custom")}
        >
          Custom Profiles ({profiles.length})
        </button>
        <div className="adm-subtabs-stats">
          <span>{editedCount} edited</span>
          <span>{verifiedCount} verified</span>
          <span>{unverifiedCount} unverified</span>
          <span className={aiConfigured ? "is-ready" : ""}>
            <Sparkles size={13} /> {aiConfigured ? "AI verify ready" : "AI verify needs key"}
          </span>
        </div>
      </div>

      {subTab === "rules" && (unverifiedCount > 0 || needsUpdateCount > 0) && (
        <div
          className="adm-panel"
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px",
            borderLeft: `4px solid ${needsUpdateCount > 0 ? "#dc2626" : "#d97706"}`,
            background: needsUpdateCount > 0 ? "rgba(220, 38, 38, 0.08)" : "rgba(217, 119, 6, 0.08)",
            padding: "12px 16px",
          }}
        >
          <div style={{ fontSize: "13px" }}>
            <strong>{unverifiedCount} unverified</strong>
            {needsUpdateCount > 0 ? <> · <strong style={{ color: "#dc2626" }}>{needsUpdateCount} flagged for update</strong></> : null}
            <span className="adm-cell-sub" style={{ display: "block", marginTop: "2px" }}>
              {aiConfigured
                ? "Use “Verify next 5 (web)” to check official notices automatically, or review and mark verified manually."
                : "Set GEMINI_API_KEY in Secrets to enable live official notice checks, or review each exam and click Mark Verified."}
            </span>
          </div>
          <div style={{ display: "inline-flex", gap: "8px", flexWrap: "wrap" }}>
            {needsUpdateCount > 0 && (
              <button type="button" className="secondary-button" onClick={() => { setStatusFilter("needs-update"); setPage(1); }}>
                Show needs update ({needsUpdateCount})
              </button>
            )}
            {unverifiedCount > 0 && (
              <button type="button" className="secondary-button" onClick={() => { setStatusFilter("unverified"); setPage(1); }}>
                Show unverified ({unverifiedCount})
              </button>
            )}
          </div>
        </div>
      )}

      {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      {subTab === "rules" && (
        <section className="adm-panel">
          <div className="adm-filter-bar">
            <label className="adm-search">
              <Search size={15} />
              <input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search any exam (SSC CGL, NTPC, CPCT, UP Police…)"
              />
            </label>
            <select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }} aria-label="Filter by category">
              <option value="All Exams">All categories</option>
              {EXAM_CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as typeof statusFilter); setPage(1); }} aria-label="Filter by status">
              <option value="all">All exams ({EXAMS_CATALOG.length})</option>
              <option value="verified">Verified only</option>
              <option value="unverified">Unverified</option>
              <option value="needs-update">Needs update</option>
              <option value="edited">Edited by admin</option>
            </select>
            <button
              type="button"
              className="secondary-button adm-refresh-btn"
              disabled={batchVerifying || loadingRules || filteredExams.length === 0}
              onClick={() => void runBatchOfficialCheck()}
              title={aiConfigured ? "Check up to 5 oldest-checked exams against official web notices" : "Requires GEMINI_API_KEY in server secrets"}
            >
              <Globe size={14} /> {batchVerifying ? "Checking…" : "Verify next 5 (web)"}
            </button>
            <button type="button" className="secondary-button adm-refresh-btn" disabled={loadingRules} onClick={() => void loadRules()}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>

          {loadingRules ? (
            <div className="adm-empty">Loading exam rules…</div>
          ) : filteredExams.length === 0 ? (
            <div className="adm-empty">No exams match this filter.</div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table adm-rules-table">
                <thead>
                  <tr>
                    <th>Exam</th>
                    <th>Speed &amp; Time</th>
                    <th>Rules</th>
                    <th>Verification</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleExams.map((exam) => {
                    const ov = overrides[exam.id];
                    const webCheck = catalogChecks[exam.id];
                    const name = ov?.examName || exam.name;
                    const speed = ov?.targetSpeedWpm ?? exam.targetSpeedWpm;
                    const hiSpeed = ov?.hindiTargetWpm ?? exam.hindiTargetWpm;
                    const mins = ov?.durationMinutes ?? exam.durationMinutes;
                    const acc = ov?.minAccuracyPercent ?? exam.minAccuracyPercent;
                    const bs = ov?.backspacePolicy || exam.backspacePolicy;
                    const errLabel = ov?.errorRuleLabel || exam.errorRuleLabel;

                    return (
                      <tr key={exam.id} className={ov ? "is-edited-row" : ""}>
                        <td>
                          <strong>{name}</strong>
                          {ov && <span className="adm-edited-tag">Edited</span>}
                          <div className="adm-cell-sub">{exam.conductingBody} · {exam.category}</div>
                        </td>
                        <td className="adm-tabular">
                          <strong>{speed} WPM</strong>{hiSpeed ? ` · HI ${hiSpeed}` : ""}
                          <div className="adm-cell-sub">{mins} min{acc ? ` · ${acc}% acc` : ""}</div>
                        </td>
                        <td>
                          <span>Backspace: {bs}</span>
                          <div className="adm-cell-sub">{errLabel}</div>
                        </td>
                        <td>
                          <VerificationBadge status={ov?.aiVerdict === "mismatch" ? "mismatch" : ov?.verificationStatus} />
                          {ov?.aiSummary && (
                            <div className="adm-cell-sub adm-ai-snippet" title={ov.aiSummary}>
                              AI: {ov.aiVerdict?.replace("_", " ")} ({ov.aiConfidence ?? 0}%)
                            </div>
                          )}
                          {webCheck?.summary && (
                            <div className="adm-cell-sub adm-ai-snippet" title={webCheck.summary}>
                              Web check: {webCheck.summary.slice(0, 72)}{webCheck.summary.length > 72 ? "…" : ""}
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="adm-row-actions">
                            <button
                              type="button"
                              className="adm-action-btn"
                              onClick={() => setEditorTarget(presetToRuleValues(exam, ov))}
                            >
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              className="adm-action-btn is-ai"
                              disabled={verifyingId === exam.id}
                              onClick={() => void quickAiVerify(exam)}
                            >
                              <Sparkles size={13} /> {verifyingId === exam.id ? "…" : "AI Verify"}
                            </button>
                            {ov?.verificationStatus !== "verified" && (
                              <button
                                type="button"
                                className="adm-action-btn"
                                disabled={verifyingId === exam.id}
                                onClick={() => void markManuallyVerified(exam)}
                                title="Confirm you checked the official notice and mark this exam verified"
                              >
                                <Check size={13} /> Verify
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px", marginTop: "12px" }}>
                <p className="adm-table-note" style={{ margin: 0 }}>
                  {showAll
                    ? `Showing all ${filteredExams.length} matching exams.`
                    : `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filteredExams.length)} of ${filteredExams.length} matching exams.`}
                </p>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => { setShowAll((v) => !v); setPage(1); }}
                  >
                    {showAll ? "Paginate (30/page)" : `Show all (${filteredExams.length})`}
                  </button>
                  {!showAll && totalPages > 1 && (
                    <>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        aria-label="Previous page"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <span style={{ fontSize: "12px", fontWeight: 600 }}>
                        Page {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        aria-label="Next page"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {subTab === "custom" && (
        <div className="adm-custom-grid">
          <section className="adm-panel">
            <h2>Add custom exam profile</h2>
            <form className="admin-form" onSubmit={createCustomProfile}>
              <div className="adm-grid-2">
                <label className="admin-field">Organization<input value={organization} onChange={(e) => setOrganization(e.target.value)} placeholder="e.g. SSC" required /></label>
                <label className="admin-field">Exam name<input value={examName} onChange={(e) => setExamName(e.target.value)} placeholder="e.g. SSC CHSL 2026" required /></label>
              </div>
              <div className="adm-grid-2">
                <label className="admin-field">Post name<input value={postName} onChange={(e) => setPostName(e.target.value)} placeholder="e.g. LDC / JSA" required /></label>
                <label className="admin-field">State / region<input value={state} onChange={(e) => setState(e.target.value)} required /></label>
              </div>
              <div className="adm-grid-3">
                <label className="admin-field">
                  Category
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    {EXAM_CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                  </select>
                </label>
                <label className="admin-field">
                  Language
                  <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                    <option value="english">English</option>
                    <option value="hindi">Hindi</option>
                  </select>
                </label>
                <label className="admin-field">
                  Cycle
                  <input value={cycle} onChange={(e) => setCycle(e.target.value)} required />
                </label>
              </div>
              <div className="adm-grid-3">
                <label className="admin-field">Target speed<input type="number" min={5} max={150} value={targetSpeed} onChange={(e) => setTargetSpeed(e.target.value)} required /></label>
                <label className="admin-field">Duration (min)<input type="number" min={1} max={60} value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} required /></label>
                <label className="admin-field">Min accuracy (%)<input type="number" min={50} max={100} value={minAccuracy} onChange={(e) => setMinAccuracy(e.target.value)} required /></label>
              </div>
              <div className="adm-grid-2">
                <label className="admin-field">
                  Speed unit
                  <select value={typingMode} onChange={(e) => setTypingMode(e.target.value)}>
                    <option value="wpm">WPM</option>
                    <option value="kdph">KDPH</option>
                  </select>
                </label>
                <label className="admin-field">
                  Backspace
                  <select value={backspaceRule} onChange={(e) => setBackspaceRule(e.target.value)}>
                    <option value="allowed">Allowed</option>
                    <option value="current-word">Current word only</option>
                    <option value="disabled">Disabled</option>
                  </select>
                </label>
              </div>
              <label className="admin-field">
                Official notice URL
                <input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://..." required />
              </label>
              <button type="button" className="adm-text-toggle" onClick={() => setShowAdvancedJson((v) => !v)}>
                {showAdvancedJson ? "Hide advanced JSON" : "Advanced: override rule JSON"}
              </button>
              {showAdvancedJson && (
                <label className="admin-field">
                  Custom rule JSON
                  <textarea rows={5} value={rawJson} onChange={(e) => setRawJson(e.target.value)} placeholder='{"targetSpeed": 35, "durationSeconds": 600}' spellCheck={false} />
                </label>
              )}
              <button type="submit" className="primary-button" disabled={busy}>
                <FilePlus2 size={15} /> Create profile
              </button>
            </form>
          </section>

          <section className="adm-panel">
            <div className="admin-section-head">
              <h2>Saved custom profiles ({profiles.length})</h2>
              <button type="button" className="secondary-button" disabled={loadingProfiles} onClick={() => void loadProfiles()}>
                <RefreshCw size={14} /> Refresh
              </button>
            </div>
            {loadingProfiles ? (
              <div className="adm-empty">Loading…</div>
            ) : profiles.length === 0 ? (
              <div className="adm-empty">No custom profiles yet. Use the form on the left to add one.</div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th>Exam</th><th>Rule</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {profiles.map((p) => (
                      <tr key={p.profile_id}>
                        <td>
                          <strong>{p.exam_name}</strong>
                          <div className="adm-cell-sub">{p.organization} · {p.post_name} · {p.language}</div>
                        </td>
                        <td>
                          v{p.version ?? "—"} · {p.rule_publication_status || "missing"}
                          {p.source_url && (
                            <div className="adm-cell-sub">
                              <a href={p.source_url} target="_blank" rel="noreferrer">Notice <ExternalLink size={10} /></a>
                            </div>
                          )}
                        </td>
                        <td>{p.publication_status}</td>
                        <td>
                          <div className="adm-row-actions">
                            {p.rule_publication_status === "pending-review" && p.rule_version_id && (
                              <button type="button" className="adm-action-btn" disabled={busy} onClick={() => void profileAction(`/api/admin/rules/${p.rule_version_id}/approve`, `Approved rule v${p.version}.`, { note: "Verified in admin console." })}>
                                <Check size={12} /> Approve
                              </button>
                            )}
                            {p.rule_publication_status === "approved" && p.rule_version_id && (
                              <button type="button" className="adm-action-btn" disabled={busy} onClick={() => void profileAction(`/api/admin/rules/${p.rule_version_id}/publish`, `Published rule v${p.version}.`)}>
                                <ShieldCheck size={12} /> Publish rule
                              </button>
                            )}
                            <button
                              type="button"
                              className="adm-action-btn"
                              disabled={busy}
                              onClick={() => void profileAction(
                                `/api/admin/exams/${p.exam_id}`,
                                p.publication_status === "published" ? "Moved to draft." : "Published exam.",
                                { publicationStatus: p.publication_status === "published" ? "draft" : "published" },
                                "PATCH",
                              )}
                            >
                              {p.publication_status === "published" ? "Unpublish" : "Publish"}
                            </button>
                            {confirmArchiveId === p.profile_id ? (
                              <>
                                <button
                                  type="button"
                                  className="adm-action-btn"
                                  disabled={busy}
                                  onClick={() => {
                                    setConfirmArchiveId("");
                                    void profileAction(`/api/admin/exams/profiles/${p.profile_id}`, `Archived "${p.exam_name}".`, {}, "DELETE");
                                  }}
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  className="adm-action-btn"
                                  disabled={busy}
                                  onClick={() => setConfirmArchiveId("")}
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="adm-action-btn"
                                disabled={busy}
                                aria-label={`Archive ${p.exam_name}`}
                                onClick={() => setConfirmArchiveId(p.profile_id)}
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {editorTarget && (
        <ExamRuleEditorDrawer
          initial={editorTarget}
          isOverridden={Boolean(overrides[editorTarget.presetId])}
          aiConfigured={aiConfigured}
          onClose={() => setEditorTarget(null)}
          onSaved={(saved) => {
            setOverrides((cur) => ({ ...cur, [saved.presetId]: saved }));
            setEditorTarget(null);
            setNotice(`Saved and published rules for "${saved.examName}". Changes are now live across the Exam Centre.`);
          }}
          onReset={(presetId) => {
            setOverrides((cur) => {
              const next = { ...cur };
              delete next[presetId];
              return next;
            });
            setEditorTarget(null);
            setNotice("Exam rules reset to catalog default.");
          }}
        />
      )}
    </div>
  );
}
