const categoryTopics = {
  "General Knowledge": {
    english: ["India", "Climate change", "Water conservation", "Public health", "Agriculture in India", "Biodiversity", "Renewable energy", "Digital literacy", "Urban planning", "Public libraries"],
    hindi: ["भारत", "जलवायु परिवर्तन", "जल संरक्षण", "सार्वजनिक स्वास्थ्य", "भारत में कृषि", "जैव विविधता", "नवीकरणीय ऊर्जा", "डिजिटल साक्षरता", "नगर नियोजन", "सार्वजनिक पुस्तकालय"],
  },
  "Science & Nature": {
    english: ["Solar System", "Astronomy", "Photosynthesis", "Ocean", "Weather", "Human body", "Physics", "Computer science", "Wildlife of India", "Earth science"],
    hindi: ["सौर मंडल", "खगोल विज्ञान", "प्रकाश संश्लेषण", "महासागर", "मौसम", "मानव शरीर", "भौतिकी", "कंप्यूटर विज्ञान", "भारत के वन्यजीव", "पृथ्वी विज्ञान"],
  },
  "Technology & Society": {
    english: ["Internet", "Artificial intelligence", "Cybersecurity", "Smartphone", "Digital India", "Public transport", "Communication", "Online education", "Electric vehicle", "Renewable energy"],
    hindi: ["इंटरनेट", "कृत्रिम बुद्धिमत्ता", "साइबर सुरक्षा", "स्मार्टफोन", "डिजिटल इंडिया", "सार्वजनिक परिवहन", "संचार", "ऑनलाइन शिक्षा", "विद्युत वाहन", "नवीकरणीय ऊर्जा"],
  },
  "History & Culture": {
    english: ["History of India", "Indus Valley Civilization", "Indian art", "Indian classical music", "Festivals of India", "Mahatma Gandhi", "Indian literature", "Indian languages", "Indian architecture", "World heritage sites in India"],
    hindi: ["भारत का इतिहास", "सिंधु घाटी सभ्यता", "भारतीय कला", "भारतीय शास्त्रीय संगीत", "भारत के त्योहार", "महात्मा गांधी", "भारतीय साहित्य", "भारत की भाषाएँ", "भारतीय वास्तुकला", "भारत के विश्व धरोहर स्थल"],
  },
  "Work & Society": {
    english: ["Financial literacy", "Small business", "Cooperative", "Workplace", "Time management", "Education in India", "Public administration", "Community development", "Agriculture in India", "Banking in India"],
    hindi: ["वित्तीय साक्षरता", "लघु उद्योग", "सहकारी", "कार्यस्थल", "समय प्रबंधन", "भारत में शिक्षा", "लोक प्रशासन", "सामुदायिक विकास", "भारत में कृषि", "भारत में बैंकिंग"],
  },
  "SSC & Central": {
    english: ["Staff Selection Commission", "Public administration in India", "Election Commission of India", "Right to Information Act", "Indian Parliament", "Digital India"],
    hindi: ["कर्मचारी चयन आयोग", "भारत में लोक प्रशासन", "भारत निर्वाचन आयोग", "सूचना का अधिकार अधिनियम", "भारत की संसद", "डिजिटल इंडिया"],
  },
  "High Courts": {
    english: ["High courts of India", "Indian judiciary", "Supreme Court of India", "Constitution of India", "Legal aid in India", "District courts of India"],
    hindi: ["भारत के उच्च न्यायालय", "भारत की न्यायपालिका", "भारत का उच्चतम न्यायालय", "भारत का संविधान", "भारत में विधिक सहायता", "भारत में जिला न्यायालय"],
  },
  "Railways & State": {
    english: ["Railway Recruitment Board", "Indian Railways", "Rail transport in India", "Indian state governments", "Public transport in India", "Disaster management in India"],
    hindi: ["रेलवे भर्ती बोर्ड", "भारतीय रेल", "भारत में रेल परिवहन", "भारत के राज्य", "भारत में सार्वजनिक परिवहन", "भारत में आपदा प्रबंधन"],
  },
  "Police & Defense": {
    english: ["Police in India", "Central Armed Police Forces", "Indian Police Service", "Indian Army", "Disaster response in India", "Cybercrime in India"],
    hindi: ["भारत में पुलिस", "केंद्रीय सशस्त्र पुलिस बल", "भारतीय पुलिस सेवा", "भारतीय सेना", "भारत में आपदा प्रबंधन", "भारत में साइबर अपराध"],
  },
  "Teaching & Boards": {
    english: ["Education in India", "Central Board of Secondary Education", "National Council of Educational Research and Training", "Teacher education in India", "National Education Policy 2020", "Public libraries in India"],
    hindi: ["भारत में शिक्षा", "केंद्रीय माध्यमिक शिक्षा बोर्ड", "राष्ट्रीय शैक्षिक अनुसंधान और प्रशिक्षण परिषद", "भारत में शिक्षक शिक्षा", "राष्ट्रीय शिक्षा नीति 2020", "भारत में सार्वजनिक पुस्तकालय"],
  },
};

function wordCount(text) {
  return text.trim() ? text.trim().split(/\s+/u).length : 0;
}

