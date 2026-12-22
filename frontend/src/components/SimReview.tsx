import { Check, ChevronDown, Minus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useCountUp } from "../lib/hooks";
import type { SimMark, SimPart, SimResult } from "../lib/types";

type Filter = "all" | "wrong" | "blank" | "right";
const state = (m: SimMark) => (m.correct ? "right" : m.given ? "wrong" : "blank");

/** The review after a Reading or Listening test: score dial, a map of every question by part, and a card per
 *  question with the candidate's answer, the key and why. Mistakes open by default; right answers fold away. */
export function SimReview({ result, parts, numbers }: { result: SimResult; parts: SimPart[]; numbers: (p: SimPart) => number[] }) {
  const count = { right: 0, wrong: 0, blank: 0 };
  result.items.forEach((m) => count[state(m)]++);
  const [filter, setFilter] = useState<Filter>(count.wrong + count.blank ? "wrong" : "all");
  const [open, setOpen] = useState<Set<number>>(() => new Set(result.items.filter((m) => !m.correct).map((m) => m.n)));
  const [flash, setFlash] = useState<number | null>(null);
  const byN = useMemo(() => new Map(result.items.map((m) => [m.n, m])), [result]);
  const score = useCountUp(result.score) ?? 0;
  const pct = result.total ? result.score / result.total : 0;

  const shown = result.items.filter((m) => filter === "all" || (filter === "wrong" ? !m.correct : state(m) === filter));
  const toggle = (n: number) => setOpen((s) => { const t = new Set(s); t.has(n) ? t.delete(n) : t.add(n); return t; });
  function jump(n: number) {
    const m = byN.get(n);
    if (m && !shown.includes(m)) setFilter("all");
    setOpen((s) => new Set(s).add(n));
    setFlash(n);
    requestAnimationFrame(() => document.getElementById(`xr-q${n}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    window.setTimeout(() => setFlash((f) => (f === n ? null : f)), 1400);
  }
  const tabs: [Filter, string, number][] = [
    ["wrong", "Mistakes", count.wrong + count.blank], ["blank", "Unanswered", count.blank], ["right", "Correct", count.right], ["all", "All", result.items.length]];

  return (
    <div className="xr">
      <section className="xr-hero" aria-label="Your result">
        <div className="xr-dial" style={{ ["--p" as string]: pct }} role="img" aria-label={`${result.score} of ${result.total} correct`}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle className="xr-dial-track" cx="60" cy="60" r="52" />
            <circle className="xr-dial-fill" cx="60" cy="60" r="52" pathLength={100} />
          </svg>
          <div><b>{Math.round(score)}</b><span>of {result.total}</span></div>
        </div>
        <div className="xr-band"><span>Estimated band</span><b>{result.band.toFixed(1)}</b></div>
        <ul className="xr-counts">
          <li className="is-right"><Check aria-hidden="true" /><b>{count.right}</b> correct</li>
          <li className="is-wrong"><X aria-hidden="true" /><b>{count.wrong}</b> wrong</li>
          <li className="is-blank"><Minus aria-hidden="true" /><b>{count.blank}</b> unanswered</li>
        </ul>
      </section>

      <section className="xr-map" aria-label="Questions by part">
        {parts.map((p) => {
          const ns = numbers(p).filter((n) => byN.has(n));
          const ok = ns.filter((n) => byN.get(n)!.correct).length;
          return (
            <div key={p.title} className="xr-part">
              <div className="xr-part-head"><b>{p.title}</b><span>{ok} / {ns.length}</span>
                <i className="xr-part-bar" style={{ ["--p" as string]: ns.length ? ok / ns.length : 0 }} aria-hidden="true" /></div>
              <div className="xr-cells">
                {ns.map((n, i) => {
                  const m = byN.get(n)!;
                  return <button key={n} type="button" className={`xr-cell is-${state(m)}`} style={{ ["--i" as string]: i }}
                    onClick={() => jump(n)} aria-label={`Question ${n}, ${state(m) === "blank" ? "unanswered" : state(m)}`}>{n}</button>;
                })}
              </div>
            </div>
          );
        })}
      </section>

      <div className="xr-tabs" role="tablist" aria-label="Show">
        {tabs.map(([f, label, c]) => (
          <button key={f} type="button" role="tab" aria-selected={filter === f} className="xr-tab" onClick={() => setFilter(f)} disabled={!c && f !== "all"}>
            {label}<span>{c}</span>
          </button>
        ))}
      </div>

      {shown.length === 0
        ? <p className="xr-empty">{filter === "wrong" ? "No mistakes. Every answer is right." : "Nothing here."}</p>
        : <ol className="xr-list">
          {shown.map((m, i) => {
            const s = state(m), isOpen = open.has(m.n);
            return (
              <li key={m.n} id={`xr-q${m.n}`} className={`xr-card is-${s}${flash === m.n ? " is-flash" : ""}`} style={{ ["--i" as string]: Math.min(i, 12) }}>
                <button type="button" className="xr-card-head" aria-expanded={isOpen} onClick={() => toggle(m.n)}>
                  <span className="xr-num">{m.n}</span>
                  <span className="xr-answers">
                    <span className="xr-given">{s === "blank" ? <em>No answer</em> : m.given}</span>
                    {!m.correct && <span className="xr-key"><span className="xr-arrow" aria-hidden="true">→</span><span className="sr-only">Correct answer: </span>{m.answer}</span>}
                  </span>
                  <span className="xr-status">{s === "right" ? <Check aria-label="correct" /> : s === "wrong" ? <X aria-label="wrong" /> : <Minus aria-label="unanswered" />}</span>
                  <ChevronDown className="xr-chev" aria-hidden="true" />
                </button>
                <div className="xr-why" hidden={!isOpen}>
                  {m.correct && <p className="xr-why-key">Answer: <b>{m.answer}</b></p>}
                  <blockquote>{m.explain}</blockquote>
                </div>
              </li>
            );
          })}
        </ol>}
    </div>
  );
}
