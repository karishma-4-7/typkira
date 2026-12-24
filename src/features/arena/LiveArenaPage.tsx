import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Clock3, Copy, LockKeyhole, Play, RotateCcw, Trophy, Users, Wifi, X } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, jsonBody } from "../../api/client";
import { useAuth } from "../account/useAuth";
import { EXAMS_CATALOG } from "../exams/archiveExamCatalog";
import { splitCharacters } from "../typing/engine/typingEngine";
import "./LiveArenaPage.css";

type ArenaLayout = "english" | "mangal-inscript" | "krutidev-010";
type RoomStatus = "waiting" | "racing" | "finished";

interface ArenaRoom {
  id: string;
  title: string;
  examId: string;
  examName: string;
  layout: ArenaLayout;
  durationMinutes: number;
  passageId: string;
  difficulty: string;
  isPrivate?: boolean;
  status: RoomStatus;
  activeUsers: number;
}

interface ArenaParticipant {
  clientId: string;
  userId: string;
  name: string;
  wpm: number;
  accuracy: number;
  progressPercent: number;
  ready: boolean;
  finished: boolean;
}

interface RoomStateMessage {
  type: "room:state" | "error";
  room?: ArenaRoom;
  status?: RoomStatus;
  startedAt?: number | null;
  participants?: ArenaParticipant[];
  message?: string;
}

function layoutName(layout: ArenaLayout) {
  if (layout === "mangal-inscript") return "Hindi · Mangal Inscript";
  if (layout === "krutidev-010") return "Hindi · Kruti Dev 010";
  return "English · QWERTY";
}

function clockLabel(seconds: number) {
  const safe = Math.max(0, seconds);
  return `${Math.floor(safe / 60).toString().padStart(2, "0")}:${Math.floor(safe % 60).toString().padStart(2, "0")}`;
}

