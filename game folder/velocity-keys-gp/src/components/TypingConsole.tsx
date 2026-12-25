import React, { useEffect, useMemo, useRef } from 'react';
import { Keyboard } from 'lucide-react';
import { GameState, LanguageMode, SkillTierId } from '../types/game';

interface TypingConsoleProps {
  passage: string;
  typedIndex: number; // index in Array.from(passage.normalize('NFC'))
  hasError: boolean;
  gameState: GameState;
  tierId: SkillTierId;
  language: LanguageMode;
  showKeyGuide: boolean;
  onToggleKeyGuide: () => void;
  onTypeText: (input: string) => void;
}

const EN_KEYBOARD_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.'],
];

const HI_QUICK_KEYS = [
  ['क', 'ख', 'ग', 'घ', 'च', 'छ', 'ज', 'झ', 'ट', 'ठ', 'ड', 'ढ'],
  ['त', 'थ', 'द', 'ध', 'न', 'प', 'फ', 'ब', 'भ', 'म', 'य', 'र'],
  ['ल', 'व', 'श', 'ष', 'स', 'ह', 'ा', 'ि', 'ी', 'ु', 'ू', 'े'],
  ['ै', 'ो', 'ौ', 'ं', '्', 'ृ', 'ँ', '़', ',', '.', '।', ' '],
];

interface GraphemeUnit {
  text: string;
  startCodeIndex: number;
  endCodeIndex: number;
}

function segmentGraphemes(text: string, lang: LanguageMode): GraphemeUnit[] {
  const normalized = text.normalize('NFC');
  const units: GraphemeUnit[] = [];

  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(lang === 'hi' ? 'hi' : 'en', {
      granularity: 'grapheme',
    });
    let cursor = 0;
    for (const seg of segmenter.segment(normalized)) {
      const len = Array.from(seg.segment).length;
      units.push({
        text: seg.segment,
        startCodeIndex: cursor,
        endCodeIndex: cursor + len,
      });
      cursor += len;
    }
    return units;
  }

  let cursor = 0;
  for (const ch of Array.from(normalized)) {
    units.push({
      text: ch,
      startCodeIndex: cursor,
      endCodeIndex: cursor + 1,
    });
    cursor += 1;
  }
  return units;
}

