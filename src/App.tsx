
import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  BrowserRouter,
  Navigate,
  NavLink,
  Route,
  Routes,
  useParams,
  useLocation,
} from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Code2,
  Crown,
  Flame,
  Gamepad2,
  GraduationCap,
  Keyboard,
  LayoutDashboard,
  LogIn,
  Maximize2,
  Minimize2,
  Menu,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  X,
  UsersRound,
  UserRound,
  Zap,
} from "lucide-react";

const TypingPractice = lazy(() => import("./features/typing/TypingPractice"));
const TypingLessonLibrary = lazy(() => import("./features/typing/components/TypingLessonLibrary"));
const ExamPreparation = lazy(() => import("./features/exams/ExamPreparation"));
const ExamDirectory = lazy(() => import("./features/exams/ExamDirectory"));
const ExamProfilePage = lazy(() => import("./features/exams/ExamProfilePage"));
const ExamAttemptPage = lazy(() => import("./features/exams/ExamAttemptPage"));
const LiveArenaPage = lazy(() => import("./features/arena/LiveArenaPage"));
import { GAME_INTEGRATIONS, getGameIntegration, getGameSkillSnapshot } from "./features/games/gameRegistry";
import { recommendNextGameChallenge } from "./features/games/adaptiveGameChallenge";
import { persistActiveAccountSnapshot, switchLocalDataScope, useAppStore, type GameProgressState } from "./app/store";
import { acknowledgeSyncOperations, clearPendingSyncOperationsOfKind, deferSyncOperations, enqueueAccountSyncOperation, listPendingSyncOperations } from "./app/offlineSyncQueue";
import { api, jsonBody } from "./api/client";
import { AuthProvider } from "./features/account/AuthContext";
import { useAuth } from "./features/account/useAuth";
import { getLessonProgress, saveLessonProgress } from "./features/typing/history/typingLessonProgress";
import { clearTypingHistory, getTypingHistory, mergeTypingHistory, type TypingSessionRecord } from "./features/typing/history/typingHistory";
import { calculateCurrentPracticeStreak, filterTypingSessions, summarizeDailyPractice, summarizeTypingSessions, type AnalyticsRange } from "./features/account/typingAnalytics";
const AccountSettingsPage = lazy(() => import("./features/account/AccountPages").then((module) => ({ default: module.AccountSettingsPage })));
const AuthPage = lazy(() => import("./features/account/AccountPages").then((module) => ({ default: module.AuthPage })));
const AdminPage = lazy(() => import("./features/account/AdminPage"));
const LeaderboardPage = lazy(() => import("./features/account/LeaderboardPage"));
import { readDailyGoalSnapshot, saveDailyGoalMinutes, DAILY_GOAL_EVENT, type DailyGoalSnapshot } from "./features/typing/dailyGoal";
import { useThemePreference } from "./app/theme";
import "./index.css";

class GameLoadBoundary extends Component<{ gameName: string; onRetry: () => void; children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`Could not load ${this.props.gameName}.`, error);
  }

  render() {
    if (this.state.error) {
      return <div className="panel game-loading-error" role="alert">
        <div className="empty-icon"><Gamepad2 size={24} /></div>
        <h2>{this.props.gameName} could not load</h2>
        <p>{this.state.error.message || "The game files or one of their assets could not be loaded."}</p>
        <div><button className="secondary-button" onClick={this.props.onRetry}>Retry loading</button><NavLink className="secondary-button" to="/games">Back to games</NavLink></div>
      </div>;
    }
    return this.props.children;
  }
}

const navigation = [
  { label: "Dashboard", path: "/", icon: LayoutDashboard },
  { label: "Typing Practice", path: "/practice", icon: Keyboard },
  { label: "Learning Centre", path: "/lessons", icon: BookOpen },
  { label: "Games & Arena", path: "/games", icon: Gamepad2 },
  { label: "Exam Centre", path: "/exams", icon: GraduationCap },
  { label: "Leaderboards", path: "/leaderboard", icon: Trophy },
  { label: "Analytics", path: "/progress", icon: BarChart3 },
];

interface SiteNotice {
  id: string;
  title: string;
  message: string;
  level: "info" | "warning" | "success";
  active: boolean;
}

