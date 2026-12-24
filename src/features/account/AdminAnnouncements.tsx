import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { BellRing, Plus, RefreshCw, Trash2 } from "lucide-react";
import { api, jsonBody } from "../../api/client";

interface Announcement {
  id: string;
  title: string;
  message: string;
  level: "info" | "warning" | "success";
  active: boolean;
  created_at: string;
}

export default function AdminAnnouncements() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [level, setLevel] = useState<Announcement["level"]>("info");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true); setProblem("");
    try { setItems((await api<{ announcements: Announcement[] }>("/api/admin/announcements")).announcements); }
    catch (cause) { setProblem(cause instanceof Error ? cause.message : "Announcements could not be loaded."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);

  async function create(event: FormEvent) {
    event.preventDefault(); setBusy(true); setProblem(""); setNotice("");
    try {
      const result = await api<{ announcement: Announcement }>("/api/admin/announcements", { method: "POST", body: jsonBody({ title, message, level }) });
      setItems((current) => [result.announcement, ...current]); setTitle(""); setMessage(""); setNotice("Announcement published to the website.");
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Announcement could not be published."); }
    finally { setBusy(false); }
  }

  async function toggle(item: Announcement) {
    setBusy(true); setProblem("");
    try {
      await api(`/api/admin/announcements/${encodeURIComponent(item.id)}`, { method: "PATCH", body: jsonBody({ active: !item.active }) });
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, active: !item.active } : entry));
      setNotice(item.active ? "Announcement hidden from the website." : "Announcement is visible on the website.");
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Announcement could not be updated."); }
    finally { setBusy(false); }
  }

  async function remove(item: Announcement) {
    setBusy(true); setProblem("");
    try {
      await api(`/api/admin/announcements/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      setItems((current) => current.filter((entry) => entry.id !== item.id)); setNotice("Announcement deleted.");
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Announcement could not be deleted."); }
    finally { setBusy(false); }
  }

  return <div className="admin-announcements">
    {problem && <div className="account-notice notice-error" role="alert">{problem}</div>}{notice && <div className="account-notice notice-success" role="status">{notice}</div>}
    <section className="panel admin-panel"><div className="admin-section-head"><div><h2>Publish a site announcement</h2><p>Active messages appear above the page content for visitors.</p></div><BellRing size={19} /></div>
      <form className="admin-form admin-announcement-form" onSubmit={create}><label className="admin-field">Title<input minLength={3} maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} required /></label><label className="admin-field">Message<textarea rows={3} minLength={4} maxLength={2000} value={message} onChange={(event) => setMessage(event.target.value)} required /></label><label className="admin-field">Type<select value={level} onChange={(event) => setLevel(event.target.value as Announcement["level"])}><option value="info">Information</option><option value="warning">Warning</option><option value="success">Success</option></select></label><button className="primary-button" disabled={busy}><Plus size={14} /> Publish announcement</button></form>
    </section>
    <section className="panel admin-panel"><div className="admin-section-head"><h2>Announcements</h2><button className="secondary-button" disabled={loading} onClick={() => void refresh()}><RefreshCw size={14} /> Refresh</button></div>
      {loading ? <div className="account-empty">Loading announcements…</div> : items.length === 0 ? <div className="account-empty">No announcements have been created.</div> : <div className="admin-announcement-list">{items.map((item) => <article className={`admin-announcement ${item.level}`} key={item.id}><div><div className="admin-announcement-meta"><strong>{item.title}</strong><span>{item.level} · {item.active ? "visible" : "hidden"} · {new Date(item.created_at).toLocaleString()}</span></div><p>{item.message}</p></div><div className="admin-announcement-actions"><button disabled={busy} onClick={() => void toggle(item)}>{item.active ? "Hide" : "Publish"}</button><button disabled={busy} aria-label={`Delete ${item.title}`} onClick={() => void remove(item)}><Trash2 size={13} /></button></div></article>)}</div>}
    </section>
  </div>;
}
