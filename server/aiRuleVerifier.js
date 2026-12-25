import { GoogleGenAI } from "@google/genai";

export const RULE_VERIFICATION_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-helium";

let cachedClient = null;
let cachedKey = "";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  if (!apiKey) return null;
  if (cachedClient && cachedKey === apiKey) return cachedClient;
  cachedKey = apiKey;
  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
  return cachedClient;
}

export function isAiVerificationConfigured() {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

/**
 * Verifies an exam typing rule configuration using the server-side Gemini Interactions API.
 * Always throws a descriptive error if GEMINI_API_KEY is missing or the API fails.
 */
export async function verifyExamRulesWithAi(ruleInput) {
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error(
      "AI verification requires GEMINI_API_KEY configured in the server environment secrets.",
    );
    err.status = 503;
    throw err;
  }

  const systemInstruction =
    "You are an expert reviewer of Indian government recruitment typing tests (SSC, RRB, CPCT, UPPRPB, High Courts, DSSSB, State PSCs, etc.). " +
    "Audit the provided typing rule values for internal consistency, plausibility against standard official recruitment norms, and missing critical details. " +
    "Be honest and conservative: never claim absolute official verification without a fresh official notification, and clearly flag values that look inconsistent (for example, keystrokes not matching speed × duration × 5). " +
    "Return concise, practical JSON matching the requested schema.";

  const prompt = JSON.stringify({
    examName: ruleInput.examName,
    conductingBody: ruleInput.conductingBody || "",
    category: ruleInput.category || "",
    state: ruleInput.state || "",
    language: ruleInput.language || "",
    targetSpeedWpm: ruleInput.targetSpeedWpm,
    hindiTargetWpm: ruleInput.hindiTargetWpm ?? null,
    durationMinutes: ruleInput.durationMinutes,
    targetKeystrokes: ruleInput.targetKeystrokes ?? null,
    minAccuracyPercent: ruleInput.minAccuracyPercent ?? null,
    backspacePolicy: ruleInput.backspacePolicy || "",
    wordHighlightAllowed: Boolean(ruleInput.wordHighlightAllowed),
    errorRuleLabel: ruleInput.errorRuleLabel || "",
    sourceUrl: ruleInput.sourceUrl || "",
    notes: ruleInput.notes || "",
  }, null, 2);

  const schema = {
    type: "object",
    properties: {
      verdict: {
        type: "string",
        enum: ["accurate", "needs_review", "mismatch"],
        description: "Overall check result for the submitted typing test rules.",
      },
      confidence: {
        type: "integer",
        description: "Confidence percentage between 0 and 100.",
      },
      summary: {
        type: "string",
        description: "2-3 sentence plain-English assessment of whether the rules are consistent and realistic.",
      },
      issues: {
        type: "array",
        items: { type: "string" },
        description: "Specific inconsistencies, missing details, or outdated values found (empty if none).",
      },
      checklist: {
        type: "array",
        items: { type: "string" },
        description: "Short action items the admin should double-check against the latest official notification.",
      },
      suggestedRules: {
        type: "object",
        properties: {
          targetSpeedWpm: { type: "number" },
          hindiTargetWpm: { type: "number" },
          durationMinutes: { type: "number" },
          targetKeystrokes: { type: "number" },
          minAccuracyPercent: { type: "number" },
          backspacePolicy: {
            type: "string",
            enum: ["Allowed", "Limited (Counted)", "Disabled"],
          },
          errorRuleLabel: { type: "string" },
        },
        description: "Optional corrected values when a calculation or standard exam rule clearly differs.",
      },
    },
    required: ["verdict", "confidence", "summary", "issues", "checklist"],
  };

  const interaction = await ai.interactions.create({
    model: RULE_VERIFICATION_MODEL,
    system_instruction: systemInstruction,
    input: `Audit these typing exam rules:\n${prompt}`,
    store: false,
    generation_config: { thinking_level: "low" },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    const err = new Error("AI verification returned an empty response. Please try again.");
    err.status = 502;
    throw err;
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const err = new Error("AI verification returned an unreadable response. Please try again.");
    err.status = 502;
    throw err;
  }

  const verdict = ["accurate", "needs_review", "mismatch"].includes(parsed.verdict)
    ? parsed.verdict
    : "needs_review";
  const confidence = Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 60)));
  const summary = String(parsed.summary || "").trim().slice(0, 1000);
  const issues = Array.isArray(parsed.issues)
    ? parsed.issues.map((item) => String(item).trim()).filter(Boolean).slice(0, 8)
    : [];
  const checklist = Array.isArray(parsed.checklist)
    ? parsed.checklist.map((item) => String(item).trim()).filter(Boolean).slice(0, 6)
    : [];

  const suggestedRules = {};
  if (parsed.suggestedRules && typeof parsed.suggestedRules === "object") {
    const s = parsed.suggestedRules;
    if (Number.isFinite(Number(s.targetSpeedWpm)) && Number(s.targetSpeedWpm) > 0 && Number(s.targetSpeedWpm) <= 120) {
      suggestedRules.targetSpeedWpm = Math.round(Number(s.targetSpeedWpm));
    }
    if (Number.isFinite(Number(s.hindiTargetWpm)) && Number(s.hindiTargetWpm) > 0 && Number(s.hindiTargetWpm) <= 120) {
      suggestedRules.hindiTargetWpm = Math.round(Number(s.hindiTargetWpm));
    }
    if (Number.isFinite(Number(s.durationMinutes)) && Number(s.durationMinutes) >= 1 && Number(s.durationMinutes) <= 60) {
      suggestedRules.durationMinutes = Math.round(Number(s.durationMinutes));
    }
    if (Number.isFinite(Number(s.targetKeystrokes)) && Number(s.targetKeystrokes) >= 100 && Number(s.targetKeystrokes) <= 30000) {
      suggestedRules.targetKeystrokes = Math.round(Number(s.targetKeystrokes));
    }
    if (Number.isFinite(Number(s.minAccuracyPercent)) && Number(s.minAccuracyPercent) >= 50 && Number(s.minAccuracyPercent) <= 100) {
      suggestedRules.minAccuracyPercent = Math.round(Number(s.minAccuracyPercent));
    }
    if (["Allowed", "Limited (Counted)", "Disabled"].includes(s.backspacePolicy)) {
      suggestedRules.backspacePolicy = s.backspacePolicy;
    }
    if (typeof s.errorRuleLabel === "string" && s.errorRuleLabel.trim()) {
      suggestedRules.errorRuleLabel = s.errorRuleLabel.trim().slice(0, 180);
    }
  }

  return {
    verdict,
    confidence,
    summary,
    issues,
    checklist,
    suggestedRules: Object.keys(suggestedRules).length ? suggestedRules : null,
    model: RULE_VERIFICATION_MODEL,
    checkedAt: new Date().toISOString(),
  };
}
