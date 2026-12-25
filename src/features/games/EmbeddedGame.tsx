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
    overflow-y: auto;
    overflow-x: hidden;
    -webkit-overflow-scrolling: touch;
    border-radius: 0;
    background: #0b1020;
    color: #f8fafc;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }
  :host, :host * { box-sizing: border-box; }
  #root { width: 100%; min-height: 100dvh; }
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
  const onProgressRef = useRef(onProgress);
  const readSnapshotRef = useRef(readSnapshot);

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  useEffect(() => {
    readSnapshotRef.current = readSnapshot;
  }, [readSnapshot]);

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
    let unmounted = false;

    let previousSnapshot: LocalGameSnapshot = {
      currentLevel: initialProgressRef.current.currentLevel,
      highestLevel: initialProgressRef.current.highestLevel,
      bestScore: initialProgressRef.current.bestScore,
    };
    let previousSignature = "";

    const syncProgress = () => {
      if (unmounted) return;
      let snapshot: LocalGameSnapshot;
      try {
        snapshot = readSnapshotRef.current();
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
      onProgressRef.current({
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
      if (unmounted) return;
      unmounted = true;
      window.clearInterval(timer);
      window.removeEventListener("storage", handleStorage);
      // Defer nested root unmount until after React finishes the current render/commit.
      window.setTimeout(() => {
        try {
          gameRoot.unmount();
        } finally {
          if (style.parentNode === shadow) style.remove();
          if (mount.parentNode === shadow) mount.remove();
        }
      }, 0);
    };
  // Platform progress is updated as the embedded game writes local saves.
  // Keeping callbacks in refs prevents re-mounting or resetting a live round.
  }, [gameId, Game, css]);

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
