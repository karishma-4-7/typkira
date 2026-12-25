export type UserRole = "user" | "admin" | "super_admin";

export interface Entitlement {
  planId: string;
  planName: string;
  isPremium: boolean;
  expiresAt?: string;
  source?: string;
  features: string[];
}

export type SkillLevel = "beginner" | "intermediate" | "advanced";

export interface PlatformUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  leaderboardPublic: boolean;
  avatarUrl?: string | null;
  phone?: string;
  onboardingCompleted?: boolean;
  preferredLanguages?: Array<"english" | "hindi">;
  englishLevel?: SkillLevel | null;
  hindiLevel?: SkillLevel | null;
  englishBaselineWpm?: number | null;
  hindiBaselineWpm?: number | null;
  reminderEnabled?: boolean;
  reminderTime?: string;
  entitlement: Entitlement;
}

export class ApiError extends Error {
  status: number;
  retryAfterSeconds?: number;
  code?: string;

  constructor(message: string, status: number, retryAfterSeconds?: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
    this.code = code;
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(path, {
    ...init,
    headers,
    credentials: "same-origin",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const retryAfter = Number(payload?.retryAfterSeconds);
    const code = typeof payload?.code === "string" ? payload.code : undefined;
    throw new ApiError(
      payload?.error || `Request failed (${response.status}).`,
      response.status,
      Number.isFinite(retryAfter) && retryAfter > 0 ? Math.ceil(retryAfter) : undefined,
      code
    );
  }
  return payload as T;
}

export function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}