function AppShell() {
  useThemePreference();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine
  );
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [serviceWorkerUpdateReady, setServiceWorkerUpdateReady] = useState(false);
  const serviceWorkerActivationRequested = useRef(false);
  const location = useLocation();
  const isGameRoute = /^\/games\/[^/]+\/?$/u.test(location.pathname);
  const { user } = useAuth();
  const userId = user?.id;
  const sessions = useAppStore((s) => s.sessions);
  const gameProgress = useAppStore((s) => s.gameProgress);
  const [syncState, setSyncState] = useState<{ owner: string; status: string }>({ owner: "", status: "local" });
  const [announcements, setAnnouncements] = useState<SiteNotice[]>([]);
  const [dismissedAnnouncements, setDismissedAnnouncements] = useState<string[]>([]);
  const [dailyGoal, setDailyGoal] = useState<DailyGoalSnapshot>(readDailyGoalSnapshot);
  const streak = calculateStreak(sessions.map((session) => session.date));
  const practiceMinutes = Math.floor(
    sessions.reduce((sum, session) => sum + session.duration, 0) / 60
  );
  const totalXP = practiceMinutes + Object.values(gameProgress).reduce((sum, game) => sum + game.totalXP, 0);
  const masteryLevel = 1 + Math.floor(totalXP / 100);
  const masteryProgress = totalXP % 100;

  useEffect(() => {
    let alive = true;
    api<{ announcements: SiteNotice[] }>("/api/public/config")
      .then((result) => { if (alive) setAnnouncements(result.announcements); })
      .catch(() => { if (alive) setAnnouncements([]); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let alive = true;
    const announce = () => { if (alive) setServiceWorkerUpdateReady(true); };
    const onControllerChange = () => {
      if (serviceWorkerActivationRequested.current) window.location.reload();
    };
    window.addEventListener("typeforge-sw-update-ready", announce);
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    void navigator.serviceWorker.getRegistration().then((registration) => {
      if (alive && registration?.waiting && navigator.serviceWorker.controller) announce();
    });
    return () => {
      alive = false;
      window.removeEventListener("typeforge-sw-update-ready", announce);
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const checkBackend = async () => {
      if (!navigator.onLine) {
        if (alive) {
          setBrowserOnline(false);
          setBackendOnline(false);
        }
        return;
      }
      if (alive) setBrowserOnline(true);
      try {
        const result = await api<{ ok: boolean }>("/api/health");
        if (alive) setBackendOnline(result.ok);
      } catch {
        if (alive) setBackendOnline(false);
      }
    };
    const onOffline = () => {
      setBrowserOnline(false);
      setBackendOnline(false);
    };
    void checkBackend();
    const poll = window.setInterval(() => { void checkBackend(); }, 30000);
    window.addEventListener("online", checkBackend);
    window.addEventListener("offline", onOffline);
    return () => {
      alive = false;
      window.clearInterval(poll);
      window.removeEventListener("online", checkBackend);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    const refreshGoal = (event?: Event) => {
      const snapshot = event && "detail" in event
        ? (event as CustomEvent<DailyGoalSnapshot>).detail
        : readDailyGoalSnapshot();
      if (snapshot) setDailyGoal(snapshot);
    };
    window.addEventListener(DAILY_GOAL_EVENT, refreshGoal);
    window.addEventListener("storage", refreshGoal);
    return () => {
      window.removeEventListener(DAILY_GOAL_EVENT, refreshGoal);
      window.removeEventListener("storage", refreshGoal);
    };
  }, []);

  useEffect(() => {
    switchLocalDataScope(user?.id ?? null);
  }, [user?.id]);

  useEffect(() => {
    persistActiveAccountSnapshot(user?.id ?? null);
  }, [user?.id, sessions, gameProgress]);

  useEffect(() => {
    if (!userId || !browserOnline) return;
    let alive = true;
    let busy = false;
    const owner = userId;
    const refreshRemote = async () => {
      try {
        const remote = await api<{
          sessions: Array<{ id: string; date: string; wpm: number; accuracy: number; duration: number }>;
          gameProgress: Record<string, GameProgressState>;
          lessonCompletions?: Array<{ lessonId: string; completedAt: string }>;
          typingHistory?: unknown[];
        }>("/api/sync");
        if (!alive) return;
        useAppStore.getState().mergeRemoteData(remote.sessions, remote.gameProgress);
        mergeTypingHistory(remote.typingHistory ?? [], owner);
        const completed = new Set(remote.lessonCompletions?.map((item) => item.lessonId) ?? []);
        if (completed.size) {
          for (const lessonId of getLessonProgress(owner).completedLessonIds) completed.add(lessonId);
          saveLessonProgress([...completed], owner);
          window.dispatchEvent(new Event("typeforge-lessons-updated"));
        }
      } catch {
        if (alive) setSyncState({ owner, status: "retry" });
      }
    };
    const seedLocalOutbox = async () => {
      const history = getTypingHistory();
      const gameSnapshot = useAppStore.getState().gameProgress;
      const lessons = getLessonProgress(owner).completedLessonIds;
      await Promise.all([
        ...history.map((session) => enqueueAccountSyncOperation(owner, "typing-session", session as unknown as Record<string, unknown>, session.id)),
        ...Object.entries(gameSnapshot).map(([gameId, progress]) => enqueueAccountSyncOperation(owner, "game-progress", { gameId, progress }, `snapshot:${gameId}:${progress.updatedAt}`)),
        ...lessons.map((lessonId) => enqueueAccountSyncOperation(owner, "lesson-completion", { lessonId, completedAt: new Date().toISOString() }, `legacy:${lessonId}`)),
      ]);
    };
    const flushQueue = async () => {
      if (!alive || busy || !navigator.onLine) return;
      busy = true;
      try {
        const pending = await listPendingSyncOperations(owner);
        if (!pending.length) {
          setSyncState({ owner, status: "synced" });
          return;
        }
        setSyncState({ owner, status: "syncing" });
        const response = await api<{ acknowledgedOperationIds: string[] }>("/api/sync", {
          method: "POST",
          body: jsonBody({ operations: pending.map(({ id, kind, payload, createdAt }) => ({ id, kind, payload, createdAt })) }),
        });
        const acknowledged = response.acknowledgedOperationIds ?? [];
        await acknowledgeSyncOperations(owner, acknowledged);
        const acknowledgedSet = new Set(acknowledged);
        const failed = pending.filter((item) => !acknowledgedSet.has(item.id)).map((item) => item.id);
        await deferSyncOperations(owner, failed);
        setSyncState({ owner, status: failed.length ? "retry" : "synced" });
      } catch {
        const pending = await listPendingSyncOperations(owner);
        await deferSyncOperations(owner, pending.map((item) => item.id));
        if (alive) setSyncState({ owner, status: "retry" });
      } finally {
        busy = false;
      }
    };
    const refreshAndFlush = () => {
      void seedLocalOutbox().then(refreshRemote).finally(() => { void flushQueue(); });
    };
    const onQueueChanged = (event: Event) => {
      const eventOwner = (event as CustomEvent<{ ownerId?: string }>).detail?.ownerId;
      if (eventOwner === owner) void flushQueue();
    };
    refreshAndFlush();
    const poll = window.setInterval(() => { void flushQueue(); }, 15000);
    window.addEventListener("focus", refreshAndFlush);
    window.addEventListener("online", refreshAndFlush);
    window.addEventListener("typeforge-sync-queue-changed", onQueueChanged);
    return () => {
      alive = false;
      window.clearInterval(poll);
      window.removeEventListener("focus", refreshAndFlush);
      window.removeEventListener("online", refreshAndFlush);
      window.removeEventListener("typeforge-sync-queue-changed", onQueueChanged);
    };
  }, [browserOnline, userId]);

  const pageTitle =
    navigation.find((item) => item.path === location.pathname)?.label ??
    (location.pathname === "/settings"
      ? "Settings"
        : location.pathname === "/account"
          ? "Account"
          : location.pathname === "/login"
            ? "Sign in"
            : location.pathname === "/admin"
              ? "Admin panel"
      : "Typing Platform");
  const syncLabel = !browserOnline
    ? "Offline · saved locally"
    : backendOnline === null
      ? "Checking connection…"
      : !backendOnline
        ? "Server unavailable · saved locally"
        : !user
          ? "Online · practice saved locally"
          : syncState.owner !== user.id || syncState.status === "local"
            ? "Sync pending"
            : syncState.status === "syncing"
              ? "Syncing progress…"
              : syncState.status === "retry"
                ? "Sync failed · saved locally"
                : "Online · synced";
  const syncTone = !browserOnline || backendOnline === false
    ? "offline"
    : backendOnline === null
      ? "checking"
      : user && syncState.status === "retry"
        ? "failed"
        : user && syncState.status === "syncing"
          ? "syncing"
          : user && (syncState.owner !== user.id || syncState.status === "local")
            ? "pending"
          : "online";

  return (
    <div className={`app-layout ${isGameRoute ? "game-focus-mode" : ""} ${sidebarCollapsed ? "sidebar-is-collapsed" : ""}`}>
      {mobileMenu && (
        <button
          className="mobile-overlay"
          aria-label="Close menu"
          onClick={() => setMobileMenu(false)}
        />
      )}

      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""} ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
        <div className="brand">
          <div className="brand-icon"><img src="/typkira-logo.svg" alt="" /></div>

          <div>
            <strong>Typkira</strong>
            <span>TYPE WITH CONFIDENCE</span>
          </div>

          <button
            className="icon-button mobile-close"
            aria-label="Close menu"
            onClick={() => setMobileMenu(false)}
          >
            <X size={20} />
          </button>
        </div>

        <div className="nav-caption">WORKSPACE</div>

        <nav className="side-nav">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/"}
                onClick={() => setMobileMenu(false)}
                className={({ isActive }) =>
                  `nav-link ${isActive ? "nav-active" : ""}`
                }
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon size={19} strokeWidth={1.8} />
                <span>{item.label}</span>

                {item.path === "/games" && GAME_INTEGRATIONS.length > 0 && (
                  <span className="nav-count">{GAME_INTEGRATIONS.length}</span>
                )}
              </NavLink>
            );
          })}
          <div className="nav-caption account-nav-caption">ACCOUNT</div>
          <NavLink to="/account" className={({ isActive }) => `nav-link ${isActive ? "nav-active" : ""}`} onClick={() => setMobileMenu(false)} title={user ? "My Account" : "Sign in / Register"}>
            {user ? <UserRound size={19} /> : <LogIn size={19} />}
            <span>{user ? "My Account" : "Sign in / Register"}</span>
          </NavLink>
          {user && ["admin", "super_admin"].includes(user.role) && (
            <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? "nav-active" : ""}`} onClick={() => setMobileMenu(false)} title="Admin Panel">
              <ShieldCheck size={19} /><span>Admin Panel</span>
            </NavLink>
          )}
        </nav>

        <section className="sidebar-daily-goal" aria-label="Daily typing goal">
          <div className="sidebar-daily-goal-heading"><Target size={15} /><span>DAILY GOAL</span></div>
          <label className="sidebar-daily-goal-target">
            <span>Target</span>
            <span className="sidebar-daily-goal-input-wrap">
              <input
                type="number"
                min={1}
                max={300}
                value={dailyGoal.goalMinutes}
                aria-label="Daily typing goal in minutes"
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isInteger(value) && value >= 1 && value <= 300) setDailyGoal(saveDailyGoalMinutes(value));
                }}
              />
              <span>min</span>
            </span>
          </label>
          <div className="sidebar-daily-goal-track" role="progressbar" aria-label="Daily goal progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.floor((dailyGoal.practiceSeconds / (dailyGoal.goalMinutes * 60)) * 100))}>
            <span style={{ width: `${Math.min(100, Math.floor((dailyGoal.practiceSeconds / (dailyGoal.goalMinutes * 60)) * 100))}%` }} />
          </div>
          <p>{Math.floor(dailyGoal.practiceSeconds / 60)} / {dailyGoal.goalMinutes} minutes today</p>
        </section>

        <div className="sidebar-spacer" />

        <div className="master-card">
          <div className="master-top">
            <Crown size={17} />
            <span>GLOBAL MASTERY</span>
          </div>

          <div className="master-level">
            Level {masteryLevel} <span>{masteryLevel === 1 ? "Foundation" : "Growing"}</span>
          </div>

          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${masteryProgress}%` }}
            />
          </div>

          <p>
              {totalXP} XP · {100 - masteryProgress} XP to the next level.
          </p>
        </div>

      </aside>

      <main className="main-area">
        <header className="topbar">
          <button
            className={`sidebar-desktop-toggle ${sidebarCollapsed ? "is-collapsed" : ""}`}
            type="button"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          >
            <ChevronRight size={17} />
          </button>
          <button
            className="icon-button mobile-menu-button"
            aria-label="Open menu"
            onClick={() => setMobileMenu(true)}
          >
            <Menu size={22} />
          </button>

          <div className="breadcrumb">
            Workspace
            <ChevronRight size={15} />
            <strong>{pageTitle}</strong>
          </div>

          <div className="topbar-right">
            <div className={`sync-status sync-status-${syncTone}`} role="status" aria-live="polite" title={syncLabel}>
              <span className="sync-status-dot" aria-hidden="true" />
              <span>{syncLabel}</span>
            </div>

            {serviceWorkerUpdateReady && <button className="sw-update-button" type="button" title="Apply the available update and reload" onClick={async () => {
              const registration = await navigator.serviceWorker.getRegistration();
              if (registration?.waiting) {
                serviceWorkerActivationRequested.current = true;
                registration.waiting.postMessage({ type: "SKIP_WAITING" });
              }
            }}><RefreshCw size={14} /><span>Update ready</span></button>}

            <div className="streak-pill">
              <Flame size={16} />
              <strong>{streak}</strong>
              <span>day streak</span>
            </div>

            <NavLink to="/settings" className="topbar-icon-link" aria-label="Settings" title="Settings" onClick={() => setMobileMenu(false)}>
              <Settings size={18} />
            </NavLink>

            <NavLink to="/account" className="account-top-link" title={user?.email || "Sign in"}>
              <div className="avatar">{user?.displayName.slice(0, 1).toUpperCase() || "T"}</div>
              {user && <span>{user.displayName}</span>}
            </NavLink>
          </div>
        </header>

        <div className="page-content">
          {announcements.filter((item) => item.active && !dismissedAnnouncements.includes(item.id)).slice(0, 3).map((item) => (
            <aside className={`site-announcement ${item.level}`} key={item.id} role="status">
              <div><strong>{item.title}</strong><span>{item.message}</span></div>
              <button type="button" aria-label={`Dismiss ${item.title}`} onClick={() => setDismissedAnnouncements((current) => [...current, item.id])}>Dismiss</button>
            </aside>
          ))}
          <Suspense fallback={<div className="panel route-loading" role="status">Loading page…</div>}>
          <Routes>
            <Route path="/" element={<Dashboard />} />

            <Route
              path="/practice"
              element={<TypingPractice />}
            />

            <Route path="/games" element={<Games />} />
            <Route path="/games/:gameId" element={<GameRunner />} />
            <Route path="/arena" element={<LiveArenaPage />} />

            <Route
              path="/lessons"
              element={<TypingLessonLibrary />}
            />

            <Route path="/exams" element={<ExamDirectory />} />
            <Route path="/exams/simulator" element={<ExamPreparation />} />
            <Route path="/exams/:id/:mode" element={<ExamAttemptPage />} />
            <Route path="/exams/:id" element={<ExamProfilePage />} />

            <Route path="/progress" element={<Progress />} />

            <Route path="/account" element={<AccountSettingsPage />} />
            <Route path="/login" element={<AuthPage />} />
            <Route path="/pricing" element={<Navigate to="/" replace />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/admin" element={<AdminPage />} />

            <Route
              path="/settings"
              element={<SettingsPage />}
            />

            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </div>

        <footer className="app-footer">
          <span>
            © {new Date().getFullYear()} Typkira. All rights reserved. Copying or redistribution requires permission.
          </span>
          <span>Made for focused practice</span>
        </footer>
      </main>
    </div>
  );
}

