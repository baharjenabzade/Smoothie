import { ArrowRight, Check } from "lucide-react";
import { Link } from "react-router-dom";
import { useI18n, type Key } from "../lib/i18n";
import type { TodayItem, TodayPlan as Plan } from "../lib/types";

/*
 * Today: about 15 minutes of work, built from the exam date and the learner's own data.
 * Steps tick off as they are done anywhere in the app. Kept quiet: a list, not a game.
 */

function link(i: TodayItem): string {
  switch (i.kind) {
    case "practice": return `/app/practice?part=${i.part ?? 1}`;
    case "drill": return `/app/drill${i.category ? `?category=${i.category}` : ""}`;
    case "vocab": return "/app/vocabulary#flashcards";
    case "shadow": return `/app/shadow${i.answer_id ? `?answer=${i.answer_id}` : ""}`;
    default: return "/app/practice";
  }
}

export function TodayPlan({ plan }: { plan: Plan }) {
  const { t, fmt } = useI18n();
  if (!plan.items.length) return null;
  const all = plan.done === plan.items.length;
  const phaseNote = plan.days_left === null ? t("today.phase.none")
    : t(`today.phase.${plan.phase}` as Key, { n: fmt.num(plan.days_left) });
  return (
    <section className={`today ${all ? "is-all" : ""}`} aria-labelledby="today-h">
      <div className="today-head">
        <div>
          <h2 id="today-h">{t("today.title")}</h2>
          <p className="subtle">{all ? t("today.allDone") : t("today.sub", { n: fmt.num(plan.minutes) })} · {phaseNote}</p>
        </div>
        <span className="today-count num" aria-label={t("today.progress", { n: fmt.num(plan.done), total: fmt.num(plan.items.length) })}>
          {fmt.num(plan.done)}/{fmt.num(plan.items.length)}
        </span>
      </div>
      <span className="today-bar" aria-hidden="true"><i style={{ transform: `scaleX(${plan.done / plan.items.length})` }} /></span>
      <ol className="today-list">
        {plan.items.map((it, n) => {
          const title = it.kind === "practice" ? t("today.practice", { n: it.part ?? 1 })
            : it.kind === "drill" && it.category ? t("today.drill", { what: t(`gram.${it.category}` as Key) })
            : t(`today.${it.kind}` as Key);
          return (
            <li key={it.kind} className={it.done ? "is-done" : ""} style={{ ["--i" as string]: n }}>
              <span className="today-text">
                {it.done ? <b>{title}</b> : <Link to={link(it)}>{title}</Link>}
                <span className="subtle">{t(`today.${it.kind}.why` as Key)} · {t("today.minutes", { n: fmt.num(it.minutes) })}</span>
              </span>
              {it.done ? <span className="today-done"><Check aria-hidden="true" />{t("today.done")}</span>
                : <span className="today-go" aria-hidden="true">{t("today.start")}<ArrowRight className="flip" /></span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