export const TypingConsole: React.FC<TypingConsoleProps> = ({
  passage,
  typedIndex,
  hasError,
  gameState,
  tierId,
  language,
  showKeyGuide,
  onToggleKeyGuide,
  onTypeText,
}) => {
  const hiddenInputRef = useRef<HTMLInputElement | null>(null);
  const activeCharRef = useRef<HTMLSpanElement | null>(null);
  const composingRef = useRef<boolean>(false);

  const normalizedChars = useMemo(() => Array.from(passage.normalize('NFC')), [passage]);
  const graphemes = useMemo(() => segmentGraphemes(passage, language), [passage, language]);

  const currentChar = normalizedChars[typedIndex] ?? '';

  useEffect(() => {
    if (gameState === 'PLAYING' || gameState === 'COUNTDOWN') {
      hiddenInputRef.current?.focus({ preventScroll: true });
    }
    activeCharRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [gameState, typedIndex]);

  const handleContainerClick = () => {
    hiddenInputRef.current?.focus();
  };

  const handleCompositionStart = () => {
    composingRef.current = true;
  };

  const handleCompositionEnd = (e: React.CompositionEvent<HTMLInputElement>) => {
    composingRef.current = false;
    const val = e.currentTarget.value || e.data;
    e.currentTarget.value = '';
    if (gameState === 'PLAYING' && val) {
      onTypeText(val.normalize('NFC'));
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (composingRef.current) return;
    const val = e.target.value;
    if (!val) return;
    e.target.value = '';
    if (gameState === 'PLAYING') {
      onTypeText(val.normalize('NFC'));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (gameState !== 'PLAYING') return;
    // Do not intercept IME composition keys (used for Hindi/Indic keyboards)
    if (composingRef.current || e.nativeEvent.isComposing || e.key === 'Process' || e.keyCode === 229) {
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      onTypeText(e.key.normalize('NFC'));
    }
  };

  const targetLower = currentChar.toLowerCase();
  const needsShift =
    language === 'en' &&
    currentChar.length === 1 &&
    currentChar !== currentChar.toLowerCase() &&
    currentChar === currentChar.toUpperCase();

  return (
    <section
      onClick={handleContainerClick}
      className={`relative rounded-2xl border bg-[#121824] p-3.5 sm:p-4 transition-colors cursor-text ${
        hasError
          ? 'border-rose-500/70 animate-shake-x'
          : gameState === 'PLAYING'
          ? 'border-amber-500/40'
          : 'border-white/10'
      }`}
    >
      <input
        ref={hiddenInputRef}
        type="text"
        inputMode="text"
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label="Race typing input"
        onCompositionStart={handleCompositionStart}
        onCompositionEnd={handleCompositionEnd}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        className="sr-only"
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="text-xs font-medium text-slate-400">
          <span>
            {gameState === 'COUNTDOWN'
              ? language === 'hi'
                ? 'कीबोर्ड पर हाथ रखें — हरी बत्ती का इंतज़ार करें'
                : 'Hands on keyboard — wait for green lights'
              : gameState === 'PLAYING'
              ? language === 'hi'
                ? 'चमके हुए अक्षर को टाइप करें'
                : 'Type the highlighted character'
              : 'Ready'}
          </span>
          {hasError && (
            <span className="ml-2 text-rose-400 font-semibold">
              · {language === 'hi' ? 'गलत कुंजी!' : 'Missed!'} "
              {currentChar === ' ' ? 'SPACE' : currentChar}"
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleKeyGuide();
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
            showKeyGuide
              ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
              : 'bg-[#182030] border-white/10 text-slate-400 hover:text-white'
          }`}
        >
          <Keyboard className="w-3.5 h-3.5" />
          <span>{showKeyGuide ? 'Key Guide On' : 'Key Guide Off'}</span>
        </button>
      </div>

      {/* Grapheme-Safe Auto-Scrolling Passage Display (zero dotted-circle breaks in Hindi) */}
      <div
        className={`font-mono leading-relaxed tracking-wide select-none break-words max-h-[120px] sm:max-h-[145px] overflow-y-auto pr-1 ${
          tierId === 'beginner' || language === 'hi' ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'
        }`}
      >
        {graphemes.map((unit, idx) => {
          const isCompleted = unit.endCodeIndex <= typedIndex;
          const isCurrent =
            typedIndex >= unit.startCodeIndex && typedIndex < unit.endCodeIndex;

          let cls = 'text-slate-400';
          if (isCompleted) {
            cls = 'text-emerald-400';
          } else if (isCurrent) {
            cls = hasError
              ? 'bg-rose-500/35 text-rose-100 border-b-2 border-rose-400 rounded-xs'
              : 'bg-amber-400/25 text-white border-b-2 border-amber-400 rounded-xs';
          }

          return (
            <span key={idx} ref={isCurrent ? activeCharRef : undefined} className={cls}>
              {unit.text === ' ' && isCurrent ? '\u00A0' : unit.text}
            </span>
          );
        })}
      </div>

      {/* Interactive Key Guide (English QWERTY / Hindi Clickable Devanagari Pad) */}
      {showKeyGuide && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-6 pt-5 border-t border-white/10 space-y-2 select-none"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>{language === 'hi' ? 'अगला अक्षर (Next Character)' : 'Next Key Spotlight'}</span>
            <span className="font-mono-tabular text-amber-400 font-semibold">
              {currentChar === ' ' ? 'SPACE' : `"${currentChar}"`}
              {needsShift ? ' (SHIFT)' : ''}
            </span>
          </div>

          {language === 'en' ? (
            <div className="flex flex-col items-center gap-1.5">
              {EN_KEYBOARD_ROWS.map((row, rowIdx) => (
                <div key={rowIdx} className="flex items-center gap-1 sm:gap-1.5">
                  {row.map((keyLabel) => {
                    const isTarget = targetLower === keyLabel;
                    return (
                      <button
                        key={keyLabel}
                        type="button"
                        onClick={() => {
                          if (gameState === 'PLAYING') {
                            onTypeText(needsShift ? keyLabel.toUpperCase() : keyLabel);
                          }
                        }}
                        className={`w-7 h-8 sm:w-9 sm:h-9 rounded-md flex items-center justify-center font-mono text-xs sm:text-sm font-semibold uppercase border transition-all duration-100 cursor-pointer ${
                          isTarget
                            ? hasError
                              ? 'bg-rose-500 text-white border-rose-300 scale-110'
                              : 'bg-amber-500 text-slate-950 border-amber-300 scale-110'
                            : 'bg-[#182030] text-slate-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {keyLabel}
                      </button>
                    );
                  })}
                </div>
              ))}

              <div className="flex items-center gap-2 mt-0.5">
                {needsShift && (
                  <div className="px-3 h-8 rounded-md flex items-center justify-center font-mono text-xs font-bold bg-sky-500 text-slate-950 border border-sky-300">
                    SHIFT
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (gameState === 'PLAYING') onTypeText(' ');
                  }}
                  className={`w-44 sm:w-56 h-8 rounded-md flex items-center justify-center font-mono text-xs font-semibold border transition-all duration-100 cursor-pointer ${
                    currentChar === ' '
                      ? hasError
                        ? 'bg-rose-500 text-white border-rose-300 scale-105'
                        : 'bg-amber-500 text-slate-950 border-amber-300 scale-105'
                      : 'bg-[#182030] text-slate-500 border-white/10 hover:text-white'
                  }`}
                >
                  SPACE
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              {HI_QUICK_KEYS.map((row, rowIdx) => (
                <div key={rowIdx} className="flex flex-wrap justify-center items-center gap-1">
                  {row.map((keyChar, kIdx) => {
                    const isTarget = currentChar === keyChar;
                    const label = keyChar === ' ' ? 'SPACE' : keyChar;
                    return (
                      <button
                        key={`${rowIdx}-${kIdx}`}
                        type="button"
                        onClick={() => {
                          if (gameState === 'PLAYING') {
                            onTypeText(keyChar);
                            hiddenInputRef.current?.focus();
                          }
                        }}
                        className={`min-w-7 sm:min-w-8 px-2 h-8 sm:h-9 rounded-md flex items-center justify-center text-sm font-semibold border transition-all duration-100 cursor-pointer ${
                          isTarget
                            ? hasError
                              ? 'bg-rose-500 text-white border-rose-300 scale-110'
                              : 'bg-amber-500 text-slate-950 border-amber-300 scale-110'
                            : 'bg-[#182030] text-slate-300 border-white/10 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
