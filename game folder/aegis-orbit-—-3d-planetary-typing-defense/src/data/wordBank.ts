import {
  SHARED_ALLY_CALLSIGNS,
  SHARED_ENGLISH_SENTENCES,
  SHARED_ENGLISH_WORDS,
  SHARED_HINDI_SENTENCES,
  SHARED_HINDI_WORDS,
} from '../../../../src/data/sharedWordLibrary';
import { KeyDef, KeyHintTarget, StageConfig, WordEntry } from '../types/game';

export const STAGES: StageConfig[] = [
  {
    stage: 1,
    name: 'Outer Relay',
    planetName: 'Aurelia IV',
    subtitle: 'Protect the perimeter orbital beacon',
    palette: { ocean: '#0d4f8b', land: '#1f7a68', atmosphere: '#38bdf8', accent: '#38bdf8', fog: '#081226' },
    rounds: 3,
    baseSpeed: 1.0,
    spawnIntervalSec: 3.1,
    maxConcurrent: 4,
    allyChance: 0.14,
    raiderChance: 0.55,
    dreadnoughtChance: 0.12,
  },
  {
    stage: 2,
    name: 'Amber Drift',
    planetName: 'Helios Prime',
    subtitle: 'High-speed strikers enter solar orbit',
    palette: { ocean: '#6b2f10', land: '#b45309', atmosphere: '#fbbf24', accent: '#fbbf24', fog: '#1b0f0a' },
    rounds: 3,
    baseSpeed: 1.25,
    spawnIntervalSec: 2.7,
    maxConcurrent: 5,
    allyChance: 0.16,
    raiderChance: 0.45,
    dreadnoughtChance: 0.18,
  },
  {
    stage: 3,
    name: 'Emerald Veil',
    planetName: 'Vespera',
    subtitle: 'Dense ion storm with armored carriers',
    palette: { ocean: '#064e3b', land: '#0f766e', atmosphere: '#34d399', accent: '#34d399', fog: '#061816' },
    rounds: 3,
    baseSpeed: 1.5,
    spawnIntervalSec: 2.4,
    maxConcurrent: 6,
    allyChance: 0.18,
    raiderChance: 0.38,
    dreadnoughtChance: 0.24,
  },
  {
    stage: 4,
    name: 'Crimson Bastion',
    planetName: 'Kestrel IX',
    subtitle: 'Heavy dreadnought blockade incoming',
    palette: { ocean: '#581c2b', land: '#9f1239', atmosphere: '#fb7185', accent: '#fb7185', fog: '#1a0912' },
    rounds: 3,
    baseSpeed: 1.75,
    spawnIntervalSec: 2.1,
    maxConcurrent: 6,
    allyChance: 0.18,
    raiderChance: 0.32,
    dreadnoughtChance: 0.28,
  },
  {
    stage: 5,
    name: 'Nebula Sanctum',
    planetName: 'Astralis',
    subtitle: 'Endless deep-space defense sector',
    palette: { ocean: '#2e1065', land: '#6d28d9', atmosphere: '#c084fc', accent: '#c084fc', fog: '#110924' },
    rounds: 4,
    baseSpeed: 2.0,
    spawnIntervalSec: 1.9,
    maxConcurrent: 7,
    allyChance: 0.2,
    raiderChance: 0.28,
    dreadnoughtChance: 0.32,
  },
];

export function getStageConfig(stage: number): StageConfig {
  const safeStage = Math.max(1, Math.floor(stage));
  if (safeStage <= STAGES.length) {
    return STAGES[safeStage - 1];
  }
  const base = STAGES[STAGES.length - 1];
  const extra = safeStage - STAGES.length;
  return {
    ...base,
    stage: safeStage,
    name: `Deep Frontier ${safeStage}`,
    baseSpeed: Math.min(3.4, base.baseSpeed + extra * 0.18),
    spawnIntervalSec: Math.max(1.25, base.spawnIntervalSec - extra * 0.1),
    maxConcurrent: Math.min(8, base.maxConcurrent + Math.floor(extra / 2)),
  };
}

export function normalizeDevanagariText(value: string): string {
  return value.normalize('NFC');
}

