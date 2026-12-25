export type FingerId =
  | "left-pinky"
  | "left-ring"
  | "left-middle"
  | "left-index"
  | "right-index"
  | "right-middle"
  | "right-ring"
  | "right-pinky"
  | "left-thumb"
  | "right-thumb";

export type KeyboardLayoutMode = "english" | "mangal" | "krutidev";

export interface FullKeyDef {
  code: string;
  label: string;
  shiftLabel?: string;
  width: number; // in keyboard units (total 15u per row)
  finger: FingerId;
  home?: boolean;
  bump?: boolean;
  isModifier?: boolean;
  isSpace?: boolean;
  mangal?: [string, string];
  krutidev?: [string, string];
}

export const FINGER_META: Record<FingerId, { label: string; color: string }> = {
  "left-pinky": { label: "Left pinky", color: "#e15b6d" },
  "left-ring": { label: "Left ring", color: "#e5893e" },
  "left-middle": { label: "Left middle", color: "#c9a21b" },
  "left-index": { label: "Left index", color: "#289e6b" },
  "left-thumb": { label: "Left thumb", color: "#6554df" },
  "right-thumb": { label: "Right thumb", color: "#6554df" },
  "right-index": { label: "Right index", color: "#238dc9" },
  "right-middle": { label: "Right middle", color: "#6565dc" },
  "right-ring": { label: "Right ring", color: "#9c5ed1" },
  "right-pinky": { label: "Right pinky", color: "#cf5b9f" },
};

