/**
 * Single centralized word & sentence library for ALL Typkira typing modes and games:
 * - Typing Practice
 * - LexiLeap (Island Adventure)
 * - Zombie Defense (Wave Typing)
 * - Car Race (Typing Race)
 * - Space Defense (Planetary Typing Defense)
 * - Live Arena (Real-Time Typing Races)
 *
 * Add new words or sentences here once and every game picks them up automatically
 * using no-repeat shuffled rotation so sessions stay fresh.
 */

import passageBankData from "../features/exams/passageBank.json";

export type SharedLanguage = "english" | "hindi";
export type SharedDifficulty = "easy" | "medium" | "hard" | "expert";
export type SharedRowFocus = "home_row" | "top_row" | "bottom_row";

export interface SharedWordEntry {
  id: string;
  text: string;
  language: SharedLanguage;
  difficulty: SharedDifficulty;
  meaning?: string;
  phonetic?: string;
  rowFocus?: SharedRowFocus;
  category?: string;
}

export interface SharedSentenceEntry {
  id: string;
  text: string;
  language: SharedLanguage;
  difficulty: SharedDifficulty;
  meaning?: string;
  category?: string;
}

const RAW_ENGLISH_WORDS: Array<[string, SharedDifficulty, string?, SharedRowFocus?, string?]> = [
  // Home row & easy words
  ["ask", "easy", "Request an answer", "home_row"],
  ["all", "easy", "Every single one", "home_row"],
  ["dad", "easy", "Father", "home_row"],
  ["fad", "easy", "Brief trend", "home_row"],
  ["sad", "easy", "Feeling unhappy", "home_row"],
  ["lad", "easy", "Young boy", "home_row"],
  ["dash", "easy", "Quick sprint", "home_row"],
  ["fall", "easy", "Drop downward", "home_row"],
  ["flag", "easy", "Banner or emblem", "home_row"],
  ["glad", "easy", "Happy and pleased", "home_row"],
  ["half", "easy", "One of two equal parts", "home_row"],
  ["hall", "easy", "Wide passage or room", "home_row"],
  ["hash", "easy", "Encoded digest or mix", "home_row"],
  ["lash", "easy", "Quick strike", "home_row"],
  ["sash", "easy", "Ribbon band", "home_row"],
  ["flask", "easy", "Small bottle", "home_row"],
  ["glass", "easy", "Clear brittle material", "home_row"],
  ["salad", "easy", "Fresh vegetable dish", "home_row"],
  ["flash", "easy", "Brief burst of light", "home_row"],
  ["shall", "easy", "Expressing future action", "home_row"],
  // Top row easy/medium
  ["port", "easy", "Harbor town", "top_row"],
  ["trip", "easy", "Short journey", "top_row"],
  ["true", "easy", "Accurate and real", "top_row"],
  ["rope", "easy", "Braided cord", "top_row"],
  ["type", "easy", "Press keys to write", "top_row"],
  ["pier", "easy", "Dock structure over water", "top_row"],
  ["pure", "easy", "Clean and unmixed", "top_row"],
  ["tree", "easy", "Tall woody plant", "top_row"],
  ["wire", "easy", "Thin metal strand", "top_row"],
  ["tier", "easy", "Level or rank", "top_row"],
  ["power", "medium", "Energy or strength", "top_row"],
  ["tower", "medium", "Tall narrow structure", "top_row"],
  ["write", "medium", "Form words on screen", "top_row"],
  ["route", "medium", "Planned path", "top_row"],
  ["quiet", "medium", "Calm and silent", "top_row"],
  ["query", "medium", "Question or lookup", "top_row"],
  ["outer", "medium", "On the outside", "top_row"],
  ["equip", "medium", "Supply with tools", "top_row"],
  // General easy
  ["star", "easy", "Bright celestial sphere"],
  ["moon", "easy", "Natural satellite of Earth"],
  ["beam", "easy", "Focused shaft of light"],
  ["nova", "easy", "Bursting bright star"],
  ["void", "easy", "Empty space"],
  ["wind", "easy", "Moving air"],
  ["wave", "easy", "Moving water ridge"],
  ["sand", "easy", "Fine coastal grains"],
  ["palm", "easy", "Tropical tree or hand center"],
  ["boat", "easy", "Small watercraft"],
  ["reef", "easy", "Underwater coral ridge"],
  ["tide", "easy", "Rise and fall of sea"],
  ["glow", "easy", "Soft steady light"],
  ["calm", "easy", "Peaceful and still"],
  ["bold", "easy", "Brave and confident"],
  ["echo", "easy", "Reflected sound"],
  ["dawn", "easy", "First morning light"],
  ["dusk", "easy", "Evening twilight"],
  ["leaf", "easy", "Green plant blade"],
  ["peak", "easy", "Highest mountain point"],
  ["mint", "easy", "Fresh green herb"],
  ["rain", "easy", "Water falling from clouds"],
  ["snow", "easy", "Frozen crystalline flakes"],
  ["fire", "easy", "Heat and flame"],
  ["ember", "easy", "Glowing coal piece"],
  ["spark", "easy", "Tiny bright flash"],
  ["swift", "easy", "Moving very fast"],
  ["brave", "easy", "Showing courage"],
  ["orbit", "easy", "Path around a planet"],
  ["craft", "easy", "Skillful vehicle or art"],
  ["track", "easy", "Course or racing path"],
  ["speed", "easy", "Rate of motion"],
  ["boost", "easy", "Sudden push forward"],
  ["drift", "easy", "Controlled sliding turn"],
  ["pulse", "easy", "Rhythmic beat or wave"],
  ["focus", "easy", "Sustained attention"],
  ["chart", "easy", "Visual map or graph"],
  ["cloud", "easy", "Floating vapor mass"],
  ["arrow", "easy", "Pointed projectile"],
  ["quest", "easy", "Purposeful journey"],
  ["stone", "easy", "Solid mineral piece"],
  ["trail", "easy", "Narrow winding path"],
  ["river", "easy", "Flowing freshwater stream"],
  ["grove", "easy", "Small cluster of trees"],
  ["shore", "easy", "Edge of sea or lake"],
  // Medium
  ["comet", "medium", "Icy solar body with tail"],
  ["shield", "medium", "Protective barrier"],
  ["galaxy", "medium", "Vast cluster of stars"],
  ["vector", "medium", "Direction and magnitude"],
  ["plasma", "medium", "Ionized high-energy gas"],
  ["thruster", "medium", "Propulsion nozzle"],
  ["harbor", "medium", "Sheltered port water"],
  ["island", "medium", "Land surrounded by water"],
  ["orchard", "medium", "Grove of fruit trees"],
  ["lantern", "medium", "Portable glowing lamp"],
  ["anchor", "medium", "Heavy ship mooring"],
  ["meadow", "medium", "Grassy open field"],
  ["canyon", "medium", "Deep carved valley"],
  ["beacon", "medium", "Guiding light signal"],
  ["forest", "medium", "Dense woodland area"],
  ["hunter", "medium", "Skilled tracker"],
  ["ranger", "medium", "Trail guardian"],
  ["defend", "medium", "Protect from harm"],
  ["shadow", "medium", "Dark silhouette cast by light"],
  ["compass", "medium", "Direction-finding needle"],
  ["horizon", "medium", "Where sky meets ground"],
  ["voyage", "medium", "Long sea or space trip"],
  ["circuit", "medium", "Closed racing or electric loop"],
  ["throttle", "medium", "Engine power control"],
  ["chassis", "medium", "Structural vehicle frame"],
  ["spoiler", "medium", "Aerodynamic rear wing"],
  ["podium", "medium", "Winner's standing platform"],
  ["pitstop", "medium", "Mid-race tire change"],
  ["braking", "medium", "Reducing speed sharply"],
  ["apex", "medium", "Innermost point of a corner"],
  ["rhythm", "medium", "Steady repeated beat"],
  ["balance", "medium", "Even stable distribution"],
  ["journal", "medium", "Daily written log"],
  ["chapter", "medium", "Section of a book"],
  ["archive", "medium", "Stored historical records"],
  ["voyager", "medium", "Explorer traveling far"],
  ["climate", "medium", "Long-term weather pattern"],
  ["current", "medium", "Flow of water or charge"],
  ["courage", "medium", "Strength in fear"],
  ["clarity", "medium", "Clearness of thought"],
  ["insight", "medium", "Deep understanding"],
  ["citizen", "medium", "Member of a nation"],
  ["council", "medium", "Advisory assembly"],
  ["digital", "medium", "Using electronic data"],
  ["network", "medium", "Connected group of nodes"],
  ["service", "medium", "Helpful public work"],
  ["library", "medium", "Collection of books"],
  ["scholar", "medium", "Dedicated learner"],
  ["science", "medium", "Systematic study of nature"],
  ["history", "medium", "Record of past events"],
  ["gravity", "medium", "Force pulling mass together"],
  ["mercury", "medium", "Innermost solar planet"],
  ["eclipse", "medium", "Shadow hiding sun or moon"],
  ["meteor", "medium", "Burning rock streak in sky"],
  ["station", "medium", "Fixed transit or space hub"],
  ["capsule", "medium", "Sealed spacecraft pod"],
  ["signals", "medium", "Encoded status pulses"],
  ["turbine", "medium", "Spinning power rotor"],
  ["crystal", "medium", "Ordered mineral solid"],
  ["monsoon", "medium", "Seasonal heavy rainfall"],
  ["glacier", "medium", "Slow-moving ice mass"],
  ["summit", "medium", "Top of a mountain"],
  ["village", "medium", "Small rural settlement"],
  ["harvest", "medium", "Gathering ripe crops"],
  // Hard (Shift, length, punctuation, technical)
  ["Satellite", "hard", "Orbiting object (Shift+S)"],
  ["Asteroid", "hard", "Rocky orbital body (Shift+A)"],
  ["Telemetry", "hard", "Remote sensor readings"],
  ["Nebula-7", "hard", "Cloud of cosmic dust"],
  ["Apogee", "hard", "Farthest point in orbit"],
  ["Perigee", "hard", "Closest point in orbit"],
  ["Outpost", "hard", "Remote defense camp"],
  ["Bastion", "hard", "Fortified stronghold"],
  ["Citadel", "hard", "Central hilltop fortress"],
  ["Sentinel", "hard", "Watchful guard"],
  ["Perimeter", "hard", "Outer defensive boundary"],
  ["Barricade", "hard", "Protective blocking wall"],
  ["Fortress", "hard", "Heavily defended base"],
  ["Guardian", "hard", "Protector of a realm"],
  ["Survival", "hard", "Continuing despite danger"],
  ["Adventure", "hard", "Bold exciting journey"],
  ["Discovery", "hard", "Finding something new"],
  ["Expedition", "hard", "Organized exploration trip"],
  ["Treasure", "hard", "Stored valuable goods"],
  ["Archipelago", "hard", "Chain of many islands"],
  ["Waterfall", "hard", "Steep cascading river"],
  ["Labyrinth", "hard", "Complex winding maze"],
  ["Navigator", "hard", "Guide charting a route"],
  ["Acceleration", "hard", "Increase in velocity"],
  ["Aerodynamic", "hard", "Shaped to cut air drag"],
  ["Championship", "hard", "Series crowning a winner"],
  ["Accuracy", "hard", "Freedom from errors"],
  ["Discipline", "hard", "Consistent self-control"],
  ["Momentum", "hard", "Mass multiplied by motion"],
  ["Precision", "hard", "Exact careful execution"],
  ["Efficiency", "hard", "Output with minimal waste"],
  ["Committee", "hard", "Appointed review group"],
  ["Parliament", "hard", "Legislative assembly"],
  ["Department", "hard", "Specialized division"],
  ["Procedure", "hard", "Step-by-step official method"],
  ["Assessment", "hard", "Evaluation of ability"],
  ["Candidate", "hard", "Applicant for a test or post"],
  ["Document", "hard", "Official written record"],
  ["Reference", "hard", "Citation or pointer"],
  ["Verification", "hard", "Confirming truthfulness"],
  // Expert
  ["Heliosphere-9", "expert", "Solar magnetic boundary"],
  ["Gravitational", "expert", "Relating to gravitational pull"],
  ["Constellation", "expert", "Recognized star pattern"],
  ["Astrophysics", "expert", "Physics of celestial objects"],
  ["Interstellar", "expert", "Between star systems"],
  ["Spectrometer", "expert", "Light wavelength analyzer"],
  ["Superconductivity", "expert", "Zero electrical resistance"],
  ["Electromagnetic", "expert", "Electric & magnetic waves"],
  ["Thermodynamics", "expert", "Heat and energy laws"],
  ["Synchronization", "expert", "Coordinating exact timing"],
  ["Infrastructure", "expert", "Essential civic systems"],
  ["Jurisdiction", "expert", "Official legal authority"],
  ["Accountability", "expert", "Answerability for actions"],
  ["Transparency", "expert", "Open clear operations"],
  ["Bureaucracy", "expert", "Administrative hierarchy"],
  ["Conscientious", "expert", "Guided by careful duty"],
  ["Entrepreneur", "expert", "Business builder and innovator"],
  ["Pharmaceutical", "expert", "Relating to medicines"],
  ["Questionnaire", "expert", "Structured survey form"],
  ["Reconnaissance", "expert", "Preliminary scouting mission"],
  ["Unanimous", "expert", "Agreed by every member"],
  ["Proportionality", "expert", "Balanced fairness of scale"],
  ["Acknowledgement", "expert", "Formal receipt or recognition"],
  ["Bio-diversity", "expert", "Variety of living species"],
  ["Vanguard-2026", "expert", "Leading defense unit"],
  ["Hyperdrive-X", "expert", "Experimental propulsion"],
];

