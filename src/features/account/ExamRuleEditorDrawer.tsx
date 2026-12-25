import { useState } from "react";
import type { FormEvent } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw, Save, ShieldCheck, Sparkles, X } from "lucide-react";
import { api, jsonBody } from "../../api/client";
import { InlineNotice } from "./AccountPages";

export interface RuleEditorValues {
  presetId: string;
  examName: string;
  conductingBody: string;
  category: string;
  state: string;
  language: string;
  targetSpeedWpm: number;
  hindiTargetWpm: number | null;
  durationMinutes: number;
  targetKeystrokes: number | null;
  minAccuracyPercent: number | null;
  backspacePolicy: "Allowed" | "Limited (Counted)" | "Disabled";
  wordHighlightAllowed: boolean;
  errorRuleLabel: string;
  sourceUrl: string;
  notes: string;
  verificationStatus: "verified" | "under-verification" | "needs-update";
  aiVerdict?: "accurate" | "needs_review" | "mismatch" | null;
  aiConfidence?: number | null;
  aiSummary?: string | null;
  aiCheckedAt?: string | null;
}

export interface AiRuleVerification {
  verdict: "accurate" | "needs_review" | "mismatch";
  confidence: number;
  summary: string;
  issues: string[];
  checklist: string[];
  suggestedRules: Partial<{
    targetSpeedWpm: number;
    hindiTargetWpm: number;
    durationMinutes: number;
    targetKeystrokes: number;
    minAccuracyPercent: number;
    backspacePolicy: "Allowed" | "Limited (Counted)" | "Disabled";
    errorRuleLabel: string;
  }> | null;
  model: string;
  checkedAt: string;
}

interface ExamRuleEditorDrawerProps {
  initial: RuleEditorValues;
  isOverridden: boolean;
  aiConfigured: boolean;
  onClose: () => void;
  onSaved: (saved: RuleEditorValues) => void;
  onReset: (presetId: string) => void;
}

