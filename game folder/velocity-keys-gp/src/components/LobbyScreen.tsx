import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Play, Plus, Trash2, Trophy } from 'lucide-react';
import {
  PLAYER_CARS,
  SKILL_TIERS,
  TRACK_HERO_IMAGE,
  getCarById,
  getRoundTargetWpm,
} from '../data/gameConfig';
import {
  ActiveTab,
  CustomTrack,
  LanguageMode,
  PersonalRecord,
  SkillTierId,
} from '../types/game';
import { ImageWithFallback } from './ImageWithFallback';

interface LobbyScreenProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  language: LanguageMode;
  onSelectLanguage: (lang: LanguageMode) => void;
  selectedTier: SkillTierId;
  onSelectTier: (tier: SkillTierId) => void;
  selectedCarId: string;
  onSelectCarId: (carId: string) => void;
  startingRound: number;
  onSelectStartingRound: (round: number) => void;
  customTracks: CustomTrack[];
  selectedCustomTrackId: string | null;
  onSelectCustomTrackId: (id: string | null) => void;
  onAddCustomTrack: (title: string, lang: LanguageMode, text: string) => void;
  onDeleteCustomTrack: (id: string) => void;
  onStartRace: () => void;
  onStartCustomTrack: (track: CustomTrack) => void;
  records: PersonalRecord[];
  onClearRecords: () => void;
}

