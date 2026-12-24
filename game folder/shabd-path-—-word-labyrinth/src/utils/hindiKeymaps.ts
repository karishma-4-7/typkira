import { HindiKeyboardLayout, KeyStep } from '../types/game';

/**
 * Kruti Dev 010 (Remington) single-character & conjunct mappings.
 * Handles the iconic short-i ('ि' -> 'f') pre-consonant ordering rule!
 */
const KRUTI_SINGLE: Record<string, string[]> = {
  // Independent Vowels
  'अ': ['v'],
  'आ': ['v', 'k'],
  'इ': ['b'],
  'ई': ['b', 'Z'],
  'उ': ['m'],
  'ऊ': ['Å'],
  'ऋ': ['_'],
  'ए': [','],
  'ऐ': [',', 's'],
  'ओ': ['v', 'k', 's'],
  'औ': ['v', 'k', 'S'],

  // Consonants
  'क': ['d'],
  'ख': ['[', 'k'],
  'ग': ['x'],
  'घ': ['?', 'k'],
  'च': ['p'],
  'छ': ['N'],
  'ज': ['t'],
  'झ': ['>', 'k'],
  'ट': ['V'],
  'ठ': ['B'],
  'ड': ['M'],
  'ड़': ['M', '+'],
  'ढ': ['<'],
  'ढ़': ['<', '+'],
  'ण': ['.', 'k'],
  'त': ['r'],
  'थ': ['F', 'k'],
  'द': ['n'],
  'ध': ['/', 'k'],
  'न': ['u'],
  'प': ['i'],
  'फ': ['Q'],
  'ब': ['c'],
  'भ': ['H', 'k'],
  'म': ['e'],
  'य': [';'],
  'र': ['j'],
  'ल': ['y'],
  'व': ['o'],
  'श': ["'", 'k'],
  'ष': ['"', 'k'],
  'स': ['l'],
  'ह': ['g'],

  // Matras & Modifiers
  'ा': ['k'],
  'ी': ['h'],
  'ु': ['q'],
  'ू': ['w'],
  'ृ': ['`'],
  'े': ['s'],
  'ै': ['S'],
  'ो': ['k', 's'],
  'ौ': ['k', 'S'],
  'ं': ['a'],
  'ँ': ['¡'],
  'ः': ['%'],
  '्': ['~'],
};

const KRUTI_HALF: Record<string, string> = {
  'क': 'D',
  'ख': '[',
  'ग': 'X',
  'घ': '?',
  'च': 'P',
  'ज': 'T',
  'झ': '>',
  'ण': '.',
  'त': 'R',
  'थ': 'F',
  'ध': '/',
  'न': 'U',
  'प': 'I',
  'ब': 'C',
  'भ': 'H',
  'म': 'E',
  'ल': 'Y',
  'व': 'O',
  'श': "'",
  'ष': '"',
  'स': 'L',
};

/**
 * Hindi InScript (Mangal Unicode Standard) QWERTY key mapping.
 */
const INSCRIPT_MAP: Record<string, string> = {
  // Independent Vowels
  'अ': 'D',
  'आ': 'E',
  'इ': 'F',
  'ई': 'R',
  'उ': 'G',
  'ऊ': 'T',
  'ऋ': '=',
  'ए': 'S',
  'ऐ': 'W',
  'ओ': 'A',
  'औ': 'Q',

  // Matras & Modifiers
  'ा': 'e',
  'ि': 'f',
  'ी': 'r',
  'ु': 'g',
  'ू': 't',
  'ृ': '+',
  'े': 's',
  'ै': 'w',
  'ो': 'a',
  'ौ': 'q',
  'ं': 'x',
  'ँ': 'X',
  'ः': '-',
  '्': 'd',
  '़': ']',

  // Consonants
  'क': 'k',
  'ख': 'K',
  'ग': 'i',
  'घ': 'I',
  'ङ': 'U',
  'च': ';',
  'छ': ':',
  'ज': 'p',
  'झ': 'P',
  'ञ': '}',
  'ट': "'",
  'ठ': '"',
  'ड': '[',
  'ढ': '{',
  'ण': 'C',
  'त': 'l',
  'थ': 'L',
  'द': 'o',
  'ध': 'O',
  'न': 'v',
  'प': 'h',
  'फ': 'H',
  'ब': 'y',
  'भ': 'Y',
  'म': 'c',
  'य': '/',
  'र': 'j',
  'ल': 'n',
  'व': 'b',
  'श': 'M',
  'ष': ',',
  'स': 'm',
  'ह': 'u',
};

