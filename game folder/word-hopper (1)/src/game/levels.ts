import { buildHindiLevelNodes, HINDI_LONG_TERM_BANK } from './hindiLevels';
import {
  getSharedSentences,
  getSharedWords,
} from '../../../../src/data/sharedWordLibrary';
import {
  BranchOption,
  CustomDeck,
  LanguageMode,
  LevelDefinition,
  LevelNode,
  SkillTier,
} from './types';

function makeNode(
  id: string,
  kind: LevelNode['kind'],
  prompt: string,
  extra?: Partial<LevelNode>
): LevelNode {
  return {
    id,
    kind,
    prompt,
    ...extra,
  };
}

function tierPick<T>(
  tier: SkillTier,
  beginner: T,
  intermediate: T,
  advanced: T
): T {
  if (tier === 'beginner') return beginner;
  if (tier === 'intermediate') return intermediate;
  return advanced;
}

export function getEffectiveWaveTime(
  baseSeconds: number,
  tier: SkillTier,
  roundNumber = 1,
  adaptiveFactor = 1.0
): number {
  if (baseSeconds <= 0) return 0;
  const tierMult =
    tier === 'beginner' ? 1.42 : tier === 'intermediate' ? 1.0 : 0.78;
  const roundScale = 1 + Math.min(8, Math.max(1, roundNumber) - 1) * 0.08;
  const raw =
    (baseSeconds * tierMult) / (roundScale * Math.max(0.75, adaptiveFactor));
  return Math.max(4.4, Number(raw.toFixed(2)));
}

