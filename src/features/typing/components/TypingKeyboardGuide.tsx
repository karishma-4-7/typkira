
import { useState } from "react";
import "./TypingKeyboardGuide.css";

type Finger =
  | "left-pinky"
  | "left-ring"
  | "left-middle"
  | "left-index"
  | "right-index"
  | "right-middle"
  | "right-ring"
  | "right-pinky"
  | "thumb";

interface KeyboardKey {
  key: string;
  finger: Finger;
  home: boolean;
}

const KEY_ROWS: KeyboardKey[][] = [
  [
    { key: "Q", finger: "left-pinky", home: false },
    { key: "W", finger: "left-ring", home: false },
    { key: "E", finger: "left-middle", home: false },
    { key: "R", finger: "left-index", home: false },
    { key: "T", finger: "left-index", home: false },
    { key: "Y", finger: "right-index", home: false },
    { key: "U", finger: "right-index", home: false },
    { key: "I", finger: "right-middle", home: false },
    { key: "O", finger: "right-ring", home: false },
    { key: "P", finger: "right-pinky", home: false },
  ],
  [
    { key: "A", finger: "left-pinky", home: true },
    { key: "S", finger: "left-ring", home: true },
    { key: "D", finger: "left-middle", home: true },
    { key: "F", finger: "left-index", home: true },
    { key: "G", finger: "left-index", home: true },
    { key: "H", finger: "right-index", home: true },
    { key: "J", finger: "right-index", home: true },
    { key: "K", finger: "right-middle", home: true },
    { key: "L", finger: "right-ring", home: true },
    { key: ";", finger: "right-pinky", home: true },
  ],
  [
    { key: "Z", finger: "left-pinky", home: false },
    { key: "X", finger: "left-ring", home: false },
    { key: "C", finger: "left-middle", home: false },
    { key: "V", finger: "left-index", home: false },
    { key: "B", finger: "left-index", home: false },
    { key: "N", finger: "right-index", home: false },
    { key: "M", finger: "right-index", home: false },
    { key: ",", finger: "right-middle", home: false },
    { key: ".", finger: "right-ring", home: false },
    { key: "/", finger: "right-pinky", home: false },
  ],
];



const FINGER_LABELS: Record<Finger, string> = {
  "left-pinky": "Left little finger",
  "left-ring": "Left ring finger",
  "left-middle": "Left middle finger",
  "left-index": "Left index finger",
  "right-index": "Right index finger",
  "right-middle": "Right middle finger",
  "right-ring": "Right ring finger",
  "right-pinky": "Right little finger",
  thumb: "Thumbs",
};