const RAW_HINDI_WORDS: Array<[string, SharedDifficulty, string, string?, SharedRowFocus?]> = [
  // Easy
  ["कल", "easy", "kal", "Tomorrow / Yesterday", "home_row"],
  ["जल", "easy", "jal", "Water", "home_row"],
  ["फल", "easy", "phal", "Fruit", "home_row"],
  ["मन", "easy", "man", "Mind", "home_row"],
  ["वन", "easy", "van", "Forest", "home_row"],
  ["घर", "easy", "ghar", "Home", "home_row"],
  ["नर", "easy", "nar", "Person", "home_row"],
  ["तन", "easy", "tan", "Body", "home_row"],
  ["नभ", "easy", "nabh", "Sky", "home_row"],
  ["रथ", "easy", "rath", "Chariot", "home_row"],
  ["पथ", "easy", "path", "Path / road", "home_row"],
  ["कमल", "easy", "kamal", "Lotus", "top_row"],
  ["नगर", "easy", "nagar", "City / town", "top_row"],
  ["सरल", "easy", "saral", "Simple", "home_row"],
  ["सफल", "easy", "safal", "Successful", "home_row"],
  ["पवन", "easy", "pavan", "Breeze / wind", "top_row"],
  ["नमन", "easy", "naman", "Salutation", "home_row"],
  ["चमक", "easy", "chamak", "Shine", "home_row"],
  ["पलक", "easy", "palak", "Eyelid", "home_row"],
  ["लहर", "easy", "lahar", "Wave", "home_row"],
  ["तारा", "easy", "tara", "Star"],
  ["ग्रह", "easy", "grah", "Planet"],
  ["किरण", "easy", "kiran", "Ray of light"],
  ["तेज", "easy", "tej", "Fast / bright"],
  ["नाव", "easy", "naav", "Boat"],
  ["दीप", "easy", "deep", "Lamp"],
  ["फूल", "easy", "phool", "Flower"],
  ["नदी", "easy", "nadi", "River"],
  ["हवा", "easy", "hawa", "Air / wind"],
  ["सूरज", "easy", "suraj", "Sun"],
  // Medium
  ["भवन", "medium", "bhavan", "Building", "top_row"],
  ["समय", "medium", "samay", "Time"],
  ["कदम", "medium", "kadam", "Step"],
  ["गगन", "medium", "gagan", "Sky / heaven"],
  ["दीवार", "medium", "diwar", "Wall"],
  ["विजय", "medium", "vijay", "Victory"],
  ["साहस", "medium", "sahas", "Courage"],
  ["मैदान", "medium", "maidan", "Meadow / field"],
  ["जंगल", "medium", "jangal", "Jungle / forest"],
  ["अंतरिक्ष", "medium", "antariksh", "Outer space"],
  ["प्रकाश", "medium", "prakash", "Light"],
  ["सुरक्षा", "medium", "suraksha", "Safety / defense"],
  ["वेग", "medium", "veg", "Velocity"],
  ["उल्का", "medium", "ulka", "Meteor"],
  ["यात्रा", "medium", "yatra", "Journey"],
  ["मित्र", "medium", "mitra", "Friend"],
  ["सपना", "medium", "sapna", "Dream"],
  ["शिक्षा", "medium", "shiksha", "Education"],
  ["प्रगति", "medium", "pragati", "Progress"],
  ["विकास", "medium", "vikas", "Development"],
  ["संकट", "medium", "sankat", "Crisis"],
  ["कवच", "medium", "kavach", "Shield / armor"],
  ["द्वीप", "medium", "dweep", "Island"],
  ["समुद्र", "medium", "samudra", "Ocean"],
  ["पर्वत", "medium", "parvat", "Mountain"],
  ["बादल", "medium", "badal", "Cloud"],
  ["धैर्य", "medium", "dhairya", "Patience"],
  ["निष्ठा", "medium", "nishtha", "Dedication"],
  ["सम्मान", "medium", "samman", "Respect"],
  ["आशा", "medium", "aasha", "Hope"],
  ["दिशा", "medium", "disha", "Direction"],
  ["ध्यान", "medium", "dhyan", "Focus"],
  ["नियम", "medium", "niyam", "Rule"],
  ["संदेश", "medium", "sandesh", "Message"],
  ["अभ्यास", "medium", "abhyas", "Practice"],
  ["परीक्षा", "medium", "pariksha", "Examination"],
  ["सफलता", "medium", "safalta", "Success"],
  // Hard
  ["रक्षक", "hard", "rakshak", "Protector"],
  ["प्रहार", "hard", "prahar", "Strike"],
  ["संकल्प", "hard", "sankalp", "Resolve"],
  ["योद्धा", "hard", "yoddha", "Warrior"],
  ["तूफान", "hard", "tufan", "Storm"],
  ["शिखर", "hard", "shikhar", "Summit"],
  ["उपग्रह", "hard", "upagrah", "Satellite"],
  ["नक्षत्र", "hard", "nakshatra", "Constellation"],
  ["सौरमंडल", "hard", "saurmandal", "Solar system"],
  ["परिकल्पना", "hard", "parikalpana", "Hypothesis"],
  ["विद्यालय", "hard", "vidyalaya", "School"],
  ["कार्यालय", "hard", "karyalaya", "Office"],
  ["परिवहन", "hard", "parivahan", "Transport"],
  ["संविधान", "hard", "samvidhan", "Constitution"],
  ["संस्कृति", "hard", "sanskriti", "Culture"],
  ["विज्ञान", "hard", "vigyan", "Science"],
  ["व्यवस्था", "hard", "vyavastha", "System"],
  ["कर्तव्य", "hard", "kartavya", "Duty"],
  ["प्रामाणिक", "hard", "pramanik", "Authentic"],
  ["अनुशासन", "hard", "anushasan", "Discipline"],
  ["संतुलन", "hard", "santulan", "Balance"],
  ["प्रशासन", "hard", "prashasan", "Administration"],
  ["तकनीक", "hard", "takneek", "Technology"],
  ["समन्वय", "hard", "samanvay", "Coordination"],
  ["पर्यावरण", "hard", "paryavaran", "Environment"],
  // Expert
  ["गुरुत्वाकर्षण", "expert", "gurutvakarshan", "Gravitation"],
  ["प्रक्षेपणयान", "expert", "prakshepanyan", "Launch vehicle"],
  ["पारदर्शिता", "expert", "pardarshita", "Transparency"],
  ["उत्तरदायित्व", "expert", "uttardayitva", "Responsibility"],
  ["संवेदनशील", "expert", "samvedansheel", "Sensitive"],
  ["समावेशी", "expert", "samaveshi", "Inclusive"],
  ["दक्षता", "expert", "dakshata", "Proficiency"],
  ["मूल्यांकन", "expert", "mulyankan", "Evaluation"],
  ["शुद्धता", "expert", "shuddhata", "Accuracy"],
  ["अभिलेख", "expert", "abhilekh", "Official record"],
  ["दृष्टिकोण", "expert", "drishtikon", "Perspective"],
  ["संभावना", "expert", "sambhavna", "Possibility"],
  ["विश्वसनीय", "expert", "vishvasniya", "Reliable"],
  ["प्रतियोगिता", "expert", "pratiyogita", "Competition"],
  ["लोकतंत्र", "expert", "loktantra", "Democracy"],
];

