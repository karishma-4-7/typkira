import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import type { SessionRecord } from './src/types/game.ts';
import { computeAnalyticsSummary, sanitizeSessionRecord } from './src/utils/analyticsCore.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const ROOT_DIR = path.resolve(process.cwd());
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const ANALYTICS_FILE = path.resolve(DATA_DIR, 'analytics.json');
const MAX_STORED_SESSIONS = 200;

function assertInsideDataDir(targetPath: string): void {
  const resolved = path.resolve(targetPath);
  const rel = path.relative(DATA_DIR, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Invalid storage path');
  }
}

async function readSessionsFromDisk(): Promise<SessionRecord[]> {
  assertInsideDataDir(ANALYTICS_FILE);
  try {
    const raw = await fs.readFile(ANALYTICS_FILE, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: SessionRecord[] = [];
    for (const item of parsed) {
      const clean = sanitizeSessionRecord(item);
      if (clean) valid.push(clean);
    }
    return valid.slice(-MAX_STORED_SESSIONS);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code;
    if (code === 'ENOENT') return [];
    return [];
  }
}

async function writeSessionsToDisk(sessions: SessionRecord[]): Promise<void> {
  assertInsideDataDir(ANALYTICS_FILE);
  await fs.mkdir(DATA_DIR, { recursive: true });
  const trimmed = sessions
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .slice(-MAX_STORED_SESSIONS);
  const tmpPath = path.resolve(DATA_DIR, `analytics.${process.pid}.${Date.now()}.tmp`);
  assertInsideDataDir(tmpPath);
  await fs.writeFile(tmpPath, JSON.stringify(trimmed, null, 2), 'utf8');
  await fs.rename(tmpPath, ANALYTICS_FILE);
}

function upsertSessions(existing: SessionRecord[], incoming: SessionRecord[]): SessionRecord[] {
  const byId = new Map<string, SessionRecord>();
  for (const s of existing) {
    byId.set(s.id, s);
  }
  for (const s of incoming) {
    const prev = byId.get(s.id);
    if (!prev || Date.parse(s.updatedAt) >= Date.parse(prev.updatedAt) || s.score >= prev.score) {
      byId.set(s.id, s);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .slice(-MAX_STORED_SESSIONS);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/analytics', async (_req, res) => {
    try {
      const sessions = await readSessionsFromDisk();
      const summary = computeAnalyticsSummary(sessions, 'server');
      res.json(summary);
    } catch {
      res.status(500).json({ error: 'Unable to load analytics' });
    }
  });

  app.post('/api/analytics/session', async (req, res) => {
    try {
      const clean = sanitizeSessionRecord(req.body);
      if (!clean) {
        res.status(400).json({ error: 'Invalid session payload' });
        return;
      }
      const existing = await readSessionsFromDisk();
      const next = upsertSessions(existing, [clean]);
      await writeSessionsToDisk(next);
      res.json(computeAnalyticsSummary(next, 'server'));
    } catch {
      res.status(500).json({ error: 'Unable to save session analytics' });
    }
  });

  app.post('/api/analytics/sync', async (req, res) => {
    try {
      const rawList = (req.body as { sessions?: unknown } | null)?.sessions;
      if (!Array.isArray(rawList) || rawList.length > 50) {
        res.status(400).json({ error: 'Invalid sync batch' });
        return;
      }
      const incoming: SessionRecord[] = [];
      for (const item of rawList) {
        const clean = sanitizeSessionRecord(item);
        if (!clean) {
          res.status(400).json({ error: 'Invalid session entry in sync batch' });
          return;
        }
        incoming.push(clean);
      }
      const existing = await readSessionsFromDisk();
      const next = upsertSessions(existing, incoming);
      await writeSessionsToDisk(next);
      res.json(computeAnalyticsSummary(next, 'server'));
    } catch {
      res.status(500).json({ error: 'Unable to sync analytics' });
    }
  });

  app.delete('/api/analytics', async (_req, res) => {
    try {
      await writeSessionsToDisk([]);
      res.json(computeAnalyticsSummary([], 'server'));
    } catch {
      res.status(500).json({ error: 'Unable to clear analytics' });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aegis Orbit server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
