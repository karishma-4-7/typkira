import React, { useMemo } from 'react';
import { ChevronDown, ChevronUp, Keyboard } from 'lucide-react';
import {
  getKeyHintForChar,
  HindiKeyboardLayout,
  INSCRIPT_KEY_TO_CHAR,
  KRUTIDEV_KEY_TO_CHAR,
  LAYOUT_META,
} from '../game/hindiKeyboards';
import { LanguageMode } from '../game/types';

interface VisualKeyboardProps {
  lang: LanguageMode;
  hindiLayout: HindiKeyboardLayout;
  onChangeHindiLayout: (layout: HindiKeyboardLayout) => void;
  expectedChar: string;
  phoneticBuffer: string;
  visible: boolean;
  onToggleVisible: () => void;
  onKeyClick: (keyValue: string) => void;
  onFocusKeyboard: () => void;
}

interface KeyDef {
  unshifted: string;
  shifted: string;
  label?: string;
  widthClass?: string;
}

const KEY_ROWS: KeyDef[][] = [
  [
    { unshifted: '`', shifted: '~' },
    { unshifted: '1', shifted: '!' },
    { unshifted: '2', shifted: '@' },
    { unshifted: '3', shifted: '#' },
    { unshifted: '4', shifted: '$' },
    { unshifted: '5', shifted: '%' },
    { unshifted: '6', shifted: '^' },
    { unshifted: '7', shifted: '&' },
    { unshifted: '8', shifted: '*' },
    { unshifted: '9', shifted: '(' },
    { unshifted: '0', shifted: ')' },
    { unshifted: '-', shifted: '_' },
    { unshifted: '=', shifted: '+' },
  ],
  [
    { unshifted: 'q', shifted: 'Q' },
    { unshifted: 'w', shifted: 'W' },
    { unshifted: 'e', shifted: 'E' },
    { unshifted: 'r', shifted: 'R' },
    { unshifted: 't', shifted: 'T' },
    { unshifted: 'y', shifted: 'Y' },
    { unshifted: 'u', shifted: 'U' },
    { unshifted: 'i', shifted: 'I' },
    { unshifted: 'o', shifted: 'O' },
    { unshifted: 'p', shifted: 'P' },
    { unshifted: '[', shifted: '{' },
    { unshifted: ']', shifted: '}' },
    { unshifted: '\\', shifted: '|' },
  ],
  [
    { unshifted: 'a', shifted: 'A' },
    { unshifted: 's', shifted: 'S' },
    { unshifted: 'd', shifted: 'D' },
    { unshifted: 'f', shifted: 'F' },
    { unshifted: 'g', shifted: 'G' },
    { unshifted: 'h', shifted: 'H' },
    { unshifted: 'j', shifted: 'J' },
    { unshifted: 'k', shifted: 'K' },
    { unshifted: 'l', shifted: 'L' },
    { unshifted: ';', shifted: ':' },
    { unshifted: "'", shifted: '"' },
  ],
  [
    { unshifted: 'SHIFT_L', shifted: 'SHIFT_L', label: 'Shift', widthClass: 'w-9' },
    { unshifted: 'z', shifted: 'Z' },
    { unshifted: 'x', shifted: 'X' },
    { unshifted: 'c', shifted: 'C' },
    { unshifted: 'v', shifted: 'V' },
    { unshifted: 'b', shifted: 'B' },
    { unshifted: 'n', shifted: 'N' },
    { unshifted: 'm', shifted: 'M' },
    { unshifted: ',', shifted: '<' },
    { unshifted: '.', shifted: '>' },
    { unshifted: '/', shifted: '?' },
    { unshifted: 'SHIFT_R', shifted: 'SHIFT_R', label: 'Shift', widthClass: 'w-9' },
  ],
];

function isShiftRequiredForKey(k: string): boolean {
  if (k.length !== 1) return false;
  return (k >= 'A' && k <= 'Z') || '~!@#$%^&*()_+{}|:"<>?'.includes(k);
}

