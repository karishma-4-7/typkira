export type UserRole = "user" | "admin" | "super_admin";

export interface Entitlement {
  planId: string;
  planName: string;
  isPremium: boolean;
  expiresAt?: string;
  source?: string;
  features: string[];
}

export interface PlatformUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  leaderboardPublic: boolean;
  entitlement: Entitlement;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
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
  if (!response.ok) throw new ApiError(payload?.error || `Request failed (${response.status}).`, response.status);
  return payload as T;
}

export function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}