export function isDevanagariWord(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

// Pulled directly from the single centralized Typkira word & sentence library
export const ALLY_CALLSIGNS_EN: WordEntry[] = SHARED_ALLY_CALLSIGNS.english.map((w) => ({
  id: w.id,
  text: w.text,
  language: 'english',
  difficulty: 'easy',
  meaning: w.meaning,
}));

export const ALLY_CALLSIGNS_HI: WordEntry[] = SHARED_ALLY_CALLSIGNS.hindi.map((w) => ({
  id: w.id,
  text: w.text,
  language: 'hindi',
  difficulty: 'easy',
  meaning: w.meaning,
}));

export const BUILTIN_ENGLISH_WORDS: WordEntry[] = [
  ...SHARED_ENGLISH_WORDS.map((w) => ({
    id: w.id,
    text: w.text,
    language: 'english' as const,
    difficulty: w.difficulty,
    meaning: w.meaning,
  })),
  ...SHARED_ENGLISH_SENTENCES.map((s) => ({
    id: s.id,
    text: s.text,
    language: 'english' as const,
    difficulty: 'sentence' as const,
    meaning: s.meaning,
  })),
];

export const BUILTIN_HINDI_WORDS: WordEntry[] = [
  ...SHARED_HINDI_WORDS.map((w) => ({
    id: w.id,
    text: w.text,
    language: 'hindi' as const,
    difficulty: w.difficulty,
    meaning: w.meaning,
  })),
  ...SHARED_HINDI_SENTENCES.map((s) => ({
    id: s.id,
    text: s.text,
    language: 'hindi' as const,
    difficulty: 'sentence' as const,
    meaning: s.meaning,
  })),
];

export const KEYBOARD_ROWS: KeyDef[][] = [
  [
    { code: 'Backquote', en: '`', enShift: '~', hi: '़', hiShift: 'ॉ', u: 1 },
    { code: 'Digit1', en: '1', enShift: '!', hi: '1', hiShift: 'ऍ', u: 1 },
    { code: 'Digit2', en: '2', enShift: '@', hi: '2', hiShift: 'ॅ', u: 1 },
    { code: 'Digit3', en: '3', enShift: '#', hi: '3', hiShift: '्र', u: 1 },
    { code: 'Digit4', en: '4', enShift: '$', hi: '4', hiShift: 'र्', u: 1 },
    { code: 'Digit5', en: '5', enShift: '%', hi: '5', hiShift: 'ज्ञ', u: 1 },
    { code: 'Digit6', en: '6', enShift: '^', hi: '6', hiShift: 'त्र', u: 1 },
    { code: 'Digit7', en: '7', enShift: '&', hi: '7', hiShift: 'क्ष', u: 1 },
    { code: 'Digit8', en: '8', enShift: '*', hi: '8', hiShift: 'श्र', u: 1 },
    { code: 'Digit9', en: '9', enShift: '(', hi: '9', hiShift: '(', u: 1 },
    { code: 'Digit0', en: '0', enShift: ')', hi: '0', hiShift: ')', u: 1 },
    { code: 'Minus', en: '-', enShift: '_', hi: '-', hiShift: 'ः', u: 1 },
    { code: 'Equal', en: '=', enShift: '+', hi: 'ृ', hiShift: 'ऋ', u: 1 },
    { code: 'Backspace', en: 'Bksp', enShift: 'Bksp', hi: 'Bksp', hiShift: 'Bksp', u: 2, isModifier: true },
  ],
  [
    { code: 'Tab', en: 'Tab', enShift: 'Tab', hi: 'Tab', hiShift: 'Tab', u: 1.5, isModifier: true },
    { code: 'KeyQ', en: 'q', enShift: 'Q', hi: 'ौ', hiShift: 'औ', u: 1 },
    { code: 'KeyW', en: 'w', enShift: 'W', hi: 'ै', hiShift: 'ऐ', u: 1 },
    { code: 'KeyE', en: 'e', enShift: 'E', hi: 'ा', hiShift: 'आ', u: 1 },
    { code: 'KeyR', en: 'r', enShift: 'R', hi: 'ी', hiShift: 'ई', u: 1 },
    { code: 'KeyT', en: 't', enShift: 'T', hi: 'ू', hiShift: 'ऊ', u: 1 },
    { code: 'KeyY', en: 'y', enShift: 'Y', hi: 'ब', hiShift: 'भ', u: 1 },
    { code: 'KeyU', en: 'u', enShift: 'U', hi: 'ह', hiShift: 'ङ', u: 1 },
    { code: 'KeyI', en: 'i', enShift: 'I', hi: 'ग', hiShift: 'घ', u: 1 },
    { code: 'KeyO', en: 'o', enShift: 'O', hi: 'द', hiShift: 'ध', u: 1 },
    { code: 'KeyP', en: 'p', enShift: 'P', hi: 'ज', hiShift: 'झ', u: 1 },
    { code: 'BracketLeft', en: '[', enShift: '{', hi: 'ड', hiShift: 'ढ', u: 1 },
    { code: 'BracketRight', en: ']', enShift: '}', hi: '़', hiShift: 'ञ', u: 1 },
    { code: 'Backslash', en: '\\', enShift: '|', hi: 'ॉ', hiShift: 'ऑ', u: 1.5 },
  ],
  [
    { code: 'CapsLock', en: 'Caps', enShift: 'Caps', hi: 'Caps', hiShift: 'Caps', u: 1.75, isModifier: true },
    { code: 'KeyA', en: 'a', enShift: 'A', hi: 'ो', hiShift: 'ओ', u: 1 },
    { code: 'KeyS', en: 's', enShift: 'S', hi: 'े', hiShift: 'ए', u: 1 },
    { code: 'KeyD', en: 'd', enShift: 'D', hi: '्', hiShift: 'अ', u: 1 },
    { code: 'KeyF', en: 'f', enShift: 'F', hi: 'ि', hiShift: 'इ', u: 1 },
    { code: 'KeyG', en: 'g', enShift: 'G', hi: 'ु', hiShift: 'उ', u: 1 },
    { code: 'KeyH', en: 'h', enShift: 'H', hi: 'प', hiShift: 'फ', u: 1 },
    { code: 'KeyJ', en: 'j', enShift: 'J', hi: 'र', hiShift: 'ऱ', u: 1 },
    { code: 'KeyK', en: 'k', enShift: 'K', hi: 'क', hiShift: 'ख', u: 1 },
    { code: 'KeyL', en: 'l', enShift: 'L', hi: 'त', hiShift: 'थ', u: 1 },
    { code: 'Semicolon', en: ';', enShift: ':', hi: 'च', hiShift: 'छ', u: 1 },
    { code: 'Quote', en: "'", enShift: '"', hi: 'ट', hiShift: 'ठ', u: 1 },
    { code: 'Enter', en: 'Enter', enShift: 'Enter', hi: 'Enter', hiShift: 'Enter', u: 2.25, isModifier: true },
  ],
  [
    { code: 'ShiftLeft', en: 'Shift', enShift: 'Shift', hi: 'Shift', hiShift: 'Shift', u: 2.25, isModifier: true },
    { code: 'KeyZ', en: 'z', enShift: 'Z', hi: 'े', hiShift: 'ऐ', u: 1 },
    { code: 'KeyX', en: 'x', enShift: 'X', hi: 'ं', hiShift: 'ँ', u: 1 },
    { code: 'KeyC', en: 'c', enShift: 'C', hi: 'म', hiShift: 'ण', u: 1 },
    { code: 'KeyV', en: 'v', enShift: 'V', hi: 'न', hiShift: 'ऩ', u: 1 },
    { code: 'KeyB', en: 'b', enShift: 'B', hi: 'व', hiShift: 'ळ', u: 1 },
    { code: 'KeyN', en: 'n', enShift: 'N', hi: 'ल', hiShift: 'ळ', u: 1 },
    { code: 'KeyM', en: 'm', enShift: 'M', hi: 'स', hiShift: 'श', u: 1 },
    { code: 'Comma', en: ',', enShift: '<', hi: ',', hiShift: 'ष', u: 1 },
    { code: 'Period', en: '.', enShift: '>', hi: '.', hiShift: '।', u: 1 },
    { code: 'Slash', en: '/', enShift: '?', hi: 'य', hiShift: 'य़', u: 1 },
    { code: 'ShiftRight', en: 'Shift', enShift: 'Shift', hi: 'Shift', hiShift: 'Shift', u: 2.75, isModifier: true },
  ],
  [
    { code: 'SpacerLeft', en: 'Tab', enShift: 'Tab', hi: 'Tab', hiShift: 'Tab', u: 3.5, isModifier: true },
    { code: 'Space', en: 'Space', enShift: 'Space', hi: 'Space', hiShift: 'Space', u: 8, isModifier: true },
    { code: 'SpacerRight', en: 'Bksp', enShift: 'Bksp', hi: 'Bksp', hiShift: 'Bksp', u: 3.5, isModifier: true },
  ],
];

export const INSCRIPT_CODE_MAP: Record<string, { normal: string; shift: string }> = {};
for (const row of KEYBOARD_ROWS) {
  for (const key of row) {
    if (!key.isModifier) {
      INSCRIPT_CODE_MAP[key.code] = { normal: key.hi, shift: key.hiShift };
    }
  }
}

export function getKeyHintForChar(char: string, lang: 'english' | 'hindi'): KeyHintTarget | null {
  if (char === ' ') {
    return { code: 'Space', shift: false, label: 'Space' };
  }
  for (const row of KEYBOARD_ROWS) {
    for (const key of row) {
      if (key.isModifier) continue;
      if (lang === 'hindi') {
        if (key.hi === char) return { code: key.code, shift: false, label: key.hi };
        if (key.hiShift === char) return { code: key.code, shift: true, label: key.hiShift };
      }
      if (key.en === char) return { code: key.code, shift: false, label: key.en };
      if (key.enShift === char) return { code: key.code, shift: true, label: key.enShift };
    }
  }
  return { code: '', shift: false, label: char };
}