const RAW_EXPEDITION_LEVELS: LevelDefinition[] = [
  {
    id: 1,
    name: 'Sunny Beach',
    subtitle: 'Jump stone to stone, eat apples, and build bridges',
    biome: 'lagoon',
    twist: 'Simple Hopping',
    twistDescription:
      'Type short words to jump across stones, type full sentences to build bridges, and eat apples to heal hearts.',
    wavePressureSeconds: 13.5,
    buildNodes: (tier, lang, roundNumber = 1, adaptiveFactor = 1.0) => {
      if (lang === 'hi') {
        return buildHindiLevelNodes(1, tier, roundNumber, adaptiveFactor);
      }
      const diffMap = tier === 'beginner' ? (['easy'] as const) : tier === 'intermediate' ? (['medium'] as const) : (['hard', 'medium'] as const);
      const wordPool = [...getSharedWords({ language: 'english', difficulties: [...diffMap] })].sort(() => Math.random() - 0.5);
      const words = wordPool.slice(0, 5).map((entry) => entry.text);
      const sentPool = [...getSharedSentences({ language: 'english', difficulties: [...diffMap] })].sort(() => Math.random() - 0.5);
      const sentence = sentPool[0]?.text || 'Cross the sunny water to reach the next shore.';
      return [
        makeNode('l1-start', 'start', ''),
        makeNode('l1-w1', 'word', words[0]),
        makeNode('l1-w2', 'word', words[1], { collectible: 'red_apple' }),
        makeNode('l1-w3', 'word', words[2]),
        makeNode('l1-s1', 'sentence', sentence),
        makeNode(
          'l1-a1',
          'apple_tree',
          tierPick(
            tier,
            'eat sweet apple',
            'Eat a fresh golden apple!',
            'Grab the golden apple to stay safe!'
          ),
          {
            collectible: 'golden_apple',
            bonusPoints: 180,
          }
        ),
        makeNode('l1-w4', 'word', words[3]),
        makeNode('l1-w5', 'word', words[4]),
        makeNode('l1-goal', 'goal', ''),
      ];
    },
  },
  {
    id: 2,
    name: 'Shark Bay',
    subtitle: 'Stay ahead of the shark wave behind you',
    biome: 'lagoon',
    twist: 'Wave Chase',
    twistDescription:
      'A shark wave chases behind you. Keep typing so it cannot catch up and take 1 Heart.',
    wavePressureSeconds: 10.5,
    buildNodes: (tier, lang, roundNumber = 1, adaptiveFactor = 1.0) => {
      if (lang === 'hi') {
        return buildHindiLevelNodes(2, tier, roundNumber, adaptiveFactor);
      }
      const words = tierPick(
        tier,
        ['tide', 'shell', 'drift', 'shore'],
        ['lagoon', 'current', 'shallow', 'passage'],
        ['swimming', 'dangerous', 'movement', 'forward']
      );
      const s1 = tierPick(
        tier,
        'keep your typing smooth and calm',
        'Steady hands stay ahead of the rising water.',
        'Clean and steady typing keeps you ahead of the wave.'
      );
      const s2 = tierPick(
        tier,
        'eat the apple and jump ahead',
        'Follow the bright water toward the safe shore.',
        'Cross the green bay without slowing down on the bridge.'
      );
      return [
        makeNode('l2-start', 'start', ''),
        makeNode('l2-w1', 'word', words[0]),
        makeNode('l2-w2', 'word', words[1], { collectible: 'red_apple' }),
        makeNode('l2-s1', 'sentence', s1),
        makeNode('l2-w3', 'word', words[2]),
        makeNode(
          'l2-a1',
          'apple_tree',
          tierPick(
            tier,
            'bite red apple',
            'Eat the golden apple!',
            'Pick the shield apple on this island!'
          ),
          {
            collectible: 'golden_apple',
            bonusPoints: 180,
          }
        ),
        makeNode('l2-w4', 'word', words[3]),
        makeNode('l2-s2', 'sentence', s2, { collectible: 'treasure' }),
        makeNode('l2-goal', 'goal', ''),
      ];
    },
  },
  {
    id: 3,
    name: 'Windy Cliffs',
    subtitle: 'Type clean streaks in the sea breeze for 2x points',
    biome: 'cliffs',
    twist: 'Streak Bonus',
    twistDescription:
      'Type 15 letters in a row with no mistakes to earn 2x points. Apples heal your hearts along the climb.',
    wavePressureSeconds: 9.5,
    buildNodes: (tier, lang, roundNumber = 1, adaptiveFactor = 1.0) => {
      if (lang === 'hi') {
        return buildHindiLevelNodes(3, tier, roundNumber, adaptiveFactor);
      }
      const words = tierPick(
        tier,
        ['wind', 'cliff', 'ridge', 'gust', 'climb', 'top'],
        ['breeze', 'canyon', 'valley', 'ladder', 'higher', 'summit'],
        ['mountain', 'challenge', 'distance', 'weather', 'balance', 'strength']
      );
      const s1 = tierPick(
        tier,
        'steady pace beats rushing fast',
        'Keep your balance against the strong sea wind.',
        'A calm and steady rhythm climbs steep cliffs faster.'
      );
      const s2 = tierPick(
        tier,
        'breathe easy and trust your hands',
        'Every clean word carries you higher up the hill.',
        'Every accurate letter holds the rope bridge steady in the wind.'
      );
      return [
        makeNode('l3-start', 'start', ''),
        makeNode('l3-w1', 'word', words[0]),
        makeNode('l3-w2', 'word', words[1], { collectible: 'red_apple' }),
        makeNode('l3-w3', 'word', words[2]),
        makeNode('l3-s1', 'sentence', s1),
        makeNode('l3-w4', 'word', words[3], { collectible: 'red_apple' }),
        makeNode(
          'l3-a1',
          'apple_tree',
          tierPick(
            tier,
            'grab golden apple',
            'Eat the cliff apple!',
            'Pick up the golden cliff apple!'
          ),
          {
            collectible: 'golden_apple',
            bonusPoints: 200,
          }
        ),
        makeNode('l3-w5', 'word', words[4]),
        makeNode('l3-w6', 'word', words[5]),
        makeNode('l3-s2', 'sentence', s2),
        makeNode('l3-goal', 'goal', ''),
      ];
    },
  },
  {
    id: 4,
    name: 'Old Stone Ruins',
    subtitle: 'Gold bonus words reward zero-mistake typing',
    biome: 'ruins',
    twist: 'Bonus Words',
    twistDescription:
      'Gold Bonus Stones give +150 extra points when you finish the word without a single wrong key.',
    wavePressureSeconds: 9.0,
    buildNodes: (tier, lang, roundNumber = 1, adaptiveFactor = 1.0) => {
      if (lang === 'hi') {
        return buildHindiLevelNodes(4, tier, roundNumber, adaptiveFactor);
      }
      const words = tierPick(
        tier,
        ['stone', 'moss', 'door', 'torch', 'vault'],
        ['temple', 'carving', 'pillar', 'lantern', 'statue'],
        ['history', 'building', 'entrance', 'treasure', 'remember']
      );
      const runes = tierPick(
        tier,
        ['shine', 'truth', 'spark'],
        ['crystal', 'whisper', 'ancient'],
        ['confidence', 'wonderful', 'celebrate']
      );
      const s1 = tierPick(
        tier,
        'no mistakes opens the gold gate',
        'Type every stone word cleanly to unlock the bridge.',
        'Typing without mistakes opens the secret stone bridge ahead.'
      );
      return [
        makeNode('l4-start', 'start', ''),
        makeNode('l4-w1', 'word', words[0]),
        makeNode('l4-r1', 'precision_rune', runes[0], { bonusPoints: 150 }),
        makeNode('l4-w2', 'word', words[1], { collectible: 'red_apple' }),
        makeNode('l4-r2', 'precision_rune', runes[1], { bonusPoints: 150 }),
        makeNode('l4-s1', 'sentence', s1),
        makeNode(
          'l4-a1',
          'apple_tree',
          tierPick(
            tier,
            'eat garden fruit',
            'Eat the ruin apple!',
            'Grab the golden apple in the ruins!'
          ),
          {
            collectible: 'golden_apple',
            bonusPoints: 200,
          }
        ),
        makeNode('l4-w3', 'word', words[2]),
        makeNode('l4-r3', 'precision_rune', runes[2], {
          bonusPoints: 180,
          collectible: 'treasure',
        }),
        makeNode('l4-w4', 'word', words[3]),
        makeNode('l4-w5', 'word', words[4]),
        makeNode('l4-goal', 'goal', ''),
      ];
    },
  },
  {
    id: 5,
    name: 'Breaking Bridge',
    subtitle: 'Fading bridges disappear if you type too slowly',
    biome: 'chasm',
    twist: 'Fading Bridges',
    twistDescription:
      'Glowing bridges slowly fade and break if you pause or hit wrong keys. Finish before the bar reaches 0%.',
    wavePressureSeconds: 8.5,
    buildNodes: (tier, lang, roundNumber = 1, adaptiveFactor = 1.0) => {
      if (lang === 'hi') {
        return buildHindiLevelNodes(5, tier, roundNumber, adaptiveFactor);
      }
      const decayShort = tierPick(tier, 11.5, 8.5, 6.6);
      const decayLong = tierPick(tier, 15.5, 12, 9.2);
      const words = tierPick(
        tier,
        ['jump', 'quick', 'flash', 'light'],
        ['nimble', 'canyon', 'fragile', 'sprint'],
        ['careful', 'fast', 'movement', 'important']
      );
      const d1 = tierPick(
        tier,
        'cross fast now',
        'Cross the fading bridge quickly.',
        'Cross this breaking bridge before it disappears!'
      );
      const d2 = tierPick(
        tier,
        'do not slow down here',
        'Keep typing before the glowing planks fade.',
        'Stay focused and finish the sentence before the bridge breaks.'
      );
      const sSolid = tierPick(
        tier,
        'solid ground feels good',
        'Solid stone keeps your explorer safe ahead.',
        'Firm ground under your feet feels great after that jump.'
      );
      return [
        makeNode('l5-start', 'start', ''),
        makeNode('l5-w1', 'word', words[0]),
        makeNode('l5-w2', 'word', words[1], { collectible: 'red_apple' }),
        makeNode('l5-db1', 'disappearing_bridge', d1, {
          decaySeconds: decayShort,
        }),
        makeNode(
          'l5-a1',
          'apple_tree',
          tierPick(
            tier,
            'eat apple shield',
            'Eat apple for a shield!',
            'Claim the golden apple shield!'
          ),
          {
            collectible: 'golden_apple',
            bonusPoints: 220,
          }
        ),
        makeNode('l5-w3', 'word', words[2]),
        makeNode('l5-s1', 'sentence', sSolid),
        makeNode('l5-w4', 'word', words[3], { collectible: 'red_apple' }),
        makeNode('l5-db2', 'disappearing_bridge', d2, {
          decaySeconds: decayLong,
        }),
        makeNode('l5-goal', 'goal', ''),
      ];
    },
  },
  {
    id: 6,
    name: 'High Tide Path',
    subtitle: 'Bonus words meet fading bridges over rising tides',
    biome: 'chasm',
    twist: 'Fading Bridges',
    twistDescription:
      'Mistakes make fading bridges break faster. Eat Golden Apples for a Shield that protects 1 Heart.',
    wavePressureSeconds: 8.0,
    buildNodes: (tier, lang, roundNumber = 1, adaptiveFactor = 1.0) => {
      if (lang === 'hi') {
        return buildHindiLevelNodes(6, tier, roundNumber, adaptiveFactor);
      }
      const decay = tierPick(tier, 13.5, 10, 8.0);
      const words = tierPick(
        tier,
        ['crest', 'foam', 'surge', 'coast'],
        ['breakers', 'pathway', 'seabird', 'driftwood'],
        ['different', 'powerful', 'attention', 'understand']
      );
      const runes = tierPick(
        tier,
        ['focus', 'brave'],
        ['balance', 'resolve'],
        ['accurate', 'confident']
      );
      const db1 = tierPick(
        tier,
        'step light on glowing wood',
        'Step lightly across the fading tidal bridge.',
        'Cross the fading path smoothly before high tide arrives.'
      );
      const db2 = tierPick(
        tier,
        'reach the safe island shore',
        'One final burst of clean typing wins the crossing.',
        'Finish this last bridge without making mistakes.'
      );
      return [
        makeNode('l6-start', 'start', ''),
        makeNode('l6-w1', 'word', words[0]),
        makeNode('l6-r1', 'precision_rune', runes[0], {
          bonusPoints: 160,
          collectible: 'red_apple',
        }),
        makeNode('l6-db1', 'disappearing_bridge', db1, {
          decaySeconds: decay,
        }),
        makeNode('l6-w2', 'word', words[1]),
        makeNode(
          'l6-a1',
          'apple_tree',
          tierPick(
            tier,
            'bite sweet apple',
            'Eat the beach apple!',
            'Eat the golden shield apple!'
          ),
          {
            collectible: 'golden_apple',
            bonusPoints: 220,
          }
        ),
        makeNode('l6-w3', 'word', words[2]),
        makeNode('l6-r2', 'precision_rune', runes[1], { bonusPoints: 180 }),
        makeNode('l6-db2', 'disappearing_bridge', db2, {
          decaySeconds: decay,
          collectible: 'treasure',
        }),
        makeNode('l6-w4', 'word', words[3]),
        makeNode('l6-goal', 'goal', ''),
      ];
    },
  },
  {
    id: 7,
    name: 'Two-Way Island',
    subtitle: 'Pick your own road at the fork ahead',
    biome: 'archipelago',
    twist: 'Two-Way Path',
    twistDescription:
      'Choose between two paths: Coral Path (extra healing apples) or Storm Tower (harder fading bridge for +50% score).',
    wavePressureSeconds: 7.8,
    buildNodes: (tier, lang, roundNumber = 1, adaptiveFactor = 1.0) => {
      if (lang === 'hi') {
        return buildHindiLevelNodes(7, tier, roundNumber, adaptiveFactor);
      }
      const decay = tierPick(tier, 12.5, 9.5, 7.5);
      const introWords = tierPick(
        tier,
        ['dock', 'trail'],
        ['compass', 'lookout'],
        ['direction', 'traveler']
      );

      const branchCalm: BranchOption = {
        id: 'coral-path',
        label: 'Coral Path',
        subtitle: 'Extra apples and solid bridge',
        difficultyLabel: 'Safe Path',
        bonusMultiplier: 1.0,
        nodes: [
          makeNode(
            'l7-b1-w1',
            'word',
            tierPick(tier, 'coral', 'blossom', 'garden'),
            { laneOffset: -1, collectible: 'red_apple' }
          ),
          makeNode(
            'l7-b1-a1',
            'apple_tree',
            tierPick(
              tier,
              'eat coral apple',
              'Eat the coral orchard apple!',
              'Grab the golden orchard apple!'
            ),
            { laneOffset: -1, collectible: 'golden_apple', bonusPoints: 180 }
          ),
          makeNode(
            'l7-b1-s1',
            'sentence',
            tierPick(
              tier,
              'calm waters lead safely home',
              'Quiet coral paths carry travelers safely forward.',
              'Patient typing along the safe path rewards steady focus.'
            ),
            { laneOffset: -1 }
          ),
          makeNode(
            'l7-b1-w3',
            'word',
            tierPick(tier, 'shore', 'harbor', 'shelter'),
            { laneOffset: -1 }
          ),
        ],
      };

      const branchDaring: BranchOption = {
        id: 'storm-tower',
        label: 'Storm Tower',
        subtitle: 'Treasure + Fading Bridge +50% pts',
        difficultyLabel: 'High Bonus',
        bonusMultiplier: 1.5,
        nodes: [
          makeNode(
            'l7-b2-r1',
            'precision_rune',
            tierPick(tier, 'spark', 'rocket', 'celebration'),
            { bonusPoints: 220, laneOffset: 1, collectible: 'treasure' }
          ),
          makeNode(
            'l7-b2-w2',
            'word',
            tierPick(tier, 'tower', 'quartz', 'mountain'),
            { laneOffset: 1 }
          ),
          makeNode(
            'l7-b2-db1',
            'disappearing_bridge',
            tierPick(
              tier,
              'run over storm glass',
              'Dash across the fading storm bridge!',
              'Cross the shaking storm bridge with clean typing!'
            ),
            { decaySeconds: decay, laneOffset: 1 }
          ),
          makeNode(
            'l7-b2-w3',
            'word',
            tierPick(tier, 'crown', 'beacon', 'victory'),
            { laneOffset: 1, collectible: 'red_apple' }
          ),
        ],
      };

      return [
        makeNode('l7-start', 'start', ''),
        makeNode('l7-w1', 'word', introWords[0]),
        makeNode('l7-w2', 'word', introWords[1], { collectible: 'red_apple' }),
        makeNode('l7-fork', 'fork', '', {
          branches: [branchCalm, branchDaring],
        }),
        makeNode(
          'l7-end-w',
          'word',
          tierPick(tier, 'camp', 'summit', 'island')
        ),
        makeNode('l7-goal', 'goal', ''),
      ];
    },
  },
  {
    id: 8,
    name: 'Rainy Sea',
    subtitle: 'Cross stormy split paths and fast fading bridges',
    biome: 'storm',
    twist: 'Storm Waves',
    twistDescription:
      'Fast storm waves chase close behind. Pick up Golden Apples for a Shield and choose your storm route wisely.',
    wavePressureSeconds: 7.4,
    buildNodes: (tier, lang, roundNumber = 1, adaptiveFactor = 1.0) => {
      if (lang === 'hi') {
        return buildHindiLevelNodes(8, tier, roundNumber, adaptiveFactor);
      }
      const decay = tierPick(tier, 12, 9.0, 7.0);

      const branchLeeward: BranchOption = {
        id: 'calm-cove',
        label: 'Calm Cove',
        subtitle: 'Golden Apple Shield + 1 Fading Bridge',
        difficultyLabel: 'Balanced',
        bonusMultiplier: 1.15,
        nodes: [
          makeNode(
            'l8-b1-w1',
            'word',
            tierPick(tier, 'amber', 'anchor', 'umbrella'),
            {
              laneOffset: -1,
              collectible: 'red_apple',
            }
          ),
          makeNode(
            'l8-b1-db1',
            'disappearing_bridge',
            tierPick(
              tier,
              'hold steady in rain',
              'Cross cleanly under the rainy sky.',
              'Stay calm while rain splashes across the fading bridge.'
            ),
            { decaySeconds: decay + 1.2, laneOffset: -1 }
          ),
          makeNode(
            'l8-b1-a1',
            'apple_tree',
            tierPick(
              tier,
              'eat cove apple',
              'Grab the shelter apple!',
              'Claim the golden storm apple!'
            ),
            {
              laneOffset: -1,
              collectible: 'golden_apple',
              bonusPoints: 200,
            }
          ),
        ],
      };

      const branchTempest: BranchOption = {
        id: 'thunder-reef',
        label: 'Thunder Reef',
        subtitle: 'Harder words + Treasure +1.6x pts',
        difficultyLabel: 'High Bonus',
        bonusMultiplier: 1.6,
        nodes: [
          makeNode(
            'l8-b2-r1',
            'precision_rune',
            tierPick(tier, 'storm', 'thunder', 'lightning'),
            { bonusPoints: 250, laneOffset: 1, collectible: 'treasure' }
          ),
          makeNode(
            'l8-b2-w2',
            'word',
            tierPick(tier, 'flash', 'weather', 'atmosphere'),
            { laneOffset: 1 }
          ),
          makeNode(
            'l8-b2-db1',
            'disappearing_bridge',
            tierPick(
              tier,
              'beat the thunder clap',
              'Race the thunder across this fading reef!',
              'Beat the thunder across the breaking bridge with zero mistakes!'
            ),
            { decaySeconds: decay, laneOffset: 1 }
          ),
        ],
      };

      return [
        makeNode('l8-start', 'start', ''),
        makeNode(
          'l8-w1',
          'word',
          tierPick(tier, 'rain', 'clouds', 'hurricane'),
          {
            collectible: 'red_apple',
          }
        ),
        makeNode(
          'l8-s1',
          'sentence',
          tierPick(
            tier,
            'light cuts through dark clouds',
            'Steady focus guides us through the heavy rain.',
            'Careful typing cuts cleanly through the windy storm.'
          )
        ),
        makeNode('l8-fork', 'fork', '', {
          branches: [branchLeeward, branchTempest],
        }),
        makeNode(
          'l8-r2',
          'precision_rune',
          tierPick(tier, 'clear', 'clarity', 'confident'),
          {
            bonusPoints: 200,
          }
        ),
        makeNode('l8-goal', 'goal', ''),
      ];
    },
  },
  {
    id: 9,
    name: 'Volcano Bridge',
    subtitle: 'Bonus words and fast bridges across volcanic rocks',
    biome: 'chasm',
    twist: 'Bonus Words',
    twistDescription:
      'Back-to-back Bonus Words, quick wave timers, and fading bridges test your speed and clean typing.',
    wavePressureSeconds: 7.0,
    buildNodes: (tier, lang, roundNumber = 1, adaptiveFactor = 1.0) => {
      if (lang === 'hi') {
        return buildHindiLevelNodes(9, tier, roundNumber, adaptiveFactor);
      }
      const decay = tierPick(tier, 11.5, 8.6, 6.8);
      const words = tierPick(
        tier,
        ['ember', 'slate', 'spark', 'ridge'],
        ['volcano', 'granite', 'canyon', 'orange'],
        ['dangerous', 'temperature', 'impossible', 'experience']
      );
      return [
        makeNode('l9-start', 'start', ''),
        makeNode('l9-w1', 'word', words[0]),
        makeNode(
          'l9-r1',
          'precision_rune',
          tierPick(tier, 'glow', 'furnace', 'strength'),
          {
            bonusPoints: 220,
            collectible: 'red_apple',
          }
        ),
        makeNode(
          'l9-db1',
          'disappearing_bridge',
          tierPick(
            tier,
            'leap over dark stone',
            'Sprint across the glowing volcano bridge!',
            'Cross the cracking volcano bridge before it drops below!'
          ),
          { decaySeconds: decay }
        ),
        makeNode(
          'l9-a1',
          'apple_tree',
          tierPick(
            tier,
            'eat golden apple',
            'Eat the volcano apple!',
            'Grab the golden protective apple!'
          ),
          {
            collectible: 'golden_apple',
            bonusPoints: 240,
          }
        ),
        makeNode('l9-w2', 'word', words[1]),
        makeNode(
          'l9-r2',
          'precision_rune',
          tierPick(tier, 'craft', 'fortress', 'knowledge'),
          {
            bonusPoints: 240,
            collectible: 'treasure',
          }
        ),
        makeNode(
          'l9-s1',
          'sentence',
          tierPick(
            tier,
            'patience builds strong bridges',
            'Accuracy turns hard canyons into easy steps.',
            'Careful spelling builds a safe road over the deep valley.'
          )
        ),
        makeNode('l9-w3', 'word', words[2]),
        makeNode('l9-w4', 'word', words[3]),
        makeNode('l9-goal', 'goal', ''),
      ];
    },
  },
  {
    id: 10,
    name: 'Starry Peak',
    subtitle: 'Final island bringing every typing challenge together',
    biome: 'summit',
    twist: 'Final Island',
    twistDescription:
      'Every feature comes together: Shark Wave chase, Apples, Bonus Words, Two-Way Path, and Fading Bridges.',
    wavePressureSeconds: 6.8,
    buildNodes: (tier, lang, roundNumber = 1, adaptiveFactor = 1.0) => {
      if (lang === 'hi') {
        return buildHindiLevelNodes(10, tier, roundNumber, adaptiveFactor);
      }
      const decay = tierPick(tier, 11.5, 8.6, 6.6);

      const branchAstral: BranchOption = {
        id: 'moon-path',
        label: 'Moon Path',
        subtitle: 'Golden Apple + Bonus Words',
        difficultyLabel: 'Safe Bonus',
        bonusMultiplier: 1.35,
        nodes: [
          makeNode(
            'l10-b1-r1',
            'precision_rune',
            tierPick(tier, 'lunar', 'silver', 'imagination'),
            { bonusPoints: 280, laneOffset: -1, collectible: 'red_apple' }
          ),
          makeNode(
            'l10-b1-a1',
            'apple_tree',
            tierPick(
              tier,
              'eat star apple',
              'Eat the starry apple!',
              'Claim the bright golden apple!'
            ),
            { laneOffset: -1, collectible: 'golden_apple', bonusPoints: 260 }
          ),
          makeNode(
            'l10-b1-s1',
            'sentence',
            tierPick(
              tier,
              'starlight helps the calm mind',
              'Bright starlight shines on every clean word.',
              'Calm focus guides your fingers cleanly across the night ridge.'
            ),
            { laneOffset: -1 }
          ),
        ],
      };

      const branchComet: BranchOption = {
        id: 'comet-bridge',
        label: 'Comet Bridge',
        subtitle: 'Treasure + Fading Bridge +75% pts',
        difficultyLabel: 'High Bonus',
        bonusMultiplier: 1.75,
        nodes: [
          makeNode(
            'l10-b2-w1',
            'word',
            tierPick(tier, 'comet', 'meteor', 'achievement'),
            { laneOffset: 1, collectible: 'treasure' }
          ),
          makeNode(
            'l10-b2-db1',
            'disappearing_bridge',
            tierPick(
              tier,
              'race the falling star',
              'Run across the fading starlight bridge!',
              'Cross the fading night bridge with zero spelling mistakes!'
            ),
            { decaySeconds: decay, laneOffset: 1 }
          ),
          makeNode(
            'l10-b2-r2',
            'precision_rune',
            tierPick(tier, 'shine', 'radiant', 'opportunity'),
            { bonusPoints: 320, laneOffset: 1, collectible: 'red_apple' }
          ),
        ],
      };

      return [
        makeNode('l10-start', 'start', ''),
        makeNode(
          'l10-w1',
          'word',
          tierPick(tier, 'climb', 'ascend', 'everything')
        ),
        makeNode(
          'l10-r1',
          'precision_rune',
          tierPick(tier, 'focus', 'harmony', 'community'),
          {
            bonusPoints: 240,
            collectible: 'red_apple',
          }
        ),
        makeNode(
          'l10-db1',
          'disappearing_bridge',
          tierPick(
            tier,
            'light the first bridge',
            'Cross the evening bridge before night falls.',
            'Step cleanly across the fading evening bridge right now.'
          ),
          { decaySeconds: decay + 1 }
        ),
        makeNode('l10-fork', 'fork', '', {
          branches: [branchAstral, branchComet],
        }),
        makeNode(
          'l10-finale',
          'sentence',
          tierPick(
            tier,
            'every island beaten with care',
            'Every island finished through accuracy, patience, and rhythm.',
            'Every single island completed with calm focus and great typing.'
          ),
          { collectible: 'treasure' }
        ),
        makeNode('l10-goal', 'goal', ''),
      ];
    },
  },
];