const RAW_ENGLISH_SENTENCES: Array<[string, SharedDifficulty, string?, string?]> = [
  ["Hold the orbit", "easy", "Keep defense perimeter steady", "space"],
  ["walk across the warm bridge", "easy", "Island bridge practice", "adventure"],
  ["Keep your hands on the home row.", "easy", "Posture reminder", "typing"],
  ["Steady speed always beats careless rushing.", "easy", "Accuracy tip", "typing"],
  ["Fresh air makes the morning feel calm.", "easy", "Daily life", "general"],
  ["Read a few pages every night to learn.", "easy", "Study habit", "general"],
  ["Shields at maximum power", "medium", "Full defensive energy", "space"],
  ["Lock on target and hold steady", "medium", "Acquire incoming vessel", "space"],
  ["Stay smooth on the throttle through the opening chicane and keep every keystroke clean.", "medium", "Race precision", "racing"],
  ["Cross the sunny water to reach the next shore before the tide rises.", "medium", "Island crossing", "adventure"],
  ["Floodlights illuminate the long back straight as drivers draft closely before the braking zone.", "medium", "Night grand prix", "racing"],
  ["Precision always wins over panic on tight hairpins where early acceleration sends tires wide.", "medium", "Cornering tip", "racing"],
  ["The pit crew signals green for the final stint, leaving five fast laps to close the gap.", "medium", "Final lap", "racing"],
  ["Wind sweeps across the coastal circuit while monitors track tire grip and fuel flow.", "medium", "Coastal track", "racing"],
  ["Consistent rhythm on the keys builds nitro pressure faster than sudden wild bursts.", "medium", "Flow state", "typing"],
  ["Clear writing respects the reader's time by placing important facts in the very first line.", "medium", "Writing clarity", "exam"],
  ["Good posture and relaxed shoulders keep your fingers accurate during long practice sessions.", "medium", "Ergonomics", "typing"],
  ["Reliable public transport transforms how growing cities connect homes, schools, and offices.", "medium", "Civic life", "exam"],
  ["Deliberate practice focuses on correcting hesitant transitions before chasing higher speed.", "medium", "Learning", "typing"],
  ["Defend the orbital beacon against incoming raiders while letting friendly probes pass.", "hard", "Space mission", "space"],
  ["Solar storms disturb radio signals across the outer relay, so verify every message twice.", "hard", "Deep space", "space"],
  ["Candidates must bring a valid photo identity card thirty minutes before reporting time.", "hard", "Exam instruction", "exam"],
  ["All staff members should verify dates, names, and totals before submitting the final report.", "hard", "Office memo", "exam"],
  ["Integrating renewable wind and solar power into legacy grids requires smart storage systems.", "expert", "Clean energy", "exam"],
  ["Transparency paired with verifiable documentation builds lasting trust across public teams.", "expert", "Governance", "exam"],
  ["Despite unforeseen delays totaling 18% of Q3 milestones, the team shipped v2.4.1 on time.", "expert", "Punctuation & numbers", "exam"],
  ["In evaluating administrative discretion, authorities examine statutory procedure and fairness.", "expert", "Judicial style", "exam"],
];