export default function TypingKeyboardGuide() {
  const [showAllKeys, setShowAllKeys] = useState(true);
  const [drillInput, setDrillInput] = useState("");
  const [drillMessage, setDrillMessage] = useState("");
  const homeRowDrill = "asdf jkl;";
  const nextCharacter = homeRowDrill[drillInput.length] ?? "";
  const nextKey = KEY_ROWS.flat().find(
    (item) => item.key.toLowerCase() === nextCharacter.toLowerCase(),
  );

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
      setDrillMessage(normalized.length === homeRowDrill.length ? "Great work — you completed the home-row drill." : "Correct. Keep going at a comfortable pace.");
    } else {
      setDrillMessage(`Use ${nextKey ? FINGER_LABELS[nextKey.finger] : "the correct finger"} for “${nextCharacter}”, then try again.`);
    }
  }

  return (
    <section
      className="keyboard-guide"
      aria-labelledby="keyboard-guide-title"
    >
      <header className="keyboard-guide__header">
        <p className="keyboard-guide__eyebrow">BEGINNER LESSON</p>

        <h2
          id="keyboard-guide-title"
          className="keyboard-guide__title"
        >
          Keyboard & Finger Placement
        </h2>

        <p className="keyboard-guide__description">
          Learn the home row first. Keep your fingers relaxed and
          return them to their starting positions after typing.
        </p>
      </header>

      <div className="keyboard-guide__toolbar">
        <div>
          <span className="keyboard-guide__section-label">
            KEYBOARD LAYOUT
          </span>
          <strong className="keyboard-guide__layout-name">
            English QWERTY
          </strong>
        </div>

        <button
          type="button"
          className="keyboard-guide__toggle"
          onClick={() => setShowAllKeys((value) => !value)}
          aria-pressed={showAllKeys}
        >
          {showAllKeys ? "Home row only" : "Show all rows"}
        </button>
      </div>

      <div className="keyboard-guide__keyboard-scroll">
        <div
          className="keyboard-guide__keyboard"
          aria-label="QWERTY keyboard finger guide"
        >
          {KEY_ROWS.filter(
            (_, index) => showAllKeys || index === 1
          ).map((row) => (
            <div
              className={`keyboard-guide__row ${
                row.some((key) => key.home)
                  ? "keyboard-guide__row--home"
                  : ""
              }`}
              key={row[0].key}
            >
              {row.map((item) => (
                <div
                  key={item.key}
                  title={FINGER_LABELS[item.finger]}
                  aria-label={`${item.key}, ${FINGER_LABELS[item.finger]}${
                    item.home ? ", home row" : ""
                  }`}
                  className={`keyboard-guide__key keyboard-guide__key--${item.finger} ${
                    item.home ? "keyboard-guide__key--home" : ""
                  } ${item.key.toLowerCase() === nextCharacter.toLowerCase() && nextCharacter ? "keyboard-guide__key--active" : ""}${
                    !nextCharacter && drillInput.length === homeRowDrill.length && item.key.toLowerCase() === "a" ? " keyboard-guide__key--complete" : ""
                  }`}
                >
                  {item.key}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="keyboard-guide__home-card">
        <div className="keyboard-guide__home-icon" aria-hidden="true">
          <span>A</span>
          <span>S</span>
          <span>D</span>
          <span>F</span>
        </div>

        <div>
          <h3>Start with the home row</h3>
          <p>
            Left fingers: A, S, D and F. Right fingers: J, K, L
            and semicolon (;). Use either thumb for the spacebar.
          </p>
        </div>
      </div>

      <div className="keyboard-guide__legend-section">
        <div className="keyboard-guide__legend-heading">
          <div>
            <span className="keyboard-guide__section-label">
              YOUR FINGER MAP
            </span>
            <h3>Finger colour guide</h3>
          </div>
          <span className="keyboard-guide__legend-count">
            8 fingers
          </span>
        </div>

        <div className="keyboard-guide__legend">
          {(Object.keys(FINGER_LABELS) as Finger[])
            .filter((finger) => finger !== "thumb")
            .map((finger) => (
              <div
                key={finger}
                className="keyboard-guide__legend-item"
              >
                <span
                  className={`keyboard-guide__legend-dot keyboard-guide__legend-dot--${finger}`}
                  aria-hidden="true"
                />
                <span>{FINGER_LABELS[finger]}</span>
              </div>
            ))}
        </div>
      </div>

      <div className="keyboard-guide__drill">
        <div className="keyboard-guide__drill-copy">
          <span className="keyboard-guide__section-label">TRY THE HOME ROW</span>
          <h3>Type <code>{homeRowDrill}</code></h3>
          <p>Use the highlighted key. Watch the finger label change as you move through the letters.</p>
          {nextCharacter ? (
            <strong className="keyboard-guide__next-finger">
              Next: {nextCharacter === " " ? "Spacebar · either thumb" : `${nextCharacter.toUpperCase()} · ${FINGER_LABELS[nextKey?.finger ?? "thumb"]}`}
            </strong>
          ) : (
            <strong className="keyboard-guide__next-finger keyboard-guide__next-finger--done">Home row complete</strong>
          )}
        </div>
        <div className="keyboard-guide__drill-input-wrap">
          <label htmlFor="home-row-drill">Your practice</label>
          <input
            id="home-row-drill"
            type="text"
            value={drillInput}
            maxLength={homeRowDrill.length}
            autoCapitalize="off"
            autoComplete="off"
            spellCheck={false}
            aria-describedby="home-row-drill-help"
            onPaste={(event) => event.preventDefault()}
            onChange={(event) => handleDrillChange(event.target.value)}
            placeholder="Type the highlighted keys"
          />
          <p id="home-row-drill-help" role="status" aria-live="polite">
            {drillMessage || `${drillInput.length} of ${homeRowDrill.length} keys correct`}
          </p>
          {drillInput.length > 0 && (
            <button type="button" onClick={() => { setDrillInput(""); setDrillMessage(""); }}>
              Try again
            </button>
          )}
        </div>
      </div>

      <div className="keyboard-guide__note">
        <span
          className="keyboard-guide__note-icon"
          aria-hidden="true"
        >
          i
        </span>
        <p>
          This guide covers standard English QWERTY touch typing.
          Hindi InScript, Remington and other exam-specific layouts
          need their own verified key maps.
        </p>
      </div>
    </section>
  );
}
