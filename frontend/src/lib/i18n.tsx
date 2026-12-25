import { useCallback, useMemo } from "react";
import { usePrefs, type Lang } from "./prefs";
import { dicts, type Dict } from "./dicts";
import type { Topic } from "./types";

export type { Dict };
export type Key = keyof Dict;

type Vars = Record<string, string | number>;

// The Persian title font joins a double "ye" into an Arabic letter with dots. A zero-width joiner between them stops that.
// shortcut: covers interface text and topic names only, move into the font file if people's own Persian text needs it.
const splitYe = (s: string) => s.replace(/یی/g, "ی\u200dی");

function interpolate(s: string, vars?: Vars) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

export function translate(lang: Lang, key: Key, vars?: Vars): string {
  const s = dicts[lang][key] ?? dicts.fa[key];
  if (s === undefined) {
    if (import.meta.env.DEV) console.warn(`[i18n] missing key: ${key}`);
    return key;
  }
  return interpolate(splitYe(s), vars);
}

export function useI18n() {
  const { lang } = usePrefs();
  const locale = lang === "fa" ? "fa-IR" : "en-GB";

  const t = useCallback((key: Key, vars?: Vars) => {
    // numbers in interpolations follow the UI language
    const v = vars && lang === "fa"
      ? Object.fromEntries(Object.entries(vars).map(([k, x]) => [k, typeof x === "number" ? x.toLocaleString("fa-IR") : x]))
      : vars;
    return translate(lang, key, v);
  }, [lang]);

  const fmt = useMemo(() => {
    const num = new Intl.NumberFormat(locale);
    const band = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const dateShort = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
    const dateLong = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" });
    const dateTime = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const rel = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    return {
      num: (n: number) => num.format(n),
      band: (n: number | null | undefined) => (n === null || n === undefined ? "–" : band.format(n)),
      dateShort: (d: string | Date) => dateShort.format(new Date(d)),
      dateLong: (d: string | Date) => dateLong.format(new Date(d)),
      dateTime: (d: string | Date) => dateTime.format(new Date(d)),
      relative: (d: string | Date) => {
        const diff = (new Date(d).getTime() - Date.now()) / 1000;
        const abs = Math.abs(diff);
        if (abs < 60) return rel.format(Math.round(diff), "second");
        if (abs < 3600) return rel.format(Math.round(diff / 60), "minute");
        if (abs < 86400) return rel.format(Math.round(diff / 3600), "hour");
        if (abs < 86400 * 30) return rel.format(Math.round(diff / 86400), "day");
        return dateShort.format(new Date(d));
      },
    };
  }, [locale]);

  const topicName = useCallback((tp: Pick<Topic, "name_en" | "name_fa">) => (lang === "fa" ? splitYe(tp.name_fa) : tp.name_en), [lang]);

  /** Human message for an API error code, falling back to the server's message. */
  const errorText = useCallback((e: unknown) => {
    const err = e as { code?: string; message?: string };
    const key = `error.${err?.code}` as Key;
    if (err?.code && (dicts[lang][key] || dicts.fa[key])) return t(key);
    return lang === "fa" ? t("error.generic") : err?.message || t("error.generic");
  }, [lang, t]);

  return { t, lang, fmt, topicName, errorText, dir: lang === "fa" ? "rtl" : "ltr" };
}