const RAW_HINDI_SENTENCES: Array<[string, SharedDifficulty, string?, string?]> = [
  ["कक्षा सुरक्षित रखें", "easy", "Keep the orbit safe", "space"],
  ["लक्ष्य पर ध्यान दें", "easy", "Focus on the target", "space"],
  ["नियमित अभ्यास से सफलता मिलती है।", "easy", "Practice brings success", "typing"],
  ["हमेशा सही मुद्रा में बैठकर टाइप करें।", "easy", "Sit with good posture", "typing"],
  ["सुबह की ताजी हवा मन को शांत करती है।", "easy", "Morning breeze calms the mind", "general"],
  ["तेज गति के साथ शुद्धता बनाए रखना ही हर दौड़ में जीत की असली कुंजी होती है।", "medium", "Accuracy wins races", "racing"],
  ["रात की रोशनी में चमकते ट्रैक पर सभी चालक पहले मोड़ से आगे निकलने के लिए तैयार हैं।", "medium", "Night race start", "racing"],
  ["संतुलित लय और शांत एकाग्रता से लगातार सही अक्षर दबाने पर रफ्तार तेजी से बढ़ती है।", "medium", "Steady rhythm boosts speed", "typing"],
  ["अंतिम चक्कर में सही समय पर गति बढ़ाने से आप सभी प्रतिद्वंद्वियों को पीछे छोड़ सकते हैं।", "medium", "Final lap push", "racing"],
  ["प्रशासनिक कार्यों में शुद्ध वर्तनी और स्पष्ट भाषा का विशेष महत्व होता है।", "medium", "Official clarity", "exam"],
  ["पर्यावरण संरक्षण प्रत्येक नागरिक का सामूहिक उत्तरदायित्व है।", "medium", "Environment care", "general"],
  ["सभी कर्मचारियों को सूचित किया जाता है कि मासिक रिपोर्ट शुक्रवार तक जमा करें।", "hard", "Office circular", "exam"],
  ["भर्ती परीक्षा के कौशल परीक्षण में बिना त्रुटि के पूरा गद्यांश शुद्ध रूप से टाइप करें।", "hard", "Skill test advice", "exam"],
  ["वैज्ञानिक दृष्टिकोण और अनुशासन से जटिल समस्याओं का समाधान खोजा जा सकता है।", "hard", "Scientific mindset", "exam"],
  ["सशक्त लोकतंत्र की आधारशिला पारदर्शिता, उत्तरदायित्व और नागरिकों की भागीदारी में निहित है।", "expert", "Democracy & transparency", "exam"],
  ["न्यायालयी कार्यवाही में अभिलेखों की प्रामाणिकता और शब्दावली की शुद्धता अत्यंत आवश्यक है।", "expert", "Judicial precision", "exam"],
];

