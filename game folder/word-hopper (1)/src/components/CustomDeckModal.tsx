import React, { useState } from 'react';
import { Gauge, MapPin, Play, Plus, Trash2, X } from 'lucide-react';
import {
  BiomeId,
  CustomDeck,
  CustomWordSource,
  LanguageMode,
  SkillTier,
} from '../game/types';

interface CustomDeckModalProps {
  deck: CustomDeck;
  lang: LanguageMode;
  onSaveDeck: (next: CustomDeck) => void;
  onPlayCustom: (deck: CustomDeck) => void;
  onClose: () => void;
}

const PRESETS: Record<LanguageMode, { words: string[]; sentences: string[] }> = {
  en: {
    words: ['friend', 'mountain', 'treasure', 'remember', 'confident'],
    sentences: [
      'Practice difficult words slowly until you can type them cleanly.',
      'Build the big bridge by typing every challenging word with care.',
    ],
  },
  hi: {
    words: ['आत्मविश्वास', 'परिश्रम', 'सफलता', 'मातृभूमि', 'कठिनाइयाँ'],
    sentences: [
      'कठिन हिंदी शब्दों का सही अभ्यास ही सफलता दिलाता है।',
      'बिना गलती किए पूरा वाक्य लिखकर बड़ा पुल पार करो।',
    ],
  },
};

const BIOME_OPTIONS: Array<{ id: BiomeId; label: string }> = [
  { id: 'lagoon', label: 'Sunny Beach' },
  { id: 'cliffs', label: 'Windy Cliffs' },
  { id: 'ruins', label: 'Old Stone Ruins' },
  { id: 'chasm', label: 'Volcano Bridge' },
  { id: 'archipelago', label: 'Two-Way Islands' },
  { id: 'storm', label: 'Rainy Sea' },
  { id: 'summit', label: 'Starry Peak' },
];

const WPM_TARGETS = [0, 20, 30, 45, 60, 75];

