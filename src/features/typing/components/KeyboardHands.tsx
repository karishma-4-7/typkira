import { useEffect, useMemo, useRef, useState } from "react";
import {
  FINGER_META,
  FULL_KEYBOARD_ROWS,
  resolveKeyForChar,
  type FingerId,
  type FullKeyDef,
  type KeyboardLayoutMode,
} from "./keyboardLayouts";
import "./KeyboardHands.css";

interface KeyboardHandsProps {
  layout?: KeyboardLayoutMode;
  shifted?: boolean;
  targetChar?: string;
  showHands?: boolean;
  homeRowOnly?: boolean;
  activeKeyOverride?: FullKeyDef | null;
  onSelectKey?: (key: FullKeyDef | null) => void;
}

const BOARD_PAD_X = 10;
const BOARD_PAD_TOP = 10;
const BOARD_GAP = 6;
const ROW_HEIGHT = 48;

interface KeyRect {
  cx: number;
  cy: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

function computeRowKeyRects(
  row: FullKeyDef[],
  rowIndex: number,
  contentWidth: number,
): Record<string, KeyRect> {
  const map: Record<string, KeyRect> = {};
  const totalGrow = row.reduce((sum, key) => sum + key.width, 0);
  const totalGaps = Math.max(0, row.length - 1) * BOARD_GAP;
  const usableWidth = Math.max(1, contentWidth - totalGaps);
  const y = BOARD_PAD_TOP + rowIndex * (ROW_HEIGHT + BOARD_GAP);

  let cursorX = BOARD_PAD_X;
  for (const key of row) {
    const w = (key.width / totalGrow) * usableWidth;
    map[key.code] = {
      x: cursorX,
      y,
      w,
      h: ROW_HEIGHT,
      cx: cursorX + w / 2,
      cy: y + ROW_HEIGHT / 2,
    };
    cursorX += w + BOARD_GAP;
  }
  return map;
}

/**
 * Generates a tapered anatomical finger path growing upward from palm knuckle base
 * straight to the exact center (tipX, tipY) of its assigned keycap.
 */
function fingerPath(
  baseX: number,
  baseY: number,
  tipX: number,
  tipY: number,
  baseHalfWidth: number,
  tipHalfWidth: number,
): string {
  const midY = baseY + (tipY - baseY) * 0.52;
  const midX = baseX + (tipX - baseX) * 0.52;
  const tipArcY = tipY - tipHalfWidth * 1.15;
  return [
    `M ${baseX - baseHalfWidth} ${baseY}`,
    `C ${baseX - baseHalfWidth * 1.02} ${midY}, ${tipX - tipHalfWidth * 1.06} ${tipY + 12}, ${tipX - tipHalfWidth} ${tipY}`,
    `C ${tipX - tipHalfWidth * 0.92} ${tipArcY}, ${tipX + tipHalfWidth * 0.92} ${tipArcY}, ${tipX + tipHalfWidth} ${tipY}`,
    `C ${tipX + tipHalfWidth * 1.06} ${tipY + 12}, ${baseX + baseHalfWidth * 1.02} ${midY}, ${baseX + baseHalfWidth} ${baseY}`,
    `Q ${midX} ${baseY + 8}, ${baseX - baseHalfWidth} ${baseY}`,
    "Z",
  ].join(" ");
}

/**
 * Generates a curved ergonomic thumb path reaching from the inner side of the palm
 * cleanly onto the middle of the Spacebar row (never up near V / B / N).
 */
function thumbPath(
  side: "left" | "right",
  palmEdgeX: number,
  palmBaseY: number,
  tipX: number,
  tipY: number,
): string {
  const dir = side === "left" ? 1 : -1;
  const ctrl1X = palmEdgeX + dir * 24;
  const ctrl2X = tipX + dir * 22;
  return [
    `M ${palmEdgeX} ${palmBaseY - 12}`,
    `C ${ctrl1X} ${palmBaseY - 14}, ${tipX - dir * 8} ${tipY - 15}, ${tipX + dir * 10} ${tipY - 12}`,
    `C ${ctrl2X} ${tipY - 7}, ${ctrl2X} ${tipY + 11}, ${tipX + dir * 7} ${tipY + 15}`,
    `C ${tipX - dir * 14} ${tipY + 20}, ${palmEdgeX + dir * 16} ${palmBaseY + 28}, ${palmEdgeX - dir * 4} ${palmBaseY + 34}`,
    "Z",
  ].join(" ");
}

/**
 * Ergonomic translucent dual-hand SVG overlay dynamically calibrated to the exact
 * rendered keycap centers so A S D F | J K L ; and Spacebar thumbs stay locked in place
 * at every viewport width.
 */
function TranslucentHandsOverlay({
  width,
  height,
  activeFinger,
  shiftFinger,
  isSpaceTarget,
}: {
  width: number;
  height: number;
  activeFinger: FingerId | null;
  shiftFinger: FingerId | null;
  isSpaceTarget: boolean;
}) {
  const contentWidth = Math.max(100, width - BOARD_PAD_X * 2);

  const coords = useMemo(() => {
    const home = computeRowKeyRects(FULL_KEYBOARD_ROWS[2], 2, contentWidth);
    const spaceRow = computeRowKeyRects(FULL_KEYBOARD_ROWS[4], 4, contentWidth);
    const space = spaceRow[" "];
    return { home, space };
  }, [contentWidth]);

  const { home, space } = coords;
  const a = home.a;
  const s = home.s;
  const d = home.d;
  const f = home.f;
  const j = home.j;
  const k = home.k;
  const l = home.l;
  const semi = home[";"];

  // Both thumbs rest comfortably inside the middle band of the Spacebar row
  const leftThumbTipX = space.x + space.w * 0.40;
  const rightThumbTipX = space.x + space.w * 0.60;
  const thumbTipY = space.cy + 2;

  // Palm sits cleanly below the home row, curving down into the wrist-rest area
  const leftPalmLeft = a.cx - a.w * 0.48;
  const leftPalmRight = f.cx + f.w * 0.52;
  const leftPalmTop = f.cy + 62;
  const palmBottom = Math.max(height - 2, space.y + space.h + 52);

  const rightPalmLeft = j.cx - j.w * 0.52;
  const rightPalmRight = semi.cx + semi.w * 0.48;
  const rightPalmTop = j.cy + 62;

  const isLit = (id: FingerId) => {
    if (isSpaceTarget && (id === "left-thumb" || id === "right-thumb")) return true;
    return activeFinger === id || shiftFinger === id;
  };
  const fingerFill = (id: FingerId) => (isLit(id) ? FINGER_META[id].color : undefined);
  const fingerClass = (id: FingerId) => `kh-finger${isLit(id) ? " is-active" : ""}`;

  // Fingertip target dot center (placed slightly below keycap top center so the letter stays readable)
  const tipPadYOffset = 10;

  return (
    <svg
      className="kh-hands-overlay"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <filter id="kh-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="2" stdDeviation="3.5" floodOpacity="0.3" />
        </filter>
        <linearGradient id="kh-palm-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.06" />
        </linearGradient>
      </defs>

      {/* ============ LEFT HAND (A, S, D, F + Left Thumb on Space) ============ */}
      <g className="kh-hand">
        {/* Pinky -> A */}
        <g className={fingerClass("left-pinky")} style={isLit("left-pinky") ? { color: fingerFill("left-pinky") } : undefined}>
          <path d={fingerPath(a.cx + 1, leftPalmTop + 14, a.cx, a.cy + 6, 14, 11.5)} />
          <circle cx={a.cx} cy={a.cy + tipPadYOffset} r={5} className="kh-tip-dot" />
          <rect x={a.cx - 8} y={a.cy - 12} width={16} height={11} rx={5.5} className="kh-nail" />
        </g>

        {/* Ring -> S */}
        <g className={fingerClass("left-ring")} style={isLit("left-ring") ? { color: fingerFill("left-ring") } : undefined}>
          <path d={fingerPath(s.cx + 1, leftPalmTop + 4, s.cx, s.cy + 4, 15.5, 12.5)} />
          <circle cx={s.cx} cy={s.cy + tipPadYOffset} r={5.5} className="kh-tip-dot" />
          <rect x={s.cx - 8.5} y={s.cy - 13} width={17} height={11.5} rx={5.5} className="kh-nail" />
        </g>

        {/* Middle -> D */}
        <g className={fingerClass("left-middle")} style={isLit("left-middle") ? { color: fingerFill("left-middle") } : undefined}>
          <path d={fingerPath(d.cx, leftPalmTop, d.cx, d.cy + 2, 16.5, 13)} />
          <circle cx={d.cx} cy={d.cy + tipPadYOffset} r={5.5} className="kh-tip-dot" />
          <rect x={d.cx - 9} y={d.cy - 14} width={18} height={12} rx={6} className="kh-nail" />
        </g>

        {/* Index -> F */}
        <g className={fingerClass("left-index")} style={isLit("left-index") ? { color: fingerFill("left-index") } : undefined}>
          <path d={fingerPath(f.cx - 2, leftPalmTop + 4, f.cx, f.cy + 4, 16, 12.8)} />
          <circle cx={f.cx} cy={f.cy + tipPadYOffset} r={5.5} className="kh-tip-dot" />
          <rect x={f.cx - 8.5} y={f.cy - 13} width={17} height={11.5} rx={5.5} className="kh-nail" />
        </g>

        {/* Left Thumb -> resting cleanly inside Spacebar row */}
        <g className={fingerClass("left-thumb")} style={isLit("left-thumb") ? { color: fingerFill("left-thumb") } : undefined}>
          <path d={thumbPath("left", leftPalmRight - 14, leftPalmTop + 42, leftThumbTipX, thumbTipY)} />
          <ellipse cx={leftThumbTipX - 1} cy={thumbTipY} rx={10} ry={7} className="kh-nail" />
          <circle cx={leftThumbTipX + 2} cy={thumbTipY} r={4} className="kh-tip-dot" />
        </g>

        {/* Natural sculpted palm & tapered wrist */}
        <path
          className="kh-palm"
          d={`M ${leftPalmLeft} ${leftPalmTop + 22}
              C ${leftPalmLeft} ${leftPalmTop - 2}, ${a.cx + 10} ${leftPalmTop - 8}, ${d.cx} ${leftPalmTop - 10}
              C ${f.cx + 14} ${leftPalmTop - 10}, ${leftPalmRight} ${leftPalmTop + 4}, ${leftPalmRight - 2} ${leftPalmTop + 28}
              C ${leftPalmRight - 4} ${leftPalmTop + 60}, ${leftPalmRight - 20} ${palmBottom - 26}, ${leftPalmRight - 30} ${palmBottom}
              L ${leftPalmLeft + 26} ${palmBottom}
              C ${leftPalmLeft + 10} ${palmBottom - 28}, ${leftPalmLeft - 2} ${leftPalmTop + 68}, ${leftPalmLeft} ${leftPalmTop + 22} Z`}
        />
        <path
          className="kh-crease"
          d={`M ${a.cx + 6} ${leftPalmTop + 18} Q ${d.cx} ${leftPalmTop + 4} ${f.cx - 4} ${leftPalmTop + 18}`}
        />
        <path
          className="kh-crease"
          d={`M ${a.cx + 22} ${leftPalmTop + 54} Q ${d.cx + 10} ${leftPalmTop + 44} ${f.cx - 12} ${leftPalmTop + 60}`}
        />
      </g>

      {/* ============ RIGHT HAND (J, K, L, ; + Right Thumb on Space) ============ */}
      <g className="kh-hand">
        {/* Right Thumb -> resting cleanly inside Spacebar row */}
        <g className={fingerClass("right-thumb")} style={isLit("right-thumb") ? { color: fingerFill("right-thumb") } : undefined}>
          <path d={thumbPath("right", rightPalmLeft + 14, rightPalmTop + 42, rightThumbTipX, thumbTipY)} />
          <ellipse cx={rightThumbTipX + 1} cy={thumbTipY} rx={10} ry={7} className="kh-nail" />
          <circle cx={rightThumbTipX - 2} cy={thumbTipY} r={4} className="kh-tip-dot" />
        </g>

        {/* Index -> J */}
        <g className={fingerClass("right-index")} style={isLit("right-index") ? { color: fingerFill("right-index") } : undefined}>
          <path d={fingerPath(j.cx + 2, rightPalmTop + 4, j.cx, j.cy + 4, 16, 12.8)} />
          <circle cx={j.cx} cy={j.cy + tipPadYOffset} r={5.5} className="kh-tip-dot" />
          <rect x={j.cx - 8.5} y={j.cy - 13} width={17} height={11.5} rx={5.5} className="kh-nail" />
        </g>

        {/* Middle -> K */}
        <g className={fingerClass("right-middle")} style={isLit("right-middle") ? { color: fingerFill("right-middle") } : undefined}>
          <path d={fingerPath(k.cx, rightPalmTop, k.cx, k.cy + 2, 16.5, 13)} />
          <circle cx={k.cx} cy={k.cy + tipPadYOffset} r={5.5} className="kh-tip-dot" />
          <rect x={k.cx - 9} y={k.cy - 14} width={18} height={12} rx={6} className="kh-nail" />
        </g>

        {/* Ring -> L */}
        <g className={fingerClass("right-ring")} style={isLit("right-ring") ? { color: fingerFill("right-ring") } : undefined}>
          <path d={fingerPath(l.cx - 1, rightPalmTop + 4, l.cx, l.cy + 4, 15.5, 12.5)} />
          <circle cx={l.cx} cy={l.cy + tipPadYOffset} r={5.5} className="kh-tip-dot" />
          <rect x={l.cx - 8.5} y={l.cy - 13} width={17} height={11.5} rx={5.5} className="kh-nail" />
        </g>

        {/* Pinky -> ; */}
        <g className={fingerClass("right-pinky")} style={isLit("right-pinky") ? { color: fingerFill("right-pinky") } : undefined}>
          <path d={fingerPath(semi.cx - 1, rightPalmTop + 14, semi.cx, semi.cy + 6, 14, 11.5)} />
          <circle cx={semi.cx} cy={semi.cy + tipPadYOffset} r={5} className="kh-tip-dot" />
          <rect x={semi.cx - 8} y={semi.cy - 12} width={16} height={11} rx={5.5} className="kh-nail" />
        </g>

        {/* Natural sculpted palm & tapered wrist */}
        <path
          className="kh-palm"
          d={`M ${rightPalmRight} ${rightPalmTop + 22}
              C ${rightPalmRight} ${rightPalmTop - 2}, ${semi.cx - 10} ${rightPalmTop - 8}, ${k.cx} ${rightPalmTop - 10}
              C ${j.cx - 14} ${rightPalmTop - 10}, ${rightPalmLeft} ${rightPalmTop + 4}, ${rightPalmLeft + 2} ${rightPalmTop + 28}
              C ${rightPalmLeft + 4} ${rightPalmTop + 60}, ${rightPalmLeft + 20} ${palmBottom - 26}, ${rightPalmLeft + 30} ${palmBottom}
              L ${rightPalmRight - 26} ${palmBottom}
              C ${rightPalmRight - 10} ${palmBottom - 28}, ${rightPalmRight + 2} ${rightPalmTop + 68}, ${rightPalmRight} ${rightPalmTop + 22} Z`}
        />
        <path
          className="kh-crease"
          d={`M ${j.cx + 4} ${rightPalmTop + 18} Q ${k.cx} ${rightPalmTop + 4} ${semi.cx - 6} ${rightPalmTop + 18}`}
        />
        <path
          className="kh-crease"
          d={`M ${j.cx + 12} ${rightPalmTop + 60} Q ${k.cx - 10} ${rightPalmTop + 44} ${semi.cx - 22} ${rightPalmTop + 54}`}
        />
      </g>
    </svg>
  );
}

export default function KeyboardHands({
  layout = "english",
  shifted = false,
  targetChar,
  showHands = true,
  homeRowOnly = false,
  activeKeyOverride = null,
  onSelectKey,
}: KeyboardHandsProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [boardSize, setBoardSize] = useState({ width: 898, height: 338 });

  useEffect(() => {
    const el = boardRef.current;
    if (!el || homeRowOnly) return;
    const measure = () => {
      const nextWidth = Math.round(el.clientWidth);
      const nextHeight = Math.round(el.clientHeight);
      if (nextWidth > 0 && nextHeight > 0) {
        setBoardSize((prev) =>
          prev.width === nextWidth && prev.height === nextHeight
            ? prev
            : { width: nextWidth, height: nextHeight },
        );
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [homeRowOnly]);

  const resolved = useMemo(() => resolveKeyForChar(targetChar, layout), [targetChar, layout]);
  const highlightedKey = activeKeyOverride ?? resolved.key;
  const activeFinger: FingerId | null = highlightedKey?.finger ?? null;
  const isSpaceTarget = Boolean(highlightedKey?.isSpace);
  const shiftKeyCode = !activeKeyOverride && resolved.needsShift ? resolved.shiftSide : null;
  const shiftFinger: FingerId | null =
    shiftKeyCode === "ShiftLeft" ? "left-pinky" : shiftKeyCode === "ShiftRight" ? "right-pinky" : null;

  const displayMain = (key: FullKeyDef) => {
    if (key.isModifier || key.isSpace) return key.label;
    if (layout === "mangal" && key.mangal) return key.mangal[shifted ? 1 : 0];
    if (layout === "krutidev" && key.krutidev) return key.krutidev[shifted ? 1 : 0];
    if (shifted && key.shiftLabel) return key.shiftLabel;
    return shifted ? key.label.toUpperCase() : key.label;
  };

  const rows = homeRowOnly ? [FULL_KEYBOARD_ROWS[2]] : FULL_KEYBOARD_ROWS;

  return (
    <div className="kh-wrap">
      <div className="kh-board-scroll">
        <div
          ref={boardRef}
          className={`kh-board ${homeRowOnly ? "kh-board--single" : ""}`}
          aria-label="Interactive keyboard with finger placement guide"
        >
          {rows.map((row, rowIdx) => (
            <div className="kh-row" key={rowIdx}>
              {row.map((key) => {
                const isTarget = highlightedKey?.code === key.code;
                const isShiftTarget = shiftKeyCode === key.code;
                const color = FINGER_META[key.finger].color;
                return (
                  <button
                    key={key.code}
                    type="button"
                    style={{
                      flexGrow: key.width,
                      flexBasis: 0,
                      ["--kh-accent" as string]: color,
                    }}
                    className={[
                      "kh-key",
                      key.isModifier ? "kh-key--mod" : "",
                      key.isSpace ? "kh-key--space" : "",
                      key.home ? "kh-key--home" : "",
                      isTarget || isShiftTarget ? "is-target" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onMouseEnter={() => onSelectKey?.(key)}
                    onMouseLeave={() => onSelectKey?.(null)}
                    onFocus={() => onSelectKey?.(key)}
                    onClick={() => onSelectKey?.(key)}
                    aria-label={`${key.label} · ${FINGER_META[key.finger].label}`}
                  >
                    <span className="kh-key-main">{displayMain(key)}</span>
                    {layout !== "english" && !key.isModifier && !key.isSpace && (key.mangal || key.krutidev) && (
                      <small className="kh-key-sub">{key.label}</small>
                    )}
                    {key.bump && <span className="kh-bump" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          ))}

          {showHands && !homeRowOnly && (
            <TranslucentHandsOverlay
              width={boardSize.width}
              height={boardSize.height}
              activeFinger={activeFinger}
              shiftFinger={shiftFinger}
              isSpaceTarget={isSpaceTarget}
            />
          )}
        </div>
      </div>

      <div className="kh-caption">
        {activeFinger ? (
          <span>
            <span className="kh-swatch" style={{ background: FINGER_META[activeFinger].color }} />
            Use <strong>{isSpaceTarget ? "Either thumb" : FINGER_META[activeFinger].label}</strong>
            {highlightedKey && !highlightedKey.isSpace && (
              <> for <strong>{displayMain(highlightedKey)}</strong></>
            )}
            {highlightedKey?.isSpace && <> for <strong>Space</strong></>}
            {shiftFinger && (
              <> · hold <strong>{shiftFinger === "left-pinky" ? "Left Shift" : "Right Shift"}</strong></>
            )}
          </span>
        ) : (
          <span>
            Home row: Left fingers on <strong>A S D F</strong> · Right fingers on <strong>J K L ;</strong> · Both thumbs on <strong>Space</strong>.
          </span>
        )}
      </div>
    </div>
  );
}

