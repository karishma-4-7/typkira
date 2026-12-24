import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { WordEntry } from '../types/game';
import { createCustomWordEntry } from '../utils/storage';

interface CustomWordsModalProps {
  open: boolean;
  onClose: () => void;
  customWords: WordEntry[];
  mixMode: 'mix' | 'customOnly';
  onChangeMixMode: (mode: 'mix' | 'customOnly') => void;
  onUpdateWords: (words: WordEntry[]) => void;
}

export const CustomWordsModal: React.FC<CustomWordsModalProps> = ({
  open,
  onClose,
  customWords,
  mixMode,
  onChangeMixMode,
  onUpdateWords,
}) => {
  const [singleText, setSingleText] = useState('');
  const [singleMeaning, setSingleMeaning] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [showBulk, setShowBulk] = useState(false);

  if (!open) return null;

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = singleText.trim();
    if (!trimmed) return;
    const entry = createCustomWordEntry(trimmed, singleMeaning);
    onUpdateWords([entry, ...customWords]);
    setSingleText('');
    setSingleMeaning('');
  };

  const handleBulkAdd = () => {
    const items = bulkText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (items.length === 0) return;
    const newEntries = items.map((item) => createCustomWordEntry(item));
    onUpdateWords([...newEntries, ...customWords]);
    setBulkText('');
    setShowBulk(false);
  };

  const handleAddStarterPack = (pack: 'shift' | 'hindi') => {
    const samples =
      pack === 'shift'
        ? [
            ['HyperVelocity', 'extreme speed'],
            ['OrbitalShield-X', 'defense perimeter'],
            ['ShiftMastery!', 'practice Shift key'],
            ['Type Fast & Clean', 'accuracy builds speed'],
          ]
        : [
            ['अंतरिक्ष', 'Space'],
            ['सूर्योदय', 'Sunrise'],
            ['कौशल', 'Skill'],
            ['तेज गति से सीखो', 'Learn at high speed'],
          ];
    const entries = samples.map(([text, meaning]) => createCustomWordEntry(text, meaning));
    onUpdateWords([...entries, ...customWords]);
  };

  const handleRemove = (id: string) => {
    onUpdateWords(customWords.filter((w) => w.id !== id));
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-700 bg-[#0b101b] p-5 shadow-2xl">
        {/* Header */}
        <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-xl font-bold text-amber-300">
              Custom Words & Sentences
            </h2>
            <p className="text-xs text-slate-400">
              Add English, Shift-capitalized, or Hindi Devanagari words and sentences
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mix Mode Selector */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <span className="text-xs font-medium text-slate-300">Gameplay Word Pool</span>
          <div className="flex items-center gap-1 rounded-lg bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => onChangeMixMode('mix')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mixMode === 'mix' ? 'bg-sky-400 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Mix with Built-in
            </button>
            <button
              type="button"
              onClick={() => onChangeMixMode('customOnly')}
              disabled={customWords.length === 0}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                mixMode === 'customOnly' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Custom Only ({customWords.length})
            </button>
          </div>
        </div>

        {/* Add Single Word / Sentence Form */}
        <form onSubmit={handleAddSingle} className="mb-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={singleText}
            onChange={(e) => setSingleText(e.target.value)}
            placeholder="Word or sentence (e.g. AstroShift! or अंतरिक्षयान)"
            className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
          />
          <input
            type="text"
            value={singleMeaning}
            onChange={(e) => setSingleMeaning(e.target.value)}
            placeholder="Meaning / hint (optional)"
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none sm:w-44"
          />
          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add</span>
          </button>
        </form>

        {/* Quick Actions Row */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBulk(!showBulk)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white"
            >
              {showBulk ? 'Hide Bulk Paste' : 'Bulk Paste List'}
            </button>
            <button
              type="button"
              onClick={() => handleAddStarterPack('shift')}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-amber-400/60 hover:text-amber-200"
            >
              + Shift Capitals Pack
            </button>
            <button
              type="button"
              onClick={() => handleAddStarterPack('hindi')}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-sky-400/60 hover:text-sky-200"
            >
              + हिन्दी Pack
            </button>
          </div>

          {customWords.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onUpdateWords([]);
                onChangeMixMode('mix');
              }}
              className="text-xs font-semibold text-rose-400 hover:text-rose-300"
            >
              Clear All
            </button>
          )}
        </div>

        {/* Bulk Paste Box */}
        {showBulk && (
          <div className="mb-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <textarea
              rows={3}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="Paste words or sentences separated by new lines or commas..."
              className="mb-2 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleBulkAdd}
              className="rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
            >
              Import Entries
            </button>
          </div>
        )}

        {/* Word List */}
        <div className="modal-scroll flex-1 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70 p-2">
          {customWords.length === 0 ? (
            <div className="flex h-36 flex-col items-center justify-center text-center text-xs text-slate-500">
              <p>No custom words added yet.</p>
              <p className="mt-1">Add your own English or Hindi words and sentences above.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {customWords.map((w) => (
                <div key={w.id} className="flex items-center justify-between gap-3 px-2.5 py-2">
                  <div className="min-w-0">
                    <div className="font-mono-typing truncate text-sm font-semibold text-white">
                      {w.text}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span>{w.language === 'hindi' ? 'हिन्दी' : 'English'}</span>
                      <span aria-hidden="true">/</span>
                      <span>{w.difficulty}</span>
                      {w.meaning && (
                        <>
                          <span aria-hidden="true">/</span>
                          <span className="truncate text-slate-300">{w.meaning}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(w.id)}
                    aria-label={`Remove ${w.text}`}
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
