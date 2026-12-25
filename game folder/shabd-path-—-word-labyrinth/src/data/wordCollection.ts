import {
  pickFreshSharedWord,
  SHARED_ENGLISH_WORDS,
  SHARED_HINDI_WORDS,
} from '../../../../src/data/sharedWordLibrary';
import { WordFocus } from '../types/game';

export interface WordBankEntry {
  word: string;
  phonetic?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  rowFocus?: 'home_row' | 'top_row';
}

export function getFullWordBankStats() {
  return {
    english: SHARED_ENGLISH_WORDS.length,
    hindi: SHARED_HINDI_WORDS.length,
  };
}

export function pickWordForZombie(
  lang: 'en' | 'hi',
  wave: number,
  focus: WordFocus,
  activeStarts: Set<string>,
  preferHard: boolean,
): WordBankEntry {
  const language = lang === 'hi' ? 'hindi' : 'english';
  let difficulties: Array<'easy' | 'medium' | 'hard' | 'expert'> | undefined;
  let rowFocus: 'home_row' | 'top_row' | undefined;

  if (focus === 'home_row' || focus === 'top_row') {
    rowFocus = focus;
  } else if (focus === 'easy') {
    difficulties = ['easy'];
  } else if (focus === 'hard') {
    difficulties = ['hard', 'expert', 'medium'];
  } else if (preferHard || wave >= 5) {
    difficulties = wave >= 8 ? ['hard', 'expert'] : ['medium', 'hard', 'expert'];
  } else if (wave <= 2) {
    difficulties = ['easy', 'medium'];
  }

  const picked = pickFreshSharedWord({
    poolKey: `outpost-${lang}-${focus}-${wave >= 5 ? 'hi' : 'lo'}`,
    language,
    difficulties,
    rowFocus,
    excludeFirstChars: activeStarts,
  });

  return {
    word: picked.text,
    phonetic: picked.phonetic,
    difficulty: picked.difficulty === 'expert' ? 'hard' : picked.difficulty,
    rowFocus: picked.rowFocus === 'bottom_row' ? undefined : picked.rowFocus,
  };
}