export const VisualKeyboard: React.FC<VisualKeyboardProps> = ({
  lang,
  hindiLayout,
  onChangeHindiLayout,
  expectedChar,
  phoneticBuffer,
  visible,
  onToggleVisible,
  onKeyClick,
  onFocusKeyboard,
}) => {
  const target = useMemo(() => {
    if (!expectedChar) {
      return {
        primaryKey: '',
        needsShift: false,
        isSpace: false,
        hintTitle: '—',
      };
    }

    if (expectedChar === ' ') {
      return {
        primaryKey: ' ',
        needsShift: false,
        isSpace: true,
        hintTitle: 'Space',
      };
    }

    if (lang === 'en') {
      const needsShift = isShiftRequiredForKey(expectedChar);
      return {
        primaryKey: expectedChar,
        needsShift,
        isSpace: false,
        hintTitle: needsShift
          ? `Shift + ${expectedChar.toUpperCase()}`
          : expectedChar.toUpperCase(),
      };
    }

    const info = getKeyHintForChar(expectedChar, hindiLayout);
    const seq = info.keyLabel;

    if (hindiLayout === 'phonetic' || hindiLayout === 'ime') {
      const idx =
        phoneticBuffer &&
        seq.toLowerCase().startsWith(phoneticBuffer.toLowerCase())
          ? phoneticBuffer.length
          : 0;
      const activeChar = seq[idx] ?? seq[0] ?? '';
      return {
        primaryKey: activeChar,
        needsShift: isShiftRequiredForKey(activeChar),
        isSpace: activeChar === ' ' || seq === 'Space',
        hintTitle: seq,
      };
    }

    const activeChar = seq.length === 1 ? seq : seq[0] ?? '';
    const needsShift =
      Boolean(info.shiftRequired) || isShiftRequiredForKey(activeChar);
    return {
      primaryKey: activeChar,
      needsShift,
      isSpace: expectedChar === ' ',
      hintTitle: needsShift
        ? `Shift + ${activeChar.toUpperCase()}`
        : activeChar.toUpperCase(),
    };
  }, [lang, hindiLayout, expectedChar, phoneticBuffer]);

  if (!visible) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleVisible();
          onFocusKeyboard();
        }}
        className="pointer-events-auto fixed right-3 top-20 z-20 flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#071822]/92 border border-slate-700/80 hover:border-amber-400/70 text-xs font-semibold text-slate-200 shadow-lg cursor-pointer transition-colors"
      >
        <Keyboard className="w-3.5 h-3.5 text-amber-300" />
        <span>Key Guide</span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
      </button>
    );
  }

  const keyMap =
    lang === 'hi'
      ? hindiLayout === 'inscript'
        ? INSCRIPT_KEY_TO_CHAR
        : hindiLayout === 'krutidev'
        ? KRUTIDEV_KEY_TO_CHAR
        : null
      : null;

  return (
    <aside
      onClick={(e) => {
        e.stopPropagation();
        onFocusKeyboard();
      }}
      className="pointer-events-auto fixed right-3 top-20 z-20 w-[290px] sm:w-[320px] bg-[#071822]/92 border border-slate-700/80 rounded-xl p-2.5 shadow-xl space-y-1.5"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Keyboard className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <span className="text-slate-300 truncate">
            Press:{' '}
            <strong className="text-amber-300 font-semibold">
              {target.hintTitle}
            </strong>
          </span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleVisible();
            onFocusKeyboard();
          }}
          aria-label="Hide key guide"
          className="p-1 rounded text-slate-400 hover:text-white cursor-pointer shrink-0"
          title="Hide key guide"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
      </div>

      {lang === 'hi' && (
        <div className="grid grid-cols-4 gap-1 bg-slate-950/90 border border-slate-800 rounded-md p-0.5">
          {(
            ['phonetic', 'inscript', 'krutidev', 'ime'] as HindiKeyboardLayout[]
          ).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChangeHindiLayout(mode);
                onFocusKeyboard();
              }}
              className={`py-0.5 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                hindiLayout === mode
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {LAYOUT_META[mode].shortName}
            </button>
          ))}
        </div>
      )}

      {/* Uniform QWERTY Keys — ONLY active key(s) (and Shift when needed) highlight */}
      <div className="space-y-1 select-none">
        {KEY_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="flex items-center justify-center gap-0.5">
            {row.map((keyDef) => {
              const isShiftKey =
                keyDef.unshifted === 'SHIFT_L' || keyDef.unshifted === 'SHIFT_R';

              const matchesPrimary =
                !isShiftKey &&
                target.primaryKey !== '' &&
                (keyDef.unshifted === target.primaryKey ||
                  keyDef.shifted === target.primaryKey ||
                  (lang === 'hi' &&
                    (hindiLayout === 'phonetic' || hindiLayout === 'ime') &&
                    keyDef.unshifted.toLowerCase() ===
                      target.primaryKey.toLowerCase()));

              const isHighlighted =
                matchesPrimary || (isShiftKey && target.needsShift);

              const hindiSubChar = keyMap
                ? target.needsShift
                  ? keyMap[keyDef.shifted] || keyMap[keyDef.unshifted]
                  : keyMap[keyDef.unshifted]
                : undefined;

              const clickVal = isShiftKey
                ? ''
                : target.needsShift
                ? keyDef.shifted
                : keyDef.unshifted;

              return (
                <button
                  key={keyDef.unshifted}
                  type="button"
                  disabled={isShiftKey}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (clickVal) onKeyClick(clickVal);
                    onFocusKeyboard();
                  }}
                  className={`${
                    keyDef.widthClass || 'flex-1 min-w-[16px]'
                  } h-6 sm:h-7 rounded border flex flex-col items-center justify-center leading-none transition-colors duration-100 ${
                    isHighlighted
                      ? 'bg-amber-400 border-amber-200 text-slate-950 font-bold'
                      : 'bg-slate-900/95 border-slate-700/80 text-slate-300'
                  } ${isShiftKey ? 'cursor-default' : 'cursor-pointer'}`}
                >
                  <span className="text-[9px] font-mono uppercase">
                    {keyDef.label || keyDef.unshifted}
                  </span>
                  {hindiSubChar && (
                    <span
                      className={`text-[8px] mt-0.5 ${
                        isHighlighted ? 'text-slate-950 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {hindiSubChar}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}

        {/* Spacebar */}
        <div className="flex items-center justify-center pt-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onKeyClick(' ');
              onFocusKeyboard();
            }}
            className={`w-36 h-6 rounded border text-[9px] font-semibold tracking-wider uppercase cursor-pointer transition-colors duration-100 ${
              target.isSpace
                ? 'bg-amber-400 border-amber-200 text-slate-950 font-bold'
                : 'bg-slate-900/95 border-slate-700/80 text-slate-300'
            }`}
          >
            Space
          </button>
        </div>
      </div>
    </aside>
  );
};
