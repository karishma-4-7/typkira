
import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  BrowserRouter,
  Navigate,
  NavLink,
  Route,
  Routes,
  useNavigate,
  useParams,
  useLocation,
} from "react-router-dom";
import { navigateBackOrFallback } from "./components/backNavigation";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  ChevronRight,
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
import { GAME_INTEGRATIONS, getGameIntegration } from "./features/games/gameRegistry";
import { persistActiveAccountSnapshot, switchLocalDataScope, useAppStore, type GameProgressState } from "./app/store";
import { acknowledgeSyncOperations, clearPendingSyncOperationsOfKind, deferSyncOperations, enqueueAccountSyncOperation, listPendingSyncOperations } from "./app/offlineSyncQueue";
import { api, jsonBody } from "./api/client";
import { AuthProvider } from "./features/account/AuthContext";
import { useAuth } from "./features/account/useAuth";
import { AuthGate } from "./components/AuthGate";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { getLessonProgress, saveLessonProgress } from "./features/typing/history/typingLessonProgress";
import { clearTypingHistory, getTypingHistory, mergeTypingHistory, type TypingSessionRecord } from "./features/typing/history/typingHistory";
const AccountSettingsPage = lazy(() => import("./features/account/AccountPages").then((module) => ({ default: module.AccountSettingsPage })));
const AuthPage = lazy(() => import("./features/account/AccountPages").then((module) => ({ default: module.AuthPage })));
const AdminPage = lazy(() => import("./features/account/AdminPage"));
const LeaderboardPage = lazy(() => import("./features/account/LeaderboardPage"));
const AnalyticsDashboard = lazy(() => import("./features/account/AnalyticsDashboard"));
import { UserAvatar } from "./features/account/avatars";
import { OnboardingModal } from "./features/account/OnboardingModal";
import { checkAndSendDailyReminders } from "./app/notifications";
import { readDailyGoalSnapshot, saveDailyGoalMinutes, syncDailyGoalFromHistory, DAILY_GOAL_EVENT, type DailyGoalSnapshot } from "./features/typing/dailyGoal";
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
  { label: "Games", path: "/games", icon: Gamepad2 },
  { label: "Live Arena", path: "/arena", icon: UsersRound },
  { label: "Exam Centre", path: "/exams", icon: GraduationCap },
  { label: "Leaderboards", path: "/leaderboard", icon: Trophy },
  { label: "Analytics", path: "/progress", icon: BarChart3 },
];

const ANNOUNCEMENTS_CACHE_KEY = "typkira_cached_announcements_v1";

