import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpen,
  ClipboardCheck,
  FileText,
  Gamepad2,
  LayoutDashboard,
  MessageSquare,
  RefreshCw,
  Search,
  Shield,
  Users,
} from "lucide-react";
import { api, jsonBody } from "../../api/client";
import { EXAMS_CATALOG } from "../exams/archiveExamCatalog";
import AdminExamCatalog from "./AdminExamCatalog";
import AdminContentManager from "./AdminContentManager";
import AdminArenaManager from "./AdminArenaManager";
import AdminAnnouncements from "./AdminAnnouncements";
import { useAuth } from "./useAuth";
import { AuthPage, InlineNotice } from "./AccountPages";
import "./account.css";
import "./AdminPage.css";

type AdminTab = "overview" | "exams" | "announcements" | "content" | "arena" | "users" | "feedback" | "audit";
type FeedbackItem = { id: string; email: string; display_name: string; category: string; message: string; status: string; created_at: string };
type AdminUser = { id: string; email: string; display_name: string; role: string; status: string; created_at: string; last_active_at: string | null; plan_name: string | null };

interface AdminSummary {
  users: number;
  activeToday?: number;
  typingSessions?: number;
  avgWpm?: number;
  avgAccuracy?: number;
  publishedExamProfiles?: number;
  publishedPassages?: number;
  openFeedback: number;
  announcements?: number;
  recentUsers?: Array<{ id: string; displayName: string; email: string; role: string; englishLevel?: string | null; hindiLevel?: string | null; createdAt: string }>;
}