export const CustomDeckModal: React.FC<CustomDeckModalProps> = ({
  deck,
  lang,
  onSaveDeck,
  onPlayCustom,
  onClose,
}) => {
  const [wordInput, setWordInput] = useState('');
  const [sentenceInput, setSentenceInput] = useState('');

  const handleAddWords = () => {
    const items = wordInput
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (items.length === 0) return;
    onSaveDeck({
      ...deck,
      words: [...deck.words, ...items],
    });
    setWordInput('');
  };

  const handleAddSentence = () => {
    const trimmed = sentenceInput.trim();
    if (!trimmed) return;
    onSaveDeck({
      ...deck,
      sentences: [...deck.sentences, trimmed],
    });
    setSentenceInput('');
  };

  const removeWord = (idx: number) => {
    onSaveDeck({
      ...deck,
      words: deck.words.filter((_, i) => i !== idx),
    });
  };

  const removeSentence = (idx: number) => {
    onSaveDeck({
      ...deck,
      sentences: deck.sentences.filter((_, i) => i !== idx),
    });
  };

  const loadPreset = () => {
    const p = PRESETS[lang];
    onSaveDeck({
      ...deck,
      words: p.words,
      sentences: p.sentences,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-[#091e2b] border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-cyan-300">
              LexiLeap Custom Studio · English &amp; Hindi
            </div>
            <h2
              className="text-2xl font-bold text-white mt-0.5"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Build Your Custom Island
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Pick a map, set a speed goal, and mix your own words with LexiLeap’s word list.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Custom Island Studio"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Map / Biome + Difficulty */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3.5">
          <div>
            <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 mb-1.5">
              <MapPin className="w-3.5 h-3.5 text-cyan-300" />
              <span>Select Custom Map</span>
            </label>
            <select
              value={deck.biome}
              onChange={(e) =>
                onSaveDeck({ ...deck, biome: e.target.value as BiomeId })
              }
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-medium text-white focus:outline-none focus:border-amber-400"
            >
              {BIOME_OPTIONS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-200 block mb-1.5">
              Built-in Pack Difficulty
            </label>
            <div className="grid grid-cols-3 gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1">
              {(['beginner', 'intermediate', 'advanced'] as SkillTier[]).map(
                (t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onSaveDeck({ ...deck, difficulty: t })}
                    className={`py-1.5 rounded text-[11px] font-semibold capitalize cursor-pointer transition-colors ${
                      deck.difficulty === t
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {t}
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        {/* Word Source + Minimum Speed Goal */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3.5">
          <div>
            <label className="text-xs font-semibold text-slate-200 block mb-1.5">
              Word &amp; Sentence Source
            </label>
            <div className="grid grid-cols-3 gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1">
              {(
                [
                  { id: 'custom', label: 'My Own' },
                  { id: 'mixed', label: 'Mix Both' },
                  { id: 'builtin', label: 'Built-In' },
                ] as Array<{ id: CustomWordSource; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSaveDeck({ ...deck, wordSource: opt.id })}
                  className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                    deck.wordSource === opt.id
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 mb-1.5">
              <Gauge className="w-3.5 h-3.5 text-amber-300" />
              <span>Minimum Speed Goal (WPM)</span>
            </label>
            <div className="flex flex-wrap gap-1">
              {WPM_TARGETS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onSaveDeck({ ...deck, targetWpm: val })}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border cursor-pointer tabular-nums transition-colors ${
                    deck.targetWpm === val
                      ? 'bg-amber-400 border-amber-300 text-slate-950'
                      : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {val === 0 ? 'Any' : `${val}+`}
                </button>
              ))}
            </div>
            {deck.targetWpm > 0 && (
              <p className="text-[11px] text-rose-300/90 mt-1">
                If your final speed is under {deck.targetWpm} WPM, you lose the round!
              </p>
            )}
          </div>
        </div>

        {/* Custom Words Input */}
        {deck.wordSource !== 'builtin' && (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-200">
                  Your Custom Words (Stepping Stones — comma separated)
                </label>
                <button
                  type="button"
                  onClick={loadPreset}
                  className="text-xs text-amber-300 hover:text-amber-200 underline cursor-pointer"
                >
                  Load {lang === 'hi' ? 'Hindi' : 'English'} Sample Pack
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={wordInput}
                  onChange={(e) => setWordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddWords();
                    }
                  }}
                  placeholder={
                    lang === 'hi'
                      ? 'जैसे: आत्मविश्वास, परिश्रम, सफलता'
                      : 'e.g. friend, mountain, treasure'
                  }
                  className="flex-1 bg-slate-950/85 border border-slate-700 rounded-lg px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={handleAddWords}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </div>

              {deck.words.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1 max-h-20 overflow-y-auto">
                  {deck.words.map((w, idx) => (
                    <span
                      key={`${w}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-700 text-xs text-slate-200"
                    >
                      <span>{w}</span>
                      <button
                        type="button"
                        onClick={() => removeWord(idx)}
                        aria-label={`Remove ${w}`}
                        className="text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Custom Bridge Sentences Input */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-200 block">
                Your Custom Bridge Sentences (Builds the Big Bridges!)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={sentenceInput}
                  onChange={(e) => setSentenceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSentence();
                    }
                  }}
                  placeholder={
                    lang === 'hi'
                      ? 'जैसे: सही शब्दों से बड़ा पुल बनता है।'
                      : 'e.g. Steady accuracy builds the grand bridge across the sea.'
                  }
                  className="flex-1 bg-slate-950/85 border border-slate-700 rounded-lg px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={handleAddSentence}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </div>

              {deck.sentences.length > 0 && (
                <div className="space-y-1.5 pt-1 max-h-24 overflow-y-auto">
                  {deck.sentences.map((s, idx) => (
                    <div
                      key={`${s}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-xs text-slate-200"
                    >
                      <span className="truncate">{s}</span>
                      <button
                        type="button"
                        onClick={() => removeSentence(idx)}
                        aria-label="Remove sentence"
                        className="text-slate-400 hover:text-rose-400 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* Challenge Mode Toggle */}
        <div className="flex items-center justify-between gap-4 bg-slate-900/80 border border-slate-800 rounded-xl p-3.5">
          <div>
            <div className="text-sm font-semibold text-white">
              Island Challenge Mode
            </div>
            <div className="text-xs text-slate-400">
              Turn on chasing waves and fading bridges on your custom sentences.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onSaveDeck({ ...deck, challengeMode: !deck.challengeMode })
            }
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
              deck.challengeMode
                ? 'bg-cyan-400 text-slate-950'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            {deck.challengeMode ? 'Challenge On' : 'Calm Practice'}
          </button>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onPlayCustom(deck)}
            className="flex-1 py-3 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Launch Custom Island</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="py-3 px-5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
