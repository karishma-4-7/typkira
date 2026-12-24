import React, { useState } from 'react';
import {
  Calendar,
  Flame,
  Info,
  Infinity as InfinityIcon,
  Keyboard,
  PenLine,
  Play,
  Star,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import backdropImg from '../assets/images/lexileap_backdrop_1795789290321.webp';
import {
  HindiKeyboardLayout,
  LAYOUT_META,
} from '../game/hindiKeyboards';
import {
  EXPEDITION_LEVELS,
  getTodayDateKey,
} from '../game/levels';
import {
  CustomDeck,
  LanguageMode,
  LifetimeStats,
  ProgressMap,
  SkillTier,
} from '../game/types';
import { IslandInfoModal } from './IslandInfoModal';
import { getLevelInfoDetails } from '../game/levelInfo';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  selectedLevelId: number;
  onSelectLevel: (levelId: number) => void;
  skillTier: SkillTier;
  onChangeSkillTier: (tier: SkillTier) => void;
  lang: LanguageMode;
  onChangeLang: (lang: LanguageMode) => void;
  hindiLayout: HindiKeyboardLayout;
  onChangeHindiLayout: (layout: HindiKeyboardLayout) => void;
  customDeck: CustomDeck;
  onOpenCustomStudio: () => void;
  progress: ProgressMap;
  lifetime: LifetimeStats;
  muted: boolean;
  onToggleMute: () => void;
  onStartGame: (overrideLevelId?: number) => void;
}