type PassageBankItem = { id?: string; language?: string; content?: string; examCategory?: string };

function extractSentencesFromBank(language: SharedLanguage): SharedSentenceEntry[] {
  const rows = (passageBankData as PassageBankItem[]).filter((p) => p?.language === language && typeof p?.content === "string");
  const out: SharedSentenceEntry[] = [];
  const seen = new Set<string>();
  const splitter = language === "hindi" ? /(?<=[।?!])\s+/u : /(?<=[.?!])\s+/u;
  for (const row of rows) {
    const parts = row.content!.split(splitter).map((s) => s.trim()).filter((s) => s.length >= 35 && s.length <= 210);
    for (const part of parts) {
      const key = part.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const diff: SharedDifficulty = part.length > 135 ? "hard" : part.length > 85 ? "medium" : "easy";
      out.push({
        id: `pb-${language}-${out.length + 1}`,
        text: part,
        language,
        difficulty: diff,
        category: row.examCategory || "exam",
      });
    }
  }
  return out;
}

function extractWordsFromBank(language: SharedLanguage, existing: Set<string>): SharedWordEntry[] {
  const rows = (passageBankData as PassageBankItem[]).filter((p) => p?.language === language && typeof p?.content === "string");
  const out: SharedWordEntry[] = [];
  const seen = new Set(existing);
  for (const row of rows) {
    const tokens = row.content!.split(/\s+/u);
    for (const raw of tokens) {
      const cleaned = language === "english"
        ? raw.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "")
        : raw.replace(/^[^\u0900-\u097F]+|[^\u0900-\u097F]+$/g, "");
      if (cleaned.length < (language === "english" ? 4 : 3) || cleaned.length > 16) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const diff: SharedDifficulty = cleaned.length >= 11 ? "hard" : cleaned.length >= 7 ? "medium" : "easy";
      out.push({
        id: `pbw-${language}-${out.length + 1}`,
        text: language === "english" ? key : cleaned,
        language,
        difficulty: diff,
        category: "passage-engine",
      });
    }
  }
  return out;
}

