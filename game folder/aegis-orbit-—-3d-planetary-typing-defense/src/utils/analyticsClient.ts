import { getScopedGameItem, setScopedGameItem, removeScopedGameItem } from '../../../../src/app/gameStorage';
import { AnalyticsSummary, SessionRecord } from '../types/game';
import { computeAnalyticsSummary, sanitizeSessionRecord } from './analyticsCore';

const LOCAL_SESSIONS_KEY = 'aegis_orbit_analytics_sessions_v1';
const PENDING_SYNC_KEY = 'aegis_orbit_analytics_pending_v1';
const MAX_LOCAL_SESSIONS = 200;

function readLocalSessions(): SessionRecord[] {
  try {
    const raw = getScopedGameItem(LOCAL_SESSIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: SessionRecord[] = [];
    for (const item of parsed) {
      const clean = sanitizeSessionRecord(item);
      if (clean) valid.push(clean);
    }
    return valid.slice(-MAX_LOCAL_SESSIONS);
  } catch {
    return [];
  }
}

function writeLocalSessions(sessions: SessionRecord[]): void {
  try {
    const trimmed = sessions
      .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
      .slice(-MAX_LOCAL_SESSIONS);
    setScopedGameItem(LOCAL_SESSIONS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

function upsertLocalSession(session: SessionRecord): SessionRecord[] {
  const existing = readLocalSessions();
  const byId = new Map<string, SessionRecord>();
  for (const s of existing) byId.set(s.id, s);
  byId.set(session.id, session);
  const next = Array.from(byId.values())
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .slice(-MAX_LOCAL_SESSIONS);
  writeLocalSessions(next);
  return next;
}

function readPendingQueue(): SessionRecord[] {
  try {
    const raw = getScopedGameItem(PENDING_SYNC_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: SessionRecord[] = [];
    for (const item of parsed) {
      const clean = sanitizeSessionRecord(item);
      if (clean) valid.push(clean);
    }
    return valid;
  } catch {
    return [];
  }
}

function writePendingQueue(sessions: SessionRecord[]): void {
  try {
    if (sessions.length === 0) {
      removeScopedGameItem(PENDING_SYNC_KEY);
      return;
    }
    setScopedGameItem(PENDING_SYNC_KEY, JSON.stringify(sessions.slice(-50)));
  } catch {
    // ignore
  }
}

function queuePendingSession(session: SessionRecord): void {
  const existing = readPendingQueue();
  const byId = new Map<string, SessionRecord>();
  for (const s of existing) byId.set(s.id, s);
  byId.set(session.id, session);
  writePendingQueue(Array.from(byId.values()));
}

export async function syncPendingSessions(): Promise<AnalyticsSummary | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null;
  }
  const pending = readPendingQueue();
  if (pending.length === 0) return null;

  try {
    const res = await fetch('/api/game-analytics/aegis-orbit/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessions: pending }),
    });
    if (!res.ok) return null;
    writePendingQueue([]);
    return computeAnalyticsSummary(readLocalSessions(), 'server');
  } catch {
    return null;
  }
}

export async function saveSessionAnalytics(session: SessionRecord): Promise<AnalyticsSummary> {
  const clean = sanitizeSessionRecord(session);
  if (!clean) {
    return computeAnalyticsSummary(readLocalSessions(), 'local');
  }

  const localSessions = upsertLocalSession(clean);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    queuePendingSession(clean);
    return computeAnalyticsSummary(localSessions, 'local');
  }

  try {
    const res = await fetch('/api/game-analytics/aegis-orbit/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session: clean }),
    });
    if (!res.ok) {
      queuePendingSession(clean);
      return computeAnalyticsSummary(localSessions, 'local');
    }
    // Also flush any older queued offline sessions quietly
    const pending = readPendingQueue().filter((p) => p.id !== clean.id);
    if (pending.length > 0) {
      writePendingQueue(pending);
      const flushed = await syncPendingSessions();
      if (flushed) return flushed;
    }
    return computeAnalyticsSummary(localSessions, 'server');
  } catch {
    queuePendingSession(clean);
    return computeAnalyticsSummary(localSessions, 'local');
  }
}

export async function fetchAnalyticsSummary(): Promise<AnalyticsSummary> {
  const localSessions = readLocalSessions();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return computeAnalyticsSummary(localSessions, 'local');
  }

  try {
    const flushed = await syncPendingSessions();
    if (flushed) return flushed;

    const res = await fetch('/api/game-analytics/aegis-orbit');
    if (!res.ok) {
      return computeAnalyticsSummary(localSessions, 'local');
    }
    const payload = (await res.json()) as { sessions?: unknown };
    const serverSessions = Array.isArray(payload.sessions)
      ? payload.sessions.map(sanitizeSessionRecord).filter((session): session is SessionRecord => Boolean(session))
      : [];
    // If server restarted cleanly with 0 sessions but browser has local sessions, sync them back up
    if (serverSessions.length === 0 && localSessions.length > 0) {
      writePendingQueue(localSessions);
      const synced = await syncPendingSessions();
      if (synced) return synced;
    }
    return computeAnalyticsSummary(serverSessions, 'server');
  } catch {
    return computeAnalyticsSummary(localSessions, 'local');
  }
}

export async function clearAllAnalytics(): Promise<AnalyticsSummary> {
  writeLocalSessions([]);
  writePendingQueue([]);
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const res = await fetch('/api/game-analytics/aegis-orbit', { method: 'DELETE' });
      if (res.ok) {
        return computeAnalyticsSummary([], 'server');
      }
    } catch {
      // ignore offline error
    }
  }
  return computeAnalyticsSummary([], 'local');
}