export default function LiveArenaPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteFromUrl = searchParams.get("room") || "";
  const [rooms, setRooms] = useState<ArenaRoom[]>([]);
  const [activeRoom, setActiveRoom] = useState<ArenaRoom | null>(null);
  const [passage, setPassage] = useState("");
  const [participantId, setParticipantId] = useState("");
  const [participants, setParticipants] = useState<ArenaParticipant[]>([]);
  const [roomStatus, setRoomStatus] = useState<RoomStatus>("waiting");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [clockNow, setClockNow] = useState(0);
  const [typed, setTyped] = useState("");
  const [remaining, setRemaining] = useState(120);
  const [connected, setConnected] = useState(false);
  const [roomCode, setRoomCode] = useState("");
  const [selectedExamId, setSelectedExamId] = useState(EXAMS_CATALOG[0]?.id || "ssc-chsl");
  const [selectedLayout, setSelectedLayout] = useState<ArenaLayout>("english");
  const [problem, setProblem] = useState("");
  const [copied, setCopied] = useState(false);
  const [localFinished, setLocalFinished] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const metricsRef = useRef({ wpm: 0, accuracy: 100, progressPercent: 0, finished: false });
  const autoJoinRef = useRef("");

  const exam = EXAMS_CATALOG.find((item) => item.id === selectedExamId) || EXAMS_CATALOG[0];
  const activeRoomId = activeRoom?.id;
  const activeDuration = activeRoom?.durationMinutes;
  const hasActiveRoom = Boolean(activeRoomId);
  const chars = useMemo(() => splitCharacters(passage), [passage]);
  const typedChars = useMemo(() => splitCharacters(typed), [typed]);
  const metrics = useMemo(() => {
    const elapsed = startedAt ? Math.max(1, (clockNow - startedAt) / 1000) : 1;
    const correct = typedChars.reduce((total, character, index) => total + (character === chars[index] ? 1 : 0), 0);
    return {
      wpm: Math.round((typedChars.length / 5 / (elapsed / 60)) * 10) / 10,
      accuracy: typedChars.length ? Math.round((correct / typedChars.length) * 1000) / 10 : 100,
      progressPercent: chars.length ? Math.min(100, Math.round((typedChars.length / chars.length) * 1000) / 10) : 0,
      finished: localFinished,
    };
  }, [chars, typedChars, startedAt, clockNow, localFinished]);
  const sortedParticipants = useMemo(() => [...participants].sort((a, b) => b.progressPercent - a.progressPercent || b.wpm - a.wpm), [participants]);

  const refreshRooms = useCallback(async () => {
    try {
      const result = await api<{ rooms: ArenaRoom[] }>("/api/arena/rooms");
      setRooms(result.rooms);
    } catch {
      // The page can still use a shared room URL while the room list is unavailable.
    }
  }, []);

  const joinRoom = useCallback(async (id: string) => {
    if (!user) { navigate(`/login?returnTo=${encodeURIComponent(`/arena?room=${id.trim()}`)}`); return; }
    setProblem("");
    try {
      const result = await api<{ participantId: string; room: ArenaRoom; passage: { content: string } }>(
        `/api/arena/rooms/${encodeURIComponent(id.trim())}/join`,
        { method: "POST", body: jsonBody({}) }
      );
      eventSourceRef.current?.close();
      setParticipantId(result.participantId);
      setActiveRoom(result.room);
      setPassage(result.passage.content);
      setTyped("");
      setRoomStatus(result.room.status);
      setRemaining(result.room.durationMinutes * 60);
      setStartedAt(null);
      setLocalFinished(false);
      setParticipants([]);
      navigate(`/arena?room=${encodeURIComponent(result.room.id)}`, { replace: true });
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not join this room.");
    }
  }, [user, navigate]);

  useEffect(() => {
    const initial = window.setTimeout(() => { if (!hasActiveRoom) void refreshRooms(); }, 0);
    const timer = window.setInterval(() => { if (!hasActiveRoom) void refreshRooms(); }, 5000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [hasActiveRoom, refreshRooms]);

  useEffect(() => {
    if (!inviteFromUrl || !user || activeRoom || autoJoinRef.current === inviteFromUrl) return;
    autoJoinRef.current = inviteFromUrl;
    void joinRoom(inviteFromUrl);
  }, [inviteFromUrl, user, activeRoom, joinRoom]);

  useEffect(() => {
    if (!activeRoomId || !participantId) return;
    const source = new EventSource(`/api/arena/rooms/${encodeURIComponent(activeRoomId)}/events?participantId=${encodeURIComponent(participantId)}`);
    eventSourceRef.current = source;
    source.onopen = () => setConnected(true);
    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as RoomStateMessage;
        if (data.type === "error") { setProblem(data.message || "The arena room was closed."); setActiveRoom(null); return; }
        if (data.type !== "room:state" || !data.room) return;
        setActiveRoom(data.room);
        setRoomStatus(data.status || "waiting");
        setStartedAt(data.startedAt ?? null);
        setParticipants(data.participants || []);
      } catch {
        setProblem("The arena sent an unreadable room update.");
      }
    };
    source.onerror = () => setConnected(false);
    return () => {
      source.close();
      if (eventSourceRef.current === source) eventSourceRef.current = null;
      setConnected(false);
    };
  }, [activeRoomId, participantId]);

  useEffect(() => {
    metricsRef.current = metrics;
  }, [metrics]);

  useEffect(() => {
    if (!activeRoomId || !activeDuration || roomStatus !== "racing" || !startedAt) return;
    const tick = () => {
      const now = Date.now();
      const elapsed = Math.floor((now - startedAt) / 1000);
      const timeLeft = Math.max(0, activeDuration * 60 - elapsed);
      setClockNow(now);
      setRemaining(timeLeft);
      if (timeLeft === 0) setLocalFinished(true);
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [activeRoomId, activeDuration, roomStatus, startedAt]);

  useEffect(() => {
    if (!activeRoomId || !participantId || roomStatus !== "racing") return;
    const reportProgress = () => {
      void api(`/api/arena/rooms/${encodeURIComponent(activeRoomId)}/progress`, {
        method: "POST",
        body: jsonBody({ participantId, ...metricsRef.current }),
      }).catch(() => setProblem("Live progress is reconnecting. Your typing stays in this tab."));
    };
    reportProgress();
    const timer = window.setInterval(reportProgress, 900);
    return () => window.clearInterval(timer);
  }, [activeRoomId, participantId, roomStatus]);

  async function roomAction(action: "toggle-ready" | "start" | "restart") {
    if (!activeRoom || !participantId) return;
    setProblem("");
    try {
      await api(`/api/arena/rooms/${encodeURIComponent(activeRoom.id)}/action`, {
        method: "POST",
        body: jsonBody({ action, participantId }),
      });
      if (action === "restart") { setTyped(""); setLocalFinished(false); }
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Room action could not be completed.");
    }
  }

  async function createInviteRoom() {
    if (!user) { navigate("/login?returnTo=%2Farena"); return; }
    if (!exam) { setProblem("Choose an exam preset before creating a private room."); return; }
    setProblem("");
    try {
      const result = await api<{ room: ArenaRoom }>("/api/arena/rooms/invite", {
        method: "POST",
        body: jsonBody({ examId: exam.id, examName: exam.shortName, layout: selectedLayout, durationMinutes: 2 }),
      });
      setRoomCode(result.room.id);
      await joinRoom(result.room.id);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not create a private room.");
    }
  }

  async function copyInvite() {
    if (!activeRoom) return;
    const inviteUrl = `${window.location.origin}/arena?room=${encodeURIComponent(activeRoom.id)}`;
    try { await navigator.clipboard.writeText(inviteUrl); } catch { setProblem("Copy was blocked by the browser. Share room code " + activeRoom.id + " instead."); return; }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  function leaveRoom() {
    eventSourceRef.current?.close();
    setActiveRoom(null);
    setParticipantId("");
    setParticipants([]);
    setTyped("");
    setRoomCode("");
    navigate("/arena", { replace: true });
    void refreshRooms();
  }

  const myParticipant = sortedParticipants.find((item) => item.clientId === participantId);

  if (activeRoom) {
    return <main className="arena-page">
      <header className="arena-room-header panel">
        <div><div className="arena-eyebrow">{activeRoom.examName} · {layoutName(activeRoom.layout)}</div><h1>{activeRoom.title}</h1><div className="arena-room-code">Room code <strong>{activeRoom.id}</strong><span className={connected ? "arena-online" : "arena-reconnecting"}><Wifi size={13} /> {connected ? "Live connected" : "Reconnecting"}</span></div></div>
        <div className="arena-room-actions"><button className="secondary-button" onClick={() => void copyInvite()}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Link copied" : "Invite friends"}</button><div className="arena-clock"><Clock3 size={16} />{clockLabel(remaining)}</div><button className="arena-leave" onClick={leaveRoom}><X size={15} /> Leave</button></div>
      </header>

      {problem && <div className="arena-notice" role="alert">{problem}</div>}
      <section className="panel arena-participants-panel">
        <div className="arena-section-head"><div><div className="arena-eyebrow">LIVE ROOM</div><h2><Trophy size={18} /> Participants <span>({participants.length})</span></h2></div>
          {roomStatus === "waiting" && <div className="arena-control-buttons"><button className="secondary-button" onClick={() => void roomAction("toggle-ready")}>{myParticipant?.ready ? "Not ready" : "I’m ready"}</button><button className="primary-button" onClick={() => void roomAction("start")}><Play size={14} /> Start race</button></div>}
          {roomStatus === "finished" && <button className="primary-button" onClick={() => void roomAction("restart")}><RotateCcw size={14} /> Race again</button>}
        </div>
        {participants.length <= 1 && <p className="arena-empty-peer">No other players are in this room yet. Share the invite link or room code to race together. You can start a solo timed run too.</p>}
        <div className="arena-participant-list">{sortedParticipants.map((participant, index) => <article className={participant.clientId === participantId ? "arena-participant self" : "arena-participant"} key={participant.clientId}>
          <div className="arena-participant-top"><div><span className="arena-rank">#{index + 1}</span><strong>{participant.name}{participant.clientId === participantId ? " (you)" : ""}</strong><span className="arena-ready-state">{roomStatus === "waiting" ? participant.ready ? "Ready" : "Waiting" : participant.finished ? "Finished" : "Racing"}</span></div><div><span>{participant.accuracy}% accuracy</span><strong>{participant.wpm} WPM</strong></div></div>
          <div className="arena-progress"><span style={{ width: `${Math.max(2, participant.progressPercent)}%` }} /></div>
        </article>)}</div>
      </section>

      {roomStatus === "racing" && <section className="panel arena-race-panel">
        <div className="arena-section-head"><div><div className="arena-eyebrow">TYPE THE PASSAGE</div><h2>{activeRoom.durationMinutes}-minute race</h2></div><span className="arena-live-badge"><span /> Race in progress</span></div>
        <div className="arena-passage" aria-label="Typing passage">{chars.map((character, index) => {
          const entered = typedChars[index];
          const state = entered === undefined ? (index === typedChars.length ? "current" : "") : entered === character ? "correct" : "incorrect";
          return <span className={state} key={`${index}-${character}`}>{character === " " ? "\u00a0" : character}</span>;
        })}</div>
        <label className="arena-input-label" htmlFor="arena-typing-input">YOUR TYPING</label>
        <textarea id="arena-typing-input" autoFocus value={typed} onChange={(event) => {
          if (localFinished) return;
          const next = splitCharacters(event.target.value).slice(0, chars.length).join("");
          setTyped(next);
          if (next && splitCharacters(next).length >= chars.length) setLocalFinished(true);
        }} disabled={localFinished || remaining <= 0} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" placeholder="Start typing when the race begins…" />
        <div className="arena-live-metrics"><span><strong>{typedChars.length}</strong> / {chars.length} characters</span><span><strong>{metrics.wpm}</strong> WPM</span><span><strong>{metrics.accuracy}%</strong> accuracy</span><span><strong>{metrics.progressPercent}%</strong> complete</span></div>
      </section>}

      {roomStatus === "finished" && <section className="panel arena-finish-panel"><div className="arena-finish-icon"><Trophy size={22} /></div><div><div className="arena-eyebrow">RACE COMPLETE</div><h2>{myParticipant?.finished ? "Your run is complete" : "The timer ended"}</h2><p>Final room standings are shown above. Start another race when everyone is ready.</p></div></section>}
    </main>;
  }

  return <main className="arena-page">
    <header className="arena-page-heading"><div><div className="arena-eyebrow">LIVE ARENA</div><h1>Typing races</h1><p>Create a private race or join an open room.</p></div><div className="arena-heading-icon"><Users size={24} /></div></header>
    {problem && <div className="arena-notice" role="alert">{problem}</div>}
    {!authLoading && inviteFromUrl && !user && <div className="arena-login-callout"><LockKeyhole size={17} /><span>Sign in to join room <strong>{inviteFromUrl}</strong>.</span><Link to={`/login?returnTo=${encodeURIComponent(`/arena?room=${inviteFromUrl}`)}`}>Sign in <ArrowRight size={14} /></Link></div>}
    <div className="arena-create-grid">
      <section className="panel arena-create-card"><div className="arena-card-heading"><div className="arena-card-icon"><Users size={17} /></div><div><h2>Create private room</h2><p>Invite friends to race with you.</p></div></div>
        <div className="arena-form-row"><label>Exam preset<select value={selectedExamId} onChange={(event) => setSelectedExamId(event.target.value)}>{EXAMS_CATALOG.slice(0, 40).map((item) => <option key={item.id} value={item.id}>{item.shortName}</option>)}</select></label><label>Keyboard layout<select value={selectedLayout} onChange={(event) => setSelectedLayout(event.target.value as ArenaLayout)}><option value="english">English QWERTY</option><option value="mangal-inscript">Hindi Mangal Inscript</option><option value="krutidev-010">Hindi Kruti Dev 010</option></select></label></div>
        <button className="primary-button arena-wide-button" disabled={authLoading} onClick={() => void createInviteRoom()}>{!user ? "Sign in to create a room" : "Create private room"}<ArrowRight size={15} /></button>
      </section>
      <section className="panel arena-create-card"><div className="arena-card-heading"><div className="arena-card-icon dark"><LockKeyhole size={17} /></div><div><h2>Join with a code</h2><p>Enter a room code from a friend.</p></div></div>
        <form className="arena-join-form" onSubmit={(event) => { event.preventDefault(); void joinRoom(roomCode.trim()); }}><input aria-label="Room code" value={roomCode} onChange={(event) => setRoomCode(event.target.value.toUpperCase())} placeholder="Example: INV-4A9C1E" /><button className="primary-button" type="submit"><Play size={14} /> Join room</button></form>
      </section>
    </div>
    <section className="arena-public-section"><div className="arena-section-head"><div><div className="arena-eyebrow">OPEN ROOMS</div><h2>Public practice races</h2></div><button className="secondary-button" onClick={() => void refreshRooms()}>Refresh rooms</button></div>
      {rooms.length ? <div className="arena-room-grid">{rooms.map((room) => <article className="panel arena-public-room" key={room.id}><div className="arena-public-room-top"><span>{room.examName}</span><span><Users size={14} /> {room.activeUsers} online</span></div><h3>{room.title}</h3><div className="arena-public-room-meta"><span>{layoutName(room.layout)}</span><span>{room.durationMinutes} min</span><span>{room.status}</span></div><button className="secondary-button" onClick={() => void joinRoom(room.id)}><Play size={14} /> Enter room</button></article>)}</div> : <div className="panel arena-no-rooms">{authLoading ? "Loading rooms…" : "No public rooms are available right now."}</div>}
    </section>
  </main>;
}
