import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { getKeyHintForChar, KEYBOARD_ROWS } from '../data/wordBank';
import { ActiveTarget, HindiInputMode, LanguageMode } from '../types/game';

interface KeyboardHintPanelProps {
  visible: boolean;
  onToggleVisible: () => void;
  activeTarget: ActiveTarget | null;
  languageMode: LanguageMode;
  hindiInputMode: HindiInputMode;
  pressedCodes: Set<string>;
  shiftHeld: boolean;
  learnedWords: Array<{ word: string; meaning?: string }>;
  onVirtualKeyClick: (char: string) => void;
  onUnlockTarget: () => void;
  onSwitchTarget: () => void;
}

export const KeyboardHintPanel: React.FC<KeyboardHintPanelProps> = ({
  visible,
  onToggleVisible,
  activeTarget,
  languageMode,
  hindiInputMode,
  pressedCodes,
  shiftHeld,
  learnedWords,
  onVirtualKeyClick,
  onUnlockTarget,
  onSwitchTarget,
}) => {
  if (!visible) return null;

  const targetLang: 'english' | 'hindi' =
    activeTarget?.language ?? (languageMode === 'hindi' ? 'hindi' : 'english');

  const chars = activeTarget ? Array.from(activeTarget.word) : [];
  const nextChar = activeTarget ? chars[activeTarget.typedIndex] ?? '' : '';
  const hint = nextChar ? getKeyHintForChar(nextChar, targetLang) : null;
  const showShiftLayer = shiftHeld || Boolean(hint?.shift);

  const typedText = activeTarget ? chars.slice(0, activeTarget.typedIndex).join('') : '';
  const remainingText = activeTarget ? chars.slice(activeTarget.typedIndex + 1).join('') : '';

  return (
    <aside className="flex w-full shrink-0 flex-col justify-between gap-3 border-t border-slate-800 bg-[#0a0f1a] p-3.5 md:w-[410px] md:border-l md:border-t-0 lg:w-[450px]">
      <div className="flex flex-col gap-3">
        {/* Top Side-Panel Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Keyboard className="h-4 w-4 text-amber-400" />
            <span>Side Hint & Keyboard</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-400">
              {targetLang === 'hindi'
                ? `हिन्दी (${hindiInputMode === 'inscript' ? 'InScript' : 'IME'})`
                : 'English'}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleVisible}
            title="Hide Side Hint (F2)"
            className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap"
          >
            <X className="h-3.5 w-3.5" />
            <span>Hide (F2)</span>
          </button>
        </div>

        {/* Active Target Word & Next-Key Callout */}
        <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-400">
              {activeTarget?.isLocked ? 'Locked Target' : 'Nearest Target'}
            </span>
            {hint && (
              <span className="rounded-md border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 text-[11px] font-bold text-amber-200 whitespace-nowrap">
                {hint.shift
                  ? `Press Shift + ${hint.code.replace('Key', '').replace('Digit', '')}`
                  : hint.label === 'Space'
                  ? 'Press Space'
                  : `Press ${hint.label}`}
              </span>
            )}
          </div>

          {activeTarget ? (
            <>
              <div className="font-mono-typing break-words text-lg font-bold tracking-wide">
                <span className="text-amber-400">{typedText}</span>
                <span className="rounded bg-sky-400/20 px-1 text-sky-300 underline decoration-sky-400 decoration-2 underline-offset-4">
                  {nextChar === ' ' ? '␣' : nextChar}
                </span>
                <span className="text-slate-100">{remainingText}</span>
              </div>
              {activeTarget.meaning && (
                <div className="mt-1.5 text-xs text-slate-400">
                  Meaning: <span className="text-slate-200">{activeTarget.meaning}</span>
                </div>
              )}
            </>
          ) : (
            <div className="text-sm text-slate-500">Waiting for incoming targets...</div>
          )}
        </div>

        {/* Exact 60-Column Proportional Visual Keyboard */}
        <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-2.5">
          <div className="flex flex-col gap-1">
            {KEYBOARD_ROWS.map((row, rIdx) => (
              <div
                key={rIdx}
                className="grid gap-1"
                style={{ gridTemplateColumns: 'repeat(60, minmax(0, 1fr))' }}
              >
                {row.map((key) => {
                  const spanCols = Math.round(key.u * 4);

                  if (key.code === 'SpacerLeft') {
                    return (
                      <button
                        key={key.code}
                        type="button"
                        onClick={onSwitchTarget}
                        style={{ gridColumn: `span ${spanCols} / span ${spanCols}` }}
                        className="flex h-7 items-center justify-center rounded border border-slate-800 bg-slate-900/80 text-[10px] font-medium text-slate-400 hover:border-sky-400/60 hover:text-sky-200 transition-colors"
                      >
                        Tab · Switch
                      </button>
                    );
                  }
                  if (key.code === 'SpacerRight') {
                    return (
                      <button
                        key={key.code}
                        type="button"
                        onClick={onUnlockTarget}
                        style={{ gridColumn: `span ${spanCols} / span ${spanCols}` }}
                        className="flex h-7 items-center justify-center rounded border border-slate-800 bg-slate-900/80 text-[10px] font-medium text-slate-400 hover:border-rose-400/60 hover:text-rose-200 transition-colors"
                      >
                        Bksp · Unlock
                      </button>
                    );
                  }

                  const isShiftKey = key.code === 'ShiftLeft' || key.code === 'ShiftRight';
                  const isTargetKey = hint?.code === key.code;
                  const isShiftTarget = isShiftKey && Boolean(hint?.shift);
                  const isPressed = pressedCodes.has(key.code);
                  const isHomeKey = key.code === 'KeyF' || key.code === 'KeyJ';

                  const primaryEn = showShiftLayer ? key.enShift : key.en;
                  const primaryHi = showShiftLayer ? key.hiShift : key.hi;

                  let keyStyle = key.isModifier
                    ? 'border-slate-800 bg-slate-900/90 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    : 'border-slate-700/80 bg-slate-800/90 text-slate-100 hover:border-slate-500';

                  if (isTargetKey || isShiftTarget) {
                    keyStyle =
                      'border-amber-300 bg-amber-400 text-slate-950 font-bold shadow-[0_0_10px_rgba(251,191,36,0.45)]';
                  } else if (isPressed) {
                    keyStyle = 'border-sky-400 bg-sky-500/35 text-white translate-y-[1px]';
                  }

                  const handleClick = () => {
                    if (key.code === 'Tab') onSwitchTarget();
                    else if (key.code === 'Backspace') onUnlockTarget();
                    else if (key.code === 'Space') onVirtualKeyClick(' ');
                    else if (!key.isModifier) {
                      onVirtualKeyClick(targetLang === 'hindi' ? primaryHi : primaryEn);
                    }
                  };

                  return (
                    <button
                      key={key.code}
                      type="button"
                      disabled={key.isModifier && key.code !== 'Tab' && key.code !== 'Backspace'}
                      onClick={handleClick}
                      style={{ gridColumn: `span ${spanCols} / span ${spanCols}` }}
                      className={`relative flex h-7 items-center justify-center rounded border transition-transform duration-75 select-none ${keyStyle}`}
                    >
                      {key.code === 'Space' ? (
                        <span className="text-[10px] font-bold tracking-wider">SPACE</span>
                      ) : key.isModifier ? (
                        <span className="text-[9px] font-semibold">
                          {isShiftKey ? 'Shift' : key.en}
                        </span>
                      ) : targetLang === 'hindi' ? (
                        <>
                          <span className="text-[12px] font-semibold leading-none">{primaryHi}</span>
                          <span
                            className={`absolute bottom-0.5 right-0.5 text-[7px] leading-none ${
                              isTargetKey ? 'text-slate-900/75' : 'text-slate-400/75'
                            }`}
                          >
                            {primaryEn.toUpperCase()}
                          </span>
                        </>
                      ) : (
                        <span className="font-mono-typing text-[11px] font-semibold leading-none">
                          {primaryEn}
                        </span>
                      )}

                      {isHomeKey && (
                        <span
                          className={`absolute bottom-[2px] left-1/2 h-[1.5px] w-2 -translate-x-1/2 ${
                            isTargetKey ? 'bg-slate-900/75' : 'bg-slate-500/75'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Vocabulary Feed (Hidden on short screens to keep keyboard prioritized) */}
      {learnedWords.length > 0 && (
        <div className="hidden rounded-xl border border-slate-800/90 bg-[#0d1322] p-3 md:block">
          <div className="mb-1.5 text-[11px] font-medium text-slate-400">
            Recent Words Practiced
          </div>
          <div className="flex flex-col gap-1 text-xs">
            {learnedWords.slice(0, 4).map((item, i) => (
              <div key={i} className="flex items-center justify-between gap-2 truncate">
                <span className="font-mono-typing font-semibold text-slate-200">{item.word}</span>
                {item.meaning && (
                  <span className="truncate text-[11px] text-slate-400">{item.meaning}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
};
