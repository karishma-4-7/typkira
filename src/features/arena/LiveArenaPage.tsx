import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Clock3, Copy, LockKeyhole, Play, RotateCcw, Trophy, Users, Wifi, X } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, jsonBody } from "../../api/client";
import { BackButton } from "../../components/BackButton";
import { useAuth } from "../account/useAuth";
import { EXAMS_CATALOG } from "../exams/archiveExamCatalog";
import { splitCharacters } from "../typing/engine/typingEngine";
import "./LiveArenaPage.css";

type ArenaLayout = "english" | "mangal-inscript" | "krutidev-010";
type RoomStatus = "waiting" | "racing" | "finished";

const RACER_COLORS = ["#6366f1", "#ef4444", "#10b981", "#f59e0b", "#3b82f6", "#ec4899", "#06b6d4", "#f97316", "#8b5cf6", "#14b8a6", "#84cc16", "#e11d48"];

interface ArenaParticipant {
  clientId: string;
  userId?: string;
  name: string;
  wpm: number;
  accuracy: number;
  progressPercent: number;
  ready: boolean;
  finished: boolean;
}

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
  maxParticipants?: number;
  winnerId?: string | null;
  endReason?: string | null;
  status: RoomStatus;
  activeUsers: number;
}

interface RoomStateMessage {
  type: "room:state" | "error";
  room?: ArenaRoom;
  status?: RoomStatus;
  startedAt?: number | null;
  winnerId?: string | null;
  endReason?: string | null;
  participants?: ArenaParticipant[];
  passage?: { id: string; content: string; language?: string };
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

function CarSvg({ color }: { color: string }) {
  return (
    <svg width="36" height="19" viewBox="0 0 34 18" aria-hidden="true">
      <rect x="2" y="5" width="29" height="9" rx="4" fill={color} />
      <path d="M9 5 L14 1.5 H23 L27 5 Z" fill={color} opacity="0.88" />
      <rect x="13" y="2.8" width="9" height="3.2" rx="1" fill="#e0f2fe" />
      <circle cx="9" cy="14.5" r="3" fill="#1e293b" />
      <circle cx="25" cy="14.5" r="3" fill="#1e293b" />
    </svg>
  );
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
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [clockNow, setClockNow] = useState(0);
  const [typed, setTyped] = useState("");
  const [remaining, setRemaining] = useState(120);
  const [connected, setConnected] = useState(false);
  const [roomCode, setRoomCode] = useState("");
  const [selectedExamId, setSelectedExamId] = useState(EXAMS_CATALOG[0]?.id || "ssc-chsl");
  const [selectedLayout, setSelectedLayout] = useState<ArenaLayout>("english");
  const [selectedDifficulty, setSelectedDifficulty] = useState("Exam Standard");
  const [selectedDuration, setSelectedDuration] = useState<number>(2);
  const [problem, setProblem] = useState("");
  const [copied, setCopied] = useState(false);
  const [localFinished, setLocalFinished] = useState(false);

  const eventSourceRef = useRef<EventSource | null>(null);
  const metricsRef = useRef({ wpm: 0, accuracy: 100, progressPercent: 0, finished: false });
  const autoJoinRef = useRef("");
  const joiningRef = useRef(false);
  const leavingRef = useRef(false);
  const activeSessionRef = useRef<{ roomId: string; participantId: string } | null>(null);
  const currentCharRef = useRef<HTMLSpanElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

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

  const sortedParticipants = useMemo(() => {
    const byUser = new Map<string, ArenaParticipant>();
    for (const p of participants) {
      byUser.set(p.userId || p.clientId, p);
    }
    return [...byUser.values()].sort(
      (a, b) => b.progressPercent - a.progressPercent || b.wpm - a.wpm || b.accuracy - a.accuracy,
    );
  }, [participants]);

  const refreshRooms = useCallback(async () => {
    try {
      const result = await api<{ rooms: ArenaRoom[] }>("/api/arena/rooms");
      setRooms(result.rooms);
    } catch {
      // Keep direct room code joining available even if list refresh fails.
    }
  }, []);

  const joinRoom = useCallback(async (id: string) => {
    const cleanId = id.trim();
    if (!cleanId) { setProblem("Enter a room code first."); return; }
    if (!user) { navigate(`/login?returnTo=${encodeURIComponent(`/arena?room=${cleanId}`)}`); return; }
    if (joiningRef.current) return;
    joiningRef.current = true;
    autoJoinRef.current = cleanId;
    setProblem("");
    try {
      // Leave any previously active room cleanly before joining the next
      const prev = activeSessionRef.current;
      if (prev && prev.roomId !== cleanId) {
        eventSourceRef.current?.close();
        eventSourceRef.current = null;
        void api(`/api/arena/rooms/${encodeURIComponent(prev.roomId)}/leave`, {
          method: "POST",
          body: jsonBody({ participantId: prev.participantId }),
        }).catch(() => {});
      }
      const result = await api<{ participantId: string; room: ArenaRoom; passage: { content: string } }>(
        `/api/arena/rooms/${encodeURIComponent(cleanId)}/join`,
        { method: "POST", body: jsonBody({}) },
      );
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      activeSessionRef.current = { roomId: result.room.id, participantId: result.participantId };
      setParticipantId(result.participantId);
      setActiveRoom(result.room);
      setPassage(result.passage.content);
      setTyped("");
      setRoomStatus(result.room.status);
      setWinnerId(result.room.winnerId ?? null);
      setRemaining(result.room.durationMinutes * 60);
      setStartedAt(null);
      setLocalFinished(false);
      setParticipants([]);
      navigate(`/arena?room=${encodeURIComponent(result.room.id)}`, { replace: true });
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not join this room.");
    } finally {
      joiningRef.current = false;
    }
  }, [user, navigate]);

  useEffect(() => {
    const initial = window.setTimeout(() => { if (!hasActiveRoom) void refreshRooms(); }, 0);
    const timer = window.setInterval(() => { if (!hasActiveRoom) void refreshRooms(); }, 5000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [hasActiveRoom, refreshRooms]);

  useEffect(() => {
    if (!inviteFromUrl) {
      autoJoinRef.current = "";
      leavingRef.current = false;
      return;
    }
    if (!user || activeRoom || leavingRef.current || autoJoinRef.current === inviteFromUrl) return;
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
        setWinnerId(data.winnerId ?? null);
        setStartedAt(data.startedAt ?? null);
        setParticipants(data.participants || []);
        if (data.passage?.content) {
          setPassage((prev) => (prev === data.passage?.content ? prev : data.passage!.content));
        }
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

  // Immediately inform backend if user closes/reloads tab or navigates away from /arena
  useEffect(() => {
    const sendLeave = () => {
      const session = activeSessionRef.current;
      if (!session) return;
      activeSessionRef.current = null;
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      try {
        void fetch(`/api/arena/rooms/${encodeURIComponent(session.roomId)}/leave`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ participantId: session.participantId }),
          credentials: "same-origin",
          keepalive: true,
        });
      } catch { /* ignore unload errors */ }
    };
    window.addEventListener("pagehide", sendLeave);
    return () => {
      window.removeEventListener("pagehide", sendLeave);
      sendLeave();
    };
  }, []);

  useEffect(() => {
    metricsRef.current = metrics;
  }, [metrics]);

  useEffect(() => {
    if (roomStatus === "racing") {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [roomStatus]);

  useEffect(() => {
    if (currentCharRef.current) {
      currentCharRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [typedChars.length]);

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
    const timer = window.setInterval(reportProgress, 850);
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
      if (action === "restart") { setTyped(""); setLocalFinished(false); setWinnerId(null); }
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Room action could not be completed.");
    }
  }

  async function createInviteRoom() {
    if (!user) { navigate("/login?returnTo=%2Farena"); return; }
    setProblem("");
    try {
      const result = await api<{ room: ArenaRoom }>("/api/arena/rooms/invite", {
        method: "POST",
        body: jsonBody({
          examId: exam?.id || "ssc-chsl",
          examName: exam?.shortName || "SSC CHSL",
          layout: selectedLayout,
          difficulty: selectedDifficulty,
          durationMinutes: selectedDuration,
        }),
      });
      setRoomCode(result.room.id);
      await joinRoom(result.room.id);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not create a race room.");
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
    const session = activeSessionRef.current || (activeRoom ? { roomId: activeRoom.id, participantId } : null);
    leavingRef.current = true;
    activeSessionRef.current = null;
    // Keep autoJoinRef set to this room ID so the auto-join effect CANNOT re-enter before the URL clears
    autoJoinRef.current = session?.roomId || inviteFromUrl || autoJoinRef.current;
    eventSourceRef.current?.close();
    eventSourceRef.current = null;
    if (session?.roomId) {
      void api(`/api/arena/rooms/${encodeURIComponent(session.roomId)}/leave`, {
        method: "POST",
        body: jsonBody({ participantId: session.participantId }),
      }).catch(() => {}).finally(() => { void refreshRooms(); });
    }
    setActiveRoom(null);
    setParticipantId("");
    setParticipants([]);
    setTyped("");
    setRoomCode("");
    setWinnerId(null);
    setLocalFinished(false);
    setProblem("");
    navigate("/arena", { replace: true });
    void refreshRooms();
  }

  const myParticipant = sortedParticipants.find((item) => item.clientId === participantId);
  const winnerParticipant = sortedParticipants.find((item) => item.clientId === winnerId) || sortedParticipants[0];

  if (activeRoom) {
    return (
      <main className="arena-page">
        <header className="arena-room-header panel">
          <div>
            <div className="arena-eyebrow">
              LIVE ARENA · {activeRoom.examName} · {layoutName(activeRoom.layout)}
            </div>
            <h1>{activeRoom.title}</h1>
            <div className="arena-room-code">
              Room code <strong>{activeRoom.id}</strong>
              <span>{sortedParticipants.length} / {activeRoom.maxParticipants ?? 20} racers</span>
              <span className={connected ? "arena-online" : "arena-reconnecting"}>
                <Wifi size={13} /> {connected ? "Live connected" : "Reconnecting"}
              </span>
            </div>
          </div>
          <div className="arena-room-actions">
            <button type="button" className="secondary-button" onClick={() => void copyInvite()}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "Link copied" : "Invite friends"}
            </button>
            <div className="arena-clock"><Clock3 size={16} />{clockLabel(remaining)}</div>
            <button type="button" className="arena-leave" onClick={leaveRoom}><X size={15} /> Leave</button>
          </div>
        </header>

        {problem && <div className="arena-notice" role="alert">{problem}</div>}

        <div className="panel arena-control-bar">
          <div className="arena-control-copy">
            {roomStatus === "waiting"
              ? <>Lobby ready ({sortedParticipants.length} racer{sortedParticipants.length === 1 ? "" : "s"}). Toggle ready or start the live race.</>
              : roomStatus === "racing"
                ? "Race is live — type accurately to push your lane car across the finish line!"
                : "Race finished! Check the final podium rankings below."}
          </div>
          <div className="arena-control-buttons">
            {roomStatus === "waiting" && (
              <>
                <button type="button" className="secondary-button" onClick={() => void roomAction("toggle-ready")}>{myParticipant?.ready ? "Not ready" : "I’m ready"}</button>
                <button type="button" className="primary-button" onClick={() => void roomAction("start")}>
                  <Play size={14} /> Start race
                </button>
              </>
            )}
            {roomStatus === "finished" && (
              <button type="button" className="primary-button" onClick={() => void roomAction("restart")}>
                <RotateCcw size={14} /> Race again
              </button>
            )}
          </div>
        </div>

        {/* AR Typing-style Live Visual Race Track */}
        <section className="panel race-track-panel">
          <div className="arena-section-head">
            <div>
              <div className="arena-eyebrow">LIVE RACE TRACK · {sortedParticipants.length} LANE{sortedParticipants.length === 1 ? "" : "S"}</div>
              <h2><Trophy size={18} /> Live standings</h2>
            </div>
            <span className="arena-live-badge"><span /> {roomStatus === "racing" ? "Live" : roomStatus}</span>
          </div>
          <div className="race-track-lanes">
            {sortedParticipants.map((p, index) => {
              const color = RACER_COLORS[index % RACER_COLORS.length];
              return (
                <div key={p.clientId} className={`race-lane ${p.clientId === participantId ? "is-me" : ""}`}>
                  <div className="race-lane-meta">
                    <span className={`arena-rank ${index < 3 ? `podium-${index + 1}` : ""}`}>#{index + 1}</span>
                    <strong>{p.name}{p.clientId === participantId ? " (you)" : ""}</strong>
                    <span className="arena-ready-state">
                      {roomStatus === "waiting" ? (p.ready ? "Ready" : "Waiting") : p.finished ? "Finished" : "Racing"}
                    </span>
                    <small>{p.wpm} WPM · {p.accuracy}% · {p.progressPercent}%</small>
                  </div>
                  <div className="race-lane-road">
                    <div className="race-finish-line" aria-hidden="true" />
                    <div
                      className="race-car-mover"
                      style={{ left: `calc(${Math.min(86, Math.max(0, p.progressPercent))}%)` }}
                    >
                      <CarSvg color={color} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {roomStatus === "racing" && (
          <section className="panel arena-race-panel">
            <div className="arena-section-head">
              <div>
                <div className="arena-eyebrow">TYPE THE PASSAGE</div>
                <h2>{activeRoom.durationMinutes}-minute {activeRoom.examName} race</h2>
              </div>
              <span className="arena-live-badge"><span /> Live in progress</span>
            </div>
            <div className="arena-passage" aria-label="Typing passage" onClick={() => inputRef.current?.focus()}>
              {chars.map((character, index) => {
                const entered = typedChars[index];
                const isCurrent = index === typedChars.length;
                const state = entered === undefined ? (isCurrent ? "current" : "") : entered === character ? "correct" : "incorrect";
                return (
                  <span
                    ref={isCurrent ? currentCharRef : undefined}
                    className={state}
                    key={`${index}-${character}`}
                  >
                    {character === " " ? "\u00a0" : character}
                  </span>
                );
              })}
            </div>
            <label className="arena-input-label" htmlFor="arena-typing-input">YOUR TYPING</label>
            <textarea
              ref={inputRef}
              id="arena-typing-input"
              autoFocus
              value={typed}
              onChange={(event) => {
                if (localFinished) return;
                const next = splitCharacters(event.target.value).slice(0, chars.length).join("");
                setTyped(next);
                if (next && splitCharacters(next).length >= chars.length) setLocalFinished(true);
              }}
              disabled={localFinished || remaining <= 0}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              placeholder="Start typing when the race begins…"
            />
            <div className="arena-live-metrics">
              <span><strong>{typedChars.length}</strong> / {chars.length} chars</span>
              <span><strong>{metrics.wpm}</strong> WPM</span>
              <span><strong>{metrics.accuracy}%</strong> accuracy</span>
              <span><strong>{metrics.progressPercent}%</strong> complete</span>
            </div>
          </section>
        )}

        {roomStatus === "finished" && (
          <section className="panel arena-finish-panel">
            <div className="arena-finish-icon"><Trophy size={22} /></div>
            <div>
              <div className="arena-eyebrow">RACE COMPLETE</div>
              <h2>
                {winnerParticipant
                  ? `Winner: ${winnerParticipant.name} (${winnerParticipant.wpm} WPM · ${winnerParticipant.accuracy}%)`
                  : "Race finished"}
              </h2>
              <p>Final rankings are shown on the track above. Click Race again for a new passage.</p>
            </div>
          </section>
        )}
      </main>
    );
  }

  return (
    <main className="arena-page">
      <BackButton fallbackTo="/" label="Back" />

      <header className="arena-page-heading">
        <div>
          <div className="arena-eyebrow">LIVE TYPING ARENA</div>
          <h1>Live typing races</h1>
          <p>Compete in real time across official exam presets and open speed sprints with live race tracks, WPM, and accuracy standings.</p>
        </div>
        <div className="arena-heading-icon"><Users size={24} /></div>
      </header>

      {problem && <div className="arena-notice" role="alert">{problem}</div>}
      {!authLoading && inviteFromUrl && !user && (
        <div className="arena-login-callout">
          <LockKeyhole size={17} />
          <span>Sign in to join room <strong>{inviteFromUrl}</strong>.</span>
          <Link to={`/login?returnTo=${encodeURIComponent(`/arena?room=${inviteFromUrl}`)}`}>Sign in <ArrowRight size={14} /></Link>
        </div>
      )}

      <div className="arena-create-grid">
        <section className="panel arena-create-card">
          <div className="arena-card-heading">
            <div className="arena-card-icon"><Users size={17} /></div>
            <div>
              <h2>Create a race room</h2>
              <p>Pick an exam pattern, keyboard layout, difficulty, and timer.</p>
            </div>
          </div>

          <div className="arena-form-row arena-form-row-wide">
            <label>
              Exam preset ({EXAMS_CATALOG.length})
              <select value={selectedExamId} onChange={(event) => setSelectedExamId(event.target.value)}>
                {EXAMS_CATALOG.map((item) => <option key={item.id} value={item.id}>{item.shortName}</option>)}
              </select>
            </label>
            <label>
              Keyboard layout
              <select value={selectedLayout} onChange={(event) => setSelectedLayout(event.target.value as ArenaLayout)}>
                <option value="english">English QWERTY</option>
                <option value="mangal-inscript">Hindi Mangal Inscript</option>
                <option value="krutidev-010">Hindi Kruti Dev 010</option>
              </select>
            </label>
            <label>
              Difficulty
              <select value={selectedDifficulty} onChange={(event) => setSelectedDifficulty(event.target.value)}>
                <option value="Exam Standard">Exam Standard</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </label>
            <label>
              Duration
              <select value={selectedDuration} onChange={(event) => setSelectedDuration(Number(event.target.value))}>
                <option value={1}>1 min</option>
                <option value={2}>2 min</option>
                <option value={3}>3 min</option>
                <option value={5}>5 min</option>
                <option value={10}>10 min</option>
              </select>
            </label>
          </div>

          <button className="primary-button arena-wide-button" disabled={authLoading} onClick={() => void createInviteRoom()}>
            {!user ? "Sign in to create a room" : "Create live race room"}
            <ArrowRight size={15} />
          </button>
        </section>

        <section className="panel arena-create-card">
          <div className="arena-card-heading">
            <div className="arena-card-icon dark"><LockKeyhole size={17} /></div>
            <div>
              <h2>Join with room code</h2>
              <p>Enter an invite code shared by another racer.</p>
            </div>
          </div>
          <form className="arena-join-form" onSubmit={(event) => { event.preventDefault(); void joinRoom(roomCode.trim()); }}>
            <input aria-label="Room code" value={roomCode} onChange={(event) => setRoomCode(event.target.value.toUpperCase())} placeholder="Example: INV-4A9C1E" />
            <button className="primary-button" type="submit"><Play size={14} /> Join room</button>
          </form>
          <p className="arena-card-footnote">
            Live Arena supports up to 20 racers per room on shared passages. All 4 typing games (Zombie Defense, Car Race, Space Defense, LexiLeap) run solo and offline-ready.
          </p>
        </section>
      </div>

      <section className="arena-public-section">
        <div className="arena-section-head">
          <div>
            <div className="arena-eyebrow">OPEN ROOMS</div>
            <h2>Public live race rooms</h2>
          </div>
          <button className="secondary-button" onClick={() => void refreshRooms()}>Refresh rooms</button>
        </div>
        {rooms.length ? (
          <div className="arena-room-grid">
            {rooms.map((room) => (
              <article className="panel arena-public-room" key={room.id}>
                <div className="arena-public-room-top">
                  <span>{room.examName}</span>
                  <span><Users size={14} /> {room.activeUsers} / {room.maxParticipants ?? 20}</span>
                </div>
                <h3>{room.title}</h3>
                <div className="arena-public-room-meta">
                  <span>{layoutName(room.layout)}</span>
                  <span>{room.durationMinutes} min</span>
                  <span>{room.difficulty}</span>
                  <span>{room.status}</span>
                </div>
                <button className="secondary-button" onClick={() => void joinRoom(room.id)}><Play size={14} /> Enter room</button>
              </article>
            ))}
          </div>
        ) : (
          <div className="panel arena-no-rooms">{authLoading ? "Loading rooms…" : "No open rooms available right now. Create a room above!"}</div>
        )}
      </section>
    </main>
  );
}
