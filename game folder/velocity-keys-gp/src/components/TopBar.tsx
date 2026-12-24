import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { ActiveTab, GameState } from '../types/game';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  gameState: GameState;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  muted: boolean;
  onToggleMute: () => void;
  onQuickAction: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  gameState,
  activeTab,
  onSelectTab,
  muted,
  onToggleMute,
  onQuickAction,
}) => {
  const inRace = gameState !== 'TITLE_MENU';

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B0F17]/95 backdrop-blur-md">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            if (inRace) {
              onQuickAction();
            } else {
              onSelectTab('garage');
            }
          }}
          className="font-display text-2xl font-extrabold tracking-tight text-white hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Velocity Keys GP
        </button>

        {/* Zone 2: Clean Single-Line Nav */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => {
              if (inRace) onQuickAction();
              onSelectTab('garage');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
              !inRace && activeTab === 'garage'
                ? 'text-amber-400 border-amber-400'
                : 'text-slate-400 border-transparent hover:text-white'
            }`}
          >
            Play Race
          </button>
          <button
            type="button"
            onClick={() => {
              if (inRace) onQuickAction();
              onSelectTab('custom');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
              !inRace && activeTab === 'custom'
                ? 'text-amber-400 border-amber-400'
                : 'text-slate-400 border-transparent hover:text-white'
            }`}
          >
            Custom Text
          </button>
          <button
            type="button"
            onClick={() => {
              if (inRace) onQuickAction();
              onSelectTab('records');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
              !inRace && activeTab === 'records'
                ? 'text-amber-400 border-amber-400'
                : 'text-slate-400 border-transparent hover:text-white'
            }`}
          >
            Records
          </button>
        </nav>

        {/* Zone 3: Audio, Offline Install, Start/Exit */}
        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton />

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio and voice' : 'Mute audio and voice'}
            title={muted ? 'Unmute Audio & Voice' : 'Mute Audio & Voice'}
            className="h-10 w-10 flex items-center justify-center rounded-lg border border-white/10 bg-[#141B27] text-slate-300 hover:text-white hover:border-white/25 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>

          <button
            type="button"
            onClick={onQuickAction}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              inRace
                ? 'bg-[#1A2232] text-slate-200 border border-white/15 hover:bg-[#232E42]'
                : 'bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-sm'
            }`}
          >
            {inRace ? 'Exit Race' : 'Start Race'}
          </button>
        </div>
      </div>
    </header>
  );
};
