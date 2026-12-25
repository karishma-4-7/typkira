import {
  getSharedSentences,
  getSharedWords,
  type SharedDifficulty,
} from "../../../data/sharedWordLibrary";

export type TypingLanguage = "english" | "hindi";
export type PassageDifficulty = "beginner" | "intermediate" | "advanced";
export type PassageCategory = "paragraphs" | "sentences" | "words" | "numbers" | "exam" | "code";
export type PracticeMode = "mixed" | PassageCategory | "custom";

export interface PracticePassage {
  id: string;
  title: string;
  language: TypingLanguage;
  difficulty: PassageDifficulty;
  category: PassageCategory;
  text: string;
  targetWpm: number;
  estimatedMinutes: number;
  tags: string[];
  source?: string;
  sourceUrl?: string;
  license?: string;
  licenseUrl?: string;
}

export interface TimedPracticePlan {
  text: string;
  nextIndex: number;
}

const ENGLISH_PASSAGES: PracticePassage[] = [
  {
    id: "en-beg-para-1",
    title: "Calm Morning Routine",
    language: "english",
    difficulty: "beginner",
    category: "paragraphs",
    text: "The morning sun warms the quiet street as people open their windows to let in fresh air. A slow start helps the mind stay clear and focused for the tasks ahead. Drinking a glass of water and planning the day takes only a few minutes, yet it brings steady energy to every hour that follows.",
    targetWpm: 20,
    estimatedMinutes: 1,
    tags: ["daily", "calm"],
  },
  {
    id: "en-beg-para-2",
    title: "Reading Every Day",
    language: "english",
    difficulty: "beginner",
    category: "paragraphs",
    text: "Reading a few pages every evening builds a strong vocabulary and sharpens focus. Simple stories teach new ideas in a gentle way. Over time, small daily habits create lasting progress that feels natural and enjoyable.",
    targetWpm: 20,
    estimatedMinutes: 1,
    tags: ["reading", "habits"],
  },
  {
    id: "en-beg-sent-1",
    title: "Everyday Sentences",
    language: "english",
    difficulty: "beginner",
    category: "sentences",
    text: "Keep your eyes on the screen and let your fingers find the home row. Good posture makes typing easier for longer sessions. Steady rhythm always beats rushing through each line.",
    targetWpm: 20,
    estimatedMinutes: 1,
    tags: ["basics", "posture"],
  },
  {
    id: "en-beg-words-1",
    title: "Home Row Words",
    language: "english",
    difficulty: "beginner",
    category: "words",
    text: "as all ask dad fad fall flask glad half hall has lad last sad salad sash glass flag dash fall ask glad half hall land sand hand",
    targetWpm: 22,
    estimatedMinutes: 1,
    tags: ["home-row", "words"],
  },
  {
    id: "en-beg-num-1",
    title: "Basic Number Drills",
    language: "english",
    difficulty: "beginner",
    category: "numbers",
    text: "10 20 30 40 50 12 24 36 48 60 15 25 35 45 55 100 205 310 415 520 630 740 850 960 2026 14 28 42 56 70",
    targetWpm: 18,
    estimatedMinutes: 1,
    tags: ["numbers"],
  },
  {
    id: "en-beg-exam-1",
    title: "Office Memo Practice",
    language: "english",
    difficulty: "beginner",
    category: "exam",
    text: "All staff members are requested to submit their monthly work report before Friday evening. Please verify names, dates, and totals carefully before sending the final copy to the regional office desk.",
    targetWpm: 25,
    estimatedMinutes: 1,
    tags: ["exam", "office"],
  },
  {
    id: "en-int-para-1",
    title: "Public Transport & Cities",
    language: "english",
    difficulty: "intermediate",
    category: "paragraphs",
    text: "Reliable public transport transforms how growing cities function each day. When buses and metro trains run on predictable schedules, commuters spend less time in traffic and more time with family. Cleaner transit networks also reduce air pollution, lower travel expenses for students, and connect residential neighborhoods directly to workplaces, libraries, and markets.",
    targetWpm: 35,
    estimatedMinutes: 2,
    tags: ["cities", "transport"],
  },
  {
    id: "en-int-para-2",
    title: "Focus & Deliberate Practice",
    language: "english",
    difficulty: "intermediate",
    category: "paragraphs",
    text: "Deliberate practice is less about repeating the same motion blindly and more about noticing small mistakes early. When typists slow down to correct hesitant transitions between difficult letter pairs, speed follows naturally. Accuracy builds reliable muscle memory, turning complex punctuation and capitalization into effortless reflexes.",
    targetWpm: 35,
    estimatedMinutes: 2,
    tags: ["learning", "accuracy"],
  },
  {
    id: "en-int-sent-1",
    title: "Clear Communication",
    language: "english",
    difficulty: "intermediate",
    category: "sentences",
    text: "Clear writing respects the reader's time by placing key facts first. Short paragraphs and direct verbs remove confusion across busy teams. Proofreading dates, figures, and proper nouns prevents costly misunderstandings later.",
    targetWpm: 35,
    estimatedMinutes: 1,
    tags: ["writing", "clarity"],
  },
  {
    id: "en-int-words-1",
    title: "Common Vocabulary Mix",
    language: "english",
    difficulty: "intermediate",
    category: "words",
    text: "schedule progress verify standard balance measure document process record service system quality project report accuracy network control format support review",
    targetWpm: 38,
    estimatedMinutes: 1,
    tags: ["vocabulary"],
  },
  {
    id: "en-int-num-1",
    title: "Dates, Times & Figures",
    language: "english",
    difficulty: "intermediate",
    category: "numbers",
    text: "14/08/2025 09:30 AM Rs. 1,450.75 Ref #48291 25% 18.4% 720-550-0192 Order ID 99304-B 3,600 sec 60 Hz 4.25 km 108.60 units",
    targetWpm: 28,
    estimatedMinutes: 1,
    tags: ["numbers", "symbols"],
  },
  {
    id: "en-int-exam-1",
    title: "Administrative Circular",
    language: "english",
    difficulty: "intermediate",
    category: "exam",
    text: "Candidates appearing for the skill test must bring a valid photo identity card along with their printed admit card thirty minutes prior to reporting time. Verification of certificates will be conducted inside the examination hall, and electronic gadgets, calculators, or smart watches are strictly prohibited throughout the assessment window.",
    targetWpm: 35,
    estimatedMinutes: 2,
    tags: ["exam", "circular"],
  },
  {
    id: "en-adv-para-1",
    title: "Renewable Grid Integration",
    language: "english",
    difficulty: "advanced",
    category: "paragraphs",
    text: "Integrating large-scale solar and wind generation into legacy power grids requires sophisticated forecasting, high-capacity storage, and responsive transmission corridors. Unlike coal or thermal plants that maintain steady inertia, weather-dependent resources fluctuate continuously across seasons and hours. Modern grid operators therefore combine lithium-iron-phosphate batteries, pumped hydro reservoirs, and dynamic demand-response agreements to stabilize frequency and preserve uninterrupted electricity supply.",
    targetWpm: 50,
    estimatedMinutes: 2,
    tags: ["energy", "engineering"],
  },
  {
    id: "en-adv-sent-1",
    title: "Precision & Punctuation",
    language: "english",
    difficulty: "advanced",
    category: "sentences",
    text: "Despite unforeseen delays (totaling nearly 18% of Q3 milestones), the engineering division shipped v2.4.1 ahead of compliance audits. Transparency—paired with verifiable documentation—strengthens institutional trust; conversely, vague status updates erode accountability.",
    targetWpm: 48,
    estimatedMinutes: 1,
    tags: ["punctuation", "advanced"],
  },
  {
    id: "en-adv-words-1",
    title: "High-Complexity Lexicon",
    language: "english",
    difficulty: "advanced",
    category: "words",
    text: "acknowledgement bureaucracy chrysanthemum conscientious entrepreneur equilibrium infrastructure jurisdiction maintenance pharmaceutical questionnaire reconnaissance synchronization thoroughfare unanimous",
    targetWpm: 46,
    estimatedMinutes: 1,
    tags: ["spelling", "advanced"],
  },
  {
    id: "en-adv-num-1",
    title: "Statistical & Ledger Data",
    language: "english",
    difficulty: "advanced",
    category: "numbers",
    text: "FY2025-26: Revenue = Rs. 48,92,310.50 (+12.47% YoY); Operating Cost = Rs. 31,04,889.25; Net Margin: 36.54%; Variance: (-0.82%); Audit Code: IND-2026/09-AX7.",
    targetWpm: 35,
    estimatedMinutes: 1,
    tags: ["numbers", "ledger"],
  },
  {
    id: "en-adv-exam-1",
    title: "Judicial & Policy Summary",
    language: "english",
    difficulty: "advanced",
    category: "exam",
    text: "In evaluating administrative discretion, reviewing authorities examine whether statutory procedures were followed, relevant evidence was weighed objectively, and the resulting order satisfies proportionality. Where competing public interests intersect, reasoned written findings ensure fairness, judicial reviewability, and long-term constitutional consistency across jurisdictions.",
    targetWpm: 45,
    estimatedMinutes: 2,
    tags: ["exam", "policy"],
  },
  {
    id: "en-code-beg-1",
    title: "JavaScript Basics",
    language: "english",
    difficulty: "beginner",
    category: "code",
    text: "const count = 10;\nfunction double(n) {\n  return n * 2;\n}\nconsole.log(double(count));",
    targetWpm: 25,
    estimatedMinutes: 1,
    tags: ["code", "javascript"],
  },
  {
    id: "en-code-int-1",
    title: "Array Filtering & Map",
    language: "english",
    difficulty: "intermediate",
    category: "code",
    text: "export function activeNames(users: { name: string; active: boolean }[]): string[] {\n  return users.filter((user) => user.active).map((user) => user.name.trim());\n}",
    targetWpm: 30,
    estimatedMinutes: 1,
    tags: ["code", "typescript"],
  },
  {
    id: "en-code-adv-1",
    title: "Async Retry Helper",
    language: "english",
    difficulty: "advanced",
    category: "code",
    text: "async function fetchJson<T>(url: string, retries = 2): Promise<T> {\n  const res = await fetch(url, { headers: { Accept: \"application/json\" } });\n  if (!res.ok && retries > 0) return fetchJson<T>(url, retries - 1);\n  if (!res.ok) throw new Error(`HTTP ${res.status}`);\n  return (await res.json()) as T;\n}",
    targetWpm: 35,
    estimatedMinutes: 2,
    tags: ["code", "typescript", "async"],
  },
];

