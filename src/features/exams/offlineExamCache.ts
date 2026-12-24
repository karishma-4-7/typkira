export interface OfflineExamProfile {
  id: string;
  examName: string;
  postName: string;
  recruitmentCycle: string;
  stageName: string;
  language: string;
  typingMode?: string;
  verified: boolean;
  ruleVersion?: number | null;
  rulesVerifiedAt?: string | null;
  ruleConfiguration: Record<string, unknown> | null;
}

export interface OfflineExamPassageOption {
  id: string;
  title: string;
  language: string;
  difficulty: string;
  wordCount: number;
}

export interface OfflineExamPassageContent extends OfflineExamPassageOption {
  content: string;
  fontFamily?: string | null;
  keyboardLayout?: string | null;
}

export interface OfflineExamPack {
  profile: OfflineExamProfile;
  passages: OfflineExamPassageOption[];
  passageContent: Record<string, OfflineExamPassageContent>;
  savedAt: string;
}

const CACHE_PREFIX = "typeforge-offline-exam-pack-v1:";

function cacheKey(profileId: string) {
  return `${CACHE_PREFIX}${profileId}`;
}

export function saveOfflineExamPack(pack: OfflineExamPack): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(cacheKey(pack.profile.id), JSON.stringify({ ...pack, savedAt: new Date().toISOString() }));
  } catch {
    // A full device cache must not block online exam preparation.
  }
}

export function readOfflineExamPack(profileId: string): OfflineExamPack | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(cacheKey(profileId));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<OfflineExamPack>;
    if (!value.profile || value.profile.id !== profileId || typeof value.profile.verified !== "boolean") return null;
    if (!Array.isArray(value.passages) || !value.passageContent || typeof value.passageContent !== "object") return null;
    return value as OfflineExamPack;
  } catch {
    return null;
  }
}