function calculateStreak(dateValues: string[]): number {
  const activeDays = new Set(
    dateValues.map((value) => new Date(value).toDateString())
  );
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  if (!activeDays.has(cursor.toDateString())) {
    cursor.setDate(cursor.getDate() - 1);
  }
  if (!activeDays.has(cursor.toDateString())) return 0;

  let streak = 0;
  while (activeDays.has(cursor.toDateString())) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="section-heading">
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}

function Dashboard() {
  const sessions = useAppStore((s) => s.sessions);
  const latest = sessions[0];
  const gameProgress = useAppStore((s) => s.gameProgress);
  const practiceMinutes = Math.floor(
    sessions.reduce((sum, item) => sum + item.duration, 0) / 60
  );
  const totalXP = practiceMinutes + Object.values(gameProgress).reduce((sum, game) => sum + game.totalXP, 0);
  const masteryLevel = 1 + Math.floor(totalXP / 100);

  const averageWpm = sessions.length
    ? Math.round(
        sessions.reduce((sum, item) => sum + item.wpm, 0) /
          sessions.length
      )
    : 0;

  const averageAccuracy = sessions.length
    ? Math.round(
        sessions.reduce((sum, item) => sum + item.accuracy, 0) /
          sessions.length
      )
    : 0;

  return (
    <>
      <section className="hero-panel">
        <div className="hero-copy">
          <div className="hero-kicker">
            <Sparkles size={15} />
            YOUR PERSONAL TYPING WORKSPACE
          </div>

          <h1>
            Turn every keystroke
            <br />
            into <span>progress.</span>
          </h1>

          <p>
            Practise with purpose. Strengthen your accuracy,
            improve your speed, and build skills that last.
          </p>

          <div className="hero-actions">
            <NavLink to="/practice" className="primary-button">
              Start typing <ArrowRight size={17} />
            </NavLink>

            <NavLink to="/games" className="secondary-button">
              Explore games
            </NavLink>
          </div>

          <div className="hero-note">
            <CheckCircle2 size={15} />
            All practice features are open during the beta.
          </div>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />

          <div className="keyboard-illustration">
            <Keyboard size={94} strokeWidth={1.1} />
          </div>

          <div className="floating-chip chip-speed">
            <Zap size={15} />
            <span>
              <b>{latest?.wpm ?? 0} WPM</b>
              <small>Latest speed</small>
            </span>
          </div>

          <div className="floating-chip chip-accuracy">
            <Target size={17} />
            <span>
              <b>{latest?.accuracy ?? 100}%</b>
              <small>Accuracy</small>
            </span>
          </div>

          <div className="art-star star-one">✳</div>
          <div className="art-star star-two">✦</div>
        </div>
      </section>

      <div className="section-row">
        <div>
          <div className="eyebrow">YOUR OVERVIEW</div>
          <h2>Learning snapshot</h2>
        </div>

        <NavLink className="text-link" to="/progress">
          View analytics <ArrowRight size={15} />
        </NavLink>
      </div>

      <div className="stats-grid">
        <StatCard
          icon={<Zap size={19} />}
          label="Average speed"
          value={`${averageWpm}`}
          unit="WPM"
          note={
            sessions.length
              ? "Across saved sessions"
              : "Complete your first test"
          }
        />

        <StatCard
          icon={<Target size={19} />}
          label="Average accuracy"
          value={`${averageAccuracy}`}
          unit="%"
          note={
            sessions.length
              ? "Across saved sessions"
              : "Your precision matters"
          }
        />

        <StatCard
          icon={<Activity size={19} />}
          label="Practice sessions"
          value={`${sessions.length}`}
          unit=""
          note="Saved on this device"
        />

        <StatCard
          icon={<Trophy size={19} />}
          label="Mastery level"
          value={`${masteryLevel}`}
          unit=""
          note={`${totalXP} XP across practice and games`}
        />
      </div>

      <LeaderboardPage compact />

      <div className="section-row lower-heading">
        <div>
          <div className="eyebrow">PICK YOUR NEXT STEP</div>
          <h2>Choose your path</h2>
        </div>
      </div>

      <div className="path-grid">
        <PathCard
          icon={<Keyboard size={22} />}
          title="Typing Practice"
          desc="Timed tests for speed and accuracy."
          action="Start practice"
          to="/practice"
        />

        <PathCard
          icon={<Gamepad2 size={22} />}
          title="Game Arena"
          desc="Typing games and live races."
          action="Play games"
          to="/games"
        />

        <PathCard
          icon={<GraduationCap size={22} />}
          title="Exam Preparation"
          desc="Practise with exam-specific settings."
          action="Browse exams"
          to="/exams"
        />

        <PathCard
          icon={<BookOpen size={22} />}
          title="Typing Lessons"
          desc="Learn the keyboard step by step."
          action="Open lessons"
          to="/lessons"
        />
      </div>
    </>
  );
}

