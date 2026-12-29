import { ArrowRight, Check, Layers, Repeat2, RotateCcw, Shuffle, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useI18n, type Key } from "../lib/i18n";
import type { AnswerCompare, Correction, SpeakingMetrics } from "../lib/types";

/*
 * Pieces that turn feedback into progress:
 * - RetryBrief: shown above the answer box while answering the same question again — what to fix this time.
 * - CompareCard: on the second attempt's result — band change per criterion and which corrections were applied.
 * - SpeakingStats: measured numbers for a recorded answer (pace, fillers, pauses, length).
 */

const ORDER = ["overall", "task_response", "coherence_cohesion", "fluency_coherence", "lexical_resource", "grammar", "pronunciation"] as const;

/** `written`: an essay being rewritten, with every correction listed, not a spoken answer. */
export function RetryBrief({ prev, onCancel, written = false }: {
  prev: { overall_band: number; feedback?: { corrections: Correction[]; priorities: string[] } }; onCancel: () => void; written?: boolean;
}) {
  const { t, fmt } = useI18n();
  const f = prev.feedback ?? { corrections: [], priorities: [] };
  const fixes = written ? f.corrections : f.corrections.slice(0, 3);
  const focus = f.priorities.slice(0, fixes.length ? 2 : 3);
  return (
    <section className="retry-brief" aria-labelledby="retry-h">
      <div className="retry-top">
        <span className="retry-icon" aria-hidden="true"><Repeat2 /></span>
        <div>
          <h3 id="retry-h">{t(written ? "rewrite.title" : "retry.title")}</h3>
          <p className="subtle">{t(written ? "rewrite.sub" : "retry.sub", { band: fmt.band(prev.overall_band) })}</p>
        </div>
        <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={onCancel} aria-label={t(written ? "rewrite.cancel" : "retry.cancel")}><X /></button>
      </div>
      {focus.length > 0 && (
        <ul className="retry-focus">{focus.map((p, i) => <li key={i}>{p}</li>)}</ul>
      )}
      {fixes.length > 0 && (
        <div className="retry-fixes">
          <span className="retry-k">{t(written ? "rewrite.writeInstead" : "retry.sayInstead")}</span>
          {fixes.map((c, i) => (
            <p key={i} className="en"><del>{c.original}</del><ArrowRight className="flip" aria-hidden="true" /><ins>{c.corrected}</ins></p>
          ))}
        </div>
      )}
    </section>
  );
}

function DeltaChip({ d }: { d: number }) {
  const { fmt } = useI18n();
  if (d === 0) return <span className="cmp-d is-same">±0</span>;
  return <span className={`cmp-d ${d > 0 ? "is-up" : "is-down"}`}>{d > 0 ? "+" : "−"}{fmt.band(Math.abs(d))}</span>;
}