const baseEnglishWords: SharedWordEntry[] = RAW_ENGLISH_WORDS.map(
  ([text, difficulty, meaning, rowFocus, category], index) => ({
    id: `sw-en-${index + 1}`,
    text,
    language: "english",
    difficulty,
    meaning,
    rowFocus,
    category,
  }),
);

const baseHindiWords: SharedWordEntry[] = RAW_HINDI_WORDS.map(
  ([text, difficulty, phonetic, meaning, rowFocus], index) => ({
    id: `sw-hi-${index + 1}`,
    text,
    language: "hindi",
    difficulty,
    phonetic,
    meaning,
    rowFocus,
  }),
);

export const SHARED_ENGLISH_WORDS: SharedWordEntry[] = [
  ...baseEnglishWords,
  ...extractWordsFromBank("english", new Set(baseEnglishWords.map((w) => w.text.toLowerCase()))),
];

export const SHARED_HINDI_WORDS: SharedWordEntry[] = [
  ...baseHindiWords,
  ...extractWordsFromBank("hindi", new Set(baseHindiWords.map((w) => w.text.toLowerCase()))),
];

const baseEnglishSentences: SharedSentenceEntry[] = RAW_ENGLISH_SENTENCES.map(
  ([text, difficulty, meaning, category], index) => ({
    id: `ss-en-${index + 1}`,
    text,
    language: "english",
    difficulty,
    meaning,
    category,
  }),
);

