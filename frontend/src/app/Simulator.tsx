import { ArrowLeft, BookOpen, Check, Clock, Headphones, Info, Lock, PenLine, Sparkles } from "lucide-react";
import type { PointerEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ErrorState, PageSkeleton } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { SimPaper, SimSkill } from "../lib/types";
import "../styles/writing.css";

const SKILLS: SimSkill[] = ["listening", "reading", "writing"];
const ICON: Record<SimSkill, typeof BookOpen> = { listening: Headphones, reading: BookOpen, writing: PenLine };

const BLEND = ["#9a8af3", "#c9aef6", "#f9b0c3", "#f79a88", "#ffc893"]; // the shelf runs through these, first book to last

/** Colour of the book at `at` (0 = first on the shelf, 1 = last). */
function blend(at: number) {
  const x = at * (BLEND.length - 1), i = Math.min(Math.floor(x), BLEND.length - 2);
  return `color-mix(in oklab, ${BLEND[i + 1]} ${Math.round((x - i) * 100)}%, ${BLEND[i]})`;
}

/** The open book leans a little toward the mouse. */
function lean(e: PointerEvent<HTMLButtonElement>) {
  const el = e.currentTarget;
  if (e.pointerType !== "mouse" || el.getAttribute("aria-pressed") !== "true") return;
  const b = el.getBoundingClientRect();
  el.style.setProperty("--ry", `${((e.clientX - b.left) / b.width - 0.5) * 14}deg`);
  el.style.setProperty("--rx", `${(0.5 - (e.clientY - b.top) / b.height) * 12}deg`);
}

/**
 * The exam simulator catalogue: the free tests in the header, then a shelf with every Cambridge IELTS book (newest first).
 * Picking a book shows its four tests; the choice is in the address, so Back returns to the same book. A test opens its own page, where the learner picks the full test or one skill in practice or exam mode.
 */
export default function Simulator() {
  const { t, fmt } = useI18n();
  useDocumentTitle(t("nav.simulator"));
  const [sp, setSp] = useSearchParams();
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
  const stocked = (tests: SimPaper[]) => tests.some((p) => p.status !== "soon");
  const onShelf = shelf.filter(([, tests]) => stocked(tests));
  const colour = (book: number) => blend(onShelf.findIndex(([b]) => b === book) / Math.max(1, onShelf.length - 1));
  const half = Math.ceil(onShelf.length / 2);
  const soon = shelf.filter(([, tests]) => !stocked(tests)).reverse(); // not on the shelf yet, named in one line under it
  const open = shelf.find(([book, tests]) => String(book) === sp.get("book") && stocked(tests)) ?? onShelf[0];

  return (
    <>
      <header className="pic-hero scene-hero">
        <div className="pic-hero-text">
          <h1>{t("nav.simulator")}</h1>
          <p>{t("sim.sub")}</p>
          {free.length > 0 && (
            <div className="exam-free">
              <h2>{t("sim.free")}</h2>
              <ul>
                {free.map((p) => (
                  <li key={p.id}>
                    <Link to={`/app/simulator/${p.id}`}><span dir="ltr" lang="en">{p.title}</span>{p.status === "soon" ? <small>{t("sim.soon")}</small> : <ArrowLeft aria-hidden="true" />}</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <img src="/hero/exam.webp" width={1720} height={995} alt="" decoding="async" />
      </header>

      <div className="sim-shelf-head">
        <div>
          <h2 className="sim-h">{t("sim.cambridge")}</h2>
          <p className="muted">{t("sim.cambridgeSub", { n: ready })}</p>
        </div>
        {!premium && <Link to="/app/plans" className="btn btn-primary btn-sm"><Sparkles aria-hidden="true" />{t("sim.unlock")}</Link>}
      </div>

      {/* two rows: side by side on wide screens, one shelf each on phones */}
      <div className="bookcase" style={{ ["--n" as string]: onShelf.length, ["--half" as string]: half }}>
        {[onShelf.slice(0, half), onShelf.slice(half)].map((row, r) => (
          <ul key={r} className="book-row">
            {row.map(([book]) => (
              <li key={book} style={{ ["--bk" as string]: colour(book) }}>
                <button type="button" className="spine" aria-pressed={open?.[0] === book} aria-controls="book-tests" aria-label={t("sim.book", { n: book })}
                  onPointerMove={lean} onPointerLeave={(e) => e.currentTarget.removeAttribute("style")}
                  onClick={() => {
                    setSp({ book: String(book) }, { replace: true, preventScrollReset: true });
                    document.getElementById("book-tests")?.scrollIntoView({ block: "nearest" }); // on phones the tests are below the shelves
                  }}>
                  <span className="book-tilt" aria-hidden="true">
                    <span className="book-3d">
                      <span className="book-face book-back"><span className="spine-name" lang="en">IELTS</span><span className="spine-no">{fmt.num(book)}</span></span>
                      <span className="book-face book-cover" lang="en" dir="ltr">
                        <span>Cambridge<br />IELTS</span>
                        <span className="spine-no">{fmt.num(book)}</span>
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ))}
      </div>
      {soon.length > 0 && (
        <p className="shelf-soon">{t("sim.soonBooks", { list: soon.map(([book]) => fmt.num(book)).join(t("sim.comma")) })}</p>
      )}

      {open && (
        <section id="book-tests" className="book-tests" style={{ ["--bk" as string]: colour(open[0]) }} aria-labelledby="book-tests-h">
          <h3 id="book-tests-h">{t("sim.book", { n: open[0] })}</h3>
          <ul>
            {open[1].map((p) => {
              const best = Math.max(...Object.values(p.sections).map((s) => s?.best_band ?? 0));
              const label = t("sim.test", { n: p.number });
              if (p.status === "soon") {
                return <li key={p.id}><div className="book-test is-soon"><b>{label}</b><span>{t("sim.soon")}</span><Clock aria-hidden="true" /></div></li>;
              }
              const has = SKILLS.filter((k) => p.sections[k]);
              const locked = p.status === "locked";
              return (
                <li key={p.id}>
                  <Link to={locked ? "/app/plans" : `/app/simulator/${p.id}`} state={locked ? { why: "premium_required" } : undefined} className="book-test"
                    aria-label={`${p.title} · ${has.map((k) => t(`sim.skill.${k}`)).join("، ")}${locked ? ` · ${t("sim.locked")}` : ""}`}>
                    <span className="book-test-top">
                      <b>{label}</b>
                      {p.free && <span className="sim-tag">{t("sim.freeTag")}</span>}
                      {!locked && best > 0 && <span className="book-test-best num"><Check aria-hidden="true" />{fmt.band(best)}</span>}
                    </span>
                    <span className="book-test-skills" aria-hidden="true">
                      {has.map((k) => { const I = ICON[k]; return <span key={k} className={`sim-${k}`}><I />{t(`sim.skill.${k}`)}</span>; })}
                    </span>
                    {locked ? <Lock className="book-test-go" aria-hidden="true" /> : <ArrowLeft className="book-test-go is-arrow" aria-hidden="true" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <p className="subtle sim-note"><Info aria-hidden="true" />{t("sim.disclaimer")}</p>
    </>
  );
}
