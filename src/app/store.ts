import { create } from "zustand";
import { persist } from "zustand/middleware";
import { migrateLocalRecords } from "./localDataScope";

export type GameProgressState = {
  currentLevel: number;
  highestLevel: number;
  totalXP: number;
  bestScore: number;
  completedLevels: number[];
  processedEventIds: string[];
  updatedAt: string;
};

export type GameProgressEvent = {
  eventId: string;
  currentLevel?: number;
  completedLevel?: number;
  xpEarned?: number;
  score?: number;
};

function safeCount(value: number | undefined): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value ?? 0)) : 0;
}

export type TypingSession = {
  id?: string;
  date: string;
  wpm: number;
  accuracy: number;
  duration: number;
};

type AppState = {
  sessions: TypingSession[];
  gameProgress: Record<string, GameProgressState>;
  recordSession: (session: TypingSession) => void;
  recordGameProgress: (gameId: string, event: GameProgressEvent) => void;
  clearSessions: () => void;
  mergeRemoteData: (sessions: TypingSession[], gameProgress: Record<string, GameProgressState>) => void;
};

const accountOwnerKey = "typing-platform-progress-owner";
const accountDataPrefix = "typing-platform-account-progress:";

function saveAccountSnapshot(owner: string, sessions: TypingSession[], gameProgress: Record<string, GameProgressState>) {
  try {
    localStorage.setItem(`${accountDataPrefix}${owner}`, JSON.stringify({ sessions, gameProgress }));
  } catch {
    // Browser storage limits should not block local practice.
  }
}

function readAccountSnapshot(owner: string) {
  try {
    const raw = localStorage.getItem(`${accountDataPrefix}${owner}`);
    if (!raw) return { sessions: [] as TypingSession[], gameProgress: {} as Record<string, GameProgressState> };
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      gameProgress: parsed.gameProgress && typeof parsed.gameProgress === "object" ? parsed.gameProgress : {},
    };
  } catch {
    return { sessions: [] as TypingSession[], gameProgress: {} as Record<string, GameProgressState> };
  }
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      sessions: [],
      gameProgress: {},
      recordSession: (session) =>
        set((state) => {
          const identifiedSession = {
            ...session,
            id: session.id || (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`),
          };
          if (state.sessions.some((item) => item.id === identifiedSession.id)) {
            return state;
          }

          return { sessions: [identifiedSession, ...state.sessions].slice(0, 500) };
        }),
      recordGameProgress: (gameId, event) =>
        set((state) => {
          if (!gameId.trim() || !event.eventId.trim()) return state;

          const previous = state.gameProgress[gameId] ?? {
            currentLevel: 1,
            highestLevel: 0,
            totalXP: 0,
            bestScore: 0,
            completedLevels: [],
            processedEventIds: [],
            updatedAt: new Date().toISOString(),
          };
          if (previous.processedEventIds.includes(event.eventId)) return state;

          const completedLevel = safeCount(event.completedLevel);
          const completedLevels = completedLevel > 0
            ? [...new Set([...previous.completedLevels, completedLevel])].sort((a, b) => a - b)
            : previous.completedLevels;
          const requestedLevel = safeCount(event.currentLevel);
          const currentLevel = requestedLevel > 0
            ? requestedLevel
            : completedLevel > 0
              ? completedLevel + 1
              : previous.currentLevel;

          return {
            gameProgress: {
              ...state.gameProgress,
              [gameId]: {
                currentLevel,
                highestLevel: Math.max(previous.highestLevel, ...completedLevels, currentLevel),
                totalXP: previous.totalXP + safeCount(event.xpEarned),
                bestScore: Math.max(previous.bestScore, safeCount(event.score)),
                completedLevels,
                processedEventIds: [...previous.processedEventIds, event.eventId].slice(-500),
                updatedAt: new Date().toISOString(),
              },
            },
          };
        }),
      clearSessions: () => set({ sessions: [] }),
      mergeRemoteData: (remoteSessions, remoteGames) =>
        set((state) => {
          const mergedSessions = new Map<string, TypingSession>();
          for (const session of [...remoteSessions, ...state.sessions]) {
            const key = session.id || `${session.date}|${session.wpm}|${session.accuracy}|${session.duration}`;
            if (!mergedSessions.has(key)) mergedSessions.set(key, { ...session, id: key });
          }

          const gameIds = new Set([...Object.keys(state.gameProgress), ...Object.keys(remoteGames)]);
          const mergedGames: Record<string, GameProgressState> = {};
          for (const gameId of gameIds) {
            const local = state.gameProgress[gameId];
            const remote = remoteGames[gameId];
            if (!local) { mergedGames[gameId] = remote; continue; }
            if (!remote) { mergedGames[gameId] = local; continue; }
            mergedGames[gameId] = {
              currentLevel: Math.max(local.currentLevel, remote.currentLevel),
              highestLevel: Math.max(local.highestLevel, remote.highestLevel),
              totalXP: Math.max(local.totalXP, remote.totalXP),
              bestScore: Math.max(local.bestScore, remote.bestScore),
              completedLevels: [...new Set([...local.completedLevels, ...remote.completedLevels])].sort((a, b) => a - b),
              processedEventIds: [...new Set([...local.processedEventIds, ...remote.processedEventIds])].slice(-500),
              updatedAt: local.updatedAt > remote.updatedAt ? local.updatedAt : remote.updatedAt,
            };
          }
          return {
            sessions: [...mergedSessions.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 500),
            gameProgress: mergedGames,
          };
        }),
    }),
    { name: "typing-platform-progress" }
  )
);

export function switchLocalDataScope(userId: string | null) {
  if (typeof window === "undefined") return;
  const nextOwner = userId || "guest";
  try {
    const currentOwner = localStorage.getItem(accountOwnerKey) || "guest";
    if (currentOwner === nextOwner) return;
    if (nextOwner !== "guest" && currentOwner === "guest") migrateLocalRecords(currentOwner, nextOwner);
    const current = useAppStore.getState();
    saveAccountSnapshot(currentOwner, current.sessions, current.gameProgress);
    const savedNext = localStorage.getItem(`${accountDataPrefix}${nextOwner}`);
    if (nextOwner !== "guest" && currentOwner === "guest") {
      if (!savedNext) saveAccountSnapshot(nextOwner, current.sessions, current.gameProgress);
      saveAccountSnapshot("guest", [], {});
    }
    const data = readAccountSnapshot(nextOwner);
    useAppStore.setState({ sessions: data.sessions, gameProgress: data.gameProgress });
    localStorage.setItem(accountOwnerKey, nextOwner);
    window.dispatchEvent(new Event("typeforge-account-scope-changed"));
  } catch {
    // Keep existing progress visible when browser storage is unavailable.
  }
}

export function persistActiveAccountSnapshot(userId: string | null) {
  if (typeof window === "undefined") return;
  const owner = userId || "guest";
  const state = useAppStore.getState();
  saveAccountSnapshot(owner, state.sessions, state.gameProgress);
}
