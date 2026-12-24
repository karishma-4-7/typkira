import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Play, Plus, RefreshCw, RotateCcw, Trash2, Users } from "lucide-react";
import { api, jsonBody } from "../../api/client";

interface ArenaRoom {
  id: string;
  title: string;
  examName: string;
  layout: string;
  durationMinutes: number;
  status: "waiting" | "racing" | "finished";
  activeUsers: number;
  isPrivate?: boolean;
}

export default function AdminArenaManager() {
  const [rooms, setRooms] = useState<ArenaRoom[]>([]);
  const [title, setTitle] = useState("");
  const [examName, setExamName] = useState("SSC CHSL");
  const [layout, setLayout] = useState("english");
  const [durationMinutes, setDurationMinutes] = useState("2");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true); setProblem("");
    try { setRooms((await api<{ rooms: ArenaRoom[] }>("/api/admin/arena/rooms")).rooms); }
    catch (cause) { setProblem(cause instanceof Error ? cause.message : "Arena rooms could not be loaded."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);

  async function createRoom(event: FormEvent) {
    event.preventDefault(); setBusy(true); setProblem(""); setNotice("");
    try {
      const result = await api<{ room: ArenaRoom }>("/api/admin/arena/rooms", { method: "POST", body: jsonBody({ title, examName, examId: examName.toLowerCase().replace(/[^a-z0-9]+/g, "-"), layout, durationMinutes: Number(durationMinutes) }) });
      setRooms((current) => [result.room, ...current]); setTitle(""); setNotice(`Public room ${result.room.id} is open.`);
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Room could not be created."); }
    finally { setBusy(false); }
  }

  async function roomAction(room: ArenaRoom, action: "start" | "reset" | "delete") {
    setBusy(true); setProblem(""); setNotice("");
    try {
      await api(`/api/admin/arena/rooms/${encodeURIComponent(room.id)}/action`, { method: "POST", body: jsonBody({ action }) });
      if (action === "delete") setRooms((current) => current.filter((item) => item.id !== room.id));
      else await refresh();
      setNotice(action === "delete" ? `Room ${room.id} was removed.` : `Room ${room.id} was ${action === "start" ? "started" : "reset"}.`);
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Room action failed."); }
    finally { setBusy(false); }
  }

  return <div className="admin-arena-manager">
    {problem && <div className="account-notice notice-error" role="alert">{problem}</div>}
    {notice && <div className="account-notice notice-success" role="status">{notice}</div>}
    <section className="panel admin-panel"><div className="admin-section-head"><div><h2>Create a public Live Arena room</h2><p>Players sign in to join. Room races use live progress updates and the selected timer.</p></div><Users size={19} /></div>
      <form className="admin-form admin-arena-form" onSubmit={createRoom}>
        <label className="admin-field">Room title<input maxLength={90} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="SSC CHSL evening practice" /></label>
        <div className="admin-field-row"><label className="admin-field">Exam label<input maxLength={100} value={examName} onChange={(event) => setExamName(event.target.value)} required /></label><label className="admin-field">Keyboard layout<select value={layout} onChange={(event) => setLayout(event.target.value)}><option value="english">English QWERTY</option><option value="mangal-inscript">Hindi Mangal Inscript</option><option value="krutidev-010">Hindi Kruti Dev 010</option></select></label></div>
        <label className="admin-field">Duration<select value={durationMinutes} onChange={(event) => setDurationMinutes(event.target.value)}>{[1, 2, 3, 5, 10].map((value) => <option key={value} value={value}>{value} minute{value === 1 ? "" : "s"}</option>)}</select></label>
        <button className="primary-button" disabled={busy}><Plus size={14} /> Create public room</button>
      </form>
    </section>
    <section className="panel admin-panel"><div className="admin-section-head"><h2>Arena rooms</h2><button className="secondary-button" disabled={loading} onClick={() => void refresh()}><RefreshCw size={14} /> Refresh</button></div>
      {loading ? <div className="account-empty">Loading rooms…</div> : !rooms.length ? <div className="account-empty">No arena rooms are active.</div> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>ROOM</th><th>EXAM / LAYOUT</th><th>PLAYERS</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{rooms.map((room) => <tr key={room.id}><td><strong>{room.title}</strong><br /><small>{room.id}{room.isPrivate ? " · Private" : " · Public"}</small></td><td>{room.examName}<br /><small>{room.layout} · {room.durationMinutes} min</small></td><td>{room.activeUsers}</td><td>{room.status}</td><td><div className="admin-arena-actions"><button disabled={busy || room.status === "racing"} onClick={() => void roomAction(room, "start")}><Play size={12} /> Start</button><button disabled={busy} onClick={() => void roomAction(room, "reset")}><RotateCcw size={12} /> Reset</button><button disabled={busy} onClick={() => void roomAction(room, "delete")}><Trash2 size={12} /> Delete</button></div></td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
