import { createContext } from "react";
import type { PlatformUser } from "../../api/client";

export interface AuthContextValue {
  user: PlatformUser | null;
  loading: boolean;
  unavailable: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: PlatformUser | null) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