const ISLAND_SPECIAL_GUIDES: Record<
  number,
  { specialMechanism: string; roundPlan: string }
> = {
  1: {
    specialMechanism:
      'Starter island: type short words to hop stones, type full sentences to build bridges, and eat Red or Golden Apples to heal hearts.',
    roundPlan:
      'Play as many rounds as you want! Each new round adjusts speed to your typing and adds fresh words and bridges.',
  },
  2: {
    specialMechanism:
      'A shark wave chases behind you! Typing pushes it back; waiting too long lets it hit you (-1 Heart).',
    roundPlan:
      'Each round moves the Shark Wave a bit faster and extends your final bridge.',
  },
  3: {
    specialMechanism:
      'Type 15 letters in a row without a mistake to turn on 2x Bonus Points while climbing the windy cliffs.',
    roundPlan:
      'Later rounds add Bonus Words and test how long you can hold your clean streak.',
  },
  4: {
    specialMechanism:
      'Gold Bonus Stones give +150 to +240 extra points only if you type the word with zero mistakes.',
    roundPlan:
      'Round after round adds more Bonus Words and longer words based on your accuracy.',
  },
  5: {
    specialMechanism:
      'Fading Bridges slowly disappear while you stand on them! Finish typing before the bridge bar hits 0%.',
    roundPlan:
      'Each round speeds up the fading timer slightly and adds extra bridges to cross.',
  },
  6: {
    specialMechanism:
      'Combines Gold Bonus Words and Fading Bridges. Wrong keys make fading bridges break faster, so grab Golden Apples for a Shield.',
    roundPlan:
      'Round-by-round scaling tightens bridge timers and adds healing apples when your hearts get low.',
  },
  7: {
    specialMechanism:
      'Two-Way Path! Choose Coral Path (more healing apples) or Storm Tower (harder fading bridge + 50% higher score).',
    roundPlan:
      'Every new round adds extra Bonus Words and bridges after the fork.',
  },
  8: {
    specialMechanism:
      'Fast storm waves push close behind you while rain falls over two split routes.',
    roundPlan:
      'Storm speed adjusts after every round to match your typing speed and accuracy.',
  },
  9: {
    specialMechanism:
      'Fast waves, back-to-back Bonus Words, and quick fading bridges over volcanic rock.',
    roundPlan:
      'Continuous adaptive rounds add longer words if you cruise through, or ease up if you lose hearts.',
  },
  10: {
    specialMechanism:
      'Final Island combining every feature: Shark Wave, Apples, Bonus Words, Two-Way Path, and Fading Bridges.',
    roundPlan:
      'Keep playing Round 1, 2, 3, 4+ on Starry Peak to beat your highest round and WPM record!',
  },
};

