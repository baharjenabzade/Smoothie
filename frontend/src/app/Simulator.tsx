import { BookOpen, Check, Clock, Headphones, Info, Lock, PenLine, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState, PageHeader, PageSkeleton } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { SimPaper, SimSkill } from "../lib/types";
import "../styles/writing.css";

const SKILLS: SimSkill[] = ["listening", "reading", "writing"];
const ICON: Record<SimSkill, typeof BookOpen> = { listening: Headphones, reading: BookOpen, writing: PenLine };

/**
 * The exam simulator catalogue: the free tests first, then every Cambridge IELTS book (newest first) with its four
 * tests. A test opens its own page, where the learner picks the full test or one skill in practice or exam mode.
 */
export default function Simulator() {
  const { t, fmt } = useI18n();
  useDocumentTitle(t("nav.simulator"));
  const q = useQuery(() => api.simPapers(), []);
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <PageSkeleton />;

  const { items, premium } = q.data;
  const free = items.filter((p) => p.free);
  const books = new Map<number, SimPaper[]>();
  for (const p of items) if (p.series === "cambridge" && p.book) books.set(p.book, [...(books.get(p.book) ?? []), p]);
  const shelf = [...books.entries()].sort((a, b) => b[0] - a[0]);
  const cambridge = items.filter((p) => p.series === "cambridge");
  const ready = cambridge.filter((p) => p.status !== "soon").length;
  // books with at least one test to open come first, in full; the rest wait together in one compact row
  const stocked = shelf.filter(([, tests]) => tests.some((p) => p.status !== "soon"));
  const waiting = shelf.filter(([, tests]) => tests.every((p) => p.status === "soon"));

  return (
    <>
      <PageHeader art="computer" title={t("nav.simulator")} sub={t("sim.sub")} />

      <h2 className="sim-h">{t("sim.free")}</h2>
      <ul className="sim-free">
        {free.map((p) => (
          <li key={p.id}>
            <Link to={`/app/simulator/${p.id}`} className={`panel sim-feature is-${p.status}`}>
              <span className="sim-tag">{t("sim.freeTag")}</span>
              <b>{p.title}</b>
              <span className="subtle">{p.status === "soon" ? t("sim.soon") : t("sim.fullOrSkill")}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="sim-shelf-head">
        <div>
          <h2 className="sim-h">{t("sim.cambridge")}</h2>
          <p className="muted">{t("sim.cambridgeSub", { n: ready })}</p>
        </div>
        {!premium && <Link to="/app/plans" className="btn btn-primary btn-sm"><Sparkles aria-hidden="true" />{t("sim.unlock")}</Link>}
      </div>
      {cambridge.length > 0 && (
        <div className="sim-progress">
          <span className="num">{t("sim.progress", { n: ready, total: cambridge.length })}</span>
          <span className="sim-progress-bar" role="progressbar" aria-label={t("sim.progress", { n: ready, total: cambridge.length })}
            aria-valuemin={0} aria-valuemax={cambridge.length} aria-valuenow={ready}>
            <span style={{ inlineSize: `${(ready / cambridge.length) * 100}%` }} />
          </span>
        </div>
      )}

      {stocked.length > 0 && (
        <ul className="sim-shelf">
          {stocked.map(([book, tests], i) => (
            <li key={book} className="panel sim-book" style={{ ["--i" as string]: i }}>
              <span className="sim-spine" aria-hidden="true">{fmt.num(book)}</span>
              <div className="sim-book-body">
                <h3>{t("sim.book", { n: book })}</h3>
                <ul className="sim-tests">
                  {tests.map((p) => {
                    const best = Math.max(...Object.values(p.sections).map((s) => s?.best_band ?? 0));
                    const label = t("sim.test", { n: p.number });
                    if (p.status === "soon") {
                      return <li key={p.id}><span className="sim-test is-soon" title={t("sim.soon")}>{label}<Clock aria-hidden="true" /></span></li>;
                    }
                    const has = SKILLS.filter((k) => p.sections[k]);
                    return (
                      <li key={p.id}>
                        <Link to={p.status === "locked" ? "/app/plans" : `/app/simulator/${p.id}`} state={p.status === "locked" ? { why: "premium_required" } : undefined} className={`sim-test is-${p.status}`}
                          aria-label={`${p.title} · ${has.map((k) => t(`sim.skill.${k}`)).join("، ")}${p.status === "locked" ? ` · ${t("sim.locked")}` : ""}`}>
                          <span className="sim-test-top">
                            {label}
                            {p.status === "locked" ? <Lock aria-hidden="true" /> : best > 0 ? <><Check aria-hidden="true" /><span className="num">{fmt.band(best)}</span></> : null}
                            {p.free && <span className="sim-tag">{t("sim.freeTag")}</span>}
                          </span>
                          <span className="sim-skills" aria-hidden="true">
                            {SKILLS.map((k) => { const I = ICON[k]; return <I key={k} className={`sim-${k}${p.sections[k] ? "" : " is-missing"}`} />; })}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
          ))}
        </ul>
      )}

      {waiting.length > 0 && (
        <section className="sim-waiting" aria-labelledby="sim-waiting-h">
          <h3 id="sim-waiting-h"><Clock aria-hidden="true" />{t("sim.onTheWay")}</h3>
          <p className="subtle">{t("sim.onTheWaySub")}</p>
          <ul>
            {waiting.map(([book]) => (
              <li key={book} title={t("sim.book", { n: book })}><span className="sr-only">{t("sim.book", { n: book })}</span><span aria-hidden="true">{fmt.num(book)}</span></li>
            ))}
          </ul>
        </section>
      )}
      <p className="subtle sim-note"><Info aria-hidden="true" />{t("sim.disclaimer")}</p>
    </>
  );
}
