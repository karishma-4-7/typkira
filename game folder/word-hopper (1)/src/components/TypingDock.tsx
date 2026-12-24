import React, { useMemo, useState } from 'react';
import { Keyboard } from 'lucide-react';
import { LanguageMode, LevelNode } from '../game/types';

interface TypingDockProps {
  activeNode: LevelNode | null;
  lang: LanguageMode;
  typedText: string;
  composingText: string;
  typoFlashChar: string | null;
  typoShakeKey: number;
  disappearingStability: number;
  waveProgress: number;
  waveActive: boolean;
  roundMistakes: number;
  maxRoundMistakes: number;
  lastRuneStatus: 'none' | 'pure' | 'cracked';
  onFocusKeyboard: () => void;
  onVirtualText: (text: string) => void;
  onSelectBranchByClick: (branchIndex: number) => void;
}

// Grapheme cluster segmentation preserves Hindi Devanagari conjuncts & matras intact!
function getNextGraphemeSlice(
  prompt: string,
  startIndex: number
): { current: string; rest: string } {
  const remaining = prompt.slice(startIndex);
  if (!remaining) return { current: '', rest: '' };

  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const SegmenterCtor = (
      Intl as unknown as {
        Segmenter: new (
          locale: string,
          opts: { granularity: 'grapheme' }
        ) => { segment: (s: string) => Iterable<{ segment: string }> };
      }
    ).Segmenter;
    const seg = new SegmenterCtor('hi', { granularity: 'grapheme' });
    const iter = seg.segment(remaining)[Symbol.iterator]();
    const first = iter.next();
    if (!first.done && first.value) {
      const current = first.value.segment;
      return { current, rest: remaining.slice(current.length) };
    }
  }
  return { current: remaining.slice(0, 1), rest: remaining.slice(1) };
}

const HINDI_QUICK_KEYS = [
  'अ', 'आ', 'इ', 'ई', 'उ', 'ऊ', 'ए', 'ऐ', 'ओ', 'औ',
  'क', 'ख', 'ग', 'घ', 'च', 'ज', 'त', 'थ', 'द', 'ध',
  'न', 'प', 'फ', 'ब', 'भ', 'म', 'य', 'र', 'ल', 'व',
  'श', 'ष', 'स', 'ह', 'क्ष', 'त्र', 'ज्ञ',
  'ा', 'ि', 'ी', 'ु', 'ू', 'े', 'ै', 'ो', 'ौ', 'ं', '्', 'ँ', '।',
];

