export type HindiKeyboardLayout = 'phonetic' | 'inscript' | 'krutidev' | 'ime';

export interface KeyHintInfo {
  char: string;
  keyLabel: string;
  shiftRequired?: boolean;
  sequenceHint?: string;
  category: 'vowel' | 'matra' | 'consonant' | 'sign' | 'space' | 'punctuation';
  romanSound: string;
}

export const LAYOUT_META: Record<
  HindiKeyboardLayout,
  { name: string; shortName: string; description: string }
> = {
  phonetic: {
    name: 'Phonetic (Hinglish)',
    shortName: 'Phonetic',
    description: 'Type Hindi sounds on any English keyboard (e.g., ch → च, k → क, a → ा)',
  },
  inscript: {
    name: 'InScript (Standard)',
    shortName: 'InScript',
    description: 'Official Indian Govt & Windows Hindi key positions (e.g., ; → च, k → क)',
  },
  krutidev: {
    name: 'Kruti Dev (Remington)',
    shortName: 'Kruti Dev',
    description: 'Classic Indian exam Remington key positions (e.g., p → च, d → क, k → ा)',
  },
  ime: {
    name: 'OS Keyboard / IME',
    shortName: 'OS IME',
    description: 'Use your device’s native Hindi keyboard or on-screen virtual keys',
  },
};

// Direct 1-key InScript mapping (Standard Govt of India / Windows Hindi InScript)
export const INSCRIPT_KEY_TO_CHAR: Record<string, string> = {
  // Unshifted Matras & Signs (Left hand)
  e: 'ा',
  f: 'ि',
  r: 'ी',
  g: 'ु',
  t: 'ू',
  s: 'े',
  w: 'ै',
  a: 'ो',
  q: 'ौ',
  d: '्',
  x: 'ं',
  '`': '़',
  '=': 'ृ',
  '-': '-',
  // Unshifted Consonants (Right hand & center)
  k: 'क',
  i: 'ग',
  ';': 'च',
  p: 'ज',
  "'": 'ट',
  '[': 'ड',
  l: 'त',
  o: 'द',
  v: 'न',
  h: 'प',
  y: 'ब',
  c: 'म',
  '/': 'य',
  j: 'र',
  n: 'ल',
  b: 'व',
  m: 'स',
  u: 'ह',
  ']': '़',
  // Shifted Vowels (Left hand)
  D: 'अ',
  E: 'आ',
  F: 'इ',
  R: 'ई',
  G: 'उ',
  T: 'ऊ',
  S: 'ए',
  W: 'ऐ',
  A: 'ओ',
  Q: 'औ',
  '+': 'ऋ',
  X: 'ँ',
  '~': 'ऑ',
  Z: 'ॉ',
  z: 'ॉ',
  // Shifted Consonants & Signs
  K: 'ख',
  I: 'घ',
  U: 'ङ',
  ':': 'छ',
  P: 'झ',
  '}': 'ञ',
  '"': 'ठ',
  '{': 'ढ',
  C: 'ण',
  L: 'थ',
  O: 'ध',
  H: 'फ',
  Y: 'भ',
  M: 'श',
  '<': 'ष',
  '>': '।',
  '.': '।',
  ',': ',',
  '?': '?',
  _: 'ः',
  '&': 'क्ष',
  '*': 'त्र',
  '%': 'ज्ञ',
};

// Remington / Kruti Dev physical key positions mapped cleanly to Unicode Devanagari
export const KRUTIDEV_KEY_TO_CHAR: Record<string, string> = {
  // Vowels & Matras
  k: 'ा',
  f: 'ि',
  h: 'ी',
  q: 'ु',
  w: 'ू',
  s: 'े',
  S: 'ै',
  a: 'ं',
  W: 'ँ',
  v: 'अ',
  b: 'इ',
  m: 'उ',
  '^': 'ऊ',
  ',': 'ए',
  '@': 'ऐ',
  '#': 'ओ',
  '$': 'औ',
  '~': '्',
  '`': '्',
  '-': 'ः',
  _: 'ऋ',
  // Consonants
  d: 'क',
  '[': 'ख',
  x: 'ग',
  '\\': 'घ',
  p: 'च',
  N: 'छ',
  t: 'ज',
  ']': 'झ',
  V: 'ट',
  B: 'ठ',
  M: 'ड',
  ')': 'ढ',
  '.': 'ण',
  r: 'त',
  F: 'थ',
  n: 'द',
  '/': 'ध',
  u: 'न',
  i: 'प',
  Q: 'फ',
  c: 'ब',
  H: 'भ',
  C: 'भ',
  e: 'म',
  ';': 'य',
  j: 'र',
  y: 'ल',
  o: 'व',
  "'": 'श',
  '"': 'ष',
  l: 'स',
  g: 'ह',
  A: '।',
  '&': 'क्ष',
  '*': 'त्र',
  K: 'ज्ञ',
  '>': '।',
};

