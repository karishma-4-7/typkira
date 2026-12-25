import { useMemo } from "react";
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

/**
 * Anatomically proportioned translucent dual-hand SVG overlay aligned directly
 * over the 15u ANSI home row (A S D F | J K L ;) with thumbs resting on Spacebar.
 */
function TranslucentHandsOverlay({
  activeFinger,
  shiftFinger,
}: {
  activeFinger: FingerId | null;
  shiftFinger: FingerId | null;
}) {
  const isLit = (id: FingerId) => activeFinger === id || shiftFinger === id;
  const fingerFill = (id: FingerId) => (isLit(id) ? FINGER_META[id].color : undefined);
  const fingerClass = (id: FingerId) => `kh-finger${isLit(id) ? " is-active" : ""}`;

  return (
    <svg
      className="kh-hands-overlay"
      viewBox="0 0 900 330"
      preserveAspectRatio="xMidYMin meet"
      aria-hidden="true"
    >
      <defs>
        <filter id="kh-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="2" stdDeviation="4" floodOpacity="0.32" />
        </filter>
      </defs>

      {/* ============ LEFT HAND (fingers sit on A=135, S=195, D=255, F=315; thumb on Space=375) ============ */}
      <g className="kh-hand">
        {/* Soft wrist & palm */}
        <path
          className="kh-palm"
          d="M 118 206
             C 118 182, 134 166, 158 164
             L 292 158
             C 324 158, 342 178, 340 208
             L 334 264
             C 332 292, 316 318, 294 328
             L 158 328
             C 134 316, 118 286, 118 256 Z"
        />

        {/* Left Pinky -> A (135, 140) */}
        <g className={fingerClass("left-pinky")} style={isLit("left-pinky") ? { color: fingerFill("left-pinky") } : undefined}>
          <path
            d="M 122 192
               L 120 144
               C 120 124, 150 124, 150 144
               L 152 192 Z"
          />
          <rect x="126" y="131" width="18" height="14" rx="7" className="kh-nail" />
        </g>

        {/* Left Ring -> S (195, 136) */}
        <g className={fingerClass("left-ring")} style={isLit("left-ring") ? { color: fingerFill("left-ring") } : undefined}>
          <path
            d="M 177 186
               L 176 128
               C 176 106, 212 106, 212 128
               L 213 186 Z"
          />
          <rect x="184" y="114" width="20" height="15" rx="7.5" className="kh-nail" />
        </g>

        {/* Left Middle -> D (255, 134) */}
        <g className={fingerClass("left-middle")} style={isLit("left-middle") ? { color: fingerFill("left-middle") } : undefined}>
          <path
            d="M 236 184
               L 236 118
               C 236 95, 274 95, 274 118
               L 274 184 Z"
          />
          <rect x="244" y="104" width="22" height="16" rx="8" className="kh-nail" />
        </g>

        {/* Left Index -> F (315, 138) */}
        <g className={fingerClass("left-index")} style={isLit("left-index") ? { color: fingerFill("left-index") } : undefined}>
          <path
            d="M 296 188
               L 296 130
               C 296 108, 333 108, 333 130
               L 333 190 Z"
          />
          <rect x="304" y="116" width="21" height="15" rx="7.5" className="kh-nail" />
        </g>

        {/* Left Thumb -> naturally angled inward onto Spacebar (355–405, 232–264) */}
        <g className={fingerClass("left-thumb")} style={isLit("left-thumb") ? { color: fingerFill("left-thumb") } : undefined}>
          <path
            d="M 326 226
               C 340 218, 366 218, 386 228
               C 402 236, 400 259, 382 263
               C 360 267, 338 265, 322 256 Z"
          />
          <ellipse cx="381" cy="244" rx="9" ry="7" className="kh-nail" />
        </g>

        {/* Subtle knuckle curve */}
        <path className="kh-crease" d="M 150 206 C 200 198, 255 198, 304 206" />
      </g>

      {/* ============ RIGHT HAND (fingers sit on J=495, K=555, L=615, ;=675; thumb on Space=455) ============ */}
      <g className="kh-hand">
        {/* Soft wrist & palm */}
        <path
          className="kh-palm"
          d="M 476 208
             C 474 178, 492 158, 524 158
             L 658 164
             C 682 166, 698 182, 698 206
             L 698 256
             C 698 286, 682 316, 658 328
             L 522 328
             C 500 318, 484 292, 482 264 Z"
        />

        {/* Right Thumb -> naturally angled inward onto Spacebar (420–490, 224–264) */}
        <g className={fingerClass("right-thumb")} style={isLit("right-thumb") ? { color: fingerFill("right-thumb") } : undefined}>
          <path
            d="M 490 226
               C 476 218, 450 218, 430 228
               C 414 236, 416 259, 434 263
               C 456 267, 478 265, 494 256 Z"
          />
          <ellipse cx="435" cy="244" rx="9" ry="7" className="kh-nail" />
        </g>

        {/* Right Index -> J (495, 138) */}
        <g className={fingerClass("right-index")} style={isLit("right-index") ? { color: fingerFill("right-index") } : undefined}>
          <path
            d="M 477 190
               L 477 130
               C 477 108, 514 108, 514 130
               L 514 188 Z"
          />
          <rect x="485" y="116" width="21" height="15" rx="7.5" className="kh-nail" />
        </g>

        {/* Right Middle -> K (555, 134) */}
        <g className={fingerClass("right-middle")} style={isLit("right-middle") ? { color: fingerFill("right-middle") } : undefined}>
          <path
            d="M 536 184
               L 536 118
               C 536 95, 574 95, 574 118
               L 574 184 Z"
          />
          <rect x="544" y="104" width="22" height="16" rx="8" className="kh-nail" />
        </g>

        {/* Right Ring -> L (615, 136) */}
        <g className={fingerClass("right-ring")} style={isLit("right-ring") ? { color: fingerFill("right-ring") } : undefined}>
          <path
            d="M 597 186
               L 598 128
               C 598 106, 634 106, 634 128
               L 633 186 Z"
          />
          <rect x="606" y="114" width="20" height="15" rx="7.5" className="kh-nail" />
        </g>

        {/* Right Pinky -> ; (675, 140) */}
        <g className={fingerClass("right-pinky")} style={isLit("right-pinky") ? { color: fingerFill("right-pinky") } : undefined}>
          <path
            d="M 658 192
               L 660 144
               C 660 124, 690 124, 690 144
               L 688 192 Z"
          />
          <rect x="666" y="131" width="18" height="14" rx="7" className="kh-nail" />
        </g>

        {/* Subtle knuckle curve */}
        <path className="kh-crease" d="M 512 206 C 561 198, 616 198, 666 206" />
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
  const resolved = useMemo(() => resolveKeyForChar(targetChar, layout), [targetChar, layout]);
  const highlightedKey = activeKeyOverride ?? resolved.key;
  const activeFinger: FingerId | null = highlightedKey?.finger ?? null;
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
        <div className={`kh-board ${homeRowOnly ? "kh-board--single" : ""}`} aria-label="Interactive keyboard with finger placement guide">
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
            <TranslucentHandsOverlay activeFinger={activeFinger} shiftFinger={shiftFinger} />
          )}
        </div>
      </div>

      {/* Compact single-line cue underneath */}
      <div className="kh-caption">
        {activeFinger ? (
          <span>
            <span className="kh-swatch" style={{ background: FINGER_META[activeFinger].color }} />
            Use <strong>{FINGER_META[activeFinger].label}</strong>
            {highlightedKey && !highlightedKey.isSpace && (
              <> for <strong>{displayMain(highlightedKey)}</strong></>
            )}
            {highlightedKey?.isSpace && <> for <strong>Space</strong></>}
            {shiftFinger && (
              <> · hold <strong>{shiftFinger === "left-pinky" ? "Left Shift" : "Right Shift"}</strong></>
            )}
          </span>
        ) : (
          <span>Rest left fingers on <strong>A S D F</strong>, right fingers on <strong>J K L ;</strong>, thumbs on <strong>Space</strong>.</span>
        )}
      </div>
    </div>
  );
}