const baseHindiSentences: SharedSentenceEntry[] = RAW_HINDI_SENTENCES.map(
  ([text, difficulty, meaning, category], index) => ({
    id: `ss-hi-${index + 1}`,
    text,
    language: "hindi",
    difficulty,
    meaning,
    category,
  }),
);

export const SHARED_ENGLISH_SENTENCES: SharedSentenceEntry[] = [
  ...baseEnglishSentences,
  ...extractSentencesFromBank("english"),
];

export const SHARED_HINDI_SENTENCES: SharedSentenceEntry[] = [
  ...baseHindiSentences,
  ...extractSentencesFromBank("hindi"),
];

export const SHARED_ALLY_CALLSIGNS: Record<SharedLanguage, SharedWordEntry[]> = {
  english: [
    { id: "ally-en-1", text: "MEDIC", language: "english", difficulty: "easy", meaning: "Friendly medical probe" },
    { id: "ally-en-2", text: "SCOUT", language: "english", difficulty: "easy", meaning: "Allied recon craft" },
    { id: "ally-en-3", text: "RELAY", language: "english", difficulty: "easy", meaning: "Comms satellite" },
    { id: "ally-en-4", text: "CARGO", language: "english", difficulty: "easy", meaning: "Supply shuttle" },
    { id: "ally-en-5", text: "AEGIS", language: "english", difficulty: "easy", meaning: "Allied escort vessel" },
    { id: "ally-en-6", text: "PULSE", language: "english", difficulty: "easy", meaning: "Repair drone" },
  ],
  hindi: [
    { id: "ally-hi-1", text: "मित्र", language: "hindi", difficulty: "easy", phonetic: "mitra", meaning: "Friendly probe" },
    { id: "ally-hi-2", text: "रक्षक", language: "hindi", difficulty: "easy", phonetic: "rakshak", meaning: "Allied guard ship" },
    { id: "ally-hi-3", text: "दूत", language: "hindi", difficulty: "easy", phonetic: "doot", meaning: "Friendly messenger" },
    { id: "ally-hi-4", text: "सेवा", language: "hindi", difficulty: "easy", phonetic: "seva", meaning: "Support vessel" },
    { id: "ally-hi-5", text: "मदद", language: "hindi", difficulty: "easy", phonetic: "madad", meaning: "Relief craft" },
  ],
};