// Reverse maps + Phonetic descriptions for every Devanagari character
const CHAR_METADATA: Record<
  string,
  {
    phonetic: string[];
    roman: string;
    category: KeyHintInfo['category'];
    inscriptOverride?: string;
    krutidevOverride?: string;
  }
> = {
  ' ': { phonetic: ['Space'], roman: 'Space', category: 'space', inscriptOverride: 'Space', krutidevOverride: 'Space' },
  '।': { phonetic: ['.', '|'], roman: 'Purna Viram (.)', category: 'punctuation' },
  '.': { phonetic: ['.'], roman: 'Dot (.)', category: 'punctuation' },
  ',': { phonetic: [','], roman: 'Comma (,)', category: 'punctuation' },
  '!': { phonetic: ['!'], roman: 'Exclamation (!)', category: 'punctuation' },
  '?': { phonetic: ['?'], roman: 'Question (?)', category: 'punctuation' },

  // Independent Vowels
  'अ': { phonetic: ['a'], roman: 'a', category: 'vowel' },
  'आ': { phonetic: ['aa', 'A'], roman: 'aa', category: 'vowel', krutidevOverride: 'v then k (or E)' },
  'इ': { phonetic: ['i'], roman: 'i', category: 'vowel' },
  'ई': { phonetic: ['ee', 'ii', 'I'], roman: 'ee', category: 'vowel', krutidevOverride: 'b then Z' },
  'उ': { phonetic: ['u'], roman: 'u', category: 'vowel' },
  'ऊ': { phonetic: ['oo', 'uu', 'U'], roman: 'oo', category: 'vowel' },
  'ऋ': { phonetic: ['ri', 'R'], roman: 'ri', category: 'vowel' },
  'ए': { phonetic: ['e'], roman: 'e', category: 'vowel' },
  'ऐ': { phonetic: ['ai'], roman: 'ai', category: 'vowel' },
  'ओ': { phonetic: ['o'], roman: 'o', category: 'vowel' },
  'औ': { phonetic: ['au', 'ou'], roman: 'au', category: 'vowel' },

  // Matras & Signs
  'ा': { phonetic: ['a', 'aa'], roman: 'aa matra', category: 'matra' },
  'ि': { phonetic: ['i'], roman: 'i matra', category: 'matra' },
  'ी': { phonetic: ['ee', 'ii', 'I'], roman: 'ee matra', category: 'matra' },
  'ु': { phonetic: ['u'], roman: 'u matra', category: 'matra' },
  'ू': { phonetic: ['oo', 'uu', 'U'], roman: 'oo matra', category: 'matra' },
  'ृ': { phonetic: ['ri', 'R'], roman: 'ri matra', category: 'matra' },
  'े': { phonetic: ['e'], roman: 'e matra', category: 'matra' },
  'ै': { phonetic: ['ai'], roman: 'ai matra', category: 'matra' },
  'ो': { phonetic: ['o'], roman: 'o matra', category: 'matra' },
  'ौ': { phonetic: ['au', 'ou'], roman: 'au matra', category: 'matra' },
  'ॉ': { phonetic: ['o', 'au'], roman: 'short o', category: 'matra' },
  'ं': { phonetic: ['n', 'm', 'M'], roman: 'anusvara (n/m)', category: 'sign' },
  'ँ': { phonetic: ['N', 'n'], roman: 'chandrabindu', category: 'sign' },
  'ः': { phonetic: ['H', 'h'], roman: 'visarga', category: 'sign' },
  '्': { phonetic: ['x', '/'], roman: 'halant (half-letter)', category: 'sign' },
  '़': { phonetic: ['z', '.'], roman: 'nukta dot', category: 'sign' },

  // Consonants
  'क': { phonetic: ['k'], roman: 'ka', category: 'consonant' },
  'ख': { phonetic: ['kh', 'K'], roman: 'kha', category: 'consonant' },
  'ग': { phonetic: ['g'], roman: 'ga', category: 'consonant' },
  'घ': { phonetic: ['gh', 'G'], roman: 'gha', category: 'consonant' },
  'ङ': { phonetic: ['ng'], roman: 'nga', category: 'consonant' },
  'च': { phonetic: ['ch', 'c'], roman: 'cha', category: 'consonant' },
  'छ': { phonetic: ['chh', 'C'], roman: 'chha', category: 'consonant' },
  'ज': { phonetic: ['j'], roman: 'ja', category: 'consonant' },
  'झ': { phonetic: ['jh', 'J'], roman: 'jha', category: 'consonant' },
  'ञ': { phonetic: ['ny'], roman: 'nya', category: 'consonant' },
  'ट': { phonetic: ['T', 't'], roman: 'Ta', category: 'consonant' },
  'ठ': { phonetic: ['Th', 'T'], roman: 'Tha', category: 'consonant' },
  'ड': { phonetic: ['D', 'd'], roman: 'Da', category: 'consonant' },
  'ढ': { phonetic: ['Dh', 'D'], roman: 'Dha', category: 'consonant' },
  'ण': { phonetic: ['N', 'n'], roman: 'Na', category: 'consonant' },
  'त': { phonetic: ['t'], roman: 'ta', category: 'consonant' },
  'थ': { phonetic: ['th'], roman: 'tha', category: 'consonant' },
  'द': { phonetic: ['d'], roman: 'da', category: 'consonant' },
  'ध': { phonetic: ['dh'], roman: 'dha', category: 'consonant' },
  'न': { phonetic: ['n'], roman: 'na', category: 'consonant' },
  'प': { phonetic: ['p'], roman: 'pa', category: 'consonant' },
  'फ': { phonetic: ['ph', 'f'], roman: 'pha / fa', category: 'consonant' },
  'ब': { phonetic: ['b'], roman: 'ba', category: 'consonant' },
  'भ': { phonetic: ['bh', 'B'], roman: 'bha', category: 'consonant' },
  'म': { phonetic: ['m'], roman: 'ma', category: 'consonant' },
  'य': { phonetic: ['y'], roman: 'ya', category: 'consonant' },
  'र': { phonetic: ['r'], roman: 'ra', category: 'consonant' },
  'ल': { phonetic: ['l'], roman: 'la', category: 'consonant' },
  'ळ': { phonetic: ['L'], roman: 'La', category: 'consonant' },
  'व': { phonetic: ['v', 'w'], roman: 'va / wa', category: 'consonant' },
  'श': { phonetic: ['sh', 'S'], roman: 'sha', category: 'consonant' },
  'ष': { phonetic: ['Sh', 'sh'], roman: 'Sha', category: 'consonant' },
  'स': { phonetic: ['s'], roman: 'sa', category: 'consonant' },
  'ह': { phonetic: ['h'], roman: 'ha', category: 'consonant' },
  'ड़': { phonetic: ['R', 'd'], roman: 'Da (nukta)', category: 'consonant' },
  'ढ़': { phonetic: ['Rh', 'dh'], roman: 'Dha (nukta)', category: 'consonant' },
};

