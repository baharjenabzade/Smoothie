import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setUnauthorizedHandler } from "./api";
import type { User } from "./types";

interface Auth {
  user: User | null;
  status: "loading" | "ready";
  sessionExpired: boolean;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [status, setStatus] = useState<Auth["status"]>("loading");
  const [sessionExpired, setExpired] = useState(false);

  useEffect(() => {
    api.me().then(setUserState).catch(() => setUserState(null)).finally(() => setStatus("ready"));
    setUnauthorizedHandler(() => {
      setUserState((prev) => {
        if (prev) setExpired(true);
        return null;
      });
    });
  }, []);

  const setUser = useCallback((u: User | null) => {
    setUserState(u);
    if (u) setExpired(false);
  }, []);

  const logout = useCallback(async () => {
    try { await api.logout(); } finally { setUserState(null); setExpired(false); }
  }, []);

  const value = useMemo(() => ({ user, status, sessionExpired, setUser, logout }), [user, status, sessionExpired, setUser, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}