const HINDI_PASSAGES: PracticePassage[] = [
  {
    id: "hi-beg-para-1",
    title: "प्रातःकाल की दिनचर्या",
    language: "hindi",
    difficulty: "beginner",
    category: "paragraphs",
    text: "सुबह की ताजी हवा मन को शांत करती है। समय पर उठना और हल्का व्यायाम करना स्वास्थ्य के लिए बहुत लाभदायक होता है। प्रतिदिन थोड़ा अभ्यास करने से टाइपिंग की गति और सटीकता दोनों लगातार बढ़ती हैं।",
    targetWpm: 18,
    estimatedMinutes: 1,
    tags: ["hindi", "daily"],
  },
  {
    id: "hi-beg-sent-1",
    title: "सरल हिंदी वाक्य",
    language: "hindi",
    difficulty: "beginner",
    category: "sentences",
    text: "नियमित अभ्यास से सफलता निश्चित मिलती है। हमेशा सही मुद्रा में बैठकर टाइप करें। जल्दबाजी की तुलना में शुद्धता अधिक महत्वपूर्ण है।",
    targetWpm: 18,
    estimatedMinutes: 1,
    tags: ["hindi", "basics"],
  },
  {
    id: "hi-beg-words-1",
    title: "सरल शब्द अभ्यास",
    language: "hindi",
    difficulty: "beginner",
    category: "words",
    text: "कमल नगर समय सरल फल घर जल मन तन वन कल आज सब हम तुम नाम काम दाम राम शाम पवन भवन नमन",
    targetWpm: 18,
    estimatedMinutes: 1,
    tags: ["hindi", "words"],
  },
  {
    id: "hi-beg-num-1",
    title: "संख्या और दिनांक अभ्यास",
    language: "hindi",
    difficulty: "beginner",
    category: "numbers",
    text: "10 20 30 40 50 15/08/2025 26/01/2026 100 250 500 750 1000 12:30 09:45 2026",
    targetWpm: 16,
    estimatedMinutes: 1,
    tags: ["hindi", "numbers"],
  },
  {
    id: "hi-beg-exam-1",
    title: "कार्यालय सूचना अभ्यास",
    language: "hindi",
    difficulty: "beginner",
    category: "exam",
    text: "सभी कर्मचारियों को सूचित किया जाता है कि मासिक रिपोर्ट शुक्रवार शाम तक जमा करें। प्रत्येक प्रपत्र में नाम, दिनांक और हस्ताक्षर स्पष्ट रूप से दर्ज होना आवश्यक है।",
    targetWpm: 22,
    estimatedMinutes: 1,
    tags: ["hindi", "exam"],
  },
  {
    id: "hi-int-para-1",
    title: "शिक्षा और तकनीक का समन्वय",
    language: "hindi",
    difficulty: "intermediate",
    category: "paragraphs",
    text: "आधुनिक शिक्षा प्रणाली में डिजिटल संसाधनों ने अध्ययन को अधिक सुलभ और रोचक बना दिया है। विद्यार्थी अब घर बैठे विविध विषयों की जानकारी प्राप्त कर सकते हैं और नियमित अभ्यास से अपनी दक्षता का मूल्यांकन कर सकते हैं। सही मार्गदर्शन और अनुशासन के साथ तकनीक उज्ज्वल भविष्य का सशक्त माध्यम बन सकती है।",
    targetWpm: 28,
    estimatedMinutes: 2,
    tags: ["hindi", "education"],
  },
  {
    id: "hi-int-sent-1",
    title: "मात्रा और संयुक्ताक्षर अभ्यास",
    language: "hindi",
    difficulty: "intermediate",
    category: "sentences",
    text: "प्रशासनिक कार्यों में शुद्ध वर्तनी और स्पष्ट भाषा का विशेष महत्व होता है। पर्यावरण संरक्षण प्रत्येक नागरिक का सामूहिक उत्तरदायित्व है। वैज्ञानिक दृष्टिकोण से समस्याओं का समाधान खोजा जा सकता है।",
    targetWpm: 28,
    estimatedMinutes: 1,
    tags: ["hindi", "matra"],
  },
  {
    id: "hi-int-words-1",
    title: "मात्रा युक्त शब्द समूह",
    language: "hindi",
    difficulty: "intermediate",
    category: "words",
    text: "विद्यालय कार्यालय समाचार परिवार परिवहन संविधान संस्कृति विज्ञान व्यवस्था विकास प्रगति सफलता निष्ठा कर्तव्य सम्मान सुरक्षा",
    targetWpm: 28,
    estimatedMinutes: 1,
    tags: ["hindi", "vocabulary"],
  },
  {
    id: "hi-int-num-1",
    title: "कार्यालय अंक और संदर्भ",
    language: "hindi",
    difficulty: "intermediate",
    category: "numbers",
    text: "पत्र संख्या 412/2026 दिनांक 18-04-2026 राशि 15,750.00 प्रतिशत 95% समय 10:15 बजे अनुक्रमांक 88421",
    targetWpm: 24,
    estimatedMinutes: 1,
    tags: ["hindi", "numbers"],
  },
  {
    id: "hi-int-exam-1",
    title: "लोक सेवा कौशल परीक्षा गद्यांश",
    language: "hindi",
    difficulty: "intermediate",
    category: "exam",
    text: "भर्ती परीक्षा के कौशल परीक्षण में अभ्यर्थियों से अपेक्षा की जाती है कि वे निर्धारित समय सीमा में बिना अनावश्यक त्रुटि के पूरा गद्यांश शुद्ध रूप से टाइप करें। शांत मन, निरंतर एकाग्रता और सही कीबोर्ड अभ्यास से उच्च सटीकता के साथ निर्धारित गति सरलता से प्राप्त की जा सकती है।",
    targetWpm: 30,
    estimatedMinutes: 2,
    tags: ["hindi", "exam"],
  },
  {
    id: "hi-adv-para-1",
    title: "लोकतंत्र और पारदर्शी प्रशासन",
    language: "hindi",
    difficulty: "advanced",
    category: "paragraphs",
    text: "सशक्त लोकतंत्र की आधारशिला पारदर्शिता, उत्तरदायित्व और नागरिकों की सक्रिय भागीदारी में निहित होती है। जब सार्वजनिक संस्थान सूचना के अधिकार और समयबद्ध सेवा वितरण को प्राथमिकता देते हैं, तो जनविश्वास स्वाभाविक रूप से सुदृढ़ होता है। डिजिटल अभिलेख प्रणाली, निष्पक्ष मूल्यांकन और संवेदनशील प्रशासनिक प्रक्रियाएं समावेशी विकास को गति प्रदान करती हैं।",
    targetWpm: 36,
    estimatedMinutes: 2,
    tags: ["hindi", "advanced", "governance"],
  },
  {
    id: "hi-adv-exam-1",
    title: "उच्च न्यायालय टंकण अभ्यास",
    language: "hindi",
    difficulty: "advanced",
    category: "exam",
    text: "न्यायालयी कार्यवाही में अभिलेखों की प्रामाणिकता और शब्दावली की शुद्धता अत्यंत संवेदनशील मानी जाती है। प्रत्येक आदेश, तिथि, धारा और पक्षकार के विवरण का सटीक अंकन न केवल न्यायिक प्रक्रिया की गरिमा बनाए रखता है बल्कि भविष्य के संदर्भों के लिए भी विश्वसनीय दस्तावेज तैयार करता है।",
    targetWpm: 38,
    estimatedMinutes: 2,
    tags: ["hindi", "exam", "court"],
  },
];