export const EXPEDITION_LEVELS: LevelDefinition[] = RAW_EXPEDITION_LEVELS.map(
  (lvl) => {
    const guide = ISLAND_SPECIAL_GUIDES[lvl.id];
    return {
      ...lvl,
      specialMechanism: guide?.specialMechanism || lvl.twistDescription,
      roundPlan: guide?.roundPlan,
      buildNodes: (tier, lang, roundNumber = 1, adaptiveFactor = 1.0) => {
        const baseNodes = lvl.buildNodes(tier, lang, roundNumber, adaptiveFactor);
        if (lang === 'hi' || roundNumber <= 1) {
          return baseNodes;
        }

        const goal = baseNodes[baseNodes.length - 1];
        const body = baseNodes.slice(0, -1);
        const bank = LONG_TERM_BANK[tier];
        const extraWordA =
          bank.words[(lvl.id * 7 + roundNumber * 3) % bank.words.length];
        const extraWordB =
          bank.words[(lvl.id * 11 + roundNumber * 5) % bank.words.length];
        const extraWordC =
          bank.words[(lvl.id * 13 + roundNumber * 7) % bank.words.length];
        const extraSent =
          bank.sentences[(lvl.id + roundNumber) % bank.sentences.length];

        const additions: LevelNode[] = [];
        if (adaptiveFactor < 0.92) {
          additions.push(
            makeNode(`en-r${roundNumber}-heal`, 'word', extraWordA, {
              collectible: 'red_apple',
            })
          );
        } else {
          additions.push(
            makeNode(`en-r${roundNumber}-rune`, 'precision_rune', extraWordA, {
              bonusPoints: 170 + Math.min(120, roundNumber * 20),
            })
          );
        }

        const useFading = adaptiveFactor >= 1.05 || roundNumber >= 3;
        const baseDecay =
          tier === 'beginner' ? 12.5 : tier === 'intermediate' ? 9.4 : 7.2;
        additions.push(
          makeNode(
            `en-r${roundNumber}-bridge`,
            useFading ? 'disappearing_bridge' : 'sentence',
            extraSent,
            {
              decaySeconds: useFading
                ? Math.max(5.5, baseDecay / Math.max(0.85, adaptiveFactor))
                : undefined,
              collectible: roundNumber >= 3 ? 'treasure' : undefined,
            }
          )
        );

        if (roundNumber >= 3) {
          additions.push(
            makeNode(`en-r${roundNumber}-w2`, 'word', extraWordB, {
              collectible: 'red_apple',
            })
          );
        }

        if (roundNumber >= 4) {
          additions.push(
            makeNode(`en-r${roundNumber}-w3`, 'precision_rune', extraWordC, {
              bonusPoints: 200,
              collectible: roundNumber % 2 === 0 ? 'golden_apple' : undefined,
            })
          );
        }

        return [...body, ...additions, goal];
      },
    };
  }
);

