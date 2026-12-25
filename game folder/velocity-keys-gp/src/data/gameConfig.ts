import carGtCrimson from '../assets/images/car_gt_crimson_1795787648694.webp';
import carHyperGold from '../assets/images/car_hyper_gold_1795787649936.webp';
import carProtoCobalt from '../assets/images/car_proto_cobalt_1795787649879.webp';
import trackHeroStadium from '../assets/images/track_hero_stadium_1795787648464.webp';
import {
  getScopedGameItem,
  removeScopedGameItem,
  setScopedGameItem,
} from '../../../../src/app/gameStorage';
import {
  getSharedSentences,
  SHARED_ENGLISH_SENTENCES,
  SHARED_HINDI_SENTENCES,
} from '../../../../src/data/sharedWordLibrary';
import {
  CarModel,
  CustomTrack,
  LanguageMode,
  PersonalRecord,
  RoundConfig,
  SkillTierConfig,
  SkillTierId,
} from '../types/game';

export const TRACK_HERO_IMAGE = trackHeroStadium;

export const POINTS_BY_RANK = [10, 6, 4, 2];

export const PLAYER_CARS: CarModel[] = [
  {
    id: 'apex-gt',
    name: 'Apex GT Crimson',
    code: 'AGT-01',
    colorHex: '#EF4444',
    accentHex: '#FCA5A5',
    imagePath: carGtCrimson,
    topSpeedLabel: '328 km/h',
    svgType: 'gt',
  },
  {
    id: 'cobalt-proto',
    name: 'Vortex Cobalt LMP',
    code: 'VLC-07',
    colorHex: '#3B82F6',
    accentHex: '#93C5FD',
    imagePath: carProtoCobalt,
    topSpeedLabel: '342 km/h',
    svgType: 'lmp',
  },
  {
    id: 'solar-hyper',
    name: 'Aurelia Hyper Gold',
    code: 'AHG-99',
    colorHex: '#F59E0B',
    accentHex: '#FDE68A',
    imagePath: carHyperGold,
    topSpeedLabel: '360 km/h',
    svgType: 'hyper',
  },
  {
    id: 'ember-coupe',
    name: 'Stratos Emerald RS',
    code: 'SER-24',
    colorHex: '#10B981',
    accentHex: '#6EE7B7',
    imagePath: carGtCrimson,
    topSpeedLabel: '318 km/h',
    svgType: 'coupe',
  },
];

export const SKILL_TIERS: Record<SkillTierId, SkillTierConfig> = {
  beginner: {
    id: 'beginner',
    label: 'Beginner',
    startWpmEn: 24,
    wpmStepEn: 3,
    startWpmHi: 16,
    wpmStepHi: 2,
    nitroComboThreshold: 12,
    nitroDurationMs: 2600,
    errorPenaltyMs: 180,
    showKeyboardGuideDefault: true,
    rivals: [
      { id: 'rival-1', name: 'NOVA', carId: 'cobalt-proto', offsetMultiplier: 0.9, burstAmplitude: 0.08, phaseOffset: 0.5, style: 'steady' },
      { id: 'rival-2', name: 'KAI', carId: 'solar-hyper', offsetMultiplier: 0.96, burstAmplitude: 0.1, phaseOffset: 1.7, style: 'fast-starter' },
      { id: 'rival-3', name: 'MIRA', carId: 'ember-coupe', offsetMultiplier: 1.02, burstAmplitude: 0.09, phaseOffset: 2.9, style: 'late-charger' },
    ],
  },
  intermediate: {
    id: 'intermediate',
    label: 'Intermediate',
    startWpmEn: 42,
    wpmStepEn: 4,
    startWpmHi: 26,
    wpmStepHi: 3,
    nitroComboThreshold: 16,
    nitroDurationMs: 2400,
    errorPenaltyMs: 240,
    showKeyboardGuideDefault: false,
    rivals: [
      { id: 'rival-1', name: 'DRAKE', carId: 'cobalt-proto', offsetMultiplier: 0.94, burstAmplitude: 0.1, phaseOffset: 0.4, style: 'fast-starter' },
      { id: 'rival-2', name: 'SORA', carId: 'solar-hyper', offsetMultiplier: 1.0, burstAmplitude: 0.11, phaseOffset: 1.8, style: 'steady' },
      { id: 'rival-3', name: 'ZANE', carId: 'ember-coupe', offsetMultiplier: 1.06, burstAmplitude: 0.12, phaseOffset: 3.1, style: 'late-charger' },
    ],
  },
  expert: {
    id: 'expert',
    label: 'Expert',
    startWpmEn: 64,
    wpmStepEn: 5,
    startWpmHi: 40,
    wpmStepHi: 4,
    nitroComboThreshold: 22,
    nitroDurationMs: 2200,
    errorPenaltyMs: 320,
    showKeyboardGuideDefault: false,
    rivals: [
      { id: 'rival-1', name: 'VALKYRIE', carId: 'cobalt-proto', offsetMultiplier: 0.98, burstAmplitude: 0.12, phaseOffset: 0.3, style: 'fast-starter' },
      { id: 'rival-2', name: 'ORION', carId: 'solar-hyper', offsetMultiplier: 1.04, burstAmplitude: 0.12, phaseOffset: 1.6, style: 'steady' },
      { id: 'rival-3', name: 'VEX', carId: 'ember-coupe', offsetMultiplier: 1.1, burstAmplitude: 0.14, phaseOffset: 2.8, style: 'late-charger' },
    ],
  },
};