// Precompute reverse lookups for InScript and Kruti Dev
const INSCRIPT_CHAR_TO_KEY: Record<string, string> = {};
for (const [key, ch] of Object.entries(INSCRIPT_KEY_TO_CHAR)) {
  if (!INSCRIPT_CHAR_TO_KEY[ch]) {
    INSCRIPT_CHAR_TO_KEY[ch] = key;
  }
}

const KRUTIDEV_CHAR_TO_KEY: Record<string, string> = {};
for (const [key, ch] of Object.entries(KRUTIDEV_KEY_TO_CHAR)) {
  if (!KRUTIDEV_CHAR_TO_KEY[ch]) {
    KRUTIDEV_CHAR_TO_KEY[ch] = key;
  }
}

function isShiftChar(k: string): boolean {
  if (k.length !== 1) return false;
  return (
    (k >= 'A' && k <= 'Z') ||
    '~!@#$%^&*()_+{}|:"<>?'.includes(k)
  );
}

export function getKeyHintForChar(
  char: string,
  layout: HindiKeyboardLayout
): KeyHintInfo {
  if (!char) {
    return {
      char: '',
      keyLabel: '—',
      category: 'space',
      romanSound: '',
    };
  }

  if (char === ' ') {
    return {
      char: ' ',
      keyLabel: 'Space',
      category: 'space',
      romanSound: 'Spacebar',
    };
  }

  const meta = CHAR_METADATA[char];
  const category = meta?.category ?? 'consonant';
  const romanSound = meta?.roman ?? char;

  if (layout === 'inscript') {
    const k = meta?.inscriptOverride ?? INSCRIPT_CHAR_TO_KEY[char];
    if (k) {
      const shifted = k.length === 1 && isShiftChar(k);
      return {
        char,
        keyLabel: k,
        shiftRequired: shifted,
        sequenceHint: shifted ? `Shift + ${k.toLowerCase()}` : `Press [ ${k} ]`,
        category,
        romanSound,
      };
    }
  }

  if (layout === 'krutidev') {
    const k = meta?.krutidevOverride ?? KRUTIDEV_CHAR_TO_KEY[char];
    if (k) {
      const shifted = k.length === 1 && isShiftChar(k);
      return {
        char,
        keyLabel: k,
        shiftRequired: shifted,
        sequenceHint:
          k.length > 1
            ? k
            : shifted
            ? `Shift + ${k.toLowerCase()}`
            : `Press [ ${k} ]`,
        category,
        romanSound,
      };
    }
  }

  if (layout === 'phonetic' || layout === 'ime') {
    const seqs = meta?.phonetic;
    if (seqs && seqs.length > 0) {
      return {
        char,
        keyLabel: seqs[0],
        sequenceHint:
          seqs.length > 1 ? `Type [ ${seqs[0]} ] or [ ${seqs[1]} ]` : `Type [ ${seqs[0]} ]`,
        category,
        romanSound,
      };
    }
  }

  return {
    char,
    keyLabel: char,
    sequenceHint: `Type ${char}`,
    category,
    romanSound,
  };
}

