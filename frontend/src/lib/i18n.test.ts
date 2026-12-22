import { beforeAll, describe, expect, it } from "vitest";
import { loadEnglish } from "./dicts";
import { recView } from "../components/recs";
import { en } from "../i18n/en";
import { fa } from "../i18n/fa";
import { translate, type Key } from "./i18n";

const placeholders = (s: string) => (s.match(/\{(\w+)\}/g) ?? []).sort().join(",");

beforeAll(() => loadEnglish());

describe("dictionaries", () => {
  it("Persian has every English key, none empty", () => {
    for (const k of Object.keys(en)) expect(fa[k as Key], k).toBeTruthy();
  });

  it("Persian strings keep the same placeholders as English", () => {
    for (const k of Object.keys(en) as Key[]) expect(placeholders(fa[k]), k).toBe(placeholders(en[k]));
  });

  it("interpolates variables and falls back to Persian", () => {
    expect(translate("en", "practice.words", { n: 12 })).toBe("12 words");
    expect(translate("fa", "practice.words", { n: "۱۲" })).toBe("۱۲ کلمه");
  });
});

describe("recommendations", () => {
  const t = (k: Key, v?: Record<string, string | number>) => translate("en", k, v);
  const band = (n: number) => n.toFixed(1);

  it("maps a grammar pattern to the insights page anchor", () => {
    const r = recView({ kind: "grammar", category: "verb_tense", count: 4 }, t, band);
    expect(r.title).toBe("Work on verb tenses");
    expect(r.to).toBe("/app/insights#gram-verb_tense");
  });

  it("sends untried parts to practice with the part preselected", () => {
    expect(recView({ kind: "part_untried", part: 3 }, t, band).to).toBe("/app/practice?part=3");
  });

  it("lower-cases the criterion inside the sentence and adds a tip", () => {
    const r = recView({ kind: "criterion", criterion: "grammar", band: 5.5 }, t, band);
    expect(r.title).toBe("Strengthen grammatical range and accuracy");
    expect(r.body).toContain("5.5");
    expect(r.tip).toBeTruthy();
  });
});
