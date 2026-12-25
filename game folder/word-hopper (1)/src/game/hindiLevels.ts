import { BranchOption, LevelNode, SkillTier } from './types';
import {
  getSharedSentences,
  getSharedWords,
} from '../../../../src/data/sharedWordLibrary';

function makeNode(
  id: string,
  kind: LevelNode['kind'],
  prompt: string,
  extra?: Partial<LevelNode>
): LevelNode {
  return { id, kind, prompt, ...extra };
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

export const HINDI_LONG_TERM_BANK: Record<
  SkillTier,
  { words: string[]; sentences: string[]; applePrompts: string[] }
> = {
  beginner: {
    words: [
      'जल', 'नाव', 'फल', 'कमल', 'नदी', 'पवन', 'सेब', 'पेड़', 'तट', 'दीप',
      'मन', 'धन', 'वन', 'घर', 'पथ', 'रथ', 'गज', 'फलक', 'नहर', 'लहर',
      'धूप', 'चाँद', 'तारा', 'फूल', 'पत्ता', 'बादल', 'सागर', 'पहाड़', 'सोना', 'मोती',
      'सपना', 'आशा', 'कदम', 'राह', 'मीठा', 'ताजा', 'सुबह', 'शाम', 'हवा', 'नीला',
      'कलम', 'किताब', 'चमक', 'जमीन', 'नया', 'मील', 'हरा', 'शहर', 'गाँव', 'मित्र',
    ],
    sentences: [
      'जल के ऊपर नाव चलती है',
      'मीठा सेब खाकर आगे बढ़ो',
      'सही शब्द से पथ आसान होता है',
      'धीरे चलो पर गलती मत करो',
      'सूरज की किरण द्वीप पर चमकती है',
      'हर कदम हमें लक्ष्य के पास लाता है',
      'साफ और सही लिखना सबसे अच्छा है',
      'लहरों के पास एक सुंदर पेड़ है',
      'सुबह की ताजा हवा मन को खुश करती है',
      'हर दिन थोड़ा अभ्यास बड़ी जीत लाता है',
    ],
    applePrompts: [
      'मीठा सेब खाओ',
      'ताजा लाल सेब लो',
      'सुनहरा सेब पाओ',
    ],
  },
  intermediate: {
    words: [
      'समुद्र', 'द्वीप', 'साहस', 'प्रयास', 'सफलता', 'आनंद', 'किरण', 'किनारा',
      'चट्टान', 'तूफान', 'दिशा', 'संकेत', 'यात्रा', 'खोज', 'मंजिल', 'निशाना',
      'परिश्रम', 'संतुलन', 'धैर्य', 'विश्वास', 'उत्साह', 'चमक', 'प्रकृति', 'हरियाली',
      'झरना', 'पर्वत', 'शिखर', 'नक्षत्र', 'आकाश', 'संध्या', 'प्रभात', 'अभ्यास',
      'कौशल', 'सुधार', 'स्पष्ट', 'नियमित', 'अद्वितीय', 'मनोबल', 'संकल्प', 'संगम',
      'बगीचा', 'अनुभव', 'प्रतिभा', 'चुनौती', 'कठिनाई', 'प्रगति', 'सुरक्षा', 'संदेश',
    ],
    sentences: [
      'नियमित अभ्यास से हिंदी टाइपिंग तेज होती है।',
      'समुद्र की लहरों से डरकर नाव पार नहीं होती।',
      'सही मात्रा और वर्तनी से मजबूत पुल बनता है।',
      'सुनहरा सेब खाकर आगे की कठिन राह पार करो।',
      'धैर्य और एकाग्रता से हर बाधा दूर हो जाती है।',
      'हर नया द्वीप हमें नई चुनौती सिखाता है।',
      'शांत मन से टाइप करने पर गलतियाँ कम होती हैं।',
      'सफलता का मार्ग निरंतर प्रयास से होकर जाता है।',
      'उचित गति और शुद्ध वर्तनी दोनों ही जीवन में आगे बढ़ाते हैं।',
      'अपनी गलतियों से सीखकर ही हम बेहतर टाइपराइटर बनते हैं।',
    ],
    applePrompts: [
      'सुनहरा सेब खाकर शक्ति पाओ',
      'बगीचे का मीठा सेब चुन लो',
      'ताजा सेब खाकर सुरक्षा पाओ',
    ],
  },
  advanced: {
    words: [
      'आत्मविश्वास', 'प्रतिबद्धता', 'सकारात्मकता', 'दृढ़निश्चय', 'अनुशासन',
      'संवेदनशील', 'परिस्थिति', 'उपलब्धि', 'सृजनात्मक', 'व्यक्तित्व',
      'प्रभावशाली', 'मातृभूमि', 'ज्योतिर्मय', 'कठिनाइयाँ', 'समन्वय',
      'निरंतरता', 'व्याकरण', 'शुद्धता', 'उदाहरण', 'प्रतियोगिता',
      'महत्वाकांक्षा', 'स्वावलंबन', 'अन्वेषण', 'चक्रवात', 'प्रज्वलित',
      'अविस्मरणीय', 'संभावनाएँ', 'कौशलपूर्ण', 'दृष्टिकोण', 'समर्पण',
      'प्राथमिकता', 'विश्लेषण', 'व्यावहारिक', 'प्रौद्योगिकी', 'विश्वसनीयता',
      'सहानुभूति', 'प्रतिक्रिया', 'उत्तरदायित्व', 'निष्ठावान', 'साक्षात्कार',
    ],
    sentences: [
      'कठिन शब्दों का शुद्ध उच्चारण और सही टाइपिंग ही वास्तविक निपुणता है।',
      'चुनौतीपूर्ण परिस्थितियों में भी एकाग्रता बनाए रखना सच्चे यात्री की पहचान है।',
      'निरंतर अभ्यास से हिंदी की कठिन मात्राएँ भी सहज लगने लगती हैं।',
      'अदृश्य होते हुए पुल को पार करने के लिए गति और शुद्धता दोनों आवश्यक हैं।',
      'सफलता केवल तेज गति से नहीं बल्कि अचूक वर्तनी और धैर्य से प्राप्त होती है।',
      'सुनहरे सेब की सुरक्षा लेकर तुम तूफानी द्वीप को भी सहजता से जीत सकते हो।',
      'आत्मविश्वास और अनुशासन के साथ कठिन लक्ष्य भी सरल बन जाते हैं।',
    ],
    applePrompts: [
      'चमकीला सुनहरा सेब ग्रहण करो',
      'अद्भुत रक्षा कवच वाला सेब खाओ',
      'उद्यान का दिव्य सुनहरा फल प्राप्त करो',
    ],
  },
};

function mergeUniqueHindi(primary: string[], extra: string[]): string[] {
  const seen = new Set(primary.map((item) => item.trim()));
  const out = [...primary];
  for (const raw of extra) {
    const cleaned = raw.trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

HINDI_LONG_TERM_BANK.beginner.words = mergeUniqueHindi(
  HINDI_LONG_TERM_BANK.beginner.words,
  getSharedWords({ language: 'hindi', difficulties: ['easy'] }).map((w) => w.text)
);
HINDI_LONG_TERM_BANK.beginner.sentences = mergeUniqueHindi(
  HINDI_LONG_TERM_BANK.beginner.sentences,
  getSharedSentences({ language: 'hindi', difficulties: ['easy'] }).map((s) => s.text)
);
HINDI_LONG_TERM_BANK.intermediate.words = mergeUniqueHindi(
  HINDI_LONG_TERM_BANK.intermediate.words,
  getSharedWords({ language: 'hindi', difficulties: ['medium'] }).map((w) => w.text)
);
HINDI_LONG_TERM_BANK.intermediate.sentences = mergeUniqueHindi(
  HINDI_LONG_TERM_BANK.intermediate.sentences,
  getSharedSentences({ language: 'hindi', difficulties: ['medium'] }).map((s) => s.text)
);
HINDI_LONG_TERM_BANK.advanced.words = mergeUniqueHindi(
  HINDI_LONG_TERM_BANK.advanced.words,
  getSharedWords({ language: 'hindi', difficulties: ['hard', 'expert'] }).map((w) => w.text)
);
HINDI_LONG_TERM_BANK.advanced.sentences = mergeUniqueHindi(
  HINDI_LONG_TERM_BANK.advanced.sentences,
  getSharedSentences({ language: 'hindi', difficulties: ['hard', 'expert'] }).map((s) => s.text)
);

export function buildHindiLevelNodes(
  levelId: number,
  tier: SkillTier,
  roundNumber = 1,
  adaptiveFactor = 1.0
): LevelNode[] {
  const nodes = buildBaseHindiNodes(levelId, tier, roundNumber, adaptiveFactor);
  if (roundNumber <= 1) return nodes;

  // Insert Round 2 / Round 3 adaptive progression nodes cleanly before the final goal!
  const goal = nodes[nodes.length - 1];
  const body = nodes.slice(0, -1);
  const bank = HINDI_LONG_TERM_BANK[tier];
  const extraWordA = bank.words[(levelId * 7 + roundNumber * 3) % bank.words.length];
  const extraWordB = bank.words[(levelId * 11 + roundNumber * 5) % bank.words.length];
  const extraSentence = bank.sentences[(levelId + roundNumber) % bank.sentences.length];

  const additions: LevelNode[] = [];
  if (adaptiveFactor < 0.92) {
    additions.push(
      makeNode(`hi-r${roundNumber}-heal`, 'word', extraWordA, {
        collectible: 'red_apple',
      })
    );
  } else {
    additions.push(
      makeNode(`hi-r${roundNumber}-rune`, 'precision_rune', extraWordA, {
        bonusPoints: 170 + roundNumber * 20,
      })
    );
  }

  if (roundNumber >= 2) {
    const useSpectral = adaptiveFactor >= 1.05 || roundNumber >= 3;
    const baseDecay = tier === 'beginner' ? 13 : tier === 'intermediate' ? 9.8 : 7.5;
    additions.push(
      makeNode(
        `hi-r${roundNumber}-bridge`,
        useSpectral ? 'disappearing_bridge' : 'sentence',
        extraSentence,
        {
          decaySeconds: useSpectral
            ? Math.max(6.0, baseDecay / Math.max(0.85, adaptiveFactor))
            : undefined,
          collectible: roundNumber >= 3 ? 'treasure' : undefined,
        }
      )
    );
  }

  if (roundNumber >= 3) {
    additions.push(
      makeNode(`hi-r${roundNumber}-w2`, 'word', extraWordB, {
        collectible: 'red_apple',
      })
    );
  }

  if (roundNumber >= 4) {
    const extraWordC =
      bank.words[(levelId * 13 + roundNumber * 7) % bank.words.length];
    additions.push(
      makeNode(`hi-r${roundNumber}-w3`, 'precision_rune', extraWordC, {
        bonusPoints: 200,
        collectible: roundNumber % 2 === 0 ? 'golden_apple' : undefined,
      })
    );
  }

  return [...body, ...additions, goal];
}

function buildBaseHindiNodes(
  levelId: number,
  tier: SkillTier,
  roundNumber: number,
  adaptiveFactor: number
): LevelNode[] {
  const speedScale = Math.max(0.78, adaptiveFactor) * (1 + (roundNumber - 1) * 0.08);
  const decayShort = tierPick(tier, 13, 9.5, 7.2) / speedScale;
  const decayLong = tierPick(tier, 16, 12.5, 9.5) / speedScale;

  switch (levelId) {
    case 1: {
      const w = tierPick(
        tier,
        ['जल', 'नाव', 'सेब', 'तट', 'दीप'],
        ['सागर', 'यात्रा', 'बगीचा', 'किरण', 'किनारा'],
        ['अन्वेषण', 'क्षितिज', 'संकल्प', 'आत्मबल', 'गंतव्य']
      );
      const s = tierPick(
        tier,
        'लकड़ी के पुल पर आराम से चलो',
        'सूरज की रोशनी में पहला पुल पार करो।',
        'शांत सागर के ऊपर मजबूत लकड़ी का पुल तैयार करो।'
      );
      return [
        makeNode('l1-start', 'start', ''),
        makeNode('l1-w1', 'word', w[0]),
        makeNode('l1-w2', 'word', w[1], { collectible: 'red_apple' }),
        makeNode('l1-w3', 'word', w[2]),
        makeNode('l1-s1', 'sentence', s),
        makeNode(
          'l1-a1',
          'apple_tree',
          tierPick(tier, 'मीठा सेब खाओ', 'ताजा सुनहरा सेब खाओ', 'दिव्य सुनहरा सेब ग्रहण करो'),
          { collectible: 'golden_apple', bonusPoints: 180 }
        ),
        makeNode('l1-w4', 'word', w[3]),
        makeNode('l1-w5', 'word', w[4]),
        makeNode('l1-goal', 'goal', ''),
      ];
    }
    case 2: {
      const w = tierPick(
        tier,
        ['लहर', 'हवा', 'रेत', 'पथ'],
        ['तूफान', 'धारा', 'पड़ाव', 'मंजिल'],
        ['चक्रवात', 'प्रवाह', 'अभियान', 'दृष्टिकोण']
      );
      return [
        makeNode('l2-start', 'start', ''),
        makeNode('l2-w1', 'word', w[0]),
        makeNode('l2-w2', 'word', w[1], { collectible: 'red_apple' }),
        makeNode(
          'l2-s1',
          'sentence',
          tierPick(
            tier,
            'तेज लहरों से आगे निकल जाओ',
            'पीछे आती लहर से पहले पुल पार करो।',
            'उफनती लहरों से आगे निकलने के लिए शुद्ध गति बनाए रखो।'
          )
        ),
        makeNode('l2-w3', 'word', w[2]),
        makeNode(
          'l2-a1',
          'apple_tree',
          tierPick(tier, 'लाल सेब लो', 'सुनहरा सेब खाकर आगे बढ़ो', 'रक्षा कवच वाला सेब खाओ'),
          { collectible: 'golden_apple', bonusPoints: 180 }
        ),
        makeNode('l2-w4', 'word', w[3]),
        makeNode(
          'l2-s2',
          'sentence',
          tierPick(
            tier,
            'हर सही शब्द जीत दिलाता है',
            'सही वर्तनी के साथ दूसरे किनारे तक पहुँचो।',
            'प्रत्येक शुद्ध अक्षर तुम्हें सुरक्षित तट की ओर ले जाता है।'
          ),
          { collectible: 'treasure' }
        ),
        makeNode('l2-goal', 'goal', ''),
      ];
    }
    case 3: {
      const w = tierPick(
        tier,
        ['पवन', 'पहाड़', 'शिखर', 'बादल', 'उड़ान', 'चमक'],
        ['चट्टान', 'चढ़ाई', 'संतुलन', 'धैर्य', 'प्रभात', 'शिखर'],
        ['अनुशासन', 'संतुलन', 'परिस्थिति', 'उपलब्धि', 'संकल्प', 'समन्वय']
      );
      return [
        makeNode('l3-start', 'start', ''),
        makeNode('l3-w1', 'word', w[0]),
        makeNode('l3-w2', 'word', w[1], { collectible: 'red_apple' }),
        makeNode('l3-w3', 'word', w[2]),
        makeNode(
          'l3-s1',
          'sentence',
          tierPick(
            tier,
            'एक जैसी लय से पहाड़ चढ़ो',
            'तेज हवाओं के बीच अपनी लय बनाए रखो।',
            'अनियमित जल्दबाजी की अपेक्षा संतुलित लय अधिक प्रभावी होती है।'
          )
        ),
        makeNode('l3-w4', 'word', w[3], { collectible: 'red_apple' }),
        makeNode(
          'l3-a1',
          'apple_tree',
          tierPick(tier, 'सेब खाकर ताकत पाओ', 'पहाड़ी सुनहरा सेब खाओ', 'ऊँचे शिखर का सुनहरा सेब पाओ'),
          { collectible: 'golden_apple', bonusPoints: 200 }
        ),
        makeNode('l3-w5', 'word', w[4]),
        makeNode('l3-w6', 'word', w[5]),
        makeNode(
          'l3-s2',
          'sentence',
          tierPick(
            tier,
            'शांत मन से ऊँचाई छू लो',
            'हर सही शब्द हमारे यात्री को ऊपर ले जाता है।',
            'निरंतर अभ्यास कठिन पहाड़ी मार्ग को भी सरल बना देता है।'
          )
        ),
        makeNode('l3-goal', 'goal', ''),
      ];
    }
    case 4: {
      const w = tierPick(
        tier,
        ['पत्थर', 'मंदिर', 'दीप', 'मूर्ति', 'गुफा'],
        ['अवशेष', 'स्तंभ', 'रोशनी', 'रहस्य', 'खजाना'],
        ['प्राचीनता', 'शिलालेख', 'ज्योतिर्मय', 'संस्कृति', 'ऐतिहासिक']
      );
      const r = tierPick(
        tier,
        ['सत्य', 'ज्योति', 'ज्ञान'],
        ['शुद्धता', 'प्रतीक', 'प्राचीन'],
        ['आत्मविश्वास', 'प्रतिबद्धता', 'सृजनात्मक']
      );
      return [
        makeNode('l4-start', 'start', ''),
        makeNode('l4-w1', 'word', w[0]),
        makeNode('l4-r1', 'precision_rune', r[0], { bonusPoints: 150 }),
        makeNode('l4-w2', 'word', w[1], { collectible: 'red_apple' }),
        makeNode('l4-r2', 'precision_rune', r[1], { bonusPoints: 150 }),
        makeNode(
          'l4-s1',
          'sentence',
          tierPick(
            tier,
            'बिना गलती के सुनहरा द्वार खोलो',
            'प्राचीन पत्थर पर बिना त्रुटि के शब्द लिखो।',
            'अचूक वर्तनी और शुद्ध मात्राएँ प्राचीन स्वर्ण सेतु को जाग्रत करती हैं।'
          )
        ),
        makeNode(
          'l4-a1',
          'apple_tree',
          tierPick(tier, 'उद्यान का सेब खाओ', 'खंडहर का सुनहरा सेब खाओ', 'प्राचीन बगीचे का दिव्य सेब पाओ'),
          { collectible: 'golden_apple', bonusPoints: 200 }
        ),
        makeNode('l4-w3', 'word', w[2]),
        makeNode('l4-r3', 'precision_rune', r[2], { bonusPoints: 180, collectible: 'treasure' }),
        makeNode('l4-w4', 'word', w[3]),
        makeNode('l4-w5', 'word', w[4]),
        makeNode('l4-goal', 'goal', ''),
      ];
    }
    case 5: {
      const w = tierPick(
        tier,
        ['छलांग', 'तेज', 'चमक', 'प्रकाश'],
        ['फुर्ती', 'घाटी', 'नाजुक', 'दौड़'],
        ['क्षणभंगुर', 'सक्रियता', 'एकाग्रता', 'सीमांत']
      );
      return [
        makeNode('l5-start', 'start', ''),
        makeNode('l5-w1', 'word', w[0]),
        makeNode('l5-w2', 'word', w[1], { collectible: 'red_apple' }),
        makeNode(
          'l5-db1',
          'disappearing_bridge',
          tierPick(
            tier,
            'गायब होने से पहले पार करो',
            'टूटते हुए नीले पुल को तेजी से पार करो।',
            'चमकते हुए अस्थिर पुल के विलीन होने से पूर्व इसे पार करो!'
          ),
          { decaySeconds: decayShort }
        ),
        makeNode(
          'l5-a1',
          'apple_tree',
          tierPick(tier, 'कवच के लिए सेब खाओ', 'सुरक्षा के लिए सुनहरा सेब खाओ', 'चमकीला रक्षा कवच सेब प्राप्त करो'),
          { collectible: 'golden_apple', bonusPoints: 220 }
        ),
        makeNode('l5-w3', 'word', w[2]),
        makeNode(
          'l5-s1',
          'sentence',
          tierPick(
            tier,
            'मजबूत जमीन पर चैन मिलता है',
            'ठोस पत्थर पर कदम रखते ही मन शांत होता है।',
            'दृढ़ आधार पर पहुँचकर आगे की कठिनाई के लिए ऊर्जा संचित करो।'
          )
        ),
        makeNode('l5-w4', 'word', w[3], { collectible: 'red_apple' }),
        makeNode(
          'l5-db2',
          'disappearing_bridge',
          tierPick(
            tier,
            'रुकना मत बस लिखते जाओ',
            'पुल गायब होने से पहले सही वाक्य पूरा करो।',
            'शुद्ध वर्तनी के साथ इस भंगुर सेतु को समय से पहले पार करो।'
          ),
          { decaySeconds: decayLong }
        ),
        makeNode('l5-goal', 'goal', ''),
      ];
    }
    case 6: {
      const w = tierPick(
        tier,
        ['झाग', 'लहर', 'तट', 'कदम'],
        ['ज्वार', 'सेतु', 'पक्षी', 'लहरें'],
        ['प्रतिध्वनि', 'भूलभुलैया', 'ज्वारभाटा', 'समुद्रतट']
      );
      const r = tierPick(tier, ['ध्यान', 'साहस'], ['संतुलन', 'संकल्प'], ['शुद्धता', 'दृढ़निश्चय']);
      return [
        makeNode('l6-start', 'start', ''),
        makeNode('l6-w1', 'word', w[0]),
        makeNode('l6-r1', 'precision_rune', r[0], { bonusPoints: 160, collectible: 'red_apple' }),
        makeNode(
          'l6-db1',
          'disappearing_bridge',
          tierPick(
            tier,
            'हल्के कदमों से पुल पार करो',
            'कमजोर होते पुल पर बिना रुके टाइप करो।',
            'लहरों के ऊपर चमकते इस अस्थायी सेतु को अचूक गति से पार करो।'
          ),
          { decaySeconds: decayLong }
        ),
        makeNode('l6-w2', 'word', w[1]),
        makeNode(
          'l6-a1',
          'apple_tree',
          tierPick(tier, 'मीठा सेब खा लो', 'ताजा सुनहरा सेब चख लो', 'तटीय उद्यान का सुनहरा सेब खाओ'),
          { collectible: 'golden_apple', bonusPoints: 220 }
        ),
        makeNode('l6-w3', 'word', w[2]),
        makeNode('l6-r2', 'precision_rune', r[1], { bonusPoints: 180 }),
        makeNode(
          'l6-db2',
          'disappearing_bridge',
          tierPick(
            tier,
            'आखिरी पुल जीत लो',
            'अंतिम प्रयास में बिना गलती के पार निकलो।',
            'एक भी वर्तनी त्रुटि किए बिना इस अंतिम भंगुर सेतु को जीत लो।'
          ),
          { decaySeconds: decayLong, collectible: 'treasure' }
        ),
        makeNode('l6-w4', 'word', w[3]),
        makeNode('l6-goal', 'goal', ''),
      ];
    }
    case 7: {
      // Multi-island fork: guaranteed distinct first characters!
      // Branch 0 starts with 'म'/'क'/'प', Branch 1 starts with 'त'/'ज'/'च'
      const branchCalm: BranchOption = {
        id: 'hindi-coral',
        label: 'प्रवाल मार्ग (Coral Route)',
        subtitle: 'मीठे सेब और मजबूत पुल',
        difficultyLabel: 'सेब मार्ग',
        bonusMultiplier: 1.0,
        nodes: [
          makeNode('l7-b1-w1', 'word', tierPick(tier, 'कमल', 'प्रवाल', 'कौशलपूर्ण'), {
            laneOffset: -1,
            collectible: 'red_apple',
          }),
          makeNode(
            'l7-b1-a1',
            'apple_tree',
            tierPick(tier, 'लाल सेब खाओ', 'सुनहरा सेब खाकर बढ़ो', 'प्रवाल द्वीप का सुनहरा फल पाओ'),
            { laneOffset: -1, collectible: 'golden_apple', bonusPoints: 180 }
          ),
          makeNode(
            'l7-b1-s1',
            'sentence',
            tierPick(
              tier,
              'शांत जल से घर जाओ',
              'शांत रास्ता हमें सुरक्षित आगे ले जाता है।',
              'प्रवाल द्वीपों का शांत मार्ग धैर्यवान यात्रियों को पुरस्कार देता है।'
            ),
            { laneOffset: -1 }
          ),
          makeNode('l7-b1-w3', 'word', tierPick(tier, 'तट', 'बंदरगाह', 'आश्रय'), {
            laneOffset: -1,
          }),
        ],
      };

      const branchDaring: BranchOption = {
        id: 'hindi-spire',
        label: 'तूफानी शिखर (Storm Spire)',
        subtitle: 'खजाना + गायब पुल +50% अंक',
        difficultyLabel: 'उच्च पुरस्कार',
        bonusMultiplier: 1.5,
        nodes: [
          makeNode('l7-b2-r1', 'precision_rune', tierPick(tier, 'चमक', 'ज्वाला', 'ज्योतिर्मय'), {
            bonusPoints: 220,
            laneOffset: 1,
            collectible: 'treasure',
          }),
          makeNode('l7-b2-w2', 'word', tierPick(tier, 'शिखर', 'स्फटिक', 'अविस्मरणीय'), {
            laneOffset: 1,
          }),
          makeNode(
            'l7-b2-db1',
            'disappearing_bridge',
            tierPick(
              tier,
              'तेजी से कांच का पुल पार करो',
              'चमकते तूफानी पुल पर दौड़ लगाओ!',
              'इस अस्थिर कांच के पुल को अचूक हिंदी वर्तनी से पार करो!'
            ),
            { decaySeconds: decayLong, laneOffset: 1 }
          ),
          makeNode('l7-b2-w3', 'word', tierPick(tier, 'ताज', 'विजय', 'सम्राट'), {
            laneOffset: 1,
            collectible: 'red_apple',
          }),
        ],
      };

      return [
        makeNode('l7-start', 'start', ''),
        makeNode('l7-w1', 'word', tierPick(tier, 'राह', 'दिशा', 'मानचित्र')),
        makeNode('l7-w2', 'word', tierPick(tier, 'मोड़', 'चौराहा', 'संगमस्थल'), {
          collectible: 'red_apple',
        }),
        makeNode('l7-fork', 'fork', '', { branches: [branchCalm, branchDaring] }),
        makeNode('l7-end-w', 'word', tierPick(tier, 'पड़ाव', 'शिखर', 'विजयगढ़')),
        makeNode('l7-goal', 'goal', ''),
      ];
    }
    case 8: {
      const branchLeeward: BranchOption = {
        id: 'hindi-leeward',
        label: 'शांत खाड़ी (Sheltered Cove)',
        subtitle: 'सुनहरा सेब कवच + 1 गायब पुल',
        difficultyLabel: 'संतुलित',
        bonusMultiplier: 1.15,
        nodes: [
          makeNode('l8-b1-w1', 'word', tierPick(tier, 'अंबर', 'लंगर', 'अनुकूलन'), {
            laneOffset: -1,
            collectible: 'red_apple',
          }),
          makeNode(
            'l8-b1-db1',
            'disappearing_bridge',
            tierPick(
              tier,
              'बारिश में धीरे मत पड़ो',
              'मानसून की बारिश में पुल पार करो।',
              'मूसलाधार वर्षा के बीच चमकते सेतु पर पूर्ण नियंत्रण बनाए रखो।'
            ),
            { decaySeconds: decayLong + 1, laneOffset: -1 }
          ),
          makeNode(
            'l8-b1-a1',
            'apple_tree',
            tierPick(tier, 'खाड़ी का सेब लो', 'रक्षा वाला सुनहरा सेब खाओ', 'खाड़ी का सुरक्षित सुनहरा सेब पाओ'),
            { laneOffset: -1, collectible: 'golden_apple', bonusPoints: 200 }
          ),
        ],
      };

      const branchTempest: BranchOption = {
        id: 'hindi-tempest',
        label: 'वज्र चट्टान (Thunder Reef)',
        subtitle: 'कठिन शब्द + खजाना +1.6x अंक',
        difficultyLabel: 'कठिन मार्ग',
        bonusMultiplier: 1.6,
        nodes: [
          makeNode('l8-b2-r1', 'precision_rune', tierPick(tier, 'बिजली', 'गर्जना', 'विद्युतमय'), {
            bonusPoints: 250,
            laneOffset: 1,
            collectible: 'treasure',
          }),
          makeNode('l8-b2-w2', 'word', tierPick(tier, 'बादल', 'बवंडर', 'वातावरण'), {
            laneOffset: 1,
          }),
          makeNode(
            'l8-b2-db1',
            'disappearing_bridge',
            tierPick(
              tier,
              'बिजली से पहले निकल जाओ',
              'गर्जना से पहले इस पुल को पार करो!',
              'प्रचंड तूफानी सेतु को बिना किसी त्रुटि के शीघ्रता से पार करो!'
            ),
            { decaySeconds: decayLong, laneOffset: 1 }
          ),
        ],
      };

      return [
        makeNode('l8-start', 'start', ''),
        makeNode('l8-w1', 'word', tierPick(tier, 'वर्षा', 'बौछार', 'मानसूनी'), {
          collectible: 'red_apple',
        }),
        makeNode(
          'l8-s1',
          'sentence',
          tierPick(
            tier,
            'काली घटा में रोशनी दिखती है',
            'गहरे बादलों के बीच एकाग्रता हमारा मार्ग दिखाती है।',
            'सही वर्तनी और स्थिर गति घने तूफान को भी सरलता से चीर देती है।'
          )
        ),
        makeNode('l8-fork', 'fork', '', { branches: [branchLeeward, branchTempest] }),
        makeNode('l8-r2', 'precision_rune', tierPick(tier, 'साफ', 'निर्मल', 'लचीलापन'), {
          bonusPoints: 200,
        }),
        makeNode('l8-goal', 'goal', ''),
      ];
    }
    case 9: {
      const w = tierPick(
        tier,
        ['अंगार', 'शिला', 'चिंगारी', 'पहाड़ी'],
        ['ज्वाला', 'ग्रेनाइट', 'चट्टान', 'ऊँचाई'],
        ['प्रज्वलित', 'कायांतरण', 'समतापमंडल', 'पहेलीनुमा']
      );
      return [
        makeNode('l9-start', 'start', ''),
        makeNode('l9-w1', 'word', w[0]),
        makeNode('l9-r1', 'precision_rune', tierPick(tier, 'तेज', 'भट्ठी', 'समानता'), {
          bonusPoints: 220,
          collectible: 'red_apple',
        }),
        makeNode(
          'l9-db1',
          'disappearing_bridge',
          tierPick(
            tier,
            'गहरी खाई के ऊपर कूदो',
            'चमकते काले पुल पर तेजी से बढ़ो!',
            'गहरी खाई के ऊपर बने इस अस्थिर पुल को टूटने से पहले पार करो!'
          ),
          { decaySeconds: decayLong }
        ),
        makeNode(
          'l9-a1',
          'apple_tree',
          tierPick(tier, 'सुनहरा सेब खाओ', 'ज्वाला सेब से रक्षा पाओ', 'दिव्य सुनहरा सेब प्राप्त करो'),
          { collectible: 'golden_apple', bonusPoints: 240 }
        ),
        makeNode('l9-w2', 'word', w[1]),
        makeNode('l9-r2', 'precision_rune', tierPick(tier, 'कला', 'दुर्ग', 'शब्दकोश'), {
          bonusPoints: 240,
          collectible: 'treasure',
        }),
        makeNode(
          'l9-s1',
          'sentence',
          tierPick(
            tier,
            'धैर्य से सबसे पक्का पुल बनता है',
            'शुद्ध टाइपिंग गहरी खाई को भी आसान रास्ता बना देती है।',
            'अचूक हिंदी व्याकरण और एकाग्रता कठिन से कठिन खाई पर पुल बना देती है।'
          )
        ),
        makeNode('l9-w3', 'word', w[2]),
        makeNode('l9-w4', 'word', w[3]),
        makeNode('l9-goal', 'goal', ''),
      ];
    }
    case 10:
    default: {
      const branchAstral: BranchOption = {
        id: 'hindi-lunar',
        label: 'चंद्र पथ (Lunar Terrace)',
        subtitle: 'सुनहरा सेब + मंत्र पत्थर',
        difficultyLabel: 'शुद्धता मार्ग',
        bonusMultiplier: 1.35,
        nodes: [
          makeNode('l10-b1-r1', 'precision_rune', tierPick(tier, 'चाँदनी', 'नक्षत्र', 'तारामंडल'), {
            bonusPoints: 280,
            laneOffset: -1,
            collectible: 'red_apple',
          }),
          makeNode(
            'l10-b1-a1',
            'apple_tree',
            tierPick(tier, 'तारों का सेब खाओ', 'चाँदनी सेब खाकर आगे बढ़ो', 'नक्षत्रीय सुनहरा सेब ग्रहण करो'),
            { laneOffset: -1, collectible: 'golden_apple', bonusPoints: 260 }
          ),
          makeNode(
            'l10-b1-s1',
            'sentence',
            tierPick(
              tier,
              'चाँदनी रात में मन शांत रहता है',
              'तारों की रोशनी हर सही शब्द को चमकाती है।',
              'निर्मल आकाश के नीचे शांत चित्त से प्रत्येक शब्द पूर्ण करो।'
            ),
            { laneOffset: -1 }
          ),
        ],
      };

      const branchComet: BranchOption = {
        id: 'hindi-comet',
        label: 'धूमकेतु सेतु (Comet Causeway)',
        subtitle: 'खजाना + गायब पुल +75% अंक',
        difficultyLabel: 'उच्च चुनौती',
        bonusMultiplier: 1.75,
        nodes: [
          makeNode('l10-b2-w1', 'word', tierPick(tier, 'धूमकेतु', 'उल्का', 'खगोलीय'), {
            laneOffset: 1,
            collectible: 'treasure',
          }),
          makeNode(
            'l10-b2-db1',
            'disappearing_bridge',
            tierPick(
              tier,
              'टूटते तारे से तेज दौड़ो',
              'तारों के गायब होते पुल को पार करो!',
              'आकाशीय अस्थिर सेतु को बिना एक भी गलती किए विजयी बनाओ!'
            ),
            { decaySeconds: decayLong, laneOffset: 1 }
          ),
          makeNode('l10-b2-r2', 'precision_rune', tierPick(tier, 'प्रभा', 'दीप्ति', 'सर्वोत्तम'), {
            bonusPoints: 320,
            laneOffset: 1,
            collectible: 'red_apple',
          }),
        ],
      };

      return [
        makeNode('l10-start', 'start', ''),
        makeNode('l10-w1', 'word', tierPick(tier, 'चढ़ाई', 'आरोहण', 'उत्कर्ष')),
        makeNode('l10-r1', 'precision_rune', tierPick(tier, 'ध्यान', 'संगति', 'संतुलन'), {
          bonusPoints: 240,
          collectible: 'red_apple',
        }),
        makeNode(
          'l10-db1',
          'disappearing_bridge',
          tierPick(
            tier,
            'पहला चमकता पुल पार करो',
            'संध्या के इस अस्थायी पुल को पार करो।',
            'गोधूलि बेला के इस भंगुर सेतु को पूर्ण आत्मविश्वास से पार करो।'
          ),
          { decaySeconds: decayLong + 1 }
        ),
        makeNode('l10-fork', 'fork', '', { branches: [branchAstral, branchComet] }),
        makeNode(
          'l10-finale',
          'sentence',
          tierPick(
            tier,
            'सही टाइपिंग से सभी द्वीप जीत लिए',
            'शुद्धता, धैर्य और लय से हर द्वीप पर विजय प्राप्त हुई।',
            'अभ्यास, अचूक वर्तनी और अटूट लय के बल पर सभी कठिन द्वीपों पर विजय प्राप्त हुई।'
          ),
          { collectible: 'treasure' }
        ),
        makeNode('l10-goal', 'goal', ''),
      ];
    }
  }
}