/**
 * Context-aware key translator for built-in Hindi layouts (so users can type
 * Hindi directly on a regular English QWERTY keyboard without installing OS IME).
 */
export function resolveBuiltInHindiKey(
  rawKey: string,
  expectedChar: string,
  layout: HindiKeyboardLayout,
  currentBuffer: string
): {
  handled: boolean;
  outputText?: string;
  nextBuffer: string;
  isTypo?: boolean;
} {
  if (layout === 'ime') {
    return { handled: false, nextBuffer: '' };
  }

  if (rawKey === ' ') {
    return { handled: true, outputText: ' ', nextBuffer: '' };
  }

  if (layout === 'inscript') {
    const mapped = INSCRIPT_KEY_TO_CHAR[rawKey];
    if (mapped) {
      return { handled: true, outputText: mapped, nextBuffer: '' };
    }
    // Pass ASCII punctuation straight through if expected matches
    if (rawKey.length === 1) {
      return { handled: true, outputText: rawKey, nextBuffer: '' };
    }
    return { handled: false, nextBuffer: '' };
  }

  if (layout === 'krutidev') {
    // Support compound Kruti Dev vowels seamlessly (`v` + `k` -> आ, `b` + `Z` -> ई)
    if (expectedChar === 'आ') {
      if (currentBuffer === '' && rawKey === 'v') {
        return { handled: true, nextBuffer: 'v' };
      }
      if (currentBuffer === 'v' && rawKey === 'k') {
        return { handled: true, outputText: 'आ', nextBuffer: '' };
      }
    }
    if (expectedChar === 'ई') {
      if (currentBuffer === '' && rawKey === 'b') {
        return { handled: true, nextBuffer: 'b' };
      }
      if (currentBuffer === 'b' && (rawKey === 'Z' || rawKey === 'h')) {
        return { handled: true, outputText: 'ई', nextBuffer: '' };
      }
    }

    const mapped = KRUTIDEV_KEY_TO_CHAR[rawKey];
    if (mapped) {
      return { handled: true, outputText: mapped, nextBuffer: '' };
    }
    if (rawKey.length === 1) {
      return { handled: true, outputText: rawKey, nextBuffer: '' };
    }
    return { handled: false, nextBuffer: '' };
  }

  // Phonetic mode: smart context-aware multi-key matching against expectedChar!
  if (layout === 'phonetic') {
    if (rawKey.length !== 1) {
      return { handled: false, nextBuffer: currentBuffer };
    }

    const meta = CHAR_METADATA[expectedChar];
    const candidates = meta?.phonetic ?? [];
    const nextBuf = currentBuffer + rawKey;

    // 1. Exact full match against any valid phonetic sequence for expectedChar
    if (
      candidates.some(
        (seq) => seq === nextBuf || seq.toLowerCase() === nextBuf.toLowerCase()
      )
    ) {
      // Wait if user typed 'c' when only 'ch' is expected, etc. — exact match check handles 'ch'
      const exactSeq = candidates.find(
        (seq) => seq === nextBuf || (seq.length === 1 && seq === rawKey)
      );
      if (exactSeq) {
        return { handled: true, outputText: expectedChar, nextBuffer: '' };
      }
      // Case-insensitive match if no case-sensitive prefix conflict
      const caseMatch = candidates.find(
        (seq) => seq.toLowerCase() === nextBuf.toLowerCase()
      );
      if (caseMatch) {
        return { handled: true, outputText: expectedChar, nextBuffer: '' };
      }
    }

    // 2. Partial prefix match (e.g., user typed 'c' for 'ch' -> buffer 'c', wait for 'h')
    if (
      candidates.some(
        (seq) =>
          seq.length > nextBuf.length &&
          seq.toLowerCase().startsWith(nextBuf.toLowerCase())
      )
    ) {
      return { handled: true, nextBuffer: nextBuf };
    }

    // 3. Also check fresh 1-key match if buffer got stale
    if (currentBuffer.length > 0) {
      if (candidates.some((seq) => seq === rawKey)) {
        return { handled: true, outputText: expectedChar, nextBuffer: '' };
      }
      if (
        candidates.some(
          (seq) =>
            seq.length > 1 &&
            seq.toLowerCase().startsWith(rawKey.toLowerCase())
        )
      ) {
        return { handled: true, nextBuffer: rawKey };
      }
    }

    // 4. Direct ASCII match for punctuation / digits
    if (rawKey === expectedChar) {
      return { handled: true, outputText: rawKey, nextBuffer: '' };
    }

    // 5. Wrong key pressed in Phonetic mode -> trigger typo!
    return { handled: true, outputText: rawKey, nextBuffer: '', isTypo: true };
  }

  return { handled: false, nextBuffer: '' };
}