const LONG_TERM_BANK: Record<
  SkillTier,
  { words: string[]; sentences: string[]; applePrompts: string[] }
> = {
  beginner: {
    words: [
      'island', 'bridge', 'paddle', 'beacon', 'harbor', 'breeze', 'lantern',
      'pebble', 'summit', 'timber', 'stream', 'anchor', 'voyage', 'meadow',
      'bright', 'steady', 'gentle', 'follow', 'travel', 'canyon', 'apple',
      'coral', 'shell', 'trail', 'cloud', 'river', 'stone', 'spark', 'coast',
      'shore', 'waves', 'climb', 'plant', 'bloom', 'smile', 'quiet', 'clear',
      'craft', 'grace', 'north', 'south', 'sunny', 'fresh', 'fruit', 'leafy',
      'ocean', 'drift', 'swift', 'crest', 'ridge', 'water', 'earth', 'flame',
      'pearl', 'grove', 'cabin', 'float', 'glide', 'focus', 'brave', 'peace',
    ],
    sentences: [
      'step lightly from stone to stone',
      'keep your eyes on the bright path',
      'steady typing builds strong bridges',
      'every clean word brings you closer',
      'smooth rhythm wins the island race',
      'fresh red apples restore your strength',
      'calm fingers never lose their way',
      'walk across the sunlit wooden bridge',
      'follow the breeze toward safe ground',
      'focus on accuracy before rushing ahead',
      'practice each day to improve your speed',
      'take a steady breath before long words',
    ],
    applePrompts: [
      'eat crisp apple',
      'bite sweet red apple',
      'grab golden fruit',
      'eat fresh island apple',
    ],
  },
  intermediate: {
    words: [
      'islands', 'compass', 'journey', 'helpful', 'headwind',
      'shelter', 'welcome', 'morning', 'cascade', 'overlook',
      'horizon', 'driftwood', 'pathway', 'crystal', 'volcano',
      'balance', 'navigate', 'clarity', 'treasure', 'starlight',
      'whispering', 'waterfall', 'lighthouse', 'sandstone', 'coastal',
      'adventure', 'discipline', 'consistent', 'accurate', 'important',
      'harvest', 'orchard', 'emerald', 'sunbeam', 'currents',
      'crossroads', 'landmark', 'wilderness', 'tidepool', 'mountain',
      'daybreak', 'twilight', 'windward', 'strength', 'anchorage',
      'traveler', 'discover', 'progress', 'steadfast', 'milestone',
      'forward', 'momentum', 'brighter', 'distance', 'friendly', 'sunlight',
    ],
    sentences: [
      'Accurate keystrokes carry our explorer safely forward.',
      'Build the big bridge by typing each word cleanly.',
      'Steady typing matters more than rushing through hard words.',
      'Cross the shining water before the tide rises.',
      'Master every letter to reach new islands ahead.',
      'Calm steady typing keeps the shark wave far behind.',
      'Fresh orchard apples bring hearts back when you slip.',
      'Choose the smarter island path when storm clouds gather.',
      'Clean accuracy turns shaky bridges into safe steps.',
      'Every daily practice sharpens spelling and finger memory.',
      'A calm pace across harder words prevents silly mistakes.',
    ],
    applePrompts: [
      'Eat the golden orchard apple!',
      'Grab the bright shield apple!',
      'Pick the sweet island fruit!',
      'Snack on the fresh golden apple!',
    ],
  },
  advanced: {
    words: [
      'adventure', 'achievement', 'confidence', 'background', 'celebrate',
      'challenge', 'community', 'comfortable', 'dangerous', 'difference',
      'discovery', 'education', 'environment', 'everything', 'experience',
      'imagination', 'important', 'impossible', 'independent', 'information',
      'knowledge', 'mountain', 'opportunity', 'remember', 'responsible',
      'restaurant', 'technology', 'understand', 'wonderful', 'yesterday',
      'carefully', 'direction', 'equipment', 'favorite', 'friendship',
      'government', 'happiness', 'instrument', 'interested', 'leadership',
      'membership', 'necessary', 'newspaper', 'particular', 'performance',
      'population', 'protection', 'scientist', 'situation', 'temperature',
    ],
    sentences: [
      'Clean and accurate typing helps you cross every shaking bridge.',
      'Keep a calm and steady rhythm when typing longer English words.',
      'Every finished sentence builds a strong bridge to the next island.',
      'Move quickly across fading bridges without making sudden mistakes.',
      'Careful spelling keeps your explorer safe along narrow cliff paths.',
      'Bright stars light up the sky above the two island paths ahead.',
      'Great typing speed comes naturally from clean and daily practice.',
      'Pick up golden shield apples so one mistake does not cost a heart.',
      'Learning new words every day makes difficult typing feel effortless.',
      'Stay patient and focused even when the storm wave chases close behind.',
    ],
    applePrompts: [
      'Grab the bright golden shield apple!',
      'Pick the protective island fruit cleanly!',
      'Eat the shining golden apple right now!',
      'Claim the helpful orchard apple shield!',
    ],
  },
};