export default function AdminPage() {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const isSuperAdmin = user?.role === "super_admin";
  const hasAdminAccess = user?.role === "admin" || isSuperAdmin;

  const [tab, setTab] = useState<AdminTab>("overview");
  const activeTab: AdminTab = !isSuperAdmin && tab !== "exams" && tab !== "content" ? "exams" : tab;

  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [unverifiedExamsCount, setUnverifiedExamsCount] = useState<number>(EXAMS_CATALOG.length);
  const [initialExamFilter, setInitialExamFilter] = useState<"all" | "unverified" | "needs-update">("all");
  const [confirmUserAction, setConfirmUserAction] = useState<{ id: string; kind: "status" | "role" } | null>(null);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [audit, setAudit] = useState<Array<Record<string, unknown>>>([]);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  const loadTab = useCallback(async (selected: AdminTab) => {
    setLoadingData(true);
    setProblem("");
    try {
      if (selected === "overview") setSummary(await api<AdminSummary>("/api/admin/summary"));
      if (selected === "feedback") setFeedback((await api<{ feedback: FeedbackItem[] }>("/api/admin/feedback")).feedback);
      if (selected === "users") setUsers((await api<{ users: AdminUser[] }>("/api/admin/users")).users);
      if (selected === "audit") setAudit((await api<{ events: Array<Record<string, unknown>> }>("/api/admin/audit")).events);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Admin data could not be loaded.");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!userId || !hasAdminAccess) return;
    let alive = true;
    api<{ overrides?: Array<{ verificationStatus?: string; aiVerdict?: string | null }> }>("/api/admin/exams/rule-overrides")
      .then((res) => {
        if (!alive) return;
        const verifiedCount = (res.overrides ?? []).filter((item) => item.verificationStatus === "verified" && item.aiVerdict !== "mismatch").length;
        setUnverifiedExamsCount(Math.max(0, EXAMS_CATALOG.length - verifiedCount));
      })
      .catch(() => { /* keep full catalog count */ });
    return () => { alive = false; };
  }, [userId, hasAdminAccess, activeTab]);

  useEffect(() => {
    if (!userId || !hasAdminAccess) return;
    if (["exams", "content", "arena", "announcements"].includes(activeTab)) return;
    const timer = window.setTimeout(() => { void loadTab(activeTab); }, 0);
    return () => window.clearTimeout(timer);
  }, [userId, hasAdminAccess, activeTab, loadTab]);

  async function changeFeedback(item: FeedbackItem, status: string) {
    setBusy(true); setProblem("");
    try {
      await api(`/api/admin/feedback/${item.id}`, { method: "PATCH", body: jsonBody({ status }) });
      setFeedback((cur) => cur.map((e) => (e.id === item.id ? { ...e, status } : e)));
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Feedback status could not be updated.");
    } finally { setBusy(false); }
  }

  async function changeUserStatus(item: AdminUser) {
    const status = item.status === "active" ? "suspended" : "active";
    setConfirmUserAction(null);
    setBusy(true); setProblem("");
    try {
      await api(`/api/admin/users/${item.id}`, { method: "PATCH", body: jsonBody({ status }) });
      setUsers((cur) => cur.map((e) => (e.id === item.id ? { ...e, status } : e)));
      setNotice(`${item.email} marked ${status}.`);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "User status could not be changed.");
    } finally { setBusy(false); }
  }

  async function changeUserRole(item: AdminUser) {
    const role = item.role === "admin" ? "user" : "admin";
    setConfirmUserAction(null);
    setBusy(true); setProblem("");
    try {
      await api(`/api/admin/users/${item.id}/role`, { method: "PATCH", body: jsonBody({ role }) });
      setUsers((cur) => cur.map((e) => (e.id === item.id ? { ...e, role } : e)));
      setNotice(`${item.email} role updated to ${role}.`);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Role could not be changed.");
    } finally { setBusy(false); }
  }

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => `${u.display_name} ${u.email} ${u.role} ${u.status}`.toLowerCase().includes(q));
  }, [users, userSearch]);

  if (loading) return <section className="account-page"><div className="adm-panel adm-empty">Checking account…</div></section>;
  if (!user) return <section className="account-page"><AuthPage /></section>;
  if (!hasAdminAccess) {
    return (
      <section className="account-page">
        <InlineNotice tone="error">This account does not have administrator access.</InlineNotice>
        <div><a className="secondary-button" href="/">Back to dashboard</a></div>
      </section>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = isSuperAdmin
    ? [
        { id: "overview", label: "Overview", icon: <LayoutDashboard size={15} /> },
        { id: "exams", label: "Exams & rules", icon: <ClipboardCheck size={15} /> },
        { id: "announcements", label: "Notifications", icon: <Bell size={15} /> },
        { id: "content", label: "Passages", icon: <BookOpen size={15} /> },
        { id: "arena", label: "Live Arena", icon: <Gamepad2 size={15} /> },
        { id: "users", label: "Users", icon: <Users size={15} /> },
        { id: "feedback", label: "Feedback", icon: <MessageSquare size={15} /> },
        { id: "audit", label: "Audit log", icon: <Shield size={15} /> },
      ]
    : [
        { id: "exams", label: "Exams & rules", icon: <ClipboardCheck size={15} /> },
        { id: "content", label: "Passages", icon: <BookOpen size={15} /> },
      ];

  return (
    <section className="adm-shell">
      <header className="adm-header">
        <div>
          <h1>Admin Console</h1>
          <p>{isSuperAdmin ? "Edit & AI-verify exam rules, broadcast notifications, manage users, and review activity." : "Edit & AI-verify exam rules and manage passages."}</p>
        </div>
        <div className="adm-header-actions">
          <button type="button" className="secondary-button" onClick={() => setTab("exams")}>
            <ClipboardCheck size={15} /> Exam rules
          </button>
          {isSuperAdmin && (
            <button type="button" className="primary-button" onClick={() => setTab("announcements")}>
              <Bell size={15} /> Send notification
            </button>
          )}
        </div>
      </header>

      <nav className="adm-tabs" role="tablist" aria-label="Admin sections">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={activeTab === item.id}
            className={activeTab === item.id ? "is-active" : ""}
            onClick={() => setTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      {loadingData && <div className="adm-panel adm-empty">Loading…</div>}

      {activeTab === "overview" && summary && (
        <div className="adm-overview">
          {unverifiedExamsCount > 0 && (
            <div className="adm-panel" role="status" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", borderLeft: "4px solid #d97706", background: "rgba(217, 119, 6, 0.08)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <AlertTriangle size={20} style={{ color: "#d97706", flexShrink: 0 }} />
                <div>
                  <strong>{unverifiedExamsCount} exam rule{unverifiedExamsCount === 1 ? "" : "s"} pending official verification</strong>
                  <div className="adm-cell-sub">Review unverified exams manually or run official web checks once GEMINI_API_KEY is configured.</div>
                </div>
              </div>
              <button
                type="button"
                className="primary-button"
                onClick={() => { setInitialExamFilter("unverified"); setTab("exams"); }}
              >
                Review unverified ({unverifiedExamsCount})
              </button>
            </div>
          )}

          <div className="adm-kpi-grid">
            <KpiCard icon={<Users size={18} />} label="Total users" value={summary.users} />
            <KpiCard icon={<Activity size={18} />} label="Active today" value={summary.activeToday ?? 0} />
            <KpiCard icon={<FileText size={18} />} label="Typing sessions" value={summary.typingSessions ?? 0} />
            <KpiCard icon={<ClipboardCheck size={18} />} label="Avg speed · acc" value={`${summary.avgWpm ?? 0} · ${summary.avgAccuracy ?? 0}%`} />
            <KpiCard icon={<Bell size={18} />} label="Active notices" value={summary.announcements ?? 0} />
            <KpiCard icon={<MessageSquare size={18} />} label="Open feedback" value={summary.openFeedback} />
          </div>

          <div className="adm-panel">
            <div className="admin-section-head">
              <h2>Recent learners</h2>
              <button type="button" className="secondary-button adm-refresh-btn" onClick={() => setTab("users")}>
                View all users
              </button>
            </div>
            {summary.recentUsers?.length ? (
              <div className="admin-table-wrap">
                <table className="admin-table adm-rules-table">
                  <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Level</th><th>Joined</th></tr></thead>
                  <tbody>
                    {summary.recentUsers.map((entry) => (
                      <tr key={entry.id}>
                        <td><strong>{entry.displayName}</strong></td>
                        <td>{entry.email}</td>
                        <td><span className="adm-badge">{entry.role.replace("_", " ")}</span></td>
                        <td>{[entry.englishLevel && `EN: ${entry.englishLevel}`, entry.hindiLevel && `HI: ${entry.hindiLevel}`].filter(Boolean).join(" · ") || "—"}</td>
                        <td>{new Date(entry.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="adm-empty">No learners registered yet.</div>
            )}
          </div>
        </div>
      )}

      {activeTab === "exams" && <AdminExamCatalog initialStatusFilter={initialExamFilter} />}
      {activeTab === "content" && <AdminContentManager limitedAdmin={!isSuperAdmin} />}
      {activeTab === "arena" && <AdminArenaManager />}
      {activeTab === "announcements" && <AdminAnnouncements />}

      {activeTab === "users" && (
        <div className="adm-panel">
          <div className="admin-section-head">
            <h2>Users ({filteredUsers.length})</h2>
            <div className="adm-row-actions">
              <label className="adm-search">
                <Search size={14} />
                <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search users…" />
              </label>
              <button type="button" className="secondary-button adm-refresh-btn" onClick={() => void loadTab("users")}>
                <RefreshCw size={14} /> Refresh
              </button>
            </div>
          </div>
          {filteredUsers.length === 0 ? (
            <div className="adm-empty">No matching users.</div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table adm-rules-table">
                <thead><tr><th>User</th><th>Role</th><th>Joined</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {filteredUsers.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.display_name}</strong><div className="adm-cell-sub">{item.email}</div></td>
                      <td><span className="adm-badge">{item.role.replace("_", " ")}</span></td>
                      <td>{new Date(item.created_at).toLocaleDateString()}</td>
                      <td>{item.status}</td>
                      <td>
                        <div className="adm-row-actions">
                          {item.role !== "super_admin" && (
                            confirmUserAction?.id === item.id && confirmUserAction.kind === "status" ? (
                              <>
                                <button type="button" className="adm-action-btn" disabled={busy || item.id === user.id} onClick={() => void changeUserStatus(item)}>
                                  Confirm {item.status === "active" ? "suspend" : "restore"}
                                </button>
                                <button type="button" className="adm-action-btn" onClick={() => setConfirmUserAction(null)}>Cancel</button>
                              </>
                            ) : (
                              <button type="button" className="adm-action-btn" disabled={busy || item.id === user.id} onClick={() => setConfirmUserAction({ id: item.id, kind: "status" })}>
                                {item.status === "active" ? "Suspend" : "Restore"}
                              </button>
                            )
                          )}
                          {isSuperAdmin && item.role !== "super_admin" && (
                            confirmUserAction?.id === item.id && confirmUserAction.kind === "role" ? (
                              <>
                                <button type="button" className="adm-action-btn" disabled={busy || item.id === user.id} onClick={() => void changeUserRole(item)}>
                                  Confirm {item.role === "admin" ? "remove" : "grant"}
                                </button>
                                <button type="button" className="adm-action-btn" onClick={() => setConfirmUserAction(null)}>Cancel</button>
                              </>
                            ) : (
                              <button type="button" className="adm-action-btn" disabled={busy || item.id === user.id} onClick={() => setConfirmUserAction({ id: item.id, kind: "role" })}>
                                {item.role === "admin" ? "Remove admin" : "Make admin"}
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "feedback" && (
        <div className="adm-panel">
          <div className="admin-section-head">
            <h2>Learner feedback ({feedback.length})</h2>
            <button type="button" className="secondary-button adm-refresh-btn" onClick={() => void loadTab("feedback")}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
          {feedback.length === 0 ? (
            <div className="adm-empty">No feedback received yet.</div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table adm-rules-table">
                <thead><tr><th>From</th><th>Type</th><th>Message</th><th>Received</th><th>Status</th></tr></thead>
                <tbody>
                  {feedback.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.display_name}</strong><div className="adm-cell-sub">{item.email}</div></td>
                      <td>{item.category}</td>
                      <td className="admin-message">{item.message}</td>
                      <td>{new Date(item.created_at).toLocaleString()}</td>
                      <td>
                        <select value={item.status} disabled={busy} onChange={(e) => void changeFeedback(item, e.target.value)}>
                          <option value="open">Open</option>
                          <option value="reviewing">Reviewing</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "audit" && isSuperAdmin && (
        <div className="adm-panel">
          <div className="admin-section-head">
            <h2>Audit log ({audit.length})</h2>
            <button type="button" className="secondary-button adm-refresh-btn" onClick={() => void loadTab("audit")}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
          {audit.length === 0 ? (
            <div className="adm-empty">No audit events yet.</div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table adm-rules-table">
                <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
                <tbody>
                  {audit.map((row) => (
                    <tr key={String(row.id)}>
                      <td>{new Date(String(row.created_at)).toLocaleString()}</td>
                      <td>{String(row.actor_email || "system")}</td>
                      <td><strong>{String(row.action)}</strong></td>
                      <td>{String(row.entity_type)} · {String(row.entity_id)}</td>
                      <td className="adm-cell-sub">{String(row.details || "")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function KpiCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div className="adm-kpi">
      <span className="adm-kpi-icon">{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  );
}
