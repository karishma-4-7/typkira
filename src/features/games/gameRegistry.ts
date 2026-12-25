import { createElement, lazy } from "react";
import type { ComponentType, LazyExoticComponent } from "react";
import type { GameProgressEvent, GameProgressState } from "../../app/store";
import type { GameDefinition } from "../../types/platform";
import { getScopedGameItem } from "../../app/gameStorage";
import EmbeddedGame, { type LocalGameSnapshot } from "./EmbeddedGame";
import lexileapArtwork from "../../../game folder/word-hopper (1)/src/assets/images/lexileap_backdrop_1795789290321.webp";
import outpostArtwork from "../../../game folder/shabd-path-—-word-labyrinth/public/sprites/title_bg.webp";
import velocityArtwork from "../../../game folder/velocity-keys-gp/src/assets/images/track_hero_stadium_1795787648464.webp";

export interface GameRuntimeProps {
  progress: GameProgressState;
  onProgress: (event: GameProgressEvent) => void;
}

export interface GameIntegration {
  definition: GameDefinition;
  Component: LazyExoticComponent<ComponentType<GameRuntimeProps>>;
  createComponent: () => LazyExoticComponent<ComponentType<GameRuntimeProps>>;
}

export interface GameSkillSnapshot {
  sessions: number;
  averageWpm: number;
  averageAccuracy: number;
  bestWpm: number;
}

type GameModule = { default: ComponentType };
type GameModuleLoader = () => Promise<GameModule>;
type GameStyleLoader = () => Promise<string>;

// Vite bundles the original game sources as separate chunks. Keeping the
// imports behind this glob avoids loading every game on the dashboard and
// keeps the standalone projects' TypeScript settings outside the host check.
const gameModules = import.meta.glob<GameModule>(
  "../../../game folder/*/src/App.tsx",
);
const gameStyleModules = import.meta.glob<string>(
  "../../../game folder/*/src/index.css",
  { query: "?inline", import: "default" },
);

function safeObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function safeArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function safeNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
}

function storedJson(key: string): unknown {
  try {
    const raw = getScopedGameItem(key);
    return raw ? JSON.parse(raw) as unknown : null;
  } catch {
    return null;
  }
}

function readGameSnapshot(gameId: string): LocalGameSnapshot {
  if (gameId === "lexileap") {
    const records = safeObject(storedJson("lexileap_progress_v1"));
    const levelIds = Object.keys(records)
      .map((key) => Number(key.split("_")[0]))
      .filter((level) => Number.isFinite(level) && level > 0);
    const highestLevel = Math.max(0, ...levelIds);
    const bestScore = Math.max(0, ...Object.values(records).map((item) => safeNumber(safeObject(item).bestScore)));
    return { currentLevel: highestLevel + 1, highestLevel, bestScore };
  }

  if (gameId === "outpost-protocol") {
    const saved = safeObject(storedJson("outpost_protocol_zombie_progress_v4"));
    const unlocked = Object.values(safeObject(saved.unlockedRoundByWorld)).map((item) => safeNumber(item));
    const stars = Object.values(safeObject(saved.roundStarsByWorld)).flatMap((world) =>
      Object.keys(safeObject(world)).map(Number).filter(Number.isFinite),
    );
    const highestLevel = Math.max(0, safeNumber(saved.highestWave), ...stars);
    return {
      currentLevel: Math.max(1, ...unlocked),
      highestLevel,
      bestScore: safeNumber(saved.bestScore),
    };
  }

  if (gameId === "velocity-keys-gp") {
    const records = safeArray(storedJson("velocity_keys_gp_records_v3")).map(safeObject);
    const highestLevel = Math.max(0, ...records.map((record) => safeNumber(record.highestRound)));
    const bestScore = Math.max(0, ...records.map((record) => safeNumber(record.totalPoints)));
    return { currentLevel: highestLevel + 1, highestLevel, bestScore };
  }

  const sessions = safeArray(storedJson("aegis_orbit_analytics_sessions_v1")).map(safeObject);
  const highestLevel = Math.max(0, ...sessions.map((session) => safeNumber(session.stageReached)));
  const currentLevel = Math.max(1, ...sessions
    .filter((session) => safeNumber(session.stageReached) === highestLevel)
    .map((session) => safeNumber(session.roundReached, 1)));
  const bestScore = Math.max(0, ...sessions.map((session) => safeNumber(session.score)));
  return { currentLevel, highestLevel, bestScore };
}

function finiteValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