function buildSharedPracticePassages(): PracticePassage[] {
  const configs: Array<{
    language: TypingLanguage;
    difficulty: PassageDifficulty;
    sharedDiffs: SharedDifficulty[];
    targetWpm: number;
    label: string;
  }> = [
    { language: "english", difficulty: "beginner", sharedDiffs: ["easy"], targetWpm: 22, label: "Beginner" },
    { language: "english", difficulty: "intermediate", sharedDiffs: ["medium"], targetWpm: 36, label: "Intermediate" },
    { language: "english", difficulty: "advanced", sharedDiffs: ["hard", "expert"], targetWpm: 48, label: "Advanced" },
    { language: "hindi", difficulty: "beginner", sharedDiffs: ["easy"], targetWpm: 18, label: "सरल" },
    { language: "hindi", difficulty: "intermediate", sharedDiffs: ["medium"], targetWpm: 28, label: "मध्यम" },
    { language: "hindi", difficulty: "advanced", sharedDiffs: ["hard", "expert"], targetWpm: 36, label: "उच्च" },
  ];

  const generated: PracticePassage[] = [];
  for (const cfg of configs) {
    const words = getSharedWords({ language: cfg.language, difficulties: cfg.sharedDiffs }).map((w) => w.text);
    for (let i = 0; i < words.length; i += 24) {
      const slice = words.slice(i, i + 24);
      if (slice.length < 8) continue;
      const setNum = Math.floor(i / 24) + 1;
      generated.push({
        id: `shared-${cfg.language}-${cfg.difficulty}-words-${setNum}`,
        title: cfg.language === "hindi" ? `${cfg.label} शब्द संग्रह #${setNum}` : `Shared ${cfg.label} Words #${setNum}`,
        language: cfg.language,
        difficulty: cfg.difficulty,
        category: "words",
        text: slice.join(" "),
        targetWpm: cfg.targetWpm,
        estimatedMinutes: 1,
        tags: ["shared-library", "words"],
      });
    }

    const sentences = getSharedSentences({ language: cfg.language, difficulties: cfg.sharedDiffs }).map((s) => s.text);
    for (let i = 0; i < sentences.length; i += 3) {
      const slice = sentences.slice(i, i + 3);
      if (!slice.length) continue;
      const setNum = Math.floor(i / 3) + 1;
      generated.push({
        id: `shared-${cfg.language}-${cfg.difficulty}-sent-${setNum}`,
        title: cfg.language === "hindi" ? `${cfg.label} वाक्य संग्रह #${setNum}` : `Shared ${cfg.label} Sentences #${setNum}`,
        language: cfg.language,
        difficulty: cfg.difficulty,
        category: "sentences",
        text: slice.join(" "),
        targetWpm: cfg.targetWpm,
        estimatedMinutes: 1,
        tags: ["shared-library", "sentences"],
      });
    }
  }

  return generated;
}

