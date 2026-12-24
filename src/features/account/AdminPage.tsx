import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, jsonBody } from "../../api/client";
import AdminExamCatalog from "./AdminExamCatalog";
import AdminContentManager from "./AdminContentManager";
import AdminArenaManager from "./AdminArenaManager";
import AdminAnnouncements from "./AdminAnnouncements";
import { useAuth } from "./useAuth";
import { AuthPage, InlineNotice } from "./AccountPages";
import "./account.css";

type AdminTab = "overview" | "exams" | "content" | "arena" | "announcements" | "plans" | "codes" | "feedback" | "users" | "audit";
type Plan = { id: string; name: string; description: string; amountPaise: number; period: string; intervalCount: number; totalCycles: number; features: string[]; isFirstWeekPromo: boolean; isActive: boolean; gatewayReady: boolean };
type FeedbackItem = { id: string; email: string; display_name: string; category: string; message: string; status: string; created_at: string };
type AdminUser = { id: string; email: string; display_name: string; role: string; status: string; created_at: string; last_active_at: string | null; plan_name: string | null };
type RedeemCode = { id: string; code_prefix: string; label: string; plan_name: string; duration_days: number; max_uses: number; used_count: number; expiresAt: string | null; isActive: boolean; created_at: string };

const featureOptions = [
  ["games", "Game library"],
  ["exams", "Exam simulator"],
  ["advancedAnalytics", "Advanced analytics"],
  ["customPassages", "Custom passages"],
  ["cloudSync", "Cloud sync"],
  ["firstWeeklyPromo", "One-time first week ₹1 offer"],
] as const;