export function normalizeExcludedWikipediaUrls(values, language) {
  if (!Array.isArray(values)) return [];
  const host = language === "hindi" ? "hi.wikipedia.org" : "en.wikipedia.org";
  const normalized = values.flatMap((value) => {
    if (typeof value !== "string") return [];
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.hostname !== host || !url.pathname.startsWith("/wiki/")) return [];
      return [`${url.origin}${url.pathname}`];
    } catch {
      return [];
    }
  });
  return [...new Set(normalized)].slice(-100);
}

function cleanExtract(value, language) {
  let text = String(value || "")
    .replace(/<[^>]*>/gu, " ")
    .replace(/\[\s*\d{1,3}\s*\]/gu, " ")
    .replace(/\([^)]{1,100}\)/gu, " ")
    .replace(/[\u00a0\u200b\u200c\u200d\ufeff]/gu, " ")
    .replace(/[\r\n\t]+/gu, " ");
  if (language === "english") {
    text = text
      .replace(/[“”]/gu, '"')
      .replace(/[‘’]/gu, "'")
      .replace(/[–—]/gu, "-")
      .replace(/[^\x00-\x7F]/gu, " ");
  }
  return text.replace(/\s+([,.!?।])/gu, "$1").replace(/\s+/gu, " ").trim();
}

function trimAtSentence(text, language) {
  const words = text.split(/\s+/u).filter(Boolean);
  const max = Math.min(180, words.length);
  let boundary = -1;
  const ending = language === "hindi" ? /[।.]["')\]]*$/u : /\.["')\]]*$/u;
  for (let index = 0; index < max; index++) {
    if (ending.test(words[index]) && index + 1 >= 110) boundary = index + 1;
    if (index + 1 >= 140 && boundary >= 140) break;
  }
  if (boundary >= 110) return words.slice(0, boundary).join(" ");

  const selected = words.slice(0, max);
  while (selected.length > 100 && !ending.test(selected[selected.length - 1])) selected.pop();
  if (selected.length < 100) return "";
  return selected.join(" ");
}

async function wikiJson(host, params) {
  const url = new URL(`https://${host}.wikipedia.org/w/api.php`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  url.searchParams.set("origin", "*");
  const response = await fetch(url, {
    headers: { "User-Agent": "TypkiraPassagePractice/1.0 (free educational passage picker)" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Wikipedia is unavailable right now.");
  return response.json();
}

export async function fetchWikipediaPassage({ language, examCategory, topic = "", excludeSourceUrls = [] }) {
  if (!Object.hasOwn(categoryTopics, examCategory)) throw new Error("Choose a supported exam category.");
  if (language !== "english" && language !== "hindi") throw new Error("Choose English or Hindi.");

  const host = language === "hindi" ? "hi" : "en";
  const curatedTopics = categoryTopics[examCategory][language];
  const requestedTopic = String(topic || "").trim().slice(0, 120);
  const excluded = new Set((Array.isArray(excludeSourceUrls) ? excludeSourceUrls : [])
    .filter((value) => typeof value === "string").map((value) => value.toLowerCase()));
  const candidates = requestedTopic
    ? [{ title: requestedTopic, search: true }]
    : [...curatedTopics].sort(() => Math.random() - 0.5).map((title) => ({ title, search: false }));
  let latestError = null;

  for (const candidate of candidates) {
    try {
      let title = candidate.title;
      if (candidate.search) {
        const search = await wikiJson(host, {
          action: "query", list: "search", srsearch: requestedTopic, srlimit: 1, format: "json",
        });
        title = search?.query?.search?.[0]?.title || candidate.title;
      }

      const result = await wikiJson(host, {
        action: "query", prop: "extracts", exintro: 1, explaintext: 1, redirects: 1,
        titles: title, format: "json",
      });
      const page = Object.values(result?.query?.pages || {})[0];
      if (!page || page.missing !== undefined || typeof page.extract !== "string") {
        throw new Error("Wikipedia did not return an article for this topic.");
      }
      const cleaned = cleanExtract(page.extract, language);
      const content = trimAtSentence(cleaned, language);
      const count = wordCount(content);
      if (count < 100) throw new Error("The article introduction was too short for a typing passage.");

      const pageTitle = String(page.title || title);
      const sourceUrl = `https://${host}.wikipedia.org/wiki/${encodeURIComponent(pageTitle.replace(/ /gu, "_"))}`;
      if (excluded.has(sourceUrl.toLowerCase())) continue;
      return {
        title: `Wikipedia: ${pageTitle.slice(0, 150)}`,
        language,
        examCategory,
        difficulty: "Exam Standard",
        wordCount: count,
        content,
        source: "Wikipedia article · CC BY-SA 4.0",
        sourceUrl,
        license: "CC BY-SA 4.0",
        licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      };
    } catch (cause) {
      latestError = cause;
      if (cause instanceof TypeError || cause?.name === "TimeoutError" || /unavailable right now/iu.test(String(cause?.message || ""))) break;
    }
  }

  if (latestError instanceof Error) throw latestError;
  throw new Error("No new Wikipedia passage was found in this category. Choose another exam category.");
}

export function getCuratedTopicPool() {
  return categoryTopics;
}