function StatCard({
  icon,
  label,
  value,
  unit,
  note,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit: string;
  note: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-icon">{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {value}
        <small>{unit}</small>
      </div>
      <div className="stat-note">{note}</div>
    </div>
  );
}

function PathCard({
  icon,
  title,
  desc,
  action,
  to,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  action: string;
  to: string;
}) {
  return (
    <NavLink to={to} className="path-card">
      <div className="path-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{desc}</p>
      <div className="path-link">
        {action} <ArrowRight size={16} />
      </div>
    </NavLink>
  );
}

function Games() {
  const progressByGame = useAppStore((state) => state.gameProgress);

  return (
    <>
      <SectionHeading
        eyebrow="GAMES & ARENA"
        title="Games & Arena"
        description="Play a typing game or join a live race."
      />

      <div className="games-banner">
        <div className="games-banner-icon">
          <UsersRound size={25} />
        </div>

        <div className="games-arena-copy">
          <div className="eyebrow">LIVE ARENA</div>
          <h2>Race with other typists</h2>
          <p>Join a public room or create a private race.</p>
        </div>

        <NavLink className="secondary-button games-arena-link" to="/arena">
          Open Live Arena <ArrowRight size={15} />
        </NavLink>
      </div>

      <div className="section-row">
        <div>
          <h2>Game library</h2>
        </div>
      </div>

      {GAME_INTEGRATIONS.length === 0 ? (
        <div className="panel game-empty-state">
          <div className="empty-icon"><Gamepad2 size={26} /></div>
          <h3>No games are available right now</h3>
          <p>Try again later, or open the Live Arena to join a typing race.</p>
          <NavLink className="secondary-button" to="/arena">Open Live Arena <ArrowRight size={14} /></NavLink>
        </div>
      ) : (
        <div className="games-grid">
          {GAME_INTEGRATIONS.map(({ definition }) => {
            const progress = progressByGame[definition.id];
            return (
              <NavLink to={`/games/${definition.id}`} className="game-card game-integrated-card" key={definition.id}>
                <div className="game-art"><img src={definition.artworkUrl} alt={`${definition.name} game artwork`} loading="lazy" /><span className="game-art-play"><Gamepad2 size={25} /> PLAY</span></div>
                <div className="game-card-body">
                  <h3>{definition.name}</h3>
                  <p>{definition.description}</p>
                  <div className="game-card-bottom"><span>Level {progress?.currentLevel ?? 1}</span><span className="round-arrow"><ArrowRight size={16} /></span></div>
                </div>
              </NavLink>
            );
          })}
        </div>
      )}
    </>
  );
}