const TIER_ORDER: SkillTierId[] = ['beginner', 'intermediate', 'expert'];
const QUICK_ROUNDS = [1, 3, 5, 10, 15];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  activeTab,
  onSelectTab,
  language,
  onSelectLanguage,
  selectedTier,
  onSelectTier,
  selectedCarId,
  onSelectCarId,
  startingRound,
  onSelectStartingRound,
  customTracks,
  selectedCustomTrackId,
  onSelectCustomTrackId,
  onAddCustomTrack,
  onDeleteCustomTrack,
  onStartRace,
  onStartCustomTrack,
  records,
  onClearRecords,
}) => {
  const [customTitle, setCustomTitle] = useState('');
  const [customText, setCustomText] = useState('');
  const [customLang, setCustomLang] = useState<LanguageMode>(language);
  const [formError, setFormError] = useState('');

  const tierConfig = SKILL_TIERS[selectedTier];
  const selectedCar = getCarById(selectedCarId);
  const activeCustomTrack = customTracks.find((t) => t.id === selectedCustomTrackId) ?? null;
  const startingTargetWpm = getRoundTargetWpm(startingRound, selectedTier, language);

  const handleSaveCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customText.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 15) {
      setFormError('Minimum 15 characters required for a race track.');
      return;
    }
    const title = customTitle.trim() || `Custom Track #${customTracks.length + 1}`;
    onAddCustomTrack(title, customLang, cleaned);
    setCustomTitle('');
    setCustomText('');
    setFormError('');
  };

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Mobile Sub-Navigation */}
      <div className="flex md:hidden items-center gap-1 p-1 bg-[#141B27] border border-white/10 rounded-xl">
        {(['garage', 'custom', 'records'] as ActiveTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => onSelectTab(tab)}
            className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === tab ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab === 'garage' ? 'Play Race' : tab === 'custom' ? 'Custom Text' : 'Records'}
          </button>
        ))}
      </div>

      {activeTab === 'garage' && (
        <>
          {/* Top Hero Track Photo + Direct Launch */}
          <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#121824] min-h-[240px] sm:min-h-[270px] flex items-end">
            <ImageWithFallback
              src={TRACK_HERO_IMAGE}
              alt="Floodlit Grand Prix circuit"
              fallbackTitle="Grand Prix Circuit"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F17] via-[#0B0F17]/75 to-[#0B0F17]/30" />

            <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="space-y-3">
                <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white">
                  Velocity Keys GP
                </h1>

                {/* Language Switch */}
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0D121B]/90 border border-white/15">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectLanguage('en');
                      onSelectCustomTrackId(null);
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      language === 'en' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectLanguage('hi');
                      onSelectCustomTrackId(null);
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      language === 'hi' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    हिन्दी (Hindi)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="text-xs text-slate-300">
                  <div className="font-semibold text-white">
                    {tierConfig.label} · {selectedCar.name}
                  </div>
                  <div className="text-slate-400 mt-0.5">
                    {activeCustomTrack
                      ? `Custom: ${activeCustomTrack.title}`
                      : `Endless Mode · Round ${startingRound} (${startingTargetWpm} WPM)`}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onStartRace}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-base transition-all cursor-pointer shadow-lg shadow-amber-500/25 whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Race</span>
                </button>
              </div>
            </div>
          </section>

          {/* 1. Difficulty Setup: Beginner / Intermediate / Expert */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {TIER_ORDER.map((tierId) => {
              const tier = SKILL_TIERS[tierId];
              const isSelected = selectedTier === tierId;
              const startWpm = language === 'hi' ? tier.startWpmHi : tier.startWpmEn;
              const stepWpm = language === 'hi' ? tier.wpmStepHi : tier.wpmStepEn;

              return (
                <motion.button
                  key={tier.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => onSelectTier(tier.id)}
                  className={`text-left p-4 sm:p-5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-4 ${
                    isSelected
                      ? 'bg-[#192233] border-amber-500 ring-1 ring-amber-500/40'
                      : 'bg-[#131924] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div>
                    <div className="font-display text-2xl font-bold text-white">{tier.label}</div>
                    <div className="text-xs text-slate-400 mt-1">
                      +{stepWpm} WPM / round · Endless
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono-tabular text-sm font-bold ${
                        isSelected ? 'text-amber-400' : 'text-slate-300'
                      }`}
                    >
                      Starts {startWpm} WPM
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {isSelected ? 'Active' : 'Select'}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </section>

          {/* 2. Cars + Endless Round Selector */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Car Selection */}
            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {PLAYER_CARS.map((car) => {
                const isSelected = selectedCarId === car.id;
                return (
                  <button
                    key={car.id}
                    type="button"
                    onClick={() => onSelectCarId(car.id)}
                    className={`group text-left rounded-xl overflow-hidden border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#192233] border-amber-500 ring-1 ring-amber-500/40'
                        : 'bg-[#131924] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#0E131D] relative">
                      <ImageWithFallback
                        src={car.imagePath}
                        alt={car.name}
                        fallbackTitle={car.name}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-display text-lg font-bold text-white">{car.name}</div>
                        <div className="font-mono-tabular text-[11px] text-slate-400">{car.topSpeedLabel}</div>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          isSelected ? 'text-amber-400' : 'text-slate-500'
                        }`}
                      >
                        {isSelected ? 'Selected' : 'Pick'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Endless Starting Round & Custom Track Switcher */}
            <div className="lg:col-span-4 p-4 rounded-xl bg-[#131924] border border-white/10 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-bold text-white">Starting Round</span>
                  <button
                    type="button"
                    onClick={() => onSelectTab('custom')}
                    className="text-xs font-semibold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Custom Text</span>
                  </button>
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {QUICK_ROUNDS.map((r) => {
                    const active = !activeCustomTrack && startingRound === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          onSelectCustomTrackId(null);
                          onSelectStartingRound(r);
                        }}
                        className={`py-2 rounded-lg font-mono-tabular text-xs font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-[#0F141E] text-slate-300 border-white/10 hover:border-white/25'
                        }`}
                      >
                        R{r}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                  <span>Bot Pace: {startingTargetWpm} WPM</span>
                  <span>
                    {startingRound >= 8
                      ? 'Extreme Danger'
                      : startingRound >= 4
                      ? 'High Danger'
                      : 'Escalating Endless'}
                  </span>
                </div>

                {customTracks.length > 0 && (
                  <div className="pt-1 space-y-1.5">
                    <div className="text-[11px] text-slate-400">Saved Custom Tracks</div>
                    <div className="max-h-20 overflow-y-auto space-y-1 pr-1">
                      {customTracks.map((track) => {
                        const isPicked = selectedCustomTrackId === track.id;
                        return (
                          <button
                            key={track.id}
                            type="button"
                            onClick={() => {
                              onSelectLanguage(track.language);
                              onSelectCustomTrackId(isPicked ? null : track.id);
                            }}
                            className={`w-full text-left px-3 py-1.5 rounded-lg text-xs border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                              isPicked
                                ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-semibold'
                                : 'bg-[#0F141E] border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            <span className="truncate">{track.title}</span>
                            <span className="uppercase text-[10px] text-slate-400 shrink-0">
                              {track.language}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onStartRace}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm transition-colors cursor-pointer"
              >
                {activeCustomTrack
                  ? `Race: ${activeCustomTrack.title}`
                  : `Start Endless · Round ${startingRound}`}
              </button>
            </div>
          </section>
        </>
      )}

      {activeTab === 'custom' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveCustom}
            className="lg:col-span-5 p-6 rounded-2xl bg-[#131924] border border-white/10 space-y-4"
          >
            <h2 className="font-display text-2xl font-bold text-white">Add Custom Words / Sentences</h2>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-400 block">Track Title</label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g. Hard Hindi Practice / Symbol Drill"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F17] border border-white/15 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-400 block">Language</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCustomLang('en')}
                  className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                    customLang === 'en'
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-[#0B0F17] text-slate-300 border-white/10'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setCustomLang('hi')}
                  className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                    customLang === 'hi'
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-[#0B0F17] text-slate-300 border-white/10'
                  }`}
                >
                  हिन्दी (Hindi)
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-400 block">
                Paste Words or Difficult Sentences
              </label>
              <textarea
                rows={4}
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder={
                  customLang === 'hi'
                    ? 'यहाँ अपने कठिन हिंदी शब्द या वाक्य लिखें...'
                    : 'Type or paste difficult words, symbols, or sentences here...'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F17] border border-white/15 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-500 resize-none"
              />
              {formError && <p className="text-xs text-rose-400">{formError}</p>}
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
            >
              Save Offline Track
            </button>
          </form>

          <div className="lg:col-span-7 p-6 rounded-2xl bg-[#131924] border border-white/10 space-y-4">
            <h2 className="font-display text-2xl font-bold text-white">Your Custom Tracks</h2>

            {customTracks.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                No custom tracks saved yet. Add your own English or Hindi sentences on the left.
              </div>
            ) : (
              <div className="space-y-3">
                {customTracks.map((track) => (
                  <div
                    key={track.id}
                    className="p-4 rounded-xl bg-[#0E131D] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white text-sm truncate">{track.title}</span>
                        <span className="text-[11px] font-mono text-amber-400 uppercase">
                          {track.language === 'hi' ? 'Hindi' : 'English'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 line-clamp-2 font-mono">{track.text}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onStartCustomTrack(track)}
                        className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Race Now</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomTrack(track.id)}
                        aria-label="Delete custom track"
                        className="p-2 rounded-lg bg-[#1A2232] border border-white/10 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {activeTab === 'records' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h1 className="font-display text-3xl font-bold text-white">Best Records</h1>
            {records.length > 0 && (
              <button
                type="button"
                onClick={onClearRecords}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/10 bg-[#141B27] text-xs font-semibold text-slate-300 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {records.length === 0 ? (
            <div className="p-10 rounded-xl bg-[#131924] border border-white/10 text-center space-y-3">
              <Trophy className="w-10 h-10 text-amber-400/70 mx-auto" />
              <div className="font-display text-2xl font-bold text-white">No Races Logged Yet</div>
              <button
                type="button"
                onClick={() => onSelectTab('garage')}
                className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 cursor-pointer"
              >
                Start Racing
              </button>
            </div>
          ) : (
            <div className="rounded-xl bg-[#131924] border border-white/10 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-xs text-slate-400">
                    <th className="py-3.5 px-4 font-semibold">Setup</th>
                    <th className="py-3.5 px-4 font-semibold">Lang</th>
                    <th className="py-3.5 px-4 font-semibold">Car</th>
                    <th className="py-3.5 px-4 font-semibold">Highest Round</th>
                    <th className="py-3.5 px-4 font-semibold">Best WPM</th>
                    <th className="py-3.5 px-4 font-semibold">Accuracy</th>
                    <th className="py-3.5 px-4 font-semibold">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-sm">
                  {records.map((rec) => (
                    <tr key={rec.id} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-4 font-semibold text-white capitalize">{rec.tier}</td>
                      <td className="py-3.5 px-4 text-xs uppercase text-slate-300">{rec.language}</td>
                      <td className="py-3.5 px-4 text-slate-300">{rec.carName}</td>
                      <td className="py-3.5 px-4 font-mono-tabular font-bold text-sky-400">
                        Round {rec.highestRound}
                      </td>
                      <td className="py-3.5 px-4 font-mono-tabular font-bold text-amber-400">
                        {rec.bestWpm} WPM
                      </td>
                      <td className="py-3.5 px-4 font-mono-tabular text-slate-200">{rec.accuracy}%</td>
                      <td className="py-3.5 px-4 font-mono-tabular text-slate-200">{rec.totalPoints} pts</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
};