export function getGameSkillSnapshot(gameId: string): GameSkillSnapshot {
  if (gameId === "lexileap") {
    const records = Object.values(safeObject(storedJson("lexileap_progress_v1"))).map(safeObject);
    const used = records.filter((record) => finiteValue(record.bestWpm) > 0);
    return summarizeSkills(used.map((record) => ({ wpm: finiteValue(record.bestWpm), accuracy: finiteValue(record.bestAccuracy) })));
  }

  if (gameId === "outpost-protocol") {
    const skill = safeObject(safeObject(storedJson("outpost_protocol_zombie_progress_v4")).skillProfile);
    const averageWpm = finiteValue(skill.avgWpm);
    const averageAccuracy = finiteValue(skill.avgAccuracy);
    const sessions = Math.max(0, finiteValue(skill.recentClears));
    return { sessions, averageWpm: Math.round(averageWpm), averageAccuracy: Math.round(averageAccuracy), bestWpm: Math.round(averageWpm) };
  }

  if (gameId === "velocity-keys-gp") {
    const records = safeArray(storedJson("velocity_keys_gp_records_v3")).map(safeObject);
    return summarizeSkills(records.map((record) => ({ wpm: finiteValue(record.bestWpm), accuracy: finiteValue(record.accuracy) })).filter((record) => record.wpm > 0));
  }

  const sessions = safeArray(storedJson("aegis_orbit_analytics_sessions_v1")).map(safeObject);
  return summarizeSkills(sessions.map((session) => ({
    wpm: finiteValue(session.overallWpm),
    accuracy: finiteValue(session.overallAccuracy),
  })).filter((record) => record.wpm > 0));
}

function summarizeSkills(records: Array<{ wpm: number; accuracy: number }>): GameSkillSnapshot {
  if (!records.length) return { sessions: 0, averageWpm: 0, averageAccuracy: 0, bestWpm: 0 };
  return {
    sessions: records.length,
    averageWpm: Math.round(records.reduce((sum, record) => sum + record.wpm, 0) / records.length),
    averageAccuracy: Math.round(records.reduce((sum, record) => sum + record.accuracy, 0) / records.length),
    bestWpm: Math.max(...records.map((record) => record.wpm)),
  };
}

function integration(
  definition: GameDefinition,
  sourceFolderPrefix: string,
): GameIntegration {
  // The Hindi game folders contain an em dash. Match their stable ASCII
  // prefix without assuming `/src` immediately follows it.
  const sourceDirectoryPrefix = `../../../game folder/${sourceFolderPrefix}`;
  const appLoader: GameModuleLoader | undefined = Object.entries(gameModules)
    .find(([path]) => path.startsWith(sourceDirectoryPrefix) && path.endsWith("/src/App.tsx"))?.[1];
  const styleLoader: GameStyleLoader | undefined = Object.entries(gameStyleModules)
    .find(([path]) => path.startsWith(sourceDirectoryPrefix) && path.endsWith("/src/index.css"))?.[1];
  const readSnapshot = () => readGameSnapshot(definition.id);

  const createComponent = () => lazy<ComponentType<GameRuntimeProps>>(async () => {
      if (!appLoader || !styleLoader) {
        throw new Error(`The source files for ${definition.name} are missing.`);
      }

      const [{ default: Game }, css] = await Promise.all([appLoader(), styleLoader()]);
      const GameAdapter: ComponentType<GameRuntimeProps> = (props) =>
        createElement(EmbeddedGame, {
          gameId: definition.id,
          Game,
          css,
          progress: props.progress,
          onProgress: props.onProgress,
          readSnapshot,
        });

      return { default: GameAdapter };
    });

  return { definition, Component: createComponent(), createComponent };
}

export const GAME_INTEGRATIONS: GameIntegration[] = [
  integration(
    {
      id: "lexileap",
      name: "LexiLeap",
      description: "An English and Hindi island-hopping typing adventure with custom maps, speed goals, and adaptive rounds.",
      entryPoint: "game folder/word-hopper (1)/src/App.tsx",
      version: "1.0.0",
      isEnabled: true,
      supportsOffline: true,
      artworkUrl: lexileapArtwork,
    },
    "word-hopper (1)",
  ),
  integration(
    {
      id: "outpost-protocol",
      name: "Zombie Defense",
      description: "Defend three worlds in a bilingual Hindi and English zombie typing game with rounds, endless play, and rising difficulty.",
      entryPoint: "game folder/shabd-path-—-word-labyrinth/src/App.tsx",
      version: "1.0.0",
      isEnabled: true,
      supportsOffline: true,
      artworkUrl: outpostArtwork,
    },
    "shabd-path-",
  ),
  integration(
    {
      id: "velocity-keys-gp",
      name: "Car Race",
      description: "Race through multi-round typing challenges with 4 visible lanes, difficulty tiers, custom tracks, records, and engine sound effects.",
      entryPoint: "game folder/velocity-keys-gp/src/App.tsx",
      version: "1.0.0",
      isEnabled: true,
      supportsOffline: true,
      artworkUrl: velocityArtwork,
    },
    "velocity-keys-gp",
  ),
  integration(
    {
      id: "aegis-orbit",
      name: "Space Defense",
      description: "Defend planets in space by typing English and Hindi words, sentences, and Shift-capitalized terms across escalating waves.",
      entryPoint: "game folder/aegis-orbit-—-3d-planetary-typing-defense/src/App.tsx",
      version: "1.0.0",
      isEnabled: true,
      supportsOffline: true,
      artworkUrl: "/game-art/aegis-orbit.png",
    },
    "aegis-orbit-",
  ),
];

export function getGameIntegration(id: string, retryAttempt = 0): GameIntegration | undefined {
  const game = GAME_INTEGRATIONS.find((item) => item.definition.id === id);
  return game && retryAttempt > 0 ? { ...game, Component: game.createComponent() } : game;
}
