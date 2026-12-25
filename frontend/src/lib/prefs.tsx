import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { loadEnglish } from "./dicts";
import { loadNewVersion } from "./update";

export type Theme = "light" | "dark";
export type Lang = "en" | "fa";

interface Prefs {
  theme: Theme;
  lang: Lang;
  setTheme: (t: Theme) => void;
  setLang: (l: Lang) => void;
}

const KEY = "smoothie:prefs";
const PrefsContext = createContext<Prefs | null>(null);

function read(): { theme?: Theme; lang?: Lang } {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const saved = read();
  const [theme, setThemeState] = useState<Theme>(
    saved.theme ?? (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
  );
  const [lang, setLangState] = useState<Lang>(saved.lang ?? "fa");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#141127" : "#FAF8FF");
  }, [theme]);

  useEffect(() => {
    const el = document.documentElement;
    el.lang = lang;
    el.dir = lang === "fa" ? "rtl" : "ltr";
  }, [lang]);

  const persist = useCallback((patch: Partial<{ theme: Theme; lang: Lang }>) => {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
  }, []);

  const value = useMemo<Prefs>(() => ({
    theme,
    lang,
    setTheme: (t) => { setThemeState(t); persist({ theme: t }); },
    setLang: (l) => { (l === "en" ? loadEnglish() : Promise.resolve()).then(() => { setLangState(l); persist({ lang: l }); })
      .catch(() => { persist({ lang: l }); void loadNewVersion(); }); },
  }), [theme, lang, persist]);

  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs() {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs outside PrefsProvider");
  return ctx;
}