// Standard ANSI 60% staggered grid totaling exactly 15u per row
export const FULL_KEYBOARD_ROWS: FullKeyDef[][] = [
  [
    { code: "`", label: "`", shiftLabel: "~", width: 1, finger: "left-pinky" },
    { code: "1", label: "1", shiftLabel: "!", width: 1, finger: "left-pinky" },
    { code: "2", label: "2", shiftLabel: "@", width: 1, finger: "left-ring" },
    { code: "3", label: "3", shiftLabel: "#", width: 1, finger: "left-middle" },
    { code: "4", label: "4", shiftLabel: "$", width: 1, finger: "left-index" },
    { code: "5", label: "5", shiftLabel: "%", width: 1, finger: "left-index" },
    { code: "6", label: "6", shiftLabel: "^", width: 1, finger: "right-index" },
    { code: "7", label: "7", shiftLabel: "&", width: 1, finger: "right-index" },
    { code: "8", label: "8", shiftLabel: "*", width: 1, finger: "right-middle" },
    { code: "9", label: "9", shiftLabel: "(", width: 1, finger: "right-ring" },
    { code: "0", label: "0", shiftLabel: ")", width: 1, finger: "right-pinky" },
    { code: "-", label: "-", shiftLabel: "_", width: 1, finger: "right-pinky" },
    { code: "=", label: "=", shiftLabel: "+", width: 1, finger: "right-pinky" },
    { code: "Backspace", label: "⌫", width: 2, finger: "right-pinky", isModifier: true },
  ],
  [
    { code: "Tab", label: "Tab", width: 1.5, finger: "left-pinky", isModifier: true },
    { code: "q", label: "Q", width: 1, finger: "left-pinky", mangal: ["ौ", "औ"], krutidev: ["ु", "फ"] },
    { code: "w", label: "W", width: 1, finger: "left-ring", mangal: ["ै", "ऐ"], krutidev: ["ू", "ॅ"] },
    { code: "e", label: "E", width: 1, finger: "left-middle", mangal: ["ा", "आ"], krutidev: ["म", "म्"] },
    { code: "r", label: "R", width: 1, finger: "left-index", mangal: ["ी", "ई"], krutidev: ["त", "त्"] },
    { code: "t", label: "T", width: 1, finger: "left-index", mangal: ["ू", "ऊ"], krutidev: ["ज", "ज्"] },
    { code: "y", label: "Y", width: 1, finger: "right-index", mangal: ["ब", "भ"], krutidev: ["ल", "ल्"] },
    { code: "u", label: "U", width: 1, finger: "right-index", mangal: ["ह", "ङ"], krutidev: ["न", "न्"] },
    { code: "i", label: "I", width: 1, finger: "right-middle", mangal: ["ग", "घ"], krutidev: ["प", "प्"] },
    { code: "o", label: "O", width: 1, finger: "right-ring", mangal: ["द", "ध"], krutidev: ["व", "व्"] },
    { code: "p", label: "P", width: 1, finger: "right-pinky", mangal: ["ज", "झ"], krutidev: ["च", "च्"] },
    { code: "[", label: "[", shiftLabel: "{", width: 1, finger: "right-pinky", mangal: ["ड", "ढ"], krutidev: ["ख्", "क्ष्"] },
    { code: "]", label: "]", shiftLabel: "}", width: 1, finger: "right-pinky", mangal: ["़", "ञ"], krutidev: [",", "द्व"] },
    { code: "\\", label: "\\", shiftLabel: "|", width: 1.5, finger: "right-pinky", mangal: ["ॉ", "ऑ"], krutidev: ["?", "."] },
  ],
  [
    { code: "CapsLock", label: "Caps", width: 1.75, finger: "left-pinky", isModifier: true },
    { code: "a", label: "A", width: 1, finger: "left-pinky", home: true, mangal: ["ो", "ओ"], krutidev: ["ं", "।"] },
    { code: "s", label: "S", width: 1, finger: "left-ring", home: true, mangal: ["े", "ए"], krutidev: ["े", "ै"] },
    { code: "d", label: "D", width: 1, finger: "left-middle", home: true, mangal: ["्", "अ"], krutidev: ["क", "क्"] },
    { code: "f", label: "F", width: 1, finger: "left-index", home: true, bump: true, mangal: ["ि", "इ"], krutidev: ["ि", "थ्"] },
    { code: "g", label: "G", width: 1, finger: "left-index", mangal: ["ु", "उ"], krutidev: ["ह", "ळ"] },
    { code: "h", label: "H", width: 1, finger: "right-index", mangal: ["प", "फ"], krutidev: ["ी", "भ्"] },
    { code: "j", label: "J", width: 1, finger: "right-index", home: true, bump: true, mangal: ["र", "ऱ"], krutidev: ["र", "श्र"] },
    { code: "k", label: "K", width: 1, finger: "right-middle", home: true, mangal: ["क", "ख"], krutidev: ["ा", "ज्ञ"] },
    { code: "l", label: "L", width: 1, finger: "right-ring", home: true, mangal: ["त", "थ"], krutidev: ["स", "स्"] },
    { code: ";", label: ";", shiftLabel: ":", width: 1, finger: "right-pinky", home: true, mangal: ["च", "छ"], krutidev: ["य", "रू"] },
    { code: "'", label: "'", shiftLabel: "\"", width: 1, finger: "right-pinky", mangal: ["ट", "ठ"], krutidev: ["श्", "ष्"] },
    { code: "Enter", label: "Enter", width: 2.25, finger: "right-pinky", isModifier: true },
  ],
  [
    { code: "ShiftLeft", label: "Shift", width: 2.25, finger: "left-pinky", isModifier: true },
    { code: "z", label: "Z", width: 1, finger: "left-pinky", mangal: ["े", "ॅ"], krutidev: ["्र", "र्"] },
    { code: "x", label: "X", width: 1, finger: "left-ring", mangal: ["ं", "ँ"], krutidev: ["ग", "ग्"] },
    { code: "c", label: "C", width: 1, finger: "left-middle", mangal: ["म", "ण"], krutidev: ["ब", "ब्"] },
    { code: "v", label: "V", width: 1, finger: "left-index", mangal: ["न", "ऩ"], krutidev: ["अ", "ट"] },
    { code: "b", label: "B", width: 1, finger: "left-index", mangal: ["व", "ऴ"], krutidev: ["इ", "ठ"] },
    { code: "n", label: "N", width: 1, finger: "right-index", mangal: ["ल", "ळ"], krutidev: ["द", "छ"] },
    { code: "m", label: "M", width: 1, finger: "right-index", mangal: ["स", "श"], krutidev: ["उ", "ड"] },
    { code: ",", label: ",", shiftLabel: "<", width: 1, finger: "right-middle", mangal: [",", "ष"], krutidev: ["ए", "ढ"] },
    { code: ".", label: ".", shiftLabel: ">", width: 1, finger: "right-ring", mangal: [".", "।"], krutidev: ["ण", "झ"] },
    { code: "/", label: "/", shiftLabel: "?", width: 1, finger: "right-pinky", mangal: ["य", "य़"], krutidev: ["ध्", "घ्"] },
    { code: "ShiftRight", label: "Shift", width: 2.75, finger: "right-pinky", isModifier: true },
  ],
  [
    { code: "CtrlLeft", label: "Ctrl", width: 1.5, finger: "left-pinky", isModifier: true },
    { code: "AltLeft", label: "Alt", width: 1.5, finger: "left-thumb", isModifier: true },
    { code: " ", label: "Space", width: 7.5, finger: "right-thumb", isSpace: true },
    { code: "AltRight", label: "Alt", width: 1.5, finger: "right-thumb", isModifier: true },
    { code: "CtrlRight", label: "Ctrl", width: 3, finger: "right-pinky", isModifier: true },
  ],
];