const ALL_PASSAGES: PracticePassage[] = [
  ...ENGLISH_PASSAGES,
  ...HINDI_PASSAGES,
  ...buildSharedPracticePassages(),
];

export function getPracticePassages(
  language: TypingLanguage,
  difficulty: PassageDifficulty,
  mode: PracticeMode,
): PracticePassage[] {
  if (mode === "custom") return [];
  const effectiveLanguage: TypingLanguage = mode === "code" ? "english" : language;
  const byLanguage = ALL_PASSAGES.filter((item) => item.language === effectiveLanguage);
  const byDifficulty = byLanguage.filter((item) => item.difficulty === difficulty);
  const pool = byDifficulty.length > 0 ? byDifficulty : byLanguage;

  if (mode === "mixed") {
    const nonCode = pool.filter((item) => item.category !== "code");
    return nonCode.length > 0 ? nonCode : pool;
  }

  const byMode = pool.filter((item) => item.category === mode);
  if (byMode.length > 0) return byMode;

  const fallbackByMode = byLanguage.filter((item) => item.category === mode);
  return fallbackByMode.length > 0 ? fallbackByMode : pool;
}

export function buildTimedPracticeText(
  passages: PracticePassage[],
  startIndex: number,
  durationSeconds: number,
  estimatedWpm: number,
  customText = "",
): TimedPracticePlan {
  const cleanedCustom = customText.trim();
  if (cleanedCustom) {
    return { text: cleanedCustom, nextIndex: 0 };
  }
  if (passages.length === 0) {
    return { text: "", nextIndex: 0 };
  }

  const safeStart = ((startIndex % passages.length) + passages.length) % passages.length;
  const safeWpm = Number.isFinite(estimatedWpm) && estimatedWpm > 0 ? estimatedWpm : 25;
  const targetChars = Math.max(120, Math.round((durationSeconds / 60) * safeWpm * 5 * 1.15));

  const chunks: string[] = [];
  let totalChars = 0;
  let idx = safeStart;
  let iterations = 0;
  const maxChunks = Math.max(1, Math.min(8, Math.ceil(targetChars / 180)));

  while (iterations < maxChunks && (chunks.length === 0 || totalChars < targetChars)) {
    const passage = passages[idx % passages.length];
    const text = passage.text.trim();
    if (text) {
      chunks.push(text);
      totalChars += text.length + 2;
    }
    idx += 1;
    iterations += 1;
  }

  return {
    text: chunks.join("\n\n"),
    nextIndex: idx % passages.length,
  };
}
