import type { Key } from "../lib/i18n";
import type { Recommendation } from "../lib/types";

type T = (key: Key, vars?: Record<string, string | number>) => string;

export interface RecView { title: string; body: string; cta: string; to: string; tip?: string }

/** Turn a structured recommendation from the API into localised copy and a destination. */
export function recView(r: Recommendation, t: T, band: (n: number) => string): RecView {
  switch (r.kind) {
    case "first_answer":
      return { title: t("rec.first_answer.title"), body: t("rec.first_answer.body"), cta: t("rec.first_answer.cta"), to: "/app/practice?part=1" };
    case "grammar": {
      const category = t(`gram.${r.category}` as Key);
      return { title: t("rec.grammar.title", { category }), body: t("rec.grammar.body", { count: r.count }), cta: t("rec.grammar.cta"), to: `/app/insights#gram-${r.category}` };
    }
    case "part_untried":
      return { title: t("rec.part_untried.title", { part: r.part }), body: t("rec.part_untried.body", { part: r.part }), cta: t("rec.part_untried.cta", { part: r.part }), to: `/app/practice?part=${r.part}` };
    case "part_weak":
      return { title: t("rec.part_weak.title", { part: r.part }), body: t("rec.part_weak.body", { part: r.part, band: band(r.band) }), cta: t("rec.part_weak.cta", { part: r.part }), to: `/app/practice?part=${r.part}` };
    case "criterion": {
      const criterion = t(`crit.${r.criterion}` as Key);
      return {
        title: t("rec.criterion.title", { criterion: criterion.charAt(0).toLowerCase() + criterion.slice(1) }),
        body: t("rec.criterion.body", { band: band(r.band) }), cta: t("rec.criterion.cta"), to: "/app/practice",
        tip: t(`rec.criterion.${r.criterion}.tip` as Key),
      };
    }
    case "vocab_review":
      return { title: t("rec.vocab_review.title"), body: t("rec.vocab_review.body", { count: r.count }), cta: t("rec.vocab_review.cta"), to: "/app/vocabulary" };
    case "story_reuse":
      return { title: t("rec.story_reuse.title"), body: t("rec.story_reuse.body"), cta: t("rec.story_reuse.cta"), to: "/app/stories" };
    case "story_create":
      return { title: t("rec.story_create.title"), body: t("rec.story_create.body"), cta: t("rec.story_create.cta"), to: "/app/stories?new=1" };
  }
}