function readCachedAnnouncements(): SiteNotice[] {
  try {
    const raw = window.localStorage.getItem(ANNOUNCEMENTS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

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
  const location = useLocation();
  const isGameRoute = /^\/games\/[^/]+\/?$/u.test(location.pathname);
  const { user, setUser } = useAuth();
  const userId = user?.id;
  const sessions = useAppStore((s) => s.sessions);
  const gameProgress = useAppStore((s) => s.gameProgress);
  const [syncState, setSyncState] = useState<{ owner: string; status: string }>({ owner: "", status: "local" });
  const [announcements, setAnnouncements] = useState<SiteNotice[]>(readCachedAnnouncements);
  const [dismissedAnnouncements, setDismissedAnnouncements] = useState<string[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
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
    const loadAnnouncements = () => {
      if (!navigator.onLine) return;
      api<{ announcements: SiteNotice[] }>("/api/public/config")
        .then((result) => {
          if (!alive) return;
          setAnnouncements(result.announcements);
          try {
            window.localStorage.setItem(ANNOUNCEMENTS_CACHE_KEY, JSON.stringify(result.announcements));
          } catch { /* ignore storage quota */ }
        })
        .catch(() => { /* keep last online cached announcements when offline */ });
    };
    loadAnnouncements();
    window.addEventListener("online", loadAnnouncements);
    return () => {
      alive = false;
      window.removeEventListener("online", loadAnnouncements);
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
    const syncFromHistory = () => {
      const history = getTypingHistory();
      setDailyGoal(syncDailyGoalFromHistory(history.map((item) => ({ date: item.completedAt, duration: item.elapsedSeconds }))));
    };
    syncFromHistory();
    window.addEventListener(DAILY_GOAL_EVENT, refreshGoal);
    window.addEventListener("typing-platform-history-updated", syncFromHistory);
    window.addEventListener("storage", refreshGoal);
    return () => {
      window.removeEventListener(DAILY_GOAL_EVENT, refreshGoal);
      window.removeEventListener("typing-platform-history-updated", syncFromHistory);
      window.removeEventListener("storage", refreshGoal);
    };
  }, [userId]);

  useEffect(() => {
    void checkAndSendDailyReminders(streak);
    const interval = window.setInterval(() => {
      void checkAndSendDailyReminders(streak);
    }, 5 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [streak]);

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
            {(!browserOnline || backendOnline === false) && (
              <div className={`sync-status sync-status-${syncTone}`} role="status" aria-live="polite" title="Offline — progress saves locally and syncs automatically when reconnected">
                <span className="sync-status-dot" aria-hidden="true" />
                <span>Offline</span>
              </div>
            )}

            <div className="streak-pill" title={`${streak} day typing streak`}>
              <Flame size={16} />
              <strong>{streak}</strong>
              <span>day streak</span>
            </div>

            <PWAInstallButton />

            <div className="tf-notify-wrap">
              <button
                type="button"
                className="topbar-icon-link tf-notify-btn"
                aria-label="Notifications"
                title="Notifications"
                onClick={() => setNotificationsOpen((prev) => !prev)}
              >
                <Bell size={18} />
                {announcements.filter((item) => item.active && !dismissedAnnouncements.includes(item.id)).length > 0 && (
                  <span className="tf-notify-count">
                    {announcements.filter((item) => item.active && !dismissedAnnouncements.includes(item.id)).length}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="tf-notify-popover" role="dialog" aria-label="Notifications">
                  <div className="tf-notify-popover-head">
                    <strong>Notifications</strong>
                    <button type="button" onClick={() => setNotificationsOpen(false)} aria-label="Close notifications"><X size={14} /></button>
                  </div>
                  <div className="tf-notify-item">
                    <strong>Daily Goal</strong>
                    <p>
                      {Math.floor(dailyGoal.practiceSeconds / 60)} / {dailyGoal.goalMinutes} min practiced today
                      {dailyGoal.practiceSeconds >= dailyGoal.goalMinutes * 60 ? " · Completed!" : ""}
                    </p>
                  </div>
                  <div className="tf-notify-item">
                    <strong>Typing Streak</strong>
                    <p>{streak > 0 ? `${streak} day streak active` : "Start a session today to begin your streak."}</p>
                  </div>
                  {announcements.filter((item) => item.active).slice(0, 4).map((item) => (
                    <div className={`tf-notify-item level-${item.level}`} key={item.id}>
                      <strong>{item.title}</strong>
                      <p>{item.message}</p>
                    </div>
                  ))}
                  <NavLink to="/account" className="tf-notify-settings-link" onClick={() => setNotificationsOpen(false)}>
                    Manage reminder alerts
                  </NavLink>
                </div>
              )}
            </div>

            <NavLink to="/settings" className="topbar-icon-link" aria-label="Settings" title="Settings" onClick={() => setMobileMenu(false)}>
              <Settings size={18} />
            </NavLink>

            <NavLink to="/account" className="account-top-link" title={user?.email || "Sign in"}>
              <UserAvatar avatarUrl={user?.avatarUrl} name={user?.displayName || "Typkira"} size={30} />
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

            <Route path="/progress" element={<AnalyticsDashboard />} />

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
          {user && !user.onboardingCompleted && !onboardingDismissed && (
            <OnboardingModal
              open
              initialUser={user}
              onSkip={() => setOnboardingDismissed(true)}
              onComplete={(updated) => {
                setUser(updated);
                setOnboardingDismissed(true);
              }}
            />
          )}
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
          <h1>
            Turn every keystroke
            <br />
            into <span>progress.</span>
          </h1>

          <p>
            Practise with purpose. Build accuracy, improve speed, and prepare for exams.
          </p>

          <div className="hero-actions">
            <NavLink to="/practice" className="primary-button">
              Start typing <ArrowRight size={17} />
            </NavLink>

            <NavLink to="/games" className="secondary-button">
              Explore games
            </NavLink>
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
              ? "Across completed sessions"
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
              ? "Across completed sessions"
              : "Precision first"
          }
        />

        <StatCard
          icon={<Activity size={19} />}
          label="Practice sessions"
          value={`${sessions.length}`}
          unit=""
          note={sessions.length ? "Total completed" : "No sessions yet"}
        />

        <StatCard
          icon={<Trophy size={19} />}
          label="Mastery level"
          value={`${masteryLevel}`}
          unit=""
          note={`${totalXP} XP earned`}
        />
      </div>

      <LeaderboardPage compact />

      <div className="section-row lower-heading">
        <div>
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
  const { user } = useAuth();
  const progressByGame = useAppStore((state) => state.gameProgress);

  return (
    <>
      <SectionHeading
        eyebrow="GAMES & ARENA"
        title="Games & Arena"
        description={user ? "Play a typing game or join a live race." : "Sign in to play typing games or join a live race."}
      />

      {!user && (
        <div className="games-signin-strip" role="status">
          <span>Sign in is required to play games and save your score.</span>
          <NavLink className="primary-button" to="/account?returnTo=%2Fgames">
            <LogIn size={15} /> Sign in
          </NavLink>
        </div>
      )}

      <div className="games-banner">
        <div className="games-banner-icon">
          <UsersRound size={25} />
        </div>

        <div className="games-arena-copy">
          <div className="eyebrow">LIVE TYPING ARENA</div>
          <h2>Real-time live typing races</h2>
          <p>Join open SSC, Railway, UP Police, and High Court race rooms or create a private room code to race with live tracks, WPM, and accuracy standings.</p>
        </div>

        <NavLink className="secondary-button games-arena-link" to="/arena">
          Open Live Arena <ArrowRight size={15} />
        </NavLink>
      </div>

      <div className="section-row">
        <div>
          <h2>Solo game library</h2>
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
            const target = user ? `/games/${definition.id}` : `/account?returnTo=${encodeURIComponent(`/games/${definition.id}`)}`;
            return (
              <div className="game-card game-integrated-card" key={definition.id}>
                <NavLink to={target} className="game-art" aria-label={`Play ${definition.name}`}>
                  <img src={definition.artworkUrl} alt={`${definition.name} game artwork`} loading="lazy" />
                  <span className="game-art-play">
                    {user ? <><Gamepad2 size={25} /> PLAY</> : <><LogIn size={20} /> SIGN IN</>}
                  </span>
                </NavLink>
                <div className="game-card-body">
                  <h3>{definition.name}</h3>
                  <p>{definition.description}</p>
                  <div className="game-card-bottom">
                    <span>{user ? `Level ${progress?.currentLevel ?? 1}` : "Sign in to play"}</span>
                    <NavLink to={target} className="round-arrow" aria-label={`Open ${definition.name}`}>
                      <ArrowRight size={16} />
                    </NavLink>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function GameRunner() {
  const { gameId = "" } = useParams();
  const navigate = useNavigate();
  const runnerRef = useRef<HTMLElement>(null);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [fullscreenProblem, setFullscreenProblem] = useState("");
  const integration = useMemo(() => getGameIntegration(gameId, retryAttempt), [gameId, retryAttempt]);
  const progress = useAppStore((state) => state.gameProgress[gameId]);
  const recordGameProgress = useAppStore((state) => state.recordGameProgress);
  const { user, loading: authLoading } = useAuth();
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
  if (authLoading) return <div className="panel game-loading" role="status"><Gamepad2 size={20} /> Checking your account…</div>;
  if (!user) {
    return (
      <AuthGate
        title={`Sign in to play ${integration.definition.name}`}
        description="Create a free account or sign in to play typing games, earn XP, and appear on the leaderboard."
        backTo="/games"
        backLabel="Back to games library"
      />
    );
  }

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
      <button type="button" className="game-exit-button" onClick={() => navigateBackOrFallback(navigate, "/games")}><ArrowLeft size={16} /> Back</button>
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

function SettingsPage() {
  const { user } = useAuth();
  const clearSessions = useAppStore((s) => s.clearSessions);
  const [typingHistory, setTypingHistory] = useState<TypingSessionRecord[]>(getTypingHistory);
  const [confirmClear, setConfirmClear] = useState(false);
  const [theme, setTheme] = useThemePreference();
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncingNow, setSyncingNow] = useState(false);
  const [syncNote, setSyncNote] = useState("");

  const ownerKey = user?.id ?? "guest";

  const refreshPending = useCallback(async () => {
    try {
      const pending = await listPendingSyncOperations(ownerKey);
      setPendingCount(pending.length);
    } catch {
      setPendingCount(0);
    }
  }, [ownerKey]);

  useEffect(() => {
    let alive = true;
    const loadPending = () => {
      listPendingSyncOperations(ownerKey)
        .then((pending) => { if (alive) setPendingCount(pending.length); })
        .catch(() => { if (alive) setPendingCount(0); });
    };
    const refreshHistory = () => setTypingHistory(getTypingHistory());
    const onOnline = () => { setIsOnline(true); loadPending(); };
    const onOffline = () => setIsOnline(false);
    loadPending();
    window.addEventListener("typing-platform-history-updated", refreshHistory);
    window.addEventListener("typeforge-account-scope-changed", refreshHistory);
    window.addEventListener("storage", refreshHistory);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      alive = false;
      window.removeEventListener("typing-platform-history-updated", refreshHistory);
      window.removeEventListener("typeforge-account-scope-changed", refreshHistory);
      window.removeEventListener("storage", refreshHistory);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [ownerKey]);

  async function syncNow() {
    if (!user) { setSyncNote("Sign in to sync your saved progress online."); return; }
    if (!navigator.onLine) { setSyncNote("You are offline. Changes will sync automatically when internet returns."); return; }
    setSyncingNow(true);
    setSyncNote("");
    try {
      const pending = await listPendingSyncOperations(user.id);
      if (pending.length) {
        const response = await api<{ acknowledgedOperationIds: string[] }>("/api/sync", {
          method: "POST",
          body: jsonBody({ operations: pending.map(({ id, kind, payload, createdAt }) => ({ id, kind, payload, createdAt })) }),
        });
        await acknowledgeSyncOperations(user.id, response.acknowledgedOperationIds ?? []);
      }
      window.dispatchEvent(new Event("online"));
      await refreshPending();
      setSyncNote("All saved progress is synced with your account.");
    } catch {
      setSyncNote("Could not reach the server right now. Your offline data is safe on this device.");
    } finally {
      setSyncingNow(false);
    }
  }

  return (
    <>
      <SectionHeading
        eyebrow="PREFERENCES"
        title="Settings"
        description="Manage appearance, offline sync, and saved local typing data."
      />

      <div className="settings-grid">
        <div className="panel setting-panel theme-setting-panel">
          <div className="settings-icon"><Sparkles size={22} /></div>
          <h3>Appearance</h3>
          <p>Switch between light and dark theme, or match your device.</p>
          <label className="setting-row theme-setting-row">
            <span>Theme</span>
            <select aria-label="Theme" value={theme} onChange={(event) => setTheme(event.target.value as "light" | "dark" | "system")}>
              <option value="system">Device default</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
        </div>

        <div className="panel setting-panel">
          <div className="settings-icon">
            <RefreshCw size={22} />
          </div>

          <h3>Offline sync</h3>
          <p>
            When offline, your last online data stays visible and new practice saves locally. Reconnecting uploads everything automatically.
          </p>

          <div className="setting-row">
            <span>Connection</span>
            <strong>{isOnline ? "Online" : "Offline"}</strong>
          </div>

          <div className="setting-row">
            <span>Pending uploads</span>
            <strong>{pendingCount}</strong>
          </div>

          {syncNote && <p style={{ fontSize: "11px", margin: 0 }}>{syncNote}</p>}

          <button className="secondary-button" disabled={syncingNow || !isOnline} onClick={() => void syncNow()}>
            <RefreshCw size={14} /> {syncingNow ? "Syncing…" : "Sync now"}
          </button>
        </div>

        <PWAInstallButton variant="card" />

        <div className="panel setting-panel">
          <div className="settings-icon">
            <ShieldCheck size={22} />
          </div>

          <h3>Privacy &amp; data</h3>
          <p>
            Typing sessions and game scores are stored on this device and linked to your account when signed in.
          </p>

          <div className="setting-row">
            <span>Saved local sessions</span>
            <strong>{typingHistory.length}</strong>
          </div>

          {confirmClear ? (
            <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <button
                className="danger-button"
                onClick={() => {
                  setConfirmClear(false);
                  clearSessions();
                  clearTypingHistory();
                  void clearPendingSyncOperationsOfKind(user?.id ?? "guest", "typing-session");
                  setTypingHistory([]);
                  void refreshPending();
                  window.dispatchEvent(new CustomEvent("typing-platform-history-updated", { detail: { saved: false } }));
                }}
              >
                Confirm delete
              </button>
              <button className="secondary-button" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button className="danger-button" onClick={() => setConfirmClear(true)}>
              Clear local sessions
            </button>
          )}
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
