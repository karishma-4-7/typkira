import { useMemo, useState } from "react";
import KeyboardHands from "./KeyboardHands";
import {
  ALL_FULL_KEYS,
  FINGER_META,
  SPECIAL_CODES,
  type FullKeyDef,
  type KeyboardLayoutMode,
} from "./keyboardLayouts";
import "./TypingkeyboardGuide.css";

export default function TypingKeyboardGuide() {
  const [layout, setLayout] = useState<KeyboardLayoutMode>("english");
  const [shifted, setShifted] = useState(false);
  const [showHands, setShowHands] = useState(true);
  const [inspectedKey, setInspectedKey] = useState<FullKeyDef | null>(null);
  const [drillInput, setDrillInput] = useState("");
  const [drillMessage, setDrillMessage] = useState("");
  const [guideSearch, setGuideSearch] = useState("");

  const homeRowDrill = "asdf jkl;";
  const nextCharacter = homeRowDrill[drillInput.length] ?? "";

  function handleDrillChange(value: string) {
    const normalized = value.toLowerCase();
    if (normalized.length < drillInput.length) {
      setDrillInput(normalized);
      setDrillMessage("");
      return;
    }
    if (normalized.length !== drillInput.length + 1) return;

    const expected = homeRowDrill[drillInput.length]?.toLowerCase();
    const entered = normalized.at(-1);
    if (entered === expected) {
      setDrillInput(normalized);
      setDrillMessage(normalized.length === homeRowDrill.length ? "Nice work! Home row complete." : "Good rhythm.");
    } else {
      setDrillMessage(`Press "${expected === " " ? "Space" : expected?.toUpperCase()}" next.`);
    }
  }

  const referenceRows = useMemo(() => {
    const q = guideSearch.trim().toLowerCase();
    return ALL_FULL_KEYS.filter((item) => {
      const pair = layout === "mangal" ? item.mangal : item.krutidev;
      if (!pair) return false;
      if (!q) return true;
      return `${item.label} ${pair.join(" ")}`.toLowerCase().includes(q);
    });
  }, [guideSearch, layout]);

  return (
    <section className="kg-root" aria-label="Interactive keyboard guide">
      <div className="kg-toolbar">
        <div className="kg-seg" role="tablist" aria-label="Keyboard layout">
          <button type="button" role="tab" aria-selected={layout === "english"} className={layout === "english" ? "is-active" : ""} onClick={() => setLayout("english")}>
            English QWERTY
          </button>
          <button type="button" role="tab" aria-selected={layout === "mangal"} className={layout === "mangal" ? "is-active" : ""} onClick={() => setLayout("mangal")}>
            Mangal (InScript)
          </button>
          <button type="button" role="tab" aria-selected={layout === "krutidev"} className={layout === "krutidev" ? "is-active" : ""} onClick={() => setLayout("krutidev")}>
            Kruti Dev 010
          </button>
        </div>

        <div className="kg-actions">
          <button
            type="button"
            className={`kg-btn ${shifted ? "is-active" : ""}`}
            onClick={() => setShifted((v) => !v)}
            aria-pressed={shifted}
          >
            {shifted ? "Shift: On" : "Shift: Off"}
          </button>
          <button
            type="button"
            className={`kg-btn ${showHands ? "is-active" : ""}`}
            onClick={() => setShowHands((v) => !v)}
            aria-pressed={showHands}
          >
            {showHands ? "Hands: On" : "Hands: Off"}
          </button>
        </div>
      </div>

      <KeyboardHands
        layout={layout}
        shifted={shifted}
        showHands={showHands}
        targetChar={layout === "english" && !inspectedKey ? nextCharacter : undefined}
        activeKeyOverride={inspectedKey}
        onSelectKey={setInspectedKey}
      />

      {layout === "english" ? (
        <div className="kg-drill">
          <div className="kg-drill-meta">
            <span>Quick warm-up: <code>{homeRowDrill}</code></span>
            <small>{drillMessage || `${drillInput.length}/${homeRowDrill.length}`}</small>
          </div>
          <div className="kg-drill-controls">
            <input
              id="home-row-drill"
              type="text"
              value={drillInput}
              maxLength={homeRowDrill.length}
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
              onPaste={(event) => event.preventDefault()}
              onChange={(event) => handleDrillChange(event.target.value)}
              placeholder="Type: asdf jkl;"
            />
            {drillInput.length > 0 && (
              <button type="button" className="kg-btn" onClick={() => { setDrillInput(""); setDrillMessage(""); }}>
                Reset
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="kg-hindi-ref">
          <div className="kg-hindi-head">
            <h3>{layout === "mangal" ? "Mangal (InScript)" : "Kruti Dev 010"} Key Map</h3>
            <input
              type="search"
              value={guideSearch}
              onChange={(e) => setGuideSearch(e.target.value)}
              placeholder="Search key or letter (e.g., क, D, ा)…"
            />
          </div>

          <div className="kg-table-wrap">
            <table className="kg-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Normal</th>
                  <th>Shift</th>
                  <th>Finger</th>
                </tr>
              </thead>
              <tbody>
                {referenceRows.map((item) => {
                  const pair = layout === "mangal" ? item.mangal! : item.krutidev!;
                  return (
                    <tr key={item.code}>
                      <td><code>{item.label}</code></td>
                      <td className="kg-glyph">{pair[0]}</td>
                      <td className="kg-glyph">{pair[1]}</td>
                      <td>{FINGER_META[item.finger].label}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="kg-codes">
            <h4>Key Combinations & Alt Codes</h4>
            <div className="kg-codes-grid">
              {SPECIAL_CODES.filter((c) => c.layout === layout).map((item) => (
                <div key={item.code} className="kg-code-row">
                  <code>{item.code}</code>
                  <span>{item.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
