import { createElement, useEffect, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ComponentType } from "react";
import type { GameProgressEvent, GameProgressState } from "../../app/store";

export interface LocalGameSnapshot {
  currentLevel: number;
  highestLevel: number;
  bestScore: number;
}

interface EmbeddedGameProps {
  gameId: string;
  Game: ComponentType;
  css: string;
  progress: GameProgressState;
  onProgress: (event: GameProgressEvent) => void;
  readSnapshot: () => LocalGameSnapshot;
}

const GAME_BASE_STYLES = `
  :host {
    display: block;
    width: 100%;
    max-width: 100%;
    height: 100dvh;
    min-height: 100dvh;
    overflow: hidden;
    border-radius: 0;
    background: #0b1020;
    color: #f8fafc;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }
  :host, :host * { box-sizing: border-box; }
  #root { width: 100%; height: 100%; min-height: inherit; }
`;

function eventSuffix(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export default function EmbeddedGame({
  gameId,
  Game,
  css,
  progress,
  onProgress,
  readSnapshot,
}: EmbeddedGameProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const initialProgressRef = useRef(progress);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    // React StrictMode mounts effects twice in development. A host keeps its
    // ShadowRoot after cleanup, so reuse it instead of throwing on mount two.
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `${GAME_BASE_STYLES}\n${css.replaceAll(":root", ":host")}`;
    const mount = document.createElement("div");
    mount.id = "root";
    shadow.replaceChildren(style, mount);

    const gameRoot: Root = createRoot(mount);
    gameRoot.render(createElement(Game));

    let previousSnapshot: LocalGameSnapshot = {
      currentLevel: initialProgressRef.current.currentLevel,
      highestLevel: initialProgressRef.current.highestLevel,
      bestScore: initialProgressRef.current.bestScore,
    };
    let previousSignature = "";

    const syncProgress = () => {
      let snapshot: LocalGameSnapshot;
      try {
        snapshot = readSnapshot();
      } catch {
        return;
      }
      const safeSnapshot = {
        currentLevel: Math.max(1, Math.floor(snapshot.currentLevel || 1)),
        highestLevel: Math.max(0, Math.floor(snapshot.highestLevel || 0)),
        bestScore: Math.max(0, Math.floor(snapshot.bestScore || 0)),
      };
      const signature = JSON.stringify(safeSnapshot);
      if (signature === previousSignature) return;

      const previous = previousSnapshot;
      previousSnapshot = safeSnapshot;
      previousSignature = signature;
      const levelsCompleted = Math.max(0, safeSnapshot.highestLevel - previous.highestLevel);
      const scoreImproved = safeSnapshot.bestScore > previous.bestScore;
      onProgress({
        eventId: `${gameId}-${eventSuffix(signature)}`,
        currentLevel: safeSnapshot.currentLevel,
        completedLevel:
          safeSnapshot.highestLevel > previous.highestLevel
            ? safeSnapshot.highestLevel
            : undefined,
        xpEarned: levelsCompleted * 25 + (scoreImproved && levelsCompleted === 0 ? 5 : 0),
        score: safeSnapshot.bestScore,
      });
    };

    syncProgress();
    const timer = window.setInterval(syncProgress, 1000);
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null) syncProgress();
    };
    window.addEventListener("storage", handleStorage);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", handleStorage);
      gameRoot.unmount();
      shadow.replaceChildren();
    };
  // Platform progress is updated as the embedded game writes local saves.
  // Re-running this effect on every progress change would unmount the game
  // root and reset a live round. The initial snapshot is only used once.
  }, [gameId, Game, css, onProgress, readSnapshot]);

  return (
    <div
      ref={hostRef}
      className="embedded-game"
      data-platform-level={progress.currentLevel}
      data-platform-score={progress.bestScore}
      aria-label={`${gameId} game area`}
    />
  );
}