export function wordToKeySteps(
  word: string,
  lang: 'en' | 'hi',
  hindiLayout: HindiKeyboardLayout,
  phoneticWord?: string
): KeyStep[] {
  if (lang === 'en') {
    return Array.from(word).map((ch) => ({
      expectedKeys: [ch.toLowerCase()],
      caseSensitive: false,
      keyHint: ch.toLowerCase(),
      displayChar: ch,
    }));
  }

  if (hindiLayout === 'phonetic') {
    const target = (phoneticWord || word).toLowerCase();
    return Array.from(target).map((ch) => ({
      expectedKeys: [ch],
      caseSensitive: false,
      keyHint: ch,
      displayChar: ch,
    }));
  }

  const chars = Array.from(word);

  if (hindiLayout === 'inscript') {
    const steps: KeyStep[] = [];
    for (const ch of chars) {
      const mapped = INSCRIPT_MAP[ch];
      if (mapped) {
        steps.push({
          expectedKeys: [mapped, ch],
          caseSensitive: true,
          keyHint: mapped,
          displayChar: ch,
        });
      } else {
        steps.push({
          expectedKeys: [ch],
          caseSensitive: false,
          keyHint: ch,
          displayChar: ch,
        });
      }
    }
    return steps;
  }

  // Kruti Dev 010 (Remington) compiler with pre-consonant 'ि' ('f') & half-letter support!
  const steps: KeyStep[] = [];
  let i = 0;

  while (i < chars.length) {
    // Look ahead for consonant + 'ि' OR half-consonant + consonant + 'ि'
    // Case 1: Half-consonant + consonant + 'ि' (e.g. क्षि or क्ति)
    if (
      i + 3 < chars.length &&
      chars[i + 1] === '्' &&
      chars[i + 3] === 'ि' &&
      KRUTI_HALF[chars[i]]
    ) {
      steps.push({ expectedKeys: ['f'], caseSensitive: true, keyHint: 'f', displayChar: 'ि' });
      steps.push({
        expectedKeys: [KRUTI_HALF[chars[i]]],
        caseSensitive: true,
        keyHint: KRUTI_HALF[chars[i]],
        displayChar: chars[i] + '्',
      });
      const consKeys = KRUTI_SINGLE[chars[i + 2]] || [chars[i + 2]];
      consKeys.forEach((k) => {
        steps.push({ expectedKeys: [k, chars[i + 2]], caseSensitive: true, keyHint: k, displayChar: chars[i + 2] });
      });
      i += 4;
      continue;
    }

    // Case 2: Consonant + 'ि' (e.g. कि -> 'f' + 'd')
    if (i + 1 < chars.length && chars[i + 1] === 'ि') {
      steps.push({ expectedKeys: ['f'], caseSensitive: true, keyHint: 'f', displayChar: 'ि' });
      const consKeys = KRUTI_SINGLE[chars[i]] || [chars[i]];
      consKeys.forEach((k) => {
        steps.push({ expectedKeys: [k, chars[i]], caseSensitive: true, keyHint: k, displayChar: chars[i] });
      });
      i += 2;
      continue;
    }

    // Case 3: Reph (र् + consonant + optional matra, e.g. कार्य, कर्म, धर्म) -> consonant (+ matra) then 'Z'
    if (
      i + 2 < chars.length &&
      chars[i] === 'र' &&
      chars[i + 1] === '्' &&
      KRUTI_SINGLE[chars[i + 2]]
    ) {
      const baseKeys = KRUTI_SINGLE[chars[i + 2]];
      baseKeys.forEach((k) => {
        steps.push({ expectedKeys: [k, chars[i + 2]], caseSensitive: true, keyHint: k, displayChar: chars[i + 2] });
      });
      let consume = 3;
      const nextCh = chars[i + 3];
      if (nextCh && ['ा', 'ी', 'ु', 'ू', 'े', 'ै', 'ो', 'ौ'].includes(nextCh) && KRUTI_SINGLE[nextCh]) {
        KRUTI_SINGLE[nextCh].forEach((mk) => {
          steps.push({ expectedKeys: [mk, nextCh], caseSensitive: true, keyHint: mk, displayChar: nextCh });
        });
        consume = 4;
      }
      steps.push({ expectedKeys: ['Z'], caseSensitive: true, keyHint: 'Z', displayChar: 'र्' });
      i += consume;
      continue;
    }

    // Case 4: Special conjuncts like क्ष (क+्+ष), त्र (त+्+र), ज्ञ (ज+्+ञ), श्र (श+्+र)
    if (i + 2 < chars.length && chars[i + 1] === '्') {
      const triple = chars[i] + chars[i + 1] + chars[i + 2];
      if (triple === 'क्ष') {
        steps.push({ expectedKeys: ['{'], caseSensitive: true, keyHint: '{', displayChar: 'क्ष्' });
        steps.push({ expectedKeys: ['k'], caseSensitive: true, keyHint: 'k', displayChar: 'ा' });
        i += 3;
        continue;
      }
      if (triple === 'त्र') {
        steps.push({ expectedKeys: ['='], caseSensitive: true, keyHint: '=', displayChar: 'त्र' });
        i += 3;
        continue;
      }
      if (triple === 'ज्ञ') {
        steps.push({ expectedKeys: ['K'], caseSensitive: true, keyHint: 'K', displayChar: 'ज्ञ' });
        i += 3;
        continue;
      }
      if (triple === 'श्र') {
        steps.push({ expectedKeys: ['J'], caseSensitive: true, keyHint: 'J', displayChar: 'श्' });
        steps.push({ expectedKeys: ['k'], caseSensitive: true, keyHint: 'k', displayChar: 'र' });
        i += 3;
        continue;
      }

      // Rakaar consonants: प्र (iz), ग्र (xz), क्र (dz), ब्र (cz), ड्र (Mz)
      if (chars[i + 2] === 'र' && KRUTI_SINGLE[chars[i]]) {
        KRUTI_SINGLE[chars[i]].forEach((k) => {
          steps.push({ expectedKeys: [k, chars[i]], caseSensitive: true, keyHint: k, displayChar: chars[i] });
        });
        steps.push({ expectedKeys: ['z'], caseSensitive: true, keyHint: 'z', displayChar: '्र' });
        i += 3;
        continue;
      }

      // Half-consonant followed by another consonant (e.g. म् + म -> E + e, स् + त -> L + r)
      const halfKey = KRUTI_HALF[chars[i]];
      if (halfKey) {
        steps.push({
          expectedKeys: [halfKey],
          caseSensitive: true,
          keyHint: halfKey,
          displayChar: chars[i] + '्',
        });
        i += 2;
        continue;
      }
    }

    // Case 4: Standard single character
    const mapped = KRUTI_SINGLE[chars[i]];
    if (mapped) {
      mapped.forEach((k) => {
        steps.push({
          expectedKeys: [k, chars[i]],
          caseSensitive: true,
          keyHint: k,
          displayChar: chars[i],
        });
      });
    } else {
      steps.push({
        expectedKeys: [chars[i]],
        caseSensitive: false,
        keyHint: chars[i],
        displayChar: chars[i],
      });
    }
    i += 1;
  }

  return steps;
}

export function doesKeyMatchStep(pressedKey: string, step: KeyStep): boolean {
  if (!step) return false;
  if (step.caseSensitive) {
    return step.expectedKeys.includes(pressedKey);
  }
  const lower = pressedKey.toLowerCase();
  return step.expectedKeys.some((k) => k.toLowerCase() === lower);
}