/** `task`: set for an essay, whose criteria have their own names. */
export function CompareCard({ c, task }: { c: AnswerCompare; task?: 1 | 2 }) {
  const { t, fmt } = useI18n();
  const keys = ORDER.filter((k) => c.before[k] !== undefined && c.after[k] !== undefined);
  const overallD = (c.after.overall ?? 0) - (c.before.overall ?? 0);
  const total = c.corrections.length;
  const headline = overallD > 0 ? t("compare.up") : overallD < 0 ? t("compare.down") : t("compare.same");
  return (
    <section className="cmp" aria-labelledby="cmp-h">
      <div className="cmp-top">
        <h2 id="cmp-h" className="h-sec" style={{ margin: 0 }}>{t("compare.title")}</h2>
        <p className="subtle">{headline}</p>
      </div>
      <ol className="cmp-rows">
        {keys.map((k, i) => {
          const b = c.before[k]!, a = c.after[k]!;
          return (
            <li key={k} className={k === "overall" ? "is-overall" : ""} style={{ ["--i" as string]: i }}>
              <span className="cmp-name">{k === "overall" ? t("compare.overall") : t((!task ? `crit.short.${k}` : k === "task_response" ? `wcrit.${k}.${task}` : `wcrit.${k}`) as Key)}</span>
              <span className="cmp-vals num">
                <span className="was">{fmt.band(b)}</span>
                <ArrowRight className="flip" aria-hidden="true" />
                <b>{fmt.band(a)}</b>
              </span>
              <DeltaChip d={a - b} />
            </li>
          );
        })}
      </ol>
      {total > 0 && (
        <div className="cmp-fixes">
          <p className="cmp-fixes-h">{t("compare.fixes", { n: fmt.num(c.fixed), total: fmt.num(total) })}</p>
          <ul>
            {c.corrections.map((x, i) => (
              <li key={i} className={`is-${x.status}`}>
                <span className="cmp-st" aria-hidden="true">
                  {x.status === "fixed" ? <Check /> : x.status === "repeated" ? <RotateCcw /> : <Shuffle />}
                </span>
                <span className="en">{x.status === "fixed" ? x.corrected : x.original}</span>
                <span className="cmp-tag">{t(task && x.status === "rephrased" ? "compare.status.changed" : `compare.status.${x.status}` as Key)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Pace in words per minute: IELTS speakers at band 6–7 usually land around 110–160. */
function paceLabel(wpm: number): Key {
  return wpm < 95 ? "stats.pace.slow" : wpm > 175 ? "stats.pace.fast" : "stats.pace.natural";
}

export function SpeakingStats({ m }: { m: SpeakingMetrics }) {
  const { t, fmt } = useI18n();
  const mins = m.duration_seconds ? m.duration_seconds / 60 : null;
  const perMin = (n: number) => (mins && mins >= 0.25 ? n / mins : null);
  const fillerRate = perMin(m.fillers);
  const items: { k: string; v: string; hint?: string; warn?: boolean }[] = [];
  if (m.wpm !== undefined) items.push({ k: t("stats.pace"), v: t("stats.wpm", { n: fmt.num(m.wpm) }), hint: t(paceLabel(m.wpm)), warn: paceLabel(m.wpm) !== "stats.pace.natural" });
  items.push({ k: t("stats.fillers"), v: fmt.num(m.fillers),
    hint: fillerRate !== null ? t("stats.perMin", { n: fmt.num(Math.round(fillerRate * 10) / 10) }) : undefined,
    warn: fillerRate !== null && fillerRate > 4 });
  if (m.pauses !== undefined) items.push({ k: t("stats.pauses"), v: fmt.num(m.pauses),
    hint: m.long_pauses ? t("stats.longPauses", { n: fmt.num(m.long_pauses) }) : t("stats.noLong"), warn: (m.long_pauses ?? 0) > 1 });
  items.push({ k: t("stats.length"), v: t("stats.words", { n: fmt.num(m.words) }),
    hint: m.duration_seconds ? t("stats.seconds", { n: fmt.num(Math.round(m.duration_seconds)) }) : undefined });
  return (
    <section className="spk" aria-labelledby="stats-h">
      <h2 id="stats-h" className="h-sec" style={{ margin: 0 }}>{t("stats.title")}</h2>
      <ul className="spk-row">
        {items.map((x, i) => (
          <li key={i} className={x.warn ? "is-warn" : ""} style={{ ["--i" as string]: i }}>
            <span className="spk-k">{x.k}</span>
            <b className="num">{x.v}</b>
            {x.hint && <span className="spk-hint">{x.hint}</span>}
          </li>
        ))}
      </ul>
      <p className="subtle spk-note">{t("stats.note")}</p>
    </section>
  );
}

function Spark({ values, tone }: { values: number[]; tone: string }) {
  const W = 120, H = 34, pad = 3;
  if (values.length < 2) return <svg className="spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" />;
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pts = values.map((v, i) => [pad + (i / (values.length - 1)) * (W - pad * 2), H - pad - ((v - lo) / span) * (H - pad * 2)]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg className={`spark tone-${tone}`} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path d={d} pathLength={1} />
      <circle cx={lx} cy={ly} r={3} />
    </svg>
  );
}

/** Insights: pace, fillers and long pauses across the last recorded answers. Lower is better for the last two. */
export function SpeakingTrend({ points }: { points: { wpm: number | null; fillers_per_min: number | null; long_pauses: number | null }[] }) {
  const { t, fmt } = useI18n();
  const rows: { key: Key; vals: number[]; unit: (n: number) => string; tone: string; lowerBetter: boolean }[] = [
    { key: "stats.pace", vals: points.map((p) => p.wpm).filter((v): v is number => v != null), unit: (n) => t("stats.wpm", { n: fmt.num(Math.round(n)) }), tone: "violet", lowerBetter: false },
    { key: "stats.fillers", vals: points.map((p) => p.fillers_per_min).filter((v): v is number => v != null), unit: (n) => t("stats.perMin", { n: fmt.num(Math.round(n * 10) / 10) }), tone: "coral", lowerBetter: true },
    { key: "trend.longPauses", vals: points.map((p) => p.long_pauses).filter((v): v is number => v != null), unit: (n) => fmt.num(n), tone: "peach", lowerBetter: true },
  ];
  return (
    <ul className="trend">
      {rows.filter((r) => r.vals.length > 0).map((r) => {
        const last = r.vals[r.vals.length - 1], first = r.vals[0];
        const better = r.vals.length > 1 && (r.lowerBetter ? last < first : last > first && last <= 175);
        return (
          <li key={r.key}>
            <span className="spk-k">{t(r.key)}</span>
            <b className="num">{r.unit(last)}</b>
            <Spark values={r.vals} tone={r.tone} />
            <span className="spk-hint">{r.vals.length < 2 ? t("trend.one") : better ? t("trend.better") : t("trend.steady", { n: fmt.num(r.vals.length) })}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Shown when feedback was turned into flashcards automatically. */
export function AutoCardsNote({ n }: { n?: number }) {
  const { t, fmt } = useI18n();
  if (!n) return null;
  return (
    <p className="autocards"><Layers aria-hidden="true" />
      <span>{t("autocards.added", { n: fmt.num(n) })}</span>
      <Link to="/app/vocabulary#flashcards">{t("autocards.review")}</Link>
    </p>
  );
}
