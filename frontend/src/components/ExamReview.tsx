import { ArrowRight, BookOpen, Headphones, MessagesSquare, PenLine } from "lucide-react";
import { Link } from "react-router-dom";
import { useI18n, type Key } from "../lib/i18n";
import type { ReviewItem, SkillName } from "../lib/types";

/* Shown in the last two weeks before the exam: the learner's own mistakes in each skill, with a way to work on each. */

const ICONS: Record<SkillName, typeof BookOpen> = { speaking: MessagesSquare, writing: PenLine, reading: BookOpen, listening: Headphones };

export function reviewTitle(i: ReviewItem, t: ReturnType<typeof useI18n>["t"]): string {
  const what = i.kind === "grammar" ? t(`gram.${i.category}` as Key) : i.kind === "question_type" ? t(`qtype.${i.type}` as Key) : "";
  return t(`review.${i.kind}` as Key, { skill: t(`sim.skill.${i.skill}` as Key), what });
}

const link = (i: ReviewItem) => i.kind === "grammar" ? `/app/drill?category=${i.category}` : i.kind === "spelling" ? "/app/simulator" : "/app/insights";

export function ExamReview({ days, items }: { days: number; items: ReviewItem[] }) {
  const { t, fmt } = useI18n();
  return (
    <section className="today" aria-labelledby="review-h">
      <div className="today-head">
        <div>
          <h2 id="review-h">{t("review.title")}</h2>
          <p className="subtle">{t(items.length ? "review.sub" : "review.empty")}</p>
        </div>
        <span className="badge">{days === 0 ? t("review.day0") : days === 1 ? t("review.day1") : t("review.days", { n: fmt.num(days) })}</span>
      </div>
      {items.length > 0 && (
        <ul className="review-list">
          {items.map((i) => {
            const Icon = ICONS[i.skill];
            const pairs = i.kind === "spelling" ? i.words.map((w) => [w.given, w.answer]) : i.kind === "grammar" ? [[i.example.original, i.example.correction]] : [];
            const title = reviewTitle(i, t);
            const go = t(`review.go.${i.kind}` as Key);
            return (
              <li key={`${i.kind}-${i.skill}`}>
                <span className="today-mark" aria-hidden="true"><Icon /></span>
                <div className="review-text">
                  <b>{title}</b>
                  {i.kind === "question_type" && <span className="subtle">{t("review.score", { n: fmt.num(i.correct), total: fmt.num(i.total) })}</span>}
                  {i.kind === "grammar" && <span className="subtle">{i.count === 1 ? t("review.count1") : t("review.count", { n: fmt.num(i.count) })}</span>}
                  {pairs.length > 0 && <p className="review-words" lang="en" dir="ltr">{pairs.map(([a, b]) => <span key={b}><del>{a}</del> <ins>{b}</ins></span>)}</p>}
                </div>
                <Link className="btn btn-secondary btn-sm" to={link(i)} aria-label={`${go}: ${title}`}>{go}<ArrowRight className="flip" aria-hidden="true" /></Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