export function ExamRuleEditorDrawer({
  initial,
  isOverridden,
  aiConfigured,
  onClose,
  onSaved,
  onReset,
}: ExamRuleEditorDrawerProps) {
  const [form, setForm] = useState<RuleEditorValues>(initial);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [aiResult, setAiResult] = useState<AiRuleVerification | null>(
    initial.aiSummary && initial.aiVerdict
      ? {
          verdict: initial.aiVerdict,
          confidence: initial.aiConfidence ?? 0,
          summary: initial.aiSummary,
          issues: [],
          checklist: [],
          suggestedRules: null,
          model: "",
          checkedAt: initial.aiCheckedAt ?? "",
        }
      : null,
  );

  function update<K extends keyof RuleEditorValues>(key: K, value: RuleEditorValues[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function runAiVerify() {
    setVerifying(true);
    setProblem("");
    setNotice("");
    try {
      const response = await api<{ verification: AiRuleVerification }>("/api/admin/exams/rules/ai-verify", {
        method: "POST",
        body: jsonBody(form),
      });
      const v = response.verification;
      setAiResult(v);
      setForm((cur) => ({
        ...cur,
        aiVerdict: v.verdict,
        aiConfidence: v.confidence,
        aiSummary: v.summary,
        aiCheckedAt: v.checkedAt,
        verificationStatus: v.verdict === "accurate" && v.confidence >= 75 ? "verified" : cur.verificationStatus,
      }));
      setNotice("AI audit completed. Review the findings below before saving.");
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "AI verification could not be completed.");
    } finally {
      setVerifying(false);
    }
  }

  function applySuggestions() {
    if (!aiResult?.suggestedRules) return;
    const s = aiResult.suggestedRules;
    setForm((cur) => ({
      ...cur,
      ...(s.targetSpeedWpm !== undefined ? { targetSpeedWpm: s.targetSpeedWpm } : {}),
      ...(s.hindiTargetWpm !== undefined ? { hindiTargetWpm: s.hindiTargetWpm } : {}),
      ...(s.durationMinutes !== undefined ? { durationMinutes: s.durationMinutes } : {}),
      ...(s.targetKeystrokes !== undefined ? { targetKeystrokes: s.targetKeystrokes } : {}),
      ...(s.minAccuracyPercent !== undefined ? { minAccuracyPercent: s.minAccuracyPercent } : {}),
      ...(s.backspacePolicy !== undefined ? { backspacePolicy: s.backspacePolicy } : {}),
      ...(s.errorRuleLabel !== undefined ? { errorRuleLabel: s.errorRuleLabel } : {}),
    }));
    setNotice("Suggested rule values applied. Review and click Save rules to publish.");
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setProblem("");
    setNotice("");
    try {
      const res = await api<{ override: RuleEditorValues }>(
        `/api/admin/exams/rule-overrides/${encodeURIComponent(form.presetId)}`,
        { method: "PUT", body: jsonBody(form) },
      );
      onSaved(res.override);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not save exam rules.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setResetting(true);
    setConfirmReset(false);
    setProblem("");
    try {
      await api(`/api/admin/exams/rule-overrides/${encodeURIComponent(form.presetId)}`, { method: "DELETE" });
      onReset(form.presetId);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not reset rules.");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="adm-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Edit rules for ${form.examName}`}>
      <div className="adm-modal">
        <header className="adm-modal-head">
          <div>
            <h2>Edit exam rules</h2>
            <p>{form.examName}</p>
          </div>
          <button type="button" className="adm-icon-btn" aria-label="Close editor" onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <form className="adm-modal-body" onSubmit={handleSave}>
          {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
          {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

          {/* AI Verification panel */}
          <div className="adm-ai-box">
            <div className="adm-ai-box-head">
              <div>
                <strong><Sparkles size={15} /> AI rule verification</strong>
                <p>
                  {aiConfigured
                    ? "Check speed, duration, keystroke math, and rule plausibility using Gemini."
                    : "Configure GEMINI_API_KEY in server secrets to enable live AI verification."}
                </p>
              </div>
              <button
                type="button"
                className="secondary-button adm-ai-btn"
                disabled={verifying || saving}
                onClick={() => void runAiVerify()}
              >
                <Sparkles size={14} />
                {verifying ? "Verifying…" : "AI Verify"}
              </button>
            </div>

            {aiResult && (
              <div className={`adm-ai-result is-${aiResult.verdict}`}>
                <div className="adm-ai-result-top">
                  <span className="adm-ai-verdict">
                    {aiResult.verdict === "accurate" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                    {aiResult.verdict === "accurate" ? "Consistent" : aiResult.verdict === "mismatch" ? "Mismatch found" : "Needs review"}
                  </span>
                  {aiResult.confidence > 0 && <span>{aiResult.confidence}% confidence</span>}
                </div>
                <p>{aiResult.summary}</p>
                {aiResult.issues.length > 0 && (
                  <ul className="adm-ai-list">
                    {aiResult.issues.map((issue) => <li key={issue}>{issue}</li>)}
                  </ul>
                )}
                {aiResult.checklist.length > 0 && (
                  <div className="adm-ai-checklist">
                    <strong>Double-check:</strong>
                    <ul>{aiResult.checklist.map((item) => <li key={item}>{item}</li>)}</ul>
                  </div>
                )}
                {aiResult.suggestedRules && (
                  <button type="button" className="secondary-button adm-apply-btn" onClick={applySuggestions}>
                    Apply AI suggested values
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="adm-grid-2">
            <label className="admin-field">
              Exam name
              <input value={form.examName} onChange={(e) => update("examName", e.target.value)} maxLength={160} required />
            </label>
            <label className="admin-field">
              Verification status
              <select
                value={form.verificationStatus}
                onChange={(e) => update("verificationStatus", e.target.value as RuleEditorValues["verificationStatus"])}
              >
                <option value="verified">Verified</option>
                <option value="under-verification">Under verification</option>
                <option value="needs-update">Needs update</option>
              </select>
            </label>
          </div>

          <div className="adm-grid-3">
            <label className="admin-field">
              English target (WPM)
              <input
                type="number"
                min={5}
                max={150}
                value={form.targetSpeedWpm}
                onChange={(e) => update("targetSpeedWpm", Number(e.target.value))}
                required
              />
            </label>
            <label className="admin-field">
              Hindi target (WPM)
              <input
                type="number"
                min={5}
                max={150}
                value={form.hindiTargetWpm ?? ""}
                placeholder="Optional"
                onChange={(e) => update("hindiTargetWpm", e.target.value === "" ? null : Number(e.target.value))}
              />
            </label>
            <label className="admin-field">
              Duration (minutes)
              <input
                type="number"
                min={1}
                max={60}
                value={form.durationMinutes}
                onChange={(e) => update("durationMinutes", Number(e.target.value))}
                required
              />
            </label>
          </div>

          <div className="adm-grid-3">
            <label className="admin-field">
              Target keystrokes
              <input
                type="number"
                min={50}
                max={50000}
                value={form.targetKeystrokes ?? ""}
                placeholder="Optional"
                onChange={(e) => update("targetKeystrokes", e.target.value === "" ? null : Number(e.target.value))}
              />
            </label>
            <label className="admin-field">
              Min accuracy (%)
              <input
                type="number"
                min={50}
                max={100}
                value={form.minAccuracyPercent ?? ""}
                placeholder="e.g. 95"
                onChange={(e) => update("minAccuracyPercent", e.target.value === "" ? null : Number(e.target.value))}
              />
            </label>
            <label className="admin-field">
              Backspace rule
              <select
                value={form.backspacePolicy}
                onChange={(e) => update("backspacePolicy", e.target.value as RuleEditorValues["backspacePolicy"])}
              >
                <option value="Allowed">Allowed</option>
                <option value="Limited (Counted)">Limited (Counted)</option>
                <option value="Disabled">Disabled</option>
              </select>
            </label>
          </div>

          <label className="admin-field">
            Scoring / error rule summary
            <input
              value={form.errorRuleLabel}
              onChange={(e) => update("errorRuleLabel", e.target.value)}
              maxLength={220}
              placeholder="e.g. 5% error exemption · 1750 keystrokes in 10 min"
            />
          </label>

          <label className="admin-field">
            Official notice URL
            <input
              type="url"
              value={form.sourceUrl}
              onChange={(e) => update("sourceUrl", e.target.value)}
              maxLength={500}
              placeholder="https://..."
            />
          </label>

          <label className="admin-field">
            Admin notes
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => update("notes", e.target.value)}
              maxLength={1000}
              placeholder="Notes about this recruitment cycle or exception rules…"
            />
          </label>

          <label className="adm-check-row">
            <input
              type="checkbox"
              checked={form.wordHighlightAllowed}
              onChange={(e) => update("wordHighlightAllowed", e.target.checked)}
            />
            <span>Allow word highlighting during test</span>
          </label>

          <footer className="adm-modal-foot">
            <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
              {isOverridden && !confirmReset && (
                <button type="button" className="secondary-button" disabled={resetting || saving} onClick={() => setConfirmReset(true)}>
                  <RotateCcw size={14} /> {resetting ? "Resetting…" : "Reset default"}
                </button>
              )}
              {isOverridden && confirmReset && (
                <>
                  <button type="button" className="primary-button" disabled={resetting || saving} onClick={() => void handleReset()}>
                    Confirm reset
                  </button>
                  <button type="button" className="secondary-button" disabled={resetting || saving} onClick={() => setConfirmReset(false)}>
                    Cancel
                  </button>
                </>
              )}
            </div>
            <div className="adm-modal-foot-right">
              <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
              <button type="submit" className="primary-button" disabled={saving || verifying}>
                {saving ? "Saving…" : <><Save size={14} /> Save & publish rules</>}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}

export function VerificationBadge({ status }: { status?: string | null }) {
  if (status === "verified" || status === "accurate") {
    return <span className="adm-badge is-verified"><ShieldCheck size={12} /> Verified</span>;
  }
  if (status === "mismatch" || status === "needs-update") {
    return <span className="adm-badge is-warning"><AlertTriangle size={12} /> Needs update</span>;
  }
  return <span className="adm-badge">Unverified</span>;
}