export interface ReferenceKeyGroup {
  title: string;
  items: Array<{ char: string; key: string }>;
}

export function getLayoutReferenceGroups(
  layout: HindiKeyboardLayout
): ReferenceKeyGroup[] {
  const pick = (chars: string[]) =>
    chars.map((ch) => ({
      char: ch,
      key: getKeyHintForChar(ch, layout).keyLabel,
    }));

  return [
    {
      title: 'Matras (मात्राएँ)',
      items: pick(['ा', 'ि', 'ी', 'ु', 'ू', 'े', 'ै', 'ो', 'ौ', 'ं', '्', 'ँ']),
    },
    {
      title: 'Vowels (स्वर)',
      items: pick(['अ', 'आ', 'इ', 'ई', 'उ', 'ऊ', 'ए', 'ऐ', 'ओ', 'औ']),
    },
    {
      title: 'Consonants (व्यंजन)',
      items: pick([
        'क', 'ख', 'ग', 'घ', 'च', 'छ', 'ज', 'झ',
        'ट', 'ठ', 'ड', 'ढ', 'ण', 'त', 'थ', 'द', 'ध', 'न',
        'प', 'फ', 'ब', 'भ', 'म', 'य', 'र', 'ल', 'व',
        'श', 'ष', 'स', 'ह', '।',
      ]),
    },
  ];
}