// Track recently served IDs per pool so players always get fresh words/sentences without back-to-back repeats
const recentHistory = new Map<string, string[]>();

function rememberAndPick<T extends { id: string }>(poolKey: string, items: T[]): T {
  const safePool = items.length > 0 ? items : [];
  if (safePool.length === 1) return safePool[0];
  const maxRemember = Math.max(1, Math.min(safePool.length - 1, 24));
  const used = recentHistory.get(poolKey) ?? [];
  const usedSet = new Set(used);
  const fresh = safePool.filter((item) => !usedSet.has(item.id));
  const candidates = fresh.length > 0 ? fresh : safePool;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  const nextUsed = [...used.slice(-(maxRemember - 1)), chosen.id];
  recentHistory.set(poolKey, nextUsed);
  return chosen;
}

export function getSharedWords(options: {
  language: SharedLanguage;
  difficulties?: SharedDifficulty[];
  rowFocus?: SharedRowFocus;
}): SharedWordEntry[] {
  const base = options.language === "hindi" ? SHARED_HINDI_WORDS : SHARED_ENGLISH_WORDS;
  let pool = base;
  if (options.rowFocus) {
    const byRow = base.filter((w) => w.rowFocus === options.rowFocus);
    if (byRow.length > 0) pool = byRow;
  }
  if (options.difficulties && options.difficulties.length > 0) {
    const allowed = new Set(options.difficulties);
    const byDiff = pool.filter((w) => allowed.has(w.difficulty));
    if (byDiff.length > 0) pool = byDiff;
  }
  return pool;
}

export function getSharedSentences(options: {
  language: SharedLanguage;
  difficulties?: SharedDifficulty[];
  category?: string;
}): SharedSentenceEntry[] {
  const base = options.language === "hindi" ? SHARED_HINDI_SENTENCES : SHARED_ENGLISH_SENTENCES;
  let pool = base;
  if (options.category) {
    const byCat = base.filter((s) => s.category === options.category);
    if (byCat.length > 0) pool = byCat;
  }
  if (options.difficulties && options.difficulties.length > 0) {
    const allowed = new Set(options.difficulties);
    const byDiff = pool.filter((s) => allowed.has(s.difficulty));
    if (byDiff.length > 0) pool = byDiff;
  }
  return pool;
}

export function pickFreshSharedWord(options: {
  poolKey: string;
  language: SharedLanguage;
  difficulties?: SharedDifficulty[];
  rowFocus?: SharedRowFocus;
  excludeFirstChars?: Set<string>;
}): SharedWordEntry {
  const pool = getSharedWords(options);
  let filtered = pool;
  if (options.excludeFirstChars && options.excludeFirstChars.size > 0) {
    const distinct = pool.filter((entry) => {
      const ch = (options.language === "hindi" && entry.phonetic ? entry.phonetic[0] : Array.from(entry.text)[0])?.toLowerCase();
      return !ch || !options.excludeFirstChars!.has(ch);
    });
    if (distinct.length > 0) filtered = distinct;
  }
  return rememberAndPick(options.poolKey, filtered);
}

export function pickFreshSharedSentence(options: {
  poolKey: string;
  language: SharedLanguage;
  difficulties?: SharedDifficulty[];
  category?: string;
}): SharedSentenceEntry {
  const pool = getSharedSentences(options);
  return rememberAndPick(options.poolKey, pool);
}

export function getSharedLibraryStats() {
  return {
    englishWords: SHARED_ENGLISH_WORDS.length,
    hindiWords: SHARED_HINDI_WORDS.length,
    englishSentences: SHARED_ENGLISH_SENTENCES.length,
    hindiSentences: SHARED_HINDI_SENTENCES.length,
    totalEntries:
      SHARED_ENGLISH_WORDS.length +
      SHARED_HINDI_WORDS.length +
      SHARED_ENGLISH_SENTENCES.length +
      SHARED_HINDI_SENTENCES.length,
  };
}
