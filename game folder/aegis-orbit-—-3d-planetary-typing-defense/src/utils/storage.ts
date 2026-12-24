import { getScopedGameItem, setScopedGameItem } from '../../../../src/app/gameStorage';
import { GameSettings, WordEntry } from '../types/game';
import { isDevanagariWord, normalizeDevanagariText } from '../data/wordBank';

const SETTINGS_KEY = 'aegis_orbit_settings_v1';
const CUSTOM_WORDS_KEY = 'aegis_orbit_custom_words_v1';
const HIGH_SCORE_KEY = 'aegis_orbit_high_score_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  languageMode: 'bilingual',
  hindiInputMode: 'inscript',
  showKeyboardHint: true,
  muted: false,
  customWordsMixMode: 'mix',
};

export function loadSettings(): GameSettings {
  try {
    const raw = getScopedGameItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    setScopedGameItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadCustomWords(): WordEntry[] {
  try {
    const raw = getScopedGameItem(CUSTOM_WORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomWords(words: WordEntry[]): void {
  try {
    setScopedGameItem(CUSTOM_WORDS_KEY, JSON.stringify(words));
  } catch {
    // ignore storage quota errors
  }
}

export function createCustomWordEntry(text: string, meaning?: string): WordEntry {
  const clean = normalizeDevanagariText(text.trim().replace(/\s+/g, ' '));
  const lang = isDevanagariWord(clean) ? 'hindi' : 'english';
  const hasSpace = clean.includes(' ');
  const hasShiftOrComplex = /[A-Z0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(clean) || clean.includes('\u094D');
  const charLen = Array.from(clean).length;
  const difficulty = hasSpace
    ? 'sentence'
    : hasShiftOrComplex && charLen >= 13
    ? 'expert'
    : hasShiftOrComplex
    ? 'hard'
    : 'medium';
  return {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text: clean,
    language: lang,
    difficulty,
    meaning: meaning?.trim() || undefined,
    isCustom: true,
  };
}

export function loadHighScore(): number {
  try {
    const raw = getScopedGameItem(HIGH_SCORE_KEY);
    return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score: number): void {
  try {
    const prev = loadHighScore();
    if (score > prev) {
      setScopedGameItem(HIGH_SCORE_KEY, String(score));
    }
  } catch {
    // ignore
  }
}
