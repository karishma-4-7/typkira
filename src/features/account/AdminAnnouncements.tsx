import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { BellRing, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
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
  const [editingId, setEditingId] = useState<string | null>(null);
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
    catch (cause) { setProblem(cause instanceof Error ? cause.message : "Notifications could not be loaded."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setMessage("");
    setLevel("info");
  }

  function startEdit(item: Announcement) {
    setEditingId(item.id);
    setTitle(item.title);
    setMessage(item.message);
    setLevel(item.level);
    setNotice("");
    setProblem("");
  }

  async function submitForm(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setProblem(""); setNotice("");
    try {
      if (editingId) {
        const result = await api<{ announcement: Announcement }>(`/api/admin/announcements/${encodeURIComponent(editingId)}`, {
          method: "PATCH",
          body: jsonBody({ title, message, level }),
        });
        setItems((current) => current.map((entry) => entry.id === editingId ? result.announcement : entry));
        setNotice("Notification updated.");
      } else {
        const result = await api<{ announcement: Announcement }>("/api/admin/announcements", {
          method: "POST",
          body: jsonBody({ title, message, level }),
        });
        setItems((current) => [result.announcement, ...current]);
        setNotice("Notification broadcast to all learners.");
      }
      resetForm();
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Notification could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(item: Announcement) {
    setBusy(true); setProblem("");
    try {
      await api(`/api/admin/announcements/${encodeURIComponent(item.id)}`, { method: "PATCH", body: jsonBody({ active: !item.active }) });
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, active: !item.active } : entry));
      setNotice(item.active ? "Notification hidden." : "Notification is now live.");
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Could not update notification."); }
    finally { setBusy(false); }
  }

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  async function remove(item: Announcement) {
    setConfirmDeleteId(null);
    setBusy(true); setProblem("");
    try {
      await api(`/api/admin/announcements/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      if (editingId === item.id) resetForm();
      setNotice("Notification deleted.");
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Notification could not be deleted."); }
    finally { setBusy(false); }
  }

  return (
    <div className="admin-announcements">
      {problem && <div className="account-notice notice-error" role="alert">{problem}</div>}
      {notice && <div className="account-notice notice-success" role="status">{notice}</div>}

      <section className="panel admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>{editingId ? "Edit notification" : "Send broadcast notification"}</h2>
            <p>Active notifications appear in every learner&apos;s header notification bell and banner.</p>
          </div>
          <BellRing size={19} />
        </div>

        <form className="admin-form admin-announcement-form" onSubmit={submitForm}>
          <label className="admin-field">
            Title
            <input minLength={3} maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g., SSC CHSL 2026 mock test added" required />
          </label>
          <label className="admin-field">
            Message
            <textarea rows={3} minLength={4} maxLength={2000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Write a concise update for learners…" required />
          </label>
          <div className="admin-field-row">
            <label className="admin-field">
              Priority / Type
              <select value={level} onChange={(event) => setLevel(event.target.value as Announcement["level"])}>
                <option value="info">Information</option>
                <option value="success">Milestone / Update</option>
                <option value="warning">Important Alert</option>
              </select>
            </label>
          </div>
          {(title || message) && (
            <div className={`tf-notify-preview level-${level}`}>
              <strong>{title || "Preview title"}</strong>
              <p>{message || "Your message preview appears here."}</p>
            </div>
          )}
          <div className="tf-form-actions-inline">
            <button className="primary-button" disabled={busy}>
              <Plus size={14} /> {editingId ? "Save changes" : "Send notification"}
            </button>
            {editingId && (
              <button type="button" className="secondary-button" onClick={resetForm}>
                <X size={14} /> Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="panel admin-panel">
        <div className="admin-section-head">
          <h2>Sent notifications ({items.length})</h2>
          <button className="secondary-button" disabled={loading} onClick={() => void refresh()}><RefreshCw size={14} /> Refresh</button>
        </div>
        {loading ? (
          <div className="account-empty">Loading notifications…</div>
        ) : items.length === 0 ? (
          <div className="account-empty">No notifications sent yet.</div>
        ) : (
          <div className="admin-announcement-list">
            {items.map((item) => (
              <article className={`admin-announcement ${item.level}`} key={item.id}>
                <div>
                  <div className="admin-announcement-meta">
                    <strong>{item.title}</strong>
                    <span>{item.level} · {item.active ? "live" : "hidden"} · {new Date(item.created_at).toLocaleString()}</span>
                  </div>
                  <p>{item.message}</p>
                </div>
                <div className="admin-announcement-actions">
                  <button type="button" disabled={busy} onClick={() => startEdit(item)}><Pencil size={13} /> Edit</button>
                  <button type="button" disabled={busy} onClick={() => void toggle(item)}>{item.active ? "Hide" : "Publish"}</button>
                  {confirmDeleteId === item.id ? (
                    <>
                      <button type="button" disabled={busy} onClick={() => void remove(item)}>Confirm delete</button>
                      <button type="button" disabled={busy} onClick={() => setConfirmDeleteId(null)}>Cancel</button>
                    </>
                  ) : (
                    <button type="button" disabled={busy} aria-label={`Delete ${item.title}`} onClick={() => setConfirmDeleteId(item.id)}><Trash2 size={13} /></button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
