"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { createStore, type StoreApi } from "zustand/vanilla";

export type Theme = "light" | "dark";
export type Lang = "en" | "fa";
interface Prefs { theme: Theme; lang: Lang; setTheme: (t: Theme) => void; setLang: (l: Lang) => void; }
const KEY = "smoothie:prefs";
const PrefsContext = createContext<StoreApi<Prefs> | null>(null);

function read(): { theme?: Theme; lang?: Lang } {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; }
}
function persist(patch: Partial<Pick<Prefs, "theme" | "lang">>) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch })); } catch { /* storage disabled */ }
}
function initStore() {
  return createStore<Prefs>()((set) => ({
    theme: "light", lang: "fa",
    setTheme: (theme) => { set({ theme }); persist({ theme }); },
    setLang: (lang) => { set({ lang }); persist({ lang }); },
  }));
}
export function PrefsProvider({ children }: { children: ReactNode }) {
  const [store] = useState(initStore);
  useEffect(() => {
    const saved = read();
    store.setState({ theme: saved.theme === "dark" || saved.theme === "light" ? saved.theme : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light", lang: saved.lang === "en" ? "en" : "fa" });
    const apply = () => {
      const { theme, lang } = store.getState();
      const el = document.documentElement;
      el.dataset.theme = theme; el.lang = lang; el.dir = lang === "fa" ? "rtl" : "ltr";
    };
    apply();
    return store.subscribe(apply);
  }, [store]);
  return <PrefsContext.Provider value={store}>{children}</PrefsContext.Provider>;
}
export function usePrefs() {
  const store = useContext(PrefsContext);
  if (!store) throw new Error("usePrefs outside PrefsProvider");
  return useStore(store);
}