function GameRunner() {
  const { gameId = "" } = useParams();
  const runnerRef = useRef<HTMLElement>(null);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [fullscreenProblem, setFullscreenProblem] = useState("");
  const integration = useMemo(() => getGameIntegration(gameId, retryAttempt), [gameId, retryAttempt]);
  const progress = useAppStore((state) => state.gameProgress[gameId]);
  const recordGameProgress = useAppStore((state) => state.recordGameProgress);
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    const updateFullscreenState = () => setNativeFullscreen(document.fullscreenElement === runnerRef.current);
    document.addEventListener("fullscreenchange", updateFullscreenState);
    return () => document.removeEventListener("fullscreenchange", updateFullscreenState);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    setFullscreenProblem("");
    try {
      if (document.fullscreenElement === runnerRef.current) await document.exitFullscreen();
      else await runnerRef.current?.requestFullscreen();
    } catch {
      setFullscreenProblem("Fullscreen was blocked by the browser. The game is still open in immersive view.");
    }
  }, []);
  const reportProgress = useCallback(
    (event: Parameters<typeof recordGameProgress>[1]) => {
      recordGameProgress(gameId, event);
      const progressSnapshot = useAppStore.getState().gameProgress[gameId];
      if (userId && progressSnapshot) {
        void enqueueAccountSyncOperation(userId, "game-progress", { gameId, progress: progressSnapshot }, event.eventId);
      }
    },
    [gameId, recordGameProgress, userId],
  );

  if (!integration) return <NotFound />;

  const initialProgress: GameProgressState = progress ?? {
    currentLevel: 1,
    highestLevel: 0,
    totalXP: 0,
    bestScore: 0,
    completedLevels: [],
    processedEventIds: [],
    updatedAt: new Date().toISOString(),
  };
  const Game = integration.Component;

  return (
    <section className="game-runner" ref={runnerRef}>
      <NavLink to="/games" className="game-exit-button"><ArrowLeft size={16} /> Games library</NavLink>
      <div className="game-runner-controls">
        {fullscreenProblem && <span role="status">{fullscreenProblem}</span>}
        <button type="button" className="game-fullscreen-button" onClick={() => setRetryAttempt((attempt) => attempt + 1)} aria-label="Reload game" title="Reload game">
          <RefreshCw size={16} />
        </button>
        <button type="button" className="game-fullscreen-button" onClick={() => void toggleFullscreen()} aria-label={nativeFullscreen ? "Exit fullscreen" : "Enter fullscreen"} title={nativeFullscreen ? "Exit fullscreen" : "Enter fullscreen"}>
          {nativeFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
      <GameLoadBoundary key={`${gameId}-${retryAttempt}`} gameName={integration.definition.name} onRetry={() => setRetryAttempt((attempt) => attempt + 1)}>
        <Suspense fallback={<div className="panel game-loading" role="status"><Gamepad2 size={20} /> Loading {integration.definition.name}…</div>}>
          <Game progress={initialProgress} onProgress={reportProgress} />
        </Suspense>
      </GameLoadBoundary>
    </section>
  );
}