export default function AdminPage() {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const hasAdminAccess = user?.role === "admin" || user?.role === "super_admin";
  const [tab, setTab] = useState<AdminTab>("overview");
  const isSuperAdmin = user?.role === "super_admin";
  const activeTab = user?.role === "admin" && tab !== "exams" && tab !== "content" ? "exams" : tab;
  const [summary, setSummary] = useState<Record<string, number | boolean> | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [codes, setCodes] = useState<RedeemCode[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [audit, setAudit] = useState<Array<Record<string, unknown>>>([]);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [generatedCodes, setGeneratedCodes] = useState<string[]>([]);

  const [planName, setPlanName] = useState("");
  const [planDescription, setPlanDescription] = useState("");
  const [planAmount, setPlanAmount] = useState("");
  const [planPeriod, setPlanPeriod] = useState("monthly");
  const [planInterval, setPlanInterval] = useState("1");
  const [planCycles, setPlanCycles] = useState("120");
  const [planFeatures, setPlanFeatures] = useState<string[]>(["games", "exams", "advancedAnalytics", "customPassages", "cloudSync"]);

  const [codePlan, setCodePlan] = useState("");
  const [codeLabel, setCodeLabel] = useState("");
  const [codeCount, setCodeCount] = useState("1");
  const [codeDays, setCodeDays] = useState("30");
  const [codeUses, setCodeUses] = useState("1");
  const [codeExpiry, setCodeExpiry] = useState("");

  const loadTab = useCallback(async (selected: AdminTab) => {
    setLoadingData(true); setProblem("");
    try {
      if (selected === "overview") setSummary(await api("/api/admin/summary"));
      if (selected === "plans") {
        const result = await api<{ plans: Plan[] }>("/api/admin/plans");
        setPlans(result.plans);
      }
      if (selected === "codes") {
        const result = await api<{ codes: RedeemCode[] }>("/api/admin/redeem-codes");
        setCodes(result.codes);
        const planResult = await api<{ plans: Plan[] }>("/api/admin/plans");
        setPlans(planResult.plans);
      }
      if (selected === "feedback") setFeedback((await api<{ feedback: FeedbackItem[] }>("/api/admin/feedback")).feedback);
      if (selected === "users") setUsers((await api<{ users: AdminUser[] }>("/api/admin/users")).users);
      if (selected === "audit") setAudit((await api<{ events: Array<Record<string, unknown>> }>("/api/admin/audit")).events);
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Admin data could not be loaded."); }
    finally { setLoadingData(false); }
  }, []);

  useEffect(() => {
    if (!userId || !hasAdminAccess) return;
    const timer = window.setTimeout(() => { void loadTab(activeTab); }, 0);
    return () => window.clearTimeout(timer);
  }, [userId, hasAdminAccess, activeTab, loadTab]);

  async function createPlan(event: FormEvent) {
    event.preventDefault(); setBusy(true); setProblem(""); setNotice("");
    try {
      const result = await api<{ plan: Plan }>("/api/admin/plans", { method: "POST", body: jsonBody({ name: planName, description: planDescription, amountPaise: Math.round(Number(planAmount) * 100), period: planPeriod, intervalCount: Number(planInterval), totalCycles: Number(planCycles), features: planFeatures }) });
      setPlans((current) => [...current, result.plan].sort((a, b) => a.amountPaise - b.amountPaise));
      setPlanName(""); setPlanDescription(""); setPlanAmount("");
      setNotice("Paid plan created. Razorpay will provision recurring plans at first checkout; the one-time first-week offer uses a separate order.");
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Plan could not be created."); }
    finally { setBusy(false); }
  }

  async function togglePlan(plan: Plan) {
    setBusy(true); setProblem("");
    try {
      const result = await api<{ plan: Plan }>(`/api/admin/plans/${plan.id}`, { method: "PATCH", body: jsonBody({ isActive: !plan.isActive }) });
      setPlans((current) => current.map((item) => item.id === plan.id ? result.plan : item));
      setNotice(`${plan.name} ${result.plan.isActive ? "published" : "hidden"}.`);
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Plan could not be updated."); }
    finally { setBusy(false); }
  }

  async function generateCodes(event: FormEvent) {
    event.preventDefault(); setBusy(true); setProblem(""); setNotice(""); setGeneratedCodes([]);
    try {
      const result = await api<{ codes: string[]; planName: string; count: number; durationDays: number }>("/api/admin/redeem-codes", { method: "POST", body: jsonBody({ planId: codePlan, label: codeLabel, count: Number(codeCount), durationDays: Number(codeDays), maxUses: Number(codeUses), expiresAt: codeExpiry ? new Date(codeExpiry).toISOString() : null }) });
      setGeneratedCodes(result.codes); setNotice(`${result.count} codes created for ${result.planName}, valid for ${result.durationDays} days.`);
      setCodes((await api<{ codes: RedeemCode[] }>("/api/admin/redeem-codes")).codes);
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Codes could not be generated."); }
    finally { setBusy(false); }
  }

  async function toggleCode(row: RedeemCode) {
    const isActive = !row.isActive;
    setBusy(true); setProblem("");
    try {
      await api(`/api/admin/redeem-codes/${row.id}`, { method: "PATCH", body: jsonBody({ isActive }) });
      setCodes((current) => current.map((code) => code.id === row.id ? { ...code, isActive } : code));
      setNotice(`Code ending ${row.code_prefix} ${isActive ? "enabled" : "disabled"}.`);
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Code could not be updated."); }
    finally { setBusy(false); }
  }

  async function changeFeedback(item: FeedbackItem, status: string) {
    setBusy(true); setProblem("");
    try {
      await api(`/api/admin/feedback/${item.id}`, { method: "PATCH", body: jsonBody({ status }) });
      setFeedback((current) => current.map((entry) => entry.id === item.id ? { ...entry, status } : entry));
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Feedback status could not be changed."); }
    finally { setBusy(false); }
  }

  async function changeUserStatus(item: AdminUser) {
    const status = item.status === "active" ? "suspended" : "active";
    if (!window.confirm(`${status === "suspended" ? "Suspend" : "Reactivate"} ${item.email}?`)) return;
    setBusy(true); setProblem("");
    try {
      await api(`/api/admin/users/${item.id}`, { method: "PATCH", body: jsonBody({ status }) });
      setUsers((current) => current.map((entry) => entry.id === item.id ? { ...entry, status } : entry));
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "User status could not be changed."); }
    finally { setBusy(false); }
  }

  async function changeUserRole(item: AdminUser) {
    const role = item.role === "admin" ? "user" : "admin";
    if (!window.confirm(`${role === "admin" ? "Grant admin access to" : "Remove admin access from"} ${item.email}?`)) return;
    setBusy(true); setProblem("");
    try {
      await api(`/api/admin/users/${item.id}/role`, { method: "PATCH", body: jsonBody({ role }) });
      setUsers((current) => current.map((entry) => entry.id === item.id ? { ...entry, role } : entry));
      setNotice(`${item.email} is now ${role === "admin" ? "an administrator" : "a regular user"}.`);
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Administrator role could not be changed."); }
    finally { setBusy(false); }
  }

  if (loading) return <section className="account-page"><div className="panel account-empty">Loading account…</div></section>;
  if (!user) return <section className="account-page"><div className="section-heading"><div className="eyebrow">ADMIN SIGN IN</div><h1>Sign in to continue</h1><p>Administrator controls require a protected Typkira account.</p></div><AuthPage /></section>;
  if (!["admin", "super_admin"].includes(user.role)) return <section className="account-page"><InlineNotice tone="error">This account does not have administrator access.</InlineNotice><a className="secondary-button" href="/">Back to dashboard</a></section>;

  const tabs: Array<[AdminTab, string]> = isSuperAdmin
    ? [["overview", "Overview"], ["exams", "Exams & rules"], ["content", "Passages & daily tests"], ["arena", "Live Arena"], ["announcements", "Announcements"], ["feedback", "Feedback"], ["users", "Users"], ["audit", "Audit log"]]
    : [["exams", "Exams & rules"], ["content", "Passages"]];

  return (
    <section className="admin-page account-page">
      <div className="section-heading"><div className="eyebrow">TYPEFORGE CONTROL ROOM</div><h1>Admin panel</h1><p>{isSuperAdmin ? "Manage the full platform, accounts, publishing, and administrator access." : "Add and update exam profiles, rules, and passages."}</p></div>
      {problem && <InlineNotice tone="error">{problem}</InlineNotice>}{notice && <InlineNotice tone="success">{notice}</InlineNotice>}
      <div className="admin-tabs" role="tablist" aria-label="Admin sections">{tabs.map(([id, label]) => <button key={id} type="button" className={activeTab === id ? "admin-tab selected" : "admin-tab"} onClick={() => setTab(id)}>{label}</button>)}</div>
      {loadingData && <div className="panel account-empty">Refreshing admin data…</div>}

      {activeTab === "overview" && summary && <div className="admin-stats">
        <AdminStat label="Accounts" value={summary.users} />
        <AdminStat label="Feedback to review" value={summary.openFeedback} />
      </div>}

      {activeTab === "exams" && <AdminExamCatalog />}
      {activeTab === "content" && <AdminContentManager limitedAdmin={!isSuperAdmin} />}
      {activeTab === "arena" && <AdminArenaManager />}
      {activeTab === "announcements" && <AdminAnnouncements />}

      {activeTab === "plans" && <div className="admin-two-column">
        <div className="panel admin-panel"><h2>Create paid plan</h2><form className="admin-form" onSubmit={createPlan}>
          <AdminField label="Plan name"><input value={planName} onChange={(event) => setPlanName(event.target.value)} maxLength={70} minLength={2} required placeholder="Typkira Plus" /></AdminField>
          <AdminField label="Description"><textarea value={planDescription} onChange={(event) => setPlanDescription(event.target.value)} rows={3} maxLength={300} placeholder="What this plan includes" /></AdminField>
          <div className="admin-field-row"><AdminField label="Price (INR)"><input type="number" value={planAmount} onChange={(event) => setPlanAmount(event.target.value)} min="1.00" step="0.01" required /></AdminField><AdminField label="Billing cycle"><select value={planPeriod} onChange={(event) => setPlanPeriod(event.target.value)}><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></AdminField></div>
          <div className="admin-field-row"><AdminField label="Cycle interval"><input type="number" value={planInterval} onChange={(event) => setPlanInterval(event.target.value)} min="1" max="12" required /></AdminField><AdminField label="Maximum billing cycles"><input type="number" value={planCycles} onChange={(event) => setPlanCycles(event.target.value)} min="1" max="120" required /></AdminField></div>
          <div className="admin-field">Included capabilities<div className="admin-checks">{featureOptions.map(([id, label]) => <label key={id}><input type="checkbox" checked={planFeatures.includes(id)} onChange={(event) => {
            if (id === "firstWeeklyPromo" && event.target.checked) {
              setPlanFeatures((current) => [...current.filter((item) => item !== id), id]); setPlanAmount("1"); setPlanPeriod("weekly"); setPlanInterval("1"); setPlanCycles("1");
            } else setPlanFeatures((current) => event.target.checked ? [...current, id] : current.filter((item) => item !== id));
          }} />{label}</label>)}</div></div>
          <button className="primary-button" disabled={busy}>Create plan</button><small>Price changes after gateway provisioning require a new plan. The first-week offer must stay at ₹1 for one week and one cycle; it does not auto-renew.</small>
        </form></div>
        <div className="panel admin-panel"><div className="admin-section-head"><h2>Published plans</h2><button className="secondary-button" onClick={() => void loadTab("plans")}><span>Refresh</span></button></div>
          <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>PLAN</th><th>PRICE</th><th>GATEWAY</th><th>STATUS</th><th></th></tr></thead><tbody>{plans.map((plan) => <tr key={plan.id}><td><strong>{plan.name}</strong><br />{plan.isFirstWeekPromo ? "One-time · 7 days" : `${plan.period} × ${plan.intervalCount}`}</td><td>{plan.amountPaise === 0 ? "Free" : `₹${(plan.amountPaise / 100).toFixed(2)}`}</td><td>{plan.isFirstWeekPromo ? "One-time order" : plan.gatewayReady ? "Provisioned" : "On checkout"}</td><td>{plan.isActive ? "Published" : "Hidden"}</td><td>{plan.id !== "free" && <button disabled={busy} onClick={() => void togglePlan(plan)}>{plan.isActive ? "Hide" : "Publish"}</button>}</td></tr>)}</tbody></table></div>
        </div>
      </div>}

      {activeTab === "codes" && <div className="admin-two-column">
        <div className="panel admin-panel"><h2>Generate campaign codes</h2><form className="admin-form" onSubmit={generateCodes}>
          <AdminField label="Paid plan"><select value={codePlan} onChange={(event) => setCodePlan(event.target.value)} required><option value="">Choose a plan</option>{plans.filter((plan) => plan.isActive && plan.amountPaise > 0 && !plan.isFirstWeekPromo).map((plan) => <option key={plan.id} value={plan.id}>{plan.name} · ₹{(plan.amountPaise / 100).toFixed(2)}</option>)}</select></AdminField>
          <AdminField label="Campaign label"><input value={codeLabel} onChange={(event) => setCodeLabel(event.target.value)} maxLength={80} placeholder="Diwali free access" /></AdminField>
          <div className="admin-field-row"><AdminField label="Codes to create"><input type="number" value={codeCount} onChange={(event) => setCodeCount(event.target.value)} min="1" max="100" required /></AdminField><AdminField label="Access duration (days)"><input type="number" value={codeDays} onChange={(event) => setCodeDays(event.target.value)} min="1" max="3650" required /></AdminField></div>
          <div className="admin-field-row"><AdminField label="Uses per code"><input type="number" value={codeUses} onChange={(event) => setCodeUses(event.target.value)} min="1" max="100000" required /></AdminField><AdminField label="Redeem by (optional)"><input type="date" value={codeExpiry} onChange={(event) => setCodeExpiry(event.target.value)} /></AdminField></div>
          <button className="primary-button" disabled={busy || !plans.some((plan) => plan.id === codePlan && plan.isActive && plan.amountPaise > 0 && !plan.isFirstWeekPromo)}>Generate codes</button>
        </form>{generatedCodes.length > 0 && <div className="generated-codes"><strong>Save these codes now. The full codes are shown only once.</strong><textarea readOnly rows={Math.min(10, generatedCodes.length)} value={generatedCodes.join("\n")} /><button className="secondary-button" onClick={() => { const blob = new Blob([generatedCodes.join("\n")], { type: "text/plain" }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "typeforge-redeem-codes.txt"; link.click(); URL.revokeObjectURL(link.href); }}>Download codes</button></div>}</div>
        <div className="panel admin-panel"><div className="admin-section-head"><h2>Campaign inventory</h2><button className="secondary-button" onClick={() => void loadTab("codes")}>Refresh</button></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>CODE PREFIX</th><th>PLAN / DAYS</th><th>USES</th><th>STATUS</th><th></th></tr></thead><tbody>{codes.map((item) => <tr key={item.id}><td><strong>{item.code_prefix}</strong><br />{item.label || "No label"}</td><td>{item.plan_name} · {item.duration_days} days</td><td>{item.used_count} / {item.max_uses}</td><td>{item.isActive ? "Active" : "Disabled"}</td><td><button disabled={busy} onClick={() => void toggleCode(item)}>{item.isActive ? "Disable" : "Enable"}</button></td></tr>)}</tbody></table></div></div>
      </div>}

      {activeTab === "feedback" && <div className="panel admin-panel"><div className="admin-section-head"><h2>Learner feedback</h2><button className="secondary-button" onClick={() => void loadTab("feedback")}>Refresh</button></div>{feedback.length === 0 ? <div className="account-empty">No feedback received yet.</div> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>FROM</th><th>TYPE</th><th>MESSAGE</th><th>RECEIVED</th><th>STATUS</th></tr></thead><tbody>{feedback.map((item) => <tr key={item.id}><td><strong>{item.display_name}</strong><br />{item.email}</td><td>{item.category}</td><td className="admin-message">{item.message}</td><td>{new Date(item.created_at).toLocaleString()}</td><td><select value={item.status} disabled={busy} onChange={(event) => void changeFeedback(item, event.target.value)}><option value="open">Open</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option></select></td></tr>)}</tbody></table></div>}</div>}

      {activeTab === "users" && <div className="panel admin-panel"><div className="admin-section-head"><h2>Accounts</h2><button className="secondary-button" onClick={() => void loadTab("users")}>Refresh</button></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>USER</th><th>ROLE</th><th>ACCESS</th><th>JOINED</th><th>STATUS</th><th></th>{user.role === "super_admin" && <th>ADMIN ROLE</th>}</tr></thead><tbody>{users.map((item) => <tr key={item.id}><td><strong>{item.display_name}</strong><br />{item.email}</td><td>{item.role}</td><td>All features open</td><td>{new Date(item.created_at).toLocaleDateString()}</td><td>{item.status}</td><td>{item.role !== "super_admin" && <button disabled={busy || item.id === user.id} onClick={() => void changeUserStatus(item)}>{item.status === "active" ? "Suspend" : "Restore"}</button>}</td>{user.role === "super_admin" && <td>{item.role !== "super_admin" && <button disabled={busy || item.id === user.id} onClick={() => void changeUserRole(item)}>{item.role === "admin" ? "Remove admin" : "Make admin"}</button>}</td>}</tr>)}</tbody></table></div></div>}

      {activeTab === "audit" && user.role === "super_admin" && <div className="panel admin-panel"><div className="admin-section-head"><h2>Administrator audit log</h2><button className="secondary-button" onClick={() => void loadTab("audit")}>Refresh</button></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>WHEN</th><th>ACTOR</th><th>ACTION</th><th>ENTITY</th><th>DETAILS</th></tr></thead><tbody>{audit.map((row) => <tr key={String(row.id)}><td>{new Date(String(row.created_at)).toLocaleString()}</td><td>{String(row.actor_email)}</td><td>{String(row.action)}</td><td>{String(row.entity_type)} · {String(row.entity_id)}</td><td>{String(row.details)}</td></tr>)}</tbody></table></div></div>}
    </section>
  );
}

function AdminField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="admin-field">{label}{children}</label>;
}

function AdminStat({ label, value }: { label: string; value: unknown }) {
  return <div className="admin-stat"><span>{label}</span><strong>{typeof value === "boolean" ? (value ? "Ready" : "Off") : String(value ?? 0)}</strong></div>;
}
