import { Check, Clock, Info, Lock, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState, PageHeader, PageSkeleton } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { SimPaper } from "../lib/types";
import "../styles/writing.css";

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
  const ready = items.filter((p) => p.series === "cambridge" && p.status !== "soon").length;

  return (
    <>
      <PageHeader title={t("nav.simulator")} sub={t("sim.sub")} />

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

      <ul className="sim-shelf">
        {shelf.map(([book, tests], i) => (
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
                  return (
                    <li key={p.id}>
                      <Link to={`/app/simulator/${p.id}`} className={`sim-test is-${p.status}`}
                        aria-label={`${p.title}${p.status === "locked" ? ` · ${t("sim.locked")}` : ""}`}>
                        {label}
                        {p.status === "locked" ? <Lock aria-hidden="true" /> : best > 0 ? <><Check aria-hidden="true" /><span className="num">{fmt.band(best)}</span></> : null}
                        {p.free && <span className="sim-tag">{t("sim.freeTag")}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </li>
        ))}
      </ul>
      <p className="subtle sim-note"><Info aria-hidden="true" />{t("sim.disclaimer")}</p>
    </>
  );
}
