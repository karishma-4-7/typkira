export interface ArchiveExamPassage {
  id: string;
  title: string;
  language: "english" | "hindi";
  category: string;
  difficulty: "Moderate" | "Exam Standard" | "Hard";
  wordCount: number;
  content: string;
}

export const ARCHIVE_EXAM_PASSAGES: ArchiveExamPassage[] = [
  {
    id: 'eng-gov-1',
    title: 'Digital Public Infrastructure & Governance',
    language: 'english',
    category: 'Governance & Administration',
    difficulty: 'Exam Standard',
    wordCount: 175,
    content:
      'Digital public infrastructure has fundamentally transformed citizen service delivery across administrative departments in recent years. Through interoperable identity platforms, instant payment rails, and paperless document repositories, routine verification processes that previously required several weeks now conclude within minutes. State secretariats and district collectorates increasingly rely on real-time dashboards to monitor grievance redressal timelines, fund disbursement transparency, and regional compliance benchmarks. However, sustainable digital governance depends equally on reliable last-mile connectivity, accessible multilingual portals, and continuous training for clerical staff handling sensitive public records. When municipal offices adopt standardized workflows, citizens experience fewer delays, reduced paperwork, and clearer accountability at every administrative counter. Strengthening cybersecurity protocols and maintaining offline contingency systems further ensures uninterrupted essential services during peak demand periods across both urban centers and rural panchayats.',
  },
  {
    id: 'eng-legal-1',
    title: 'Judicial Efficiency & Constitutional Accountability',
    language: 'english',
    category: 'High Court / Judicial',
    difficulty: 'Hard',
    wordCount: 168,
    content:
      'An independent and timely judiciary forms the cornerstone of constitutional democracy, safeguarding individual liberties while resolving civil and commercial disputes under established statutory frameworks. In recent decades, High Courts across the country have introduced electronic filing counters, digitized case cause lists, and automated transcript archiving to mitigate procedural backlogs. Nevertheless, accuracy in court documentation remains paramount because even a minor typographical discrepancy in an operative order, writ petition, or decree sheet can alter legal interpretation and delay execution proceedings. Court assistants and stenographers are therefore expected to combine brisk transcription speed with meticulous attention to punctuation, proper nouns, and statutory citations. Modernized judicial registries continuously balance technological speed with rigorous verification standards so that litigants receive certified copies promptly without compromising textual precision or evidentiary integrity.',
  },
  {
    id: 'eng-econ-1',
    title: 'Railway Freight Corridors & Regional Logistics',
    language: 'english',
    category: 'Railways & Infrastructure',
    difficulty: 'Moderate',
    wordCount: 160,
    content:
      'Dedicated freight corridors have emerged as a vital backbone for industrial supply chains, separating heavy cargo operations from passenger railway tracks across major economic zones. By enabling double-stack container trains to travel at higher average speeds with predictable turnaround schedules, manufacturing hubs gain direct access to coastal ports and inland distribution terminals. Lower transit times reduce inventory holding costs for agricultural cooperatives, small enterprises, and regional exporters alike. Alongside track electrification and automated signaling networks, station operations increasingly integrate digital waybills, real-time locomotive tracking, and centralized crew scheduling. As multimodal logistics parks expand near railway junctions, coordinated planning between state transport authorities and freight operators will remain essential for lowering overall logistics costs and supporting sustainable national growth.',
  },
  {
    id: 'eng-police-1',
    title: 'Cyber Crime Investigation & Public Safety',
    language: 'english',
    category: 'Police & Security',
    difficulty: 'Exam Standard',
    wordCount: 155,
    content:
      'Law enforcement agencies face rapidly evolving challenges as financial fraud, identity impersonation, and digital harassment proliferate alongside expanding internet adoption. Dedicated cyber cells now work closely with forensic laboratories, banking compliance teams, and telecom service providers to trace suspicious transactions within the critical golden hour following a complaint. Accurate first information reports, precise timestamp logging, and methodical preservation of electronic evidence determine whether cases withstand judicial scrutiny during trial. Consequently, ministerial police personnel and computer operators play a decisive role in maintaining error-free case diaries, verification registries, and inter-district intelligence bulletins. Regular refresher workshops on data privacy, digital forensics, and standardized reporting formats strengthen institutional readiness and reinforce public confidence in law enforcement.',
  },
  {
    id: 'hin-gov-1',
    title: 'प्रशासनिक सुधार एवं डिजिटल भारत अभियान',
    language: 'hindi',
    category: 'प्रशासन एवं राजभाषा',
    difficulty: 'Exam Standard',
    wordCount: 138,
    content:
      'प्रशासनिक कार्यों में पारदर्शिता और गति लाने के लिए डिजिटल तकनीक का उपयोग आज की प्रमुख आवश्यकता बन गया है। सरकारी कार्यालयों में ई-ऑफिस प्रणाली लागू होने से फाइलों के निस्तारण में लगने वाला समय काफी कम हुआ है और आम नागरिकों को प्रमाण पत्र तथा अन्य सेवाएं समयबद्ध रूप से प्राप्त हो रही हैं। हिंदी टंकण में दक्षता रखने वाले कर्मचारियों की भूमिका सरकारी पत्राचार और जनसंपर्क में अत्यंत महत्वपूर्ण होती है। शुद्ध वर्तनी, विराम चिह्नों का सही प्रयोग और निर्धारित गति के साथ कार्य करने से अभिलेखों की विश्वसनीयता बनी रहती है। नियमित अभ्यास और सही कुंजीपटल तकनीक अपनाकर प्रत्येक अभ्यर्थी सरकारी सेवा की कौशल परीक्षा में उत्कृष्ट प्रदर्शन कर सकता है।',
  },
  {
    id: 'hin-police-1',
    title: 'कानून व्यवस्था एवं जनसेवा दायित्व',
    language: 'hindi',
    category: 'पुलिस एवं न्यायिक सेवा',
    difficulty: 'Exam Standard',
    wordCount: 126,
    content:
      'पुलिस प्रशासन का मुख्य उद्देश्य समाज में शांति, सुरक्षा और कानून का शासन बनाए रखना है। प्रत्येक थाने और कार्यालय में दैनिक रिपोर्ट, शिकायत पंजीकरण तथा विभागीय आदेशों का संधारण अत्यंत सावधानीपूर्वक किया जाता है। लिपिकीय संवर्ग और कंप्यूटर ऑपरेटर कर्मियों से अपेक्षा की जाती है कि वे बिना किसी त्रुटि के निर्धारित समय सीमा में सभी अभिलेख तैयार करें। मंगल इनस्क्रिप्ट और कृतिदेव फोंट पर मजबूत पकड़ होने से कार्य की गुणवत्ता बढ़ती है और महत्वपूर्ण सूचनाओं का आदान-प्रदान सुगम होता है। अनुशासन, एकाग्रता और निरंतर अभ्यास सफलता की कुंजी हैं।',
  },
  {
    id: 'hin-court-1',
    title: 'न्यायिक प्रक्रिया एवं अभिलेख शुद्धता',
    language: 'hindi',
    category: 'उच्च न्यायालय विशेष',
    difficulty: 'Hard',
    wordCount: 118,
    content:
      'न्यायालयों में प्रस्तुत किए जाने वाले प्रत्येक आवेदन, आदेश और निर्णय की भाषा स्पष्ट तथा व्याकरण की दृष्टि से पूर्णतः शुद्ध होनी चाहिए। एक छोटे से शब्द या मात्रा की अशुद्धि से पूरे वाक्य का अर्थ बदल सकता है, जिससे वादकारियों को अनावश्यक कठिनाई का सामना करना पड़ता है। इसलिए उच्च न्यायालय की टंकण परीक्षाओं में गति के साथ-साथ शत-प्रतिशत सटीकता पर विशेष बल दिया जाता है। शांत मन से गद्यांश को पढ़कर सही अक्षरों का चयन करना सफल होने का सबसे प्रभावी तरीका है।',
  },
];
