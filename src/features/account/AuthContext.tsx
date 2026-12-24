import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type PlatformUser } from "../../api/client";
import { AuthContext } from "./auth-context";

const cachedUserKey = "typeforge-cached-account";

function readCachedUser(): PlatformUser | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const value = localStorage.getItem(cachedUserKey);
    return value ? JSON.parse(value) as PlatformUser : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PlatformUser | null>(readCachedUser);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const userId = user?.id;

  const refresh = useCallback(async () => {
    try {
      const result = await api<{ user: PlatformUser | null }>("/api/auth/me");
      setUser(result.user);
      setUnavailable(false);
    } catch {
      // Preserve the last account profile for offline local practice. The API
      // remains authoritative for every protected action when the network returns.
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    if (!userId) return;
    const refreshVisibleAccount = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(refreshVisibleAccount, 30000);
    window.addEventListener("focus", refreshVisibleAccount);
    document.addEventListener("visibilitychange", refreshVisibleAccount);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshVisibleAccount);
      document.removeEventListener("visibilitychange", refreshVisibleAccount);
    };
  }, [userId, refresh]);

  useEffect(() => {
    if (typeof localStorage === "undefined") return;
    try {
      if (user) localStorage.setItem(cachedUserKey, JSON.stringify(user));
      else if (!loading && !unavailable) localStorage.removeItem(cachedUserKey);
    } catch {
      // Cached account display is optional; server-side sessions stay authoritative.
    }
  }, [user, loading, unavailable]);

  const logout = useCallback(async () => {
    try { await api<{ ok: boolean }>("/api/auth/logout", { method: "POST", body: "{}" }); }
    catch { /* A local sign-out still prevents requests from the current view. */ }
    finally { setUser(null); }
  }, []);

  const value = useMemo(() => ({ user, loading, unavailable, refresh, logout, setUser }), [user, loading, unavailable, refresh, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