const ROUND_NAMES = [
  'Harbor Dusk Sprint',
  'Midnight Tunnel Run',
  'Skyline Hairpin GP',
  'Monsoon Chicane Open',
  'Solar Circuit Classic',
  'Apex Grand Finale',
  'Coastal Thunder Loop',
  'Ridge Line Masters',
];

const TRACK_THEMES: Array<'dusk' | 'midnight' | 'grandprix'> = ['dusk', 'midnight', 'grandprix'];

const CUSTOM_TRACKS_KEY = 'velocity_keys_gp_custom_tracks_v1';
const RECORDS_KEY = 'velocity_keys_gp_records_v3';

export function getCarById(carId: string): CarModel {
  return PLAYER_CARS.find((car) => car.id === carId) ?? PLAYER_CARS[0];
}

export function getRoundTargetWpm(roundNumber: number, tierId: SkillTierId, lang: LanguageMode): number {
  const tier = SKILL_TIERS[tierId];
  const base = lang === 'hi' ? tier.startWpmHi : tier.startWpmEn;
  const step = lang === 'hi' ? tier.wpmStepHi : tier.wpmStepEn;
  return base + Math.max(0, roundNumber - 1) * step;
}

export function generateEndlessRound(
  roundNumber: number,
  tierId: SkillTierId,
  lang: LanguageMode,
): RoundConfig {
  const idx = Math.max(0, roundNumber - 1);
  const language = lang === 'hi' ? 'hindi' : 'english';
  const targetDiff =
    tierId === 'beginner'
      ? (['easy', 'medium'] as const)
      : tierId === 'intermediate'
        ? (['medium', 'hard'] as const)
        : (['hard', 'expert'] as const);
  const scopedPool = getSharedSentences({ language, difficulties: [...targetDiff] });
  const fallbackPool = lang === 'hi' ? SHARED_HINDI_SENTENCES : SHARED_ENGLISH_SENTENCES;
  const pool = (scopedPool.length >= 4 ? scopedPool : fallbackPool).filter((s) => s.text.length >= 40);
  const source = pool.length >= 3 ? pool : fallbackPool;

  // Build a substantial multi-sentence racing passage (3–5 fresh sentences)
  const targetCount = Math.min(source.length, roundNumber <= 2 ? 3 : roundNumber <= 5 ? 4 : 5);
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  const passage = shuffled.slice(0, targetCount).map((entry) => entry.text.trim()).join(' ');

  const targetWpm = getRoundTargetWpm(roundNumber, tierId, lang);
  const dangerLabel =
    roundNumber <= 2 ? 'WARM-UP' : roundNumber <= 5 ? 'PRO' : roundNumber <= 9 ? 'ELITE' : 'LEGEND';

  return {
    roundNumber,
    name: `${ROUND_NAMES[idx % ROUND_NAMES.length]} #${roundNumber}`,
    dangerLabel,
    targetWpm,
    trackTheme: TRACK_THEMES[idx % TRACK_THEMES.length],
    passage,
  };
}

export function loadCustomTracks(): CustomTrack[] {
  try {
    const raw = getScopedGameItem(CUSTOM_TRACKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomTrack(track: CustomTrack): CustomTrack[] {
  const next = [track, ...loadCustomTracks().filter((item) => item.id !== track.id)];
  setScopedGameItem(CUSTOM_TRACKS_KEY, JSON.stringify(next));
  return next;
}

export function deleteCustomTrack(id: string): CustomTrack[] {
  const next = loadCustomTracks().filter((item) => item.id !== id);
  setScopedGameItem(CUSTOM_TRACKS_KEY, JSON.stringify(next));
  return next;
}

export function loadPersonalRecords(): PersonalRecord[] {
  try {
    const raw = getScopedGameItem(RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePersonalRecord(record: PersonalRecord): PersonalRecord[] {
  const next = [record, ...loadPersonalRecords()].slice(0, 50);
  setScopedGameItem(RECORDS_KEY, JSON.stringify(next));
  return next;
}

export function clearPersonalRecords(): PersonalRecord[] {
  removeScopedGameItem(RECORDS_KEY);
  return [];
}