function mergeUniqueStrings(primary: string[], extra: string[]): string[] {
  const seen = new Set(primary.map((item) => item.trim().toLowerCase()));
  const out = [...primary];
  for (const raw of extra) {
    const cleaned = raw.trim();
    const key = cleaned.toLowerCase();
    if (!cleaned || seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

// Automatically pull fresh words & sentences from Typkira's single centralized library
LONG_TERM_BANK.beginner.words = mergeUniqueStrings(
  LONG_TERM_BANK.beginner.words,
  getSharedWords({ language: 'english', difficulties: ['easy'] }).map((w) => w.text)
);
LONG_TERM_BANK.beginner.sentences = mergeUniqueStrings(
  LONG_TERM_BANK.beginner.sentences,
  getSharedSentences({ language: 'english', difficulties: ['easy'] }).map((s) => s.text)
);
LONG_TERM_BANK.intermediate.words = mergeUniqueStrings(
  LONG_TERM_BANK.intermediate.words,
  getSharedWords({ language: 'english', difficulties: ['medium'] }).map((w) => w.text)
);
LONG_TERM_BANK.intermediate.sentences = mergeUniqueStrings(
  LONG_TERM_BANK.intermediate.sentences,
  getSharedSentences({ language: 'english', difficulties: ['medium'] }).map((s) => s.text)
);
LONG_TERM_BANK.advanced.words = mergeUniqueStrings(
  LONG_TERM_BANK.advanced.words,
  getSharedWords({ language: 'english', difficulties: ['hard', 'expert'] }).map((w) => w.text)
);
LONG_TERM_BANK.advanced.sentences = mergeUniqueStrings(
  LONG_TERM_BANK.advanced.sentences,
  getSharedSentences({ language: 'english', difficulties: ['hard', 'expert'] }).map((s) => s.text)
);

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function buildSeededVoyageNodes(
  seedNum: number,
  prefix: string,
  tier: SkillTier,
  lang: LanguageMode,
  difficultyStep: number
): LevelNode[] {
  const pool =
    lang === 'hi' ? HINDI_LONG_TERM_BANK[tier] : LONG_TERM_BANK[tier];
  const pickWord = (offset: number, avoidFirst?: string) => {
    const candidates = pool.words.filter(
      (w) => !avoidFirst || w[0].toLowerCase() !== avoidFirst.toLowerCase()
    );
    return candidates[(seedNum + offset * 13) % candidates.length];
  };
  const pickSent = (offset: number) =>
    pool.sentences[(seedNum + offset * 7) % pool.sentences.length];
  const pickApple = (offset: number) =>
    pool.applePrompts[(seedNum + offset * 5) % pool.applePrompts.length];

  const baseDecay =
    lang === 'hi'
      ? tier === 'beginner'
        ? 15
        : tier === 'intermediate'
        ? 11.5
        : 8.8
      : tier === 'beginner'
      ? 13
      : tier === 'intermediate'
      ? 9.5
      : 7.2;

  const decay = Math.max(5.4, baseDecay - difficultyStep * 0.22);

  const wBranchA = pickWord(11);
  const wBranchB = pickWord(17, wBranchA[0]);

  const branchA: BranchOption = {
    id: `${prefix}-a`,
    label: lang === 'hi' ? 'उद्यान मार्ग (Orchard)' : 'Apple Path',
    subtitle:
      lang === 'hi'
        ? 'सुनहरा सेब + मजबूत पुल'
        : 'Golden Apple + Solid Bridge',
    difficultyLabel: lang === 'hi' ? 'सेब मार्ग' : 'Safe Path',
    bonusMultiplier: 1.15,
    nodes: [
      makeNode(`${prefix}-ba1`, 'word', wBranchA, {
        laneOffset: -1,
        collectible: 'red_apple',
      }),
      makeNode(`${prefix}-ba2`, 'apple_tree', pickApple(1), {
        laneOffset: -1,
        collectible: 'golden_apple',
        bonusPoints: 200,
      }),
      makeNode(`${prefix}-ba3`, 'sentence', pickSent(1), {
        laneOffset: -1,
      }),
    ],
  };

  const branchB: BranchOption = {
    id: `${prefix}-b`,
    label: lang === 'hi' ? 'रहस्यमय खाई (Challenge)' : 'Bonus Bridge',
    subtitle:
      lang === 'hi'
        ? 'खजाना + गायब पुल +65% अंक'
        : 'Treasure + Fading Bridge +65% pts',
    difficultyLabel: lang === 'hi' ? 'उच्च पुरस्कार' : 'High Bonus',
    bonusMultiplier: 1.65,
    nodes: [
      makeNode(`${prefix}-bb1`, 'precision_rune', wBranchB, {
        bonusPoints: 230,
        laneOffset: 1,
        collectible: 'treasure',
      }),
      makeNode(`${prefix}-bb2`, 'disappearing_bridge', pickSent(2), {
        decaySeconds: decay,
        laneOffset: 1,
      }),
      makeNode(`${prefix}-bb3`, 'word', pickWord(23), {
        laneOffset: 1,
        collectible: 'red_apple',
      }),
    ],
  };

  return [
    makeNode(`${prefix}-start`, 'start', ''),
    makeNode(`${prefix}-w1`, 'word', pickWord(1), { collectible: 'red_apple' }),
    makeNode(`${prefix}-r1`, 'precision_rune', pickWord(2), {
      bonusPoints: 180,
    }),
    makeNode(`${prefix}-db1`, 'disappearing_bridge', pickSent(0), {
      decaySeconds: decay + 1,
    }),
    makeNode(`${prefix}-fork`, 'fork', '', { branches: [branchA, branchB] }),
    makeNode(`${prefix}-w2`, 'word', pickWord(5), { collectible: 'red_apple' }),
    makeNode(`${prefix}-goal`, 'goal', ''),
  ];
}

export function buildEndlessLevel(roundIndex: number = 1): LevelDefinition {
  const biomes: LevelDefinition['biome'][] = [
    'lagoon',
    'cliffs',
    'ruins',
    'chasm',
    'archipelago',
    'storm',
    'summit',
  ];
  const biome = biomes[(roundIndex - 1) % biomes.length];
  const seed = hashSeed(`endless-${roundIndex}-${Date.now() % 97}`);

  return {
    id: 100 + roundIndex,
    name: `Endless Mode · Round ${roundIndex}`,
    subtitle: 'Play non-stop rounds across changing islands',
    biome,
    twist: 'Endless Mode',
    twistDescription:
      'Unlimited rounds combining shark waves, apples, bonus words, fading bridges, and split paths.',
    wavePressureSeconds: Math.max(5.8, 8.8 - roundIndex * 0.25),
    isEndless: true,
    buildNodes: (tier, lang) =>
      buildSeededVoyageNodes(
        seed + roundIndex * 31,
        `e-${roundIndex}`,
        tier,
        lang,
        roundIndex
      ),
  };
}

export function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildDailyChallengeLevel(
  dateKey = getTodayDateKey()
): LevelDefinition {
  const biomes: LevelDefinition['biome'][] = [
    'archipelago',
    'cliffs',
    'ruins',
    'chasm',
    'storm',
    'summit',
    'lagoon',
  ];
  const seed = hashSeed(`daily-${dateKey}`);
  const biome = biomes[seed % biomes.length];

  return {
    id: 200,
    name: `Daily Island · ${dateKey}`,
    subtitle: 'A fresh island made for today',
    biome,
    twist: 'Daily Island',
    twistDescription:
      'Finish today’s island to grow your Daily Streak. Includes apples, bonus words, fading bridges, and split paths.',
    wavePressureSeconds: 7.6,
    isDaily: true,
    buildNodes: (tier, lang, roundNumber = 1) =>
      buildSeededVoyageNodes(
        seed + roundNumber * 17,
        `daily-${dateKey}-r${roundNumber}`,
        tier,
        lang,
        2 + roundNumber
      ),
  };
}

export function buildWeakWordsLevel(
  weakWordsMap: Record<string, number>
): LevelDefinition {
  const sorted = Object.entries(weakWordsMap)
    .filter(([w]) => w.length >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([w]) => w);

  return {
    id: 300,
    name: 'Weak Words Practice',
    subtitle: 'Practice words you missed in earlier rounds',
    biome: 'ruins',
    twist: 'Weak Words',
    twistDescription:
      'Improve your weak words by typing them cleanly. Eat apples along the way to restore hearts.',
    wavePressureSeconds: 9.5,
    isWeakPractice: true,
    buildNodes: (tier, lang, roundNumber = 1) => {
      const fallback =
        lang === 'hi'
          ? HINDI_LONG_TERM_BANK[tier].words
          : LONG_TERM_BANK[tier].words;
      const offset = (roundNumber - 1) * 2;
      const pick = (i: number) =>
        sorted[(i + offset) % Math.max(1, sorted.length)] ||
        fallback[((i + offset) * 7) % fallback.length];
      return [
        makeNode('wk-start', 'start', ''),
        makeNode('wk-1', 'precision_rune', pick(0), { bonusPoints: 160 }),
        makeNode('wk-2', 'word', pick(1), { collectible: 'red_apple' }),
        makeNode('wk-3', 'precision_rune', pick(2), { bonusPoints: 180 }),
        makeNode(
          'wk-s1',
          'sentence',
          `${pick(0)} ${pick(1)} ${pick(2)}`.trim()
        ),
        makeNode(
          'wk-a1',
          'apple_tree',
          lang === 'hi' ? 'मीठा सेब खाओ' : 'eat sweet apple',
          {
            collectible: 'golden_apple',
            bonusPoints: 180,
          }
        ),
        makeNode('wk-4', 'precision_rune', pick(3), { bonusPoints: 200 }),
        makeNode('wk-5', 'word', pick(4), { collectible: 'treasure' }),
        makeNode('wk-goal', 'goal', ''),
      ];
    },
  };
}

export function buildCustomIslandLevel(customDeck: CustomDeck): LevelDefinition {
  const userWords = customDeck.words.filter((w) => w.trim().length > 0);
  const userSentences = customDeck.sentences.filter((s) => s.trim().length > 0);
  const customTier = customDeck.difficulty || 'intermediate';
  const targetWpm = customDeck.targetWpm || 0;
  const source = customDeck.wordSource || 'mixed';
  const biome =
    customDeck.biome || (customDeck.challengeMode ? 'chasm' : 'archipelago');

  const twistParts: string[] = [];
  if (source === 'builtin') {
    twistParts.push('Built-in Word Pack');
  } else if (source === 'mixed') {
    twistParts.push('Your Words + Built-in Pack');
  } else {
    twistParts.push('Your Custom Words & Sentences');
  }
  if (customDeck.challengeMode) {
    twistParts.push('Shark Wave + Fading Bridges');
  } else {
    twistParts.push('Calm Practice');
  }
  if (targetWpm > 0) {
    twistParts.push(`Speed Goal: ${targetWpm}+ WPM`);
  }

  return {
    id: 400,
    name: 'Custom Island',
    subtitle: 'Your own words, map, and speed goal',
    biome,
    twist: 'Custom Island',
    twistDescription: twistParts.join(' · '),
    wavePressureSeconds: customDeck.challengeMode
      ? 8.8
      : targetWpm > 0
      ? 12.0
      : 0,
    targetWpm,
    isCustom: true,
    buildNodes: (_tier, lang, roundNumber = 1) => {
      const nodes: LevelNode[] = [makeNode('cst-start', 'start', '')];
      const bank =
        lang === 'hi'
          ? HINDI_LONG_TERM_BANK[customTier]
          : LONG_TERM_BANK[customTier];

      const seed = (Math.floor(Date.now() / 1000) + roundNumber * 7) % bank.words.length;
      const builtinWords: string[] = [];
      for (let i = 0; i < 6; i++) {
        builtinWords.push(bank.words[(seed + i * 5) % bank.words.length]);
      }
      const builtinSentences = [
        bank.sentences[seed % bank.sentences.length],
        bank.sentences[(seed + 3) % bank.sentences.length],
      ];

      let activeWords: string[];
      let activeSentences: string[];

      if (source === 'builtin') {
        activeWords = builtinWords;
        activeSentences = builtinSentences;
      } else if (source === 'mixed') {
        activeWords = [
          ...(userWords.length > 0 ? userWords : builtinWords.slice(0, 2)),
          ...builtinWords.slice(0, 4),
        ];
        activeSentences = [
          ...(userSentences.length > 0 ? userSentences : [builtinSentences[0]]),
          builtinSentences[1],
        ];
      } else {
        activeWords =
          userWords.length > 0 ? userWords : builtinWords.slice(0, 3);
        activeSentences =
          userSentences.length > 0 ? userSentences : [builtinSentences[0]];
      }

      let sIdx = 0;
      activeWords.forEach((w, idx) => {
        const isRune = idx % 3 === 1;
        nodes.push(
          makeNode(
            `cst-w-${idx}`,
            isRune ? 'precision_rune' : 'word',
            w.trim(),
            {
              bonusPoints: isRune ? 160 : undefined,
              collectible: idx % 4 === 2 ? 'red_apple' : undefined,
            }
          )
        );

        if ((idx + 1) % 2 === 0 && sIdx < activeSentences.length) {
          const sent = activeSentences[sIdx++].trim();
          const useDisappearing = customDeck.challengeMode && sIdx % 2 === 1;
          nodes.push(
            makeNode(
              `cst-s-${sIdx}`,
              useDisappearing ? 'disappearing_bridge' : 'sentence',
              sent,
              {
                decaySeconds: useDisappearing
                  ? Math.max(8.5, sent.length * 0.42)
                  : undefined,
                collectible:
                  sIdx === activeSentences.length ? 'treasure' : undefined,
              }
            )
          );
        }
      });

      while (sIdx < activeSentences.length) {
        const sent = activeSentences[sIdx++].trim();
        const useDisappearing = customDeck.challengeMode;
        nodes.push(
          makeNode(
            `cst-s-extra-${sIdx}`,
            useDisappearing ? 'disappearing_bridge' : 'sentence',
            sent,
            {
              decaySeconds: useDisappearing
                ? Math.max(8.5, sent.length * 0.42)
                : undefined,
            }
          )
        );
      }

      if (customDeck.challengeMode) {
        nodes.push(
          makeNode(
            'cst-apple',
            'apple_tree',
            lang === 'hi' ? 'सुनहरा सेब खाओ' : 'eat golden apple',
            { collectible: 'golden_apple', bonusPoints: 180 }
          )
        );
      }

      nodes.push(makeNode('cst-goal', 'goal', ''));
      return nodes;
    },
  };
}