const TIER_INFO: Record<SkillTier, { label: string }> = {
  beginner: { label: 'Easy' },
  intermediate: { label: 'Medium' },
  advanced: { label: 'Hard' },
};

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedLevelId,
  onSelectLevel,
  skillTier,
  onChangeSkillTier,
  lang,
  onChangeLang,
  hindiLayout,
  onChangeHindiLayout,
  customDeck,
  onOpenCustomStudio,
  progress,
  lifetime,
  muted,
  onToggleMute,
  onStartGame,
}) => {
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [infoModalLevelId, setInfoModalLevelId] = useState<number | null>(null);

  const todayKey = getTodayDateKey();
  const dailyDoneToday = lifetime.lastDailyDate === todayKey;
  const weakWordCount = Object.keys(lifetime.weakWords).length;
  const customCount = customDeck.words.length + customDeck.sentences.length;

  const resolveBriefing = (id: number) => {
    if (id === 200) {
      return {
        id: 200,
        name: `Daily Island · ${todayKey}`,
        twist: 'Daily Island',
        twistDescription:
          'A fresh island made for today. Clear rounds to grow your daily streak.',
        specialMechanism:
          'Combines Bonus Words, Fading Bridges, Apples, and a Two-Way Path.',
        roundPlan:
          'Keep playing round by round — each round adapts to your speed and accuracy.',
        wavePressureSeconds: 7.6,
      };
    }
    if (id === 300) {
      return {
        id: 300,
        name: 'Weak Words Practice',
        twist: 'Weak Words',
        twistDescription:
          'Practice the exact words you missed in earlier rounds.',
        specialMechanism:
          'Typing your missed words cleanly removes them from your weak list.',
        roundPlan:
          'Play as many rounds as you want until every weak word feels easy.',
        wavePressureSeconds: 9.5,
      };
    }
    if (id === 400) {
      return {
        id: 400,
        name: 'Custom Island',
        twist: customDeck.targetWpm > 0 ? `Goal ${customDeck.targetWpm}+ WPM` : 'Custom Island',
        twistDescription:
          customDeck.targetWpm > 0
            ? `Your custom words with a ${customDeck.targetWpm}+ WPM speed goal.`
            : 'Practice your own words and bridge sentences.',
        specialMechanism:
          'Add your own words and sentences, choose any island look, and set a speed target.',
        roundPlan:
          'Play round after round with your custom words.',
        wavePressureSeconds: customDeck.challengeMode ? 8.8 : 0,
      };
    }
    if (id >= 100) {
      return {
        id: 101,
        name: 'Endless Mode',
        twist: 'Endless Mode',
        twistDescription:
          'Keep sailing through new islands round after round until you run out of hearts.',
        specialMechanism:
          'Every round brings a new mix of apples, bonus words, and fading bridges.',
        roundPlan: 'Unlimited rounds with gently rising speed.',
        wavePressureSeconds: 8.5,
      };
    }
    return EXPEDITION_LEVELS.find((l) => l.id === id) || EXPEDITION_LEVELS[0];
  };

  const selectedLevel = resolveBriefing(selectedLevelId);
  const infoLevel =
    infoModalLevelId !== null ? resolveBriefing(infoModalLevelId) : null;

  const totalStars = Object.values(progress).reduce(
    (sum, rec) => sum + (rec.stars || 0),
    0
  );

  return (
    <div className="relative min-h-screen w-full overflow-y-auto bg-[#06151e] text-slate-100 select-none">
      {!backdropFailed ? (
        <img
          src={backdropImg}
          alt="Islands connected by bridges"
          referrerPolicy="no-referrer"
          onError={() => setBackdropFailed(true)}
          className="fixed inset-0 w-full h-full object-cover object-center pointer-events-none"
        />
      ) : (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 75% 35%, #164e63 0%, #0b2938 45%, #06151e 100%)',
          }}
        />
      )}

      <div className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#06151e]/88 via-[#06151e]/82 to-[#06151e]/94" />

      <div className="relative z-10 max-w-[1220px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Clean 1-row Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <svg
              width="38"
              height="38"
              viewBox="0 0 52 52"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <circle
                cx="26"
                cy="26"
                r="24"
                stroke="#fbbf24"
                strokeWidth="2"
                fill="#0b2431"
              />
              <path
                d="M12 34C17 26 23 22 26 22C29 22 35 26 40 34"
                stroke="#22d3ee"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="3 3"
              />
              <path d="M26 11L30 22L26 19.5L22 22L26 11Z" fill="#fbbf24" />
              <ellipse cx="14" cy="36" rx="5" ry="2.5" fill="#34d399" />
              <ellipse cx="38" cy="36" rx="5" ry="2.5" fill="#34d399" />
            </svg>
            <div>
              <h1
                className="text-2xl sm:text-3xl font-bold tracking-tight text-amber-50 leading-none"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                LexiLeap
              </h1>
              <div className="mt-1 text-xs text-slate-300 flex items-center gap-2 tabular-nums">
                <span>{lifetime.totalWordsTyped} Words</span>
                <span aria-hidden="true">·</span>
                <span>{totalStars} Stars</span>
                {lifetime.dailyStreak > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-orange-300 inline-flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5" />
                      {lifetime.dailyStreak}d Streak
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#091e2b]/95 border border-slate-700 text-sm font-medium text-slate-200 hover:border-amber-400/60 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-amber-400" />
              )}
              <span>{muted ? 'Muted' : 'Sound On'}</span>
            </button>
          </div>
        </header>

        {/* Sticky Top Launch & Quick Settings Bar — Start is ALWAYS right here */}
        <section className="sticky top-3 z-20 bg-[#091e2b]/95 border border-slate-700/85 rounded-xl p-4 shadow-2xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Selected Island Summary */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2
                  className="text-xl font-bold text-white truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {selectedLevel.name}
                </h2>
                <button
                  type="button"
                  onClick={() => setInfoModalLevelId(selectedLevel.id)}
                  aria-label="Island guide"
                  className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-cyan-300 cursor-pointer shrink-0"
                  title="See how this island works"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 truncate mt-0.5">
                {selectedLevel.twistDescription}
              </p>
            </div>

            {/* Primary Actions */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onOpenCustomStudio}
                className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-semibold text-sm flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <PenLine className="w-4 h-4 text-cyan-300" />
                <span>Custom</span>
              </button>
              <button
                type="button"
                onClick={() => onStartGame()}
                className="py-2.5 px-7 rounded-lg bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-bold text-base flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-amber-500/15 whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                <span>Start</span>
              </button>
            </div>
          </div>

          {/* Language & Difficulty Controls */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800/90">
            <div className="flex items-center gap-1 p-1 bg-slate-950/80 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('hi')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  lang === 'hi'
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                हिंदी (Hindi)
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-950/80 border border-slate-800 rounded-lg">
              {(['beginner', 'intermediate', 'advanced'] as SkillTier[]).map(
                (tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => onChangeSkillTier(tier)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      skillTier === tier
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {TIER_INFO[tier].label}
                  </button>
                )
              )}
            </div>

            {lang === 'hi' && (
              <div className="flex items-center gap-1 p-1 bg-slate-950/80 border border-slate-800 rounded-lg">
                <Keyboard className="w-3.5 h-3.5 text-cyan-300 ml-1.5 mr-1 shrink-0" />
                {(
                  ['phonetic', 'inscript', 'krutidev', 'ime'] as HindiKeyboardLayout[]
                ).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeHindiLayout(mode)}
                    className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
          </div>
        </section>

        {/* 10 Islands Grid Right Up Front */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">
              Choose an Island (1–10)
            </h3>
            <span className="text-xs text-slate-400">
              Tap i on any island to see how it works
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {EXPEDITION_LEVELS.map((lvl) => {
              const key = `${lvl.id}_${skillTier}_${lang}`;
              const rec = progress[key];
              const isSelected = selectedLevelId === lvl.id;
              return (
                <div
                  key={lvl.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectLevel(lvl.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectLevel(lvl.id);
                    }
                  }}
                  className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0d2a3b] border-amber-400 text-white'
                      : 'bg-[#091e2b]/90 border-slate-700/75 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-cyan-300 tabular-nums truncate">
                      {String(lvl.id).padStart(2, '0')} · {lvl.twist}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInfoModalLevelId(lvl.id);
                      }}
                      aria-label={`Read about ${lvl.name}`}
                      className="p-1 rounded bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-cyan-300 cursor-pointer shrink-0"
                      title="Island info"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="font-semibold text-sm mt-1 truncate">
                    {lvl.name}
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-2">
                    <span className="flex items-center gap-0.5">
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          className={`w-3 h-3 ${
                            rec && rec.stars >= s
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-600'
                          }`}
                        />
                      ))}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums truncate">
                      {rec
                        ? `${rec.bestRound ? `R${rec.bestRound} · ` : ''}${rec.bestWpm} WPM`
                        : 'New'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Special Modes Row */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div
            onClick={() => onSelectLevel(200)}
            className={`p-3 rounded-xl border transition-colors cursor-pointer ${
              selectedLevelId === 200
                ? 'bg-[#0d2a3b] border-amber-400 text-white'
                : 'bg-[#091e2b]/90 border-slate-700/75 text-slate-200 hover:border-amber-400/60'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-amber-300 font-semibold">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Daily Island
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setInfoModalLevelId(200);
                }}
                aria-label="Daily Island info"
                className="p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-sm font-semibold mt-1 truncate">
              {dailyDoneToday ? 'Done Today' : 'Play Today’s Island'}
            </div>
          </div>

          <div
            onClick={() => onSelectLevel(101)}
            className={`p-3 rounded-xl border transition-colors cursor-pointer ${
              selectedLevelId >= 100 &&
              selectedLevelId !== 200 &&
              selectedLevelId !== 300 &&
              selectedLevelId !== 400
                ? 'bg-[#0d2a3b] border-cyan-400 text-white'
                : 'bg-[#091e2b]/90 border-slate-700/75 text-slate-200 hover:border-cyan-400/60'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-cyan-300 font-semibold">
              <span className="flex items-center gap-1.5">
                <InfinityIcon className="w-3.5 h-3.5" />
                Endless Mode
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setInfoModalLevelId(101);
                }}
                aria-label="Endless Mode info"
                className="p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-sm font-semibold mt-1 truncate">
              Non-Stop Islands
            </div>
          </div>

          <div
            onClick={() => {
              if (weakWordCount > 0) onSelectLevel(300);
            }}
            className={`p-3 rounded-xl border transition-colors ${
              weakWordCount === 0
                ? 'bg-[#091e2b]/55 border-slate-800 text-slate-500 cursor-not-allowed'
                : selectedLevelId === 300
                ? 'bg-[#0d2a3b] border-emerald-400 text-white cursor-pointer'
                : 'bg-[#091e2b]/90 border-slate-700/75 text-slate-200 hover:border-emerald-400/60 cursor-pointer'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-emerald-300 font-semibold">
              <span className="flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5" />
                Weak Words
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setInfoModalLevelId(300);
                }}
                aria-label="Weak Words info"
                className="p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-sm font-semibold mt-1 truncate">
              {weakWordCount > 0 ? `${weakWordCount} Words Saved` : 'None Yet'}
            </div>
          </div>

          <div
            onClick={() => {
              onSelectLevel(400);
              onOpenCustomStudio();
            }}
            className={`p-3 rounded-xl border transition-colors cursor-pointer ${
              selectedLevelId === 400
                ? 'bg-[#0d2a3b] border-amber-300 text-white'
                : 'bg-[#091e2b]/90 border-slate-700/75 text-slate-200 hover:border-amber-300/60'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-amber-200 font-semibold">
              <span className="flex items-center gap-1.5">
                <PenLine className="w-3.5 h-3.5" />
                Custom Island
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setInfoModalLevelId(400);
                }}
                aria-label="Custom Island info"
                className="p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-sm font-semibold mt-1 truncate">
              {customDeck.targetWpm > 0
                ? `${customDeck.targetWpm}+ WPM Goal`
                : customCount > 0
                ? `${customCount} Custom Items`
                : 'Add Your Words'}
            </div>
          </div>
        </section>
      </div>

      {infoLevel && (
        <IslandInfoModal
          level={getLevelInfoDetails(infoLevel)}
          onClose={() => setInfoModalLevelId(null)}
          onStart={() => {
            const targetId = infoLevel.id;
            onSelectLevel(targetId);
            setInfoModalLevelId(null);
            onStartGame(targetId);
          }}
        />
      )}
    </div>
  );
};