function TypingTrendChart({
  title,
  unit,
  sessions,
  field,
}: {
  title: string;
  unit: "WPM" | "%";
  sessions: TypingSessionRecord[];
  field: "netWpm" | "accuracy";
}) {
  const points = sessions.slice(-40);
  const values = points.map((session) => session[field]);
  const maximum = unit === "%" ? 100 : Math.max(10, Math.ceil(Math.max(...values, 0) / 10) * 10);
  const left = 30;
  const right = 10;
  const top = 12;
  const bottom = 24;
  const width = 640;
  const height = 190;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const coordinates = points.map((session, index) => ({
    x: left + (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth),
    y: top + plotHeight - (Math.max(0, session[field]) / maximum) * plotHeight,
    session,
  }));
  const line = coordinates.map(({ x, y }) => `${x},${y}`).join(" ");
  const dateLabel = (value: string) => new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });

  return (
    <article className="typing-trend-card">
      <div className="typing-trend-card-heading"><h3>{title}</h3><span>{points.length} data points</span></div>
      <svg className="typing-trend-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title} trend from ${dateLabel(points[0].completedAt)} to ${dateLabel(points[points.length - 1].completedAt)}`}>
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const y = top + plotHeight * fraction;
          const label = Math.round(maximum * (1 - fraction));
          return <g key={fraction}><line x1={left} y1={y} x2={width - right} y2={y} className="typing-trend-gridline" /><text x={left - 7} y={y + 3} textAnchor="end" className="typing-trend-axis-label">{label}</text></g>;
        })}
        {coordinates.length > 1 && <polyline points={line} className="typing-trend-line" />}
        {coordinates.map(({ x, y, session }) => <circle key={session.id} cx={x} cy={y} r="3.5" className="typing-trend-point"><title>{`${dateLabel(session.completedAt)} · ${session[field]} ${unit} · ${session.accuracy}% accuracy · ${session.elapsedSeconds}s`}</title></circle>)}
      </svg>
      <div className="typing-trend-dates"><span>{dateLabel(points[0].completedAt)}</span><span>{dateLabel(points[points.length - 1].completedAt)}</span></div>
    </article>
  );
}

function DailyTypingPracticeChart({ sessions }: { sessions: TypingSessionRecord[] }) {
  const days = summarizeDailyPractice(sessions);
  const maximum = Math.max(60, ...days.map((day) => day.seconds));
  return (
    <article className="typing-trend-card daily-practice-chart">
      <div className="typing-trend-card-heading"><h3>Daily practice time</h3><span>{days.length} active days shown</span></div>
      <div className="daily-practice-bars" role="list" aria-label="Typing practice duration by active day">
        {days.map((day) => {
          const date = new Date(`${day.date}T12:00:00`);
          const minutes = Math.round(day.seconds / 60);
          return <div className="daily-practice-bar-item" role="listitem" key={day.date} aria-label={`${date.toLocaleDateString()}: ${minutes} minutes across ${day.sessions} sessions`} title={`${date.toLocaleDateString()} · ${minutes} min · ${day.sessions} session${day.sessions === 1 ? "" : "s"}`}>
            <div className="daily-practice-bar-track"><span className="daily-practice-bar" style={{ height: `${Math.max(4, Math.round(day.seconds / maximum * 76))}px` }} /></div>
            <span className="daily-practice-bar-date">{date.toLocaleDateString(undefined, { month: "numeric", day: "numeric" })}</span>
          </div>;
        })}
      </div>
      <p className="daily-practice-caption">Shows up to the last 30 days with saved practice. Empty days are omitted.</p>
    </article>
  );
}

