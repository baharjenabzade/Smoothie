import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError, setUnauthorizedHandler } from "./api";
import type { User } from "./types";

interface Auth {
  user: User | null;
  /** "failed": the server didn't say who this is, which is not the same as signed out */
  status: "loading" | "ready" | "failed";
  error: unknown;
  retry: () => void;
  sessionExpired: boolean;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [status, setStatus] = useState<Auth["status"]>("loading");
  const [error, setError] = useState<unknown>(null);
  const [sessionExpired, setExpired] = useState(false);

  const retry = useCallback(() => {
    setStatus("loading");
    api.me().then((u) => { setUserState(u); setStatus("ready"); }).catch((e) => {
      setUserState(null); setError(e);
      setStatus(e instanceof ApiError && e.status === 401 ? "ready" : "failed");
    });
  }, []);

  useEffect(() => {
    retry();
    setUnauthorizedHandler(() => {
      setUserState((prev) => {
        if (prev) setExpired(true);
        return null;
      });
    });
  }, [retry]);

  const setUser = useCallback((u: User | null) => {
    setUserState(u);
    if (u) setExpired(false);
  }, []);

  const logout = useCallback(async () => {
    // if it failed they are still signed in, and must not be told otherwise on a shared computer
    try { await api.logout(); } catch (e) { if (!(e instanceof ApiError && e.status === 401)) throw e; }
    setUserState(null); setExpired(false);
  }, []);

  const value = useMemo(() => ({ user, status, error, retry, sessionExpired, setUser, logout }), [user, status, error, retry, sessionExpired, setUser, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}