export const TypingDock: React.FC<TypingDockProps> = ({
  activeNode,
  lang,
  typedText,
  composingText,
  typoFlashChar,
  typoShakeKey,
  disappearingStability,
  waveProgress,
  waveActive,
  roundMistakes,
  maxRoundMistakes,
  lastRuneStatus,
  onFocusKeyboard,
  onVirtualText,
  onSelectBranchByClick,
}) => {
  const [showHindiPad, setShowHindiPad] = useState(false);

  const slices = useMemo(() => {
    if (!activeNode) return { typed: '', current: '', rest: '' };
    const typed = activeNode.prompt.slice(0, typedText.length);
    const { current, rest } = getNextGraphemeSlice(
      activeNode.prompt,
      typedText.length
    );
    return { typed, current, rest };
  }, [activeNode, typedText]);

  if (!activeNode) return null;

  if (activeNode.kind === 'fork' && activeNode.branches) {
    return (
      <div
        className="pointer-events-auto max-w-2xl mx-auto px-4 pb-3"
        onClick={onFocusKeyboard}
      >
        <div className="bg-[#071822]/95 border border-slate-700 rounded-xl p-4 shadow-2xl">
          <div className="text-xs font-semibold text-amber-300 mb-2.5">
            Two Paths Ahead · Click or type the first word of a path
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeNode.branches.map((branch, idx) => {
              const starterWord = branch.nodes[0]?.prompt || '';
              return (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => onSelectBranchByClick(idx)}
                  className="text-left p-3 rounded-lg bg-slate-900/90 border border-slate-700 hover:border-amber-400 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-amber-300 font-semibold">
                      {branch.label}
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      {branch.bonusMultiplier}x Score
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 mt-1">
                    {branch.subtitle}
                  </div>
                  <div
                    className="mt-1.5 text-lg font-bold text-white"
                    style={{
                      fontFamily:
                        lang === 'hi'
                          ? '"Noto Sans Devanagari", sans-serif'
                          : 'var(--font-mono)',
                    }}
                  >
                    {starterWord}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const isBridge =
    activeNode.kind === 'sentence' ||
    activeNode.kind === 'disappearing_bridge';
  const isDisappearing = activeNode.kind === 'disappearing_bridge';
  const isRune = activeNode.kind === 'precision_rune';
  const isAppleTree = activeNode.kind === 'apple_tree';

  const modeLabel = isDisappearing
    ? 'Fading Bridge · Finish before bar hits 0%'
    : isAppleTree
    ? 'Apple Bonus · +1 Heart & Shield'
    : isBridge
    ? 'Build Bridge · Finish sentence'
    : isRune
    ? 'Bonus Word · No mistakes for +150 pts'
    : 'Jump Stone';

  const pctLeft = Math.round(disappearingStability * 100);
  const wavePct = Math.round(waveProgress * 100);

  return (
    <div
      className="pointer-events-auto max-w-2xl mx-auto px-4 pb-3"
      onClick={onFocusKeyboard}
    >
      <div
        key={typoShakeKey}
        className={`bg-[#071822]/95 border rounded-xl px-5 py-3.5 shadow-2xl ${
          typoFlashChar
            ? 'border-rose-500/80 animate-typo-shake'
            : 'border-slate-700/85'
        }`}
      >
        {/* Clean Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2 text-xs">
          <span
            className={`font-semibold ${
              isDisappearing
                ? 'text-cyan-300'
                : isAppleTree
                ? 'text-rose-300'
                : isRune
                ? 'text-amber-300'
                : 'text-slate-300'
            }`}
          >
            {modeLabel}
          </span>

          <div className="flex items-center gap-3 tabular-nums">
            <span
              className={
                roundMistakes >= maxRoundMistakes - 1
                  ? 'text-rose-400 font-semibold'
                  : 'text-slate-400'
              }
              title={`Making ${maxRoundMistakes} mistakes in a round costs 1 Heart`}
            >
              Mistakes: {roundMistakes}/{maxRoundMistakes}
            </span>

            {isDisappearing && (
              <span
                className={`font-semibold ${
                  pctLeft > 50
                    ? 'text-cyan-300'
                    : pctLeft > 25
                    ? 'text-amber-300'
                    : 'text-rose-400'
                }`}
              >
                Bridge: {pctLeft}%
              </span>
            )}

            {lang === 'hi' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowHindiPad((v) => !v);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 border border-slate-600 text-slate-200 hover:border-amber-400 cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>{showHindiPad ? 'Hide' : 'Hindi Keys'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean thin progress bar */}
        {isDisappearing && (
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mb-2.5">
            <div
              className={`h-full transition-[width] duration-75 ${
                pctLeft > 50
                  ? 'bg-cyan-400'
                  : pctLeft > 25
                  ? 'bg-amber-400'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${pctLeft}%` }}
            />
          </div>
        )}

        {!isDisappearing && waveActive && (
          <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden mb-2.5">
            <div
              className={`h-full transition-[width] duration-75 ${
                wavePct > 65 ? 'bg-rose-500' : 'bg-sky-400'
              }`}
              style={{ width: `${wavePct}%` }}
            />
          </div>
        )}

        {/* Simple error or bonus line */}
        {(typoFlashChar || lastRuneStatus === 'pure' || composingText) && (
          <div className="text-xs mb-1.5 font-semibold flex flex-wrap gap-3">
            {composingText && (
              <span className="text-cyan-300">Typing: {composingText}</span>
            )}
            {typoFlashChar ? (
              <span className="text-rose-300">
                Wrong key — press &ldquo;
                {typoFlashChar === ' ' ? 'Space' : typoFlashChar}&rdquo;
              </span>
            ) : (
              lastRuneStatus === 'pure' && (
                <span className="text-amber-300">
                  Perfect Word Bonus +150!
                </span>
              )
            )}
          </div>
        )}

        {/* Grapheme-safe prompt display */}
        <div
          className="text-xl sm:text-2xl leading-relaxed tracking-wide break-words select-none"
          style={{
            fontFamily:
              lang === 'hi'
                ? '"Noto Sans Devanagari", sans-serif'
                : 'var(--font-mono)',
          }}
        >
          <span className="text-emerald-400 font-semibold">{slices.typed}</span>
          {slices.current && (
            <span
              className={`font-bold px-0.5 rounded-sm ${
                typoFlashChar
                  ? 'bg-rose-500/30 text-rose-200 underline decoration-rose-400 decoration-2 underline-offset-4'
                  : 'bg-amber-400/20 text-amber-200 underline decoration-amber-400 decoration-2 underline-offset-4'
              }`}
            >
              {slices.current === ' ' ? '␣' : slices.current}
            </span>
          )}
          <span className="text-slate-300/75">{slices.rest}</span>
        </div>

        {/* Optional on-screen Hindi keypad */}
        {lang === 'hi' && showHindiPad && (
          <div
            className="mt-3 pt-3 border-t border-slate-800 flex flex-wrap gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            {HINDI_QUICK_KEYS.map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => onVirtualText(ch)}
                className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 hover:border-amber-400 text-sm text-white cursor-pointer"
                style={{ fontFamily: '"Noto Sans Devanagari", sans-serif' }}
              >
                {ch}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onVirtualText(' ')}
              className="px-3.5 py-1 rounded bg-slate-800 border border-slate-600 hover:border-amber-400 text-xs text-slate-200 cursor-pointer"
            >
              Space
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
