import type { ExamLanguage } from "./examRules";

export interface ExamPracticePassage {
  language: ExamLanguage;
  title: string;
  text: string;
}

// Original practice material. It is deliberately not presented as a previous
// year paper or as an official exam passage.
export const EXAM_PRACTICE_PASSAGES: Record<ExamLanguage, ExamPracticePassage> = {
  english: {
    language: "english",
    title: "Public Services and Responsible Citizenship",
    text: `A reliable public service depends on clear information, careful planning, and respect for every citizen. Local offices receive requests about certificates, water supply, roads, schools, health centres, and many other daily needs. When a request is recorded correctly, staff can understand the problem, assign it to the right team, and give the applicant a useful update. A small error in a name, date, or address may delay the entire process, so accuracy matters at every step.

Digital services can make routine work easier. People may submit forms, check application status, and receive notices without travelling to an office. These systems save time when they are designed for ordinary users and work reliably on common devices. A good service also provides a way to ask for help. Not everyone has a fast connection or feels comfortable using a phone or computer, and public information should remain available through more than one channel.

Technology alone cannot solve every problem. A form may be online, but it still needs clear instructions and a fair process. Records must be protected, access should be limited to staff who need it, and mistakes should be corrected through a known procedure. Employees should explain what information is required and why it is being collected. Citizens should check their own details before submission and keep a receipt or reference number for later use.

Planning also matters when public work is carried out in a town or village. Before repairing a road, for example, officials can study traffic, drainage, nearby homes, and the needs of people who walk or use wheelchairs. A practical plan considers both the immediate repair and the future cost of maintenance. Public notices allow residents to understand the schedule and report a safety concern before a minor issue becomes a larger one.

Good communication builds trust. Updates should be brief, accurate, and written in language that people can understand. If a delay occurs, the office should explain the reason and provide a realistic next step. Staff can learn from repeated complaints by looking for patterns instead of treating every report as an isolated event. A clear record helps the team see whether a service is improving over time.

Citizens also have a part to play. They can use official channels, provide complete information, follow safety instructions, and treat workers with patience. In return, public offices should listen carefully and apply the same rules to similar cases. When people and institutions share responsibility, everyday services become more dependable. The goal is not simply to finish a form quickly; it is to solve the right problem fairly, protect people's time, and make the result easy to verify.

Reliable records also help public offices plan their work. A register of requests can show which services receive the most attention, where delays are common, and whether the same issue returns after a repair. Before making decisions, staff should check that the entries are complete and compare them with information from the people affected. Numbers are useful, but they do not explain every cause. A short visit to a neighbourhood may reveal a damaged footpath, a blocked drain, or a sign that is difficult to read. Combining records with careful observation gives officials a clearer picture of local needs.

Every public project also depends on coordination. A road repair may require work by the engineering team, the water department, and the electricity provider. If each group follows a different schedule, a newly repaired street may soon be opened again for another job. A shared plan can reduce repeated work and make the process easier for residents to understand. Notices should state the expected dates, the responsible office, and a contact point for urgent questions. When plans change, an updated notice is more helpful than silence. Clear schedules allow shops, schools, and families to prepare for temporary disruption.

Training and maintenance deserve steady attention as well. A new computer system is useful only when staff know how to operate it and can report a fault. Equipment should be checked regularly, important files should have secure backups, and access should be removed when a worker changes responsibilities. Printed forms and help desks remain important for people who cannot use an online service. A balanced approach keeps a service available during a network problem and reduces the chance that a person will lose a document or miss a deadline.

Public resources belong to the whole community, so their use should be explained openly. Residents can attend local meetings, read notices, and ask how a project is progressing. Officials can respond with facts, publish a simple summary of decisions, and correct errors when they are found. Respectful questions and clear answers help people distinguish a confirmed update from a rumour. Over time, this habit improves trust and encourages more residents to take part in solving shared problems. Careful typing, accurate records, practical planning, and honest communication all support services that are fair, accessible, and dependable.`,
  },
  hindi: {
    language: "hindi",
    title: "जल संरक्षण और सामुदायिक जिम्मेदारी",
    text: `जल जीवन की बुनियादी आवश्यकता है। घर, खेत, विद्यालय, अस्पताल और उद्योग सभी किसी न किसी रूप में पानी पर निर्भर रहते हैं। कई स्थानों पर वर्षा का पानी कुछ महीनों में ही उपलब्ध होता है, जबकि लोगों की जरूरत पूरे वर्ष बनी रहती है। इसलिए पानी का उपयोग सोच समझकर करना और उपलब्ध स्रोतों की रक्षा करना हर नागरिक की जिम्मेदारी है।

जल संरक्षण की शुरुआत घर से हो सकती है। नल खुला छोड़ने के बजाय उपयोग के बाद उसे बंद करना चाहिए। टपकते नल और खराब पाइप की समय पर मरम्मत से बहुत पानी बचाया जा सकता है। कपड़े धोने या सब्जियां साफ करने के बाद बचा हुआ पानी पौधों में उपयोग किया जा सकता है। ऐसे छोटे कदम तभी प्रभावी होते हैं जब परिवार के सभी सदस्य उन्हें नियमित आदत बनाते हैं।

वर्षा जल संचयन भी उपयोगी उपाय है। छत पर गिरने वाले साफ पानी को नाली और पाइप की सहायता से टंकी में जमा किया जा सकता है। एक साधारण छननी पत्तियों और कचरे को रोक सकती है। जमीन में पानी पहुंचाने के लिए सोख्ता गड्ढा बनाया जा सकता है, लेकिन उसकी जगह और बनावट स्थानीय मिट्टी तथा नियमों के अनुसार तय होनी चाहिए। विद्यालयों और सार्वजनिक इमारतों में ऐसी व्यवस्था अधिक लोगों को इसका लाभ समझा सकती है।

किसानों के लिए सिंचाई की सही विधि चुनना विशेष महत्व रखता है। खेत की जरूरत के अनुसार पानी देने से फसल को लाभ मिलता है और अनावश्यक बहाव कम होता है। मिट्टी की नमी पर ध्यान देना, नालियों की सफाई करना और मौसम की जानकारी देखना बेहतर योजना बनाने में मदद कर सकता है। किसी एक तरीके को हर खेत के लिए सही नहीं माना जा सकता, क्योंकि मिट्टी, फसल और वर्षा की स्थिति अलग अलग होती है।

समुदाय मिलकर तालाब, कुएं और छोटी जलधाराओं की देखभाल कर सकता है। जल स्रोत के पास कचरा डालने से पानी दूषित होता है और सफाई का खर्च बढ़ता है। स्थानीय समूह सफाई दिवस रख सकते हैं, पानी की गुणवत्ता की जांच करा सकते हैं और मरम्मत की जरूरत अधिकारियों तक पहुंचा सकते हैं। योजनाओं की जानकारी सार्वजनिक होने से लोग काम की प्रगति पर नजर रख पाते हैं।

पानी का न्यायपूर्ण उपयोग भी जरूरी है। किसी बस्ती में आपूर्ति कम हो तो केवल अधिक साधन वाले परिवारों को सुविधा मिलना उचित नहीं है। प्रशासन, नागरिक और स्थानीय संस्थाएं मिलकर समस्या का कारण समझें, सही जानकारी साझा करें और उपलब्ध पानी का संतुलित बंटवारा करें। आज बचाया गया पानी आने वाले समय में परिवारों, पशुओं और खेतों के काम आ सकता है। नियमित देखभाल और जिम्मेदार आदतें मिलकर जल स्रोतों को सुरक्षित रखने में सहायता करती हैं।`,
  },
};