function Progress() {
  const { user } = useAuth();
  const sessions = useAppStore((s) => s.sessions);
  const gameProgress = useAppStore((s) => s.gameProgress);
  const clearSessions = useAppStore((s) => s.clearSessions);
  const [typingHistory, setTypingHistory] = useState<TypingSessionRecord[]>(getTypingHistory);
  const [range, setRange] = useState<AnalyticsRange>("30");

  useEffect(() => {
    const refreshHistory = () => setTypingHistory(getTypingHistory());
    window.addEventListener("typing-platform-history-updated", refreshHistory);
    window.addEventListener("typeforge-account-scope-changed", refreshHistory);
    window.addEventListener("storage", refreshHistory);
    return () => {
      window.removeEventListener("typing-platform-history-updated", refreshHistory);
      window.removeEventListener("typeforge-account-scope-changed", refreshHistory);
      window.removeEventListener("storage", refreshHistory);
    };
  }, []);

  const rangedHistory = useMemo(() => filterTypingSessions(typingHistory, range), [typingHistory, range]);
  const summary = useMemo(() => summarizeTypingSessions(rangedHistory), [rangedHistory]);
  const currentStreak = useMemo(() => calculateCurrentPracticeStreak(typingHistory), [typingHistory]);

  return (
    <>
      <SectionHeading
        eyebrow="YOUR DATA / 05"
        title="Progress & Analytics"
        description="Review your saved typing sessions and use the results to plan your next practice."
      />

      <div className="stats-grid progress-stats">
        <StatCard
          icon={<Zap size={19} />}
          label="Current WPM"
          value={`${summary.currentWpm}`}
          unit=""
          note={summary.sessions ? "Most recent session in this range" : "Complete a typing session"}
        />

        <StatCard
          icon={<Trophy size={19} />}
          label="Best WPM"
          value={`${summary.bestWpm}`}
          unit=""
          note={`${summary.sessions} sessions in range`}
        />

        <StatCard
          icon={<Target size={19} />}
          label="Average accuracy"
          value={`${summary.averageAccuracy}`}
          unit="%"
          note="Across saved typing sessions"
        />

        <StatCard
          icon={<Clock3 size={19} />}
          label="Practice time"
          value={`${Math.round(summary.totalSeconds / 60)}`}
          unit="min"
          note="Recorded typing time in range"
        />

        <StatCard
          icon={<Flame size={19} />}
          label="Current streak"
          value={`${currentStreak}`}
          unit="days"
          note="Consecutive days including yesterday"
        />
      </div>

      <section className="panel typing-analytics-panel" aria-labelledby="typing-analytics-title">
        <div className="typing-analytics-heading">
          <div><div className="panel-title">SAVED TYPING RECORDS</div><h2 id="typing-analytics-title">Typing trends</h2><p>Explore actual session speed and accuracy across your selected date range.</p></div>
          <div className="analytics-range" role="group" aria-label="Analytics date range">
            {([{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }, { value: "all", label: "All time" }] as const).map((item) => <button type="button" key={item.value} aria-pressed={range === item.value} className={range === item.value ? "analytics-range-active" : ""} onClick={() => setRange(item.value)}>{item.label}</button>)}
          </div>
        </div>
        {!rangedHistory.length ? (
          <div className="analytics-empty-state"><BarChart3 size={22} /><p>No saved typing sessions in this date range yet.</p></div>
        ) : (
          <>
            <div className="typing-trend-grid">
              <TypingTrendChart title="Net WPM" unit="WPM" sessions={rangedHistory} field="netWpm" />
              <TypingTrendChart title="Accuracy" unit="%" sessions={rangedHistory} field="accuracy" />
              <DailyTypingPracticeChart sessions={rangedHistory} />
            </div>
            <div className="typing-analytics-summary">
              <div><span>English average</span><strong>{summary.english.averageWpm} WPM</strong><small>{summary.english.sessions} sessions · {summary.english.averageAccuracy}% average accuracy</small></div>
              <div><span>Hindi average</span><strong>{summary.hindi.averageWpm} WPM</strong><small>{summary.hindi.sessions} sessions · {summary.hindi.averageAccuracy}% average accuracy</small></div>
              <div><span>Correct characters</span><strong>{summary.correctCharacters.toLocaleString()}</strong><small>{summary.incorrectCharacters.toLocaleString()} incorrect characters recorded</small></div>
            </div>
          </>
        )}
      </section>

      <div className="panel history-panel">
        <div className="history-heading">
          <div>
            <div className="panel-title">RECENT SESSIONS</div>
            <p>Your most recent saved practice tests</p>
          </div>

          {(sessions.length > 0 || typingHistory.length > 0) && (
            <button
              className="danger-button"
              onClick={() => {
                if (
                  window.confirm(
                    "Delete local typing sessions and unsent typing-session sync items from this device? Synced account records on the server are not deleted."
                  )
                ) {
                  clearSessions();
                  clearTypingHistory();
                  void clearPendingSyncOperationsOfKind(user?.id ?? "guest", "typing-session");
                  setTypingHistory([]);
                  window.dispatchEvent(new CustomEvent("typing-platform-history-updated", { detail: { saved: false } }));
                }
              }}
            >
              Clear history
            </button>
          )}
        </div>

        {sessions.length === 0 && typingHistory.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <BarChart3 size={26} />
            </div>
            <h3>Your progress starts here</h3>
            <p>
              Complete a typing test to see your first saved session
              and performance metrics.
            </p>
            <NavLink to="/practice" className="primary-button">
              Start first test <ArrowRight size={16} />
            </NavLink>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="history-table">
              <thead>
                <tr>
                  <th>DATE</th>
                  <th>SPEED</th>
                  <th>ACCURACY</th>
                  <th>DURATION</th>
                </tr>
              </thead>

              <tbody>
                {typingHistory.map((session) => (
                  <tr key={session.id}>
                    <td>{new Date(session.completedAt).toLocaleString()}</td>
                    <td>
                      <strong>{session.netWpm} WPM</strong>
                    </td>
                    <td>{session.accuracy}%</td>
                    <td>{session.elapsedSeconds}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <section className="game-analytics-section" aria-labelledby="game-analytics-title">
        <div className="admin-section-head"><div><div className="eyebrow">GAME ANALYTICS</div><h2 id="game-analytics-title">Your next levels</h2></div><NavLink to="/games" className="secondary-button">Open games <ArrowRight size={14} /></NavLink></div>
        <div className="game-analytics-grid">{GAME_INTEGRATIONS.map(({ definition }) => {
          const record = gameProgress[definition.id];
          const skill = getGameSkillSnapshot(definition.id);
          const recommendation = recommendNextGameChallenge(skill, record);
          return <article className="panel game-analytics-card" key={definition.id}>
            <div><span className="game-analytics-name">{definition.name}</span><strong>Level {recommendation.level} · {recommendation.tier}</strong><small>{skill.sessions ? `${skill.sessions} saved runs · ${skill.averageWpm} WPM · ${skill.averageAccuracy}% accuracy` : "Ready for a first run"}</small><small className="game-analytics-focus">{recommendation.focus}</small></div>
            <div className="game-analytics-metrics"><span>{record?.totalXP ?? 0} XP</span><span>Best score {record?.bestScore ?? 0}</span></div>
            <NavLink to={`/games/${definition.id}`} aria-label={`Continue ${definition.name} at recommended level ${recommendation.level}`}><ArrowRight size={15} /></NavLink>
          </article>;
        })}</div>
      </section>

      <p className="small-muted privacy-note">
        Practice remains available offline. Signed-in session, lesson, and game progress syncs through an account-scoped queue when the connection returns.
      </p>
    </>
  );
}

function SettingsPage() {
  const { user } = useAuth();
  const clearSessions = useAppStore((s) => s.clearSessions);
  const [typingHistory, setTypingHistory] = useState<TypingSessionRecord[]>(getTypingHistory);
  const [theme, setTheme] = useThemePreference();

  useEffect(() => {
    const refreshHistory = () => setTypingHistory(getTypingHistory());
    window.addEventListener("typing-platform-history-updated", refreshHistory);
    window.addEventListener("typeforge-account-scope-changed", refreshHistory);
    window.addEventListener("storage", refreshHistory);
    return () => {
      window.removeEventListener("typing-platform-history-updated", refreshHistory);
      window.removeEventListener("typeforge-account-scope-changed", refreshHistory);
      window.removeEventListener("storage", refreshHistory);
    };
  }, []);

  return (
    <>
      <SectionHeading
        eyebrow="PREFERENCES / 06"
        title="Settings"
        description="Review account-scoped progress and the way this device syncs when you are online."
      />

      <div className="settings-grid">
        <div className="panel setting-panel">
          <div className="settings-icon">
            <ShieldCheck size={22} />
          </div>

          <h3>Privacy & data</h3>
          <p>
            Practice works offline and saves on this device. When you sign in, completed sessions, lessons, and game progress are queued for account sync and retained until the server acknowledges them.
          </p>

          <div className="setting-row">
            <span>Saved sessions</span>
            <strong>{typingHistory.length}</strong>
          </div>

          <button
            className="danger-button"
            onClick={() => {
              if (
                  window.confirm(
                  "Delete local typing sessions and unsent typing-session sync items from this device? Synced account records on the server are not deleted."
                )
              ) {
                clearSessions();
                clearTypingHistory();
                void clearPendingSyncOperationsOfKind(user?.id ?? "guest", "typing-session");
                setTypingHistory([]);
                window.dispatchEvent(new CustomEvent("typing-platform-history-updated", { detail: { saved: false } }));
              }
            }}
          >
            Delete local typing sessions
          </button>
        </div>

        <div className="panel setting-panel">
          <div className="settings-icon">
            <Settings size={22} />
          </div>

          <h3>Platform configuration</h3>
          <p>
            Secure sign-in, admin tools, shared feedback, and account sync need a server and database. Practice and games remain available without a subscription.
          </p>

          <div className="setting-row">
            <span>Current interface</span>
            <strong>English</strong>
          </div>

          <div className="setting-row">
            <span>App stage</span>
            <strong>Offline-ready shell</strong>
          </div>
        </div>

        <div className="panel setting-panel theme-setting-panel">
          <div className="settings-icon"><Sparkles size={22} /></div>
          <h3>Appearance</h3>
          <p>Choose a light or dark workspace, or follow your device setting.</p>
          <label className="setting-row theme-setting-row">
            <span>Theme</span>
            <select aria-label="Theme" value={theme} onChange={(event) => setTheme(event.target.value as "light" | "dark" | "system")}>
              <option value="system">Use device setting</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
        </div>
      </div>
    </>
  );
}

function NotFound() {
  return (
    <div className="empty-state page-not-found">
      <div className="empty-icon">
        <Code2 size={26} />
      </div>

      <h2>Page not found</h2>
      <p>This route does not exist in the current version.</p>

      <NavLink to="/" className="primary-button">
        Back to dashboard <ArrowRight size={16} />
      </NavLink>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </BrowserRouter>
  );
}