export const ALL_FULL_KEYS = FULL_KEYBOARD_ROWS.flat();

export const SPECIAL_CODES: Array<{ code: string; name: string; layout: "krutidev" | "mangal" }> = [
  { code: "Alt + 0161", name: "ँ (Chandrabindu)", layout: "krutidev" },
  { code: "Alt + 0170", name: "्र (Ra matra)", layout: "krutidev" },
  { code: "Alt + 0182", name: "ॐ (Om)", layout: "krutidev" },
  { code: "Alt + 0197", name: "ृ (Ri matra)", layout: "krutidev" },
  { code: "Alt + 0216", name: "क्र (Kra)", layout: "krutidev" },
  { code: "Alt + 0228", name: "द्व (Dva)", layout: "krutidev" },
  { code: "Alt + 0230", name: "हृ (Hri)", layout: "krutidev" },
  { code: "K + D", name: "क + ् (Halant)", layout: "mangal" },
  { code: "D + E", name: "क + ा = का", layout: "mangal" },
  { code: "Shift + .", name: "। (Purna Viram)", layout: "mangal" },
];

export function resolveKeyForChar(
  char: string | undefined,
  layout: KeyboardLayoutMode = "english",
): { key: FullKeyDef | null; needsShift: boolean; shiftSide: "ShiftLeft" | "ShiftRight" | null } {
  if (!char) return { key: null, needsShift: false, shiftSide: null };
  if (char === " " || char === "\u00a0") {
    const spaceKey = ALL_FULL_KEYS.find((k) => k.code === " ") ?? null;
    return { key: spaceKey, needsShift: false, shiftSide: null };
  }
  if (char === "\n") {
    return { key: ALL_FULL_KEYS.find((k) => k.code === "Enter") ?? null, needsShift: false, shiftSide: null };
  }

  if (layout === "english") {
    const lower = char.toLowerCase();
    const isUpper = /^[A-Z]$/u.test(char);
    const direct = ALL_FULL_KEYS.find((k) => k.code === lower && !k.isModifier);
    if (direct) {
      const rightHand = direct.finger.startsWith("right");
      return { key: direct, needsShift: isUpper, shiftSide: isUpper ? (rightHand ? "ShiftLeft" : "ShiftRight") : null };
    }
    const shifted = ALL_FULL_KEYS.find((k) => k.shiftLabel === char);
    if (shifted) {
      const rightHand = shifted.finger.startsWith("right");
      return { key: shifted, needsShift: true, shiftSide: rightHand ? "ShiftLeft" : "ShiftRight" };
    }
    return { key: null, needsShift: false, shiftSide: null };
  }

  for (const k of ALL_FULL_KEYS) {
    const pair = layout === "mangal" ? k.mangal : k.krutidev;
    if (!pair) continue;
    if (pair[0] === char) return { key: k, needsShift: false, shiftSide: null };
    if (pair[1] === char) {
      const rightHand = k.finger.startsWith("right");
      return { key: k, needsShift: true, shiftSide: rightHand ? "ShiftLeft" : "ShiftRight" };
    }
  }
  return { key: null, needsShift: false, shiftSide: null };
}
