import { ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { HL_KINDS, HighlightedText } from "../components/Highlighter";
import { Illo } from "../components/Illustrations";
import { EmptyState, ErrorState, ObjectHeader, PartTag, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { highlightLines } from "../lib/highlightLines";
import { useI18n, type Key } from "../lib/i18n";
import type { HighlightKind } from "../lib/types";

/** Every model answer the learner has marked up, for quick review: the sentences they marked, by colour, with the whole answer one tap away. */
export default function Highlights() {
  const { t, fmt } = useI18n();
  useDocumentTitle(t("hl.pageTitle"));
  // speaking and writing model answers, newest first
  const q = useQuery(async () => {
    const [speaking, writing] = await Promise.all([api.highlights(), api.writingHighlights()]);
    return [
      ...speaking.map((a) => ({ key: `s${a.answer_id}`, kind: "speaking" as const, text: a.model_answer, title: a.question_text,
        part: a.part, highlights: a.highlights, created_at: a.created_at, to: `/app/history/${a.session_id}#answer-${a.answer_id}` })),
      ...writing.map((a) => ({ key: `w${a.answer_id}`, kind: "writing" as const, text: a.model_answer, title: a.prompt,
        task: a.task, highlights: a.highlights, created_at: a.created_at, to: `/app/writing/answers/${a.answer_id}` })),
    ].sort((x, y) => y.created_at.localeCompare(x.created_at));
  }, []);
  const [kind, setKind] = useState<HighlightKind | "">("");

  const items = useMemo(() => (q.data ?? [])
    .map((a) => ({ ...a, shown: kind ? a.highlights.filter((h) => h.kind === kind) : a.highlights }))
    .filter((a) => a.shown.length), [q.data, kind]);

  return (
    <>
      <ObjectHeader art="pencils" title={t("hl.pageTitle")} sub={t("hl.pageSub")} />
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : !q.data ? (
        <div className="stack"><Skeleton h={160} r={18} /><Skeleton h={160} r={18} /></div>
      ) : q.data.length === 0 ? (
        <EmptyState art={<Illo name="books" size={150} />} title={t("hl.pageTitle")} body={t("hl.empty")}
          action={<Link className="btn btn-primary" to="/app/practice">{t("nav.startPractice")}</Link>} />
      ) : (
        <>
          <div className="hlp-kinds" role="group" aria-label={t("hl.pens")}>
            {(["", ...HL_KINDS] as const).map((k) => {
              const n = q.data!.reduce((sum, a) => sum + a.highlights.filter((h) => !k || h.kind === k).length, 0);
              return (
                <button key={k} type="button" data-kind={k || "all"} aria-pressed={kind === k} disabled={!n} onClick={() => setKind(k)}>
                  <b className="num">{fmt.num(n)}</b>{k ? t(`hl.kind.${k}` as Key) : t("hl.filterAll")}
                </button>
              );
            })}
          </div>
          <ul className="hlp-list">
            {items.map((a, i) => (
              <li key={a.key} className="hlp-card" style={{ ["--i" as string]: Math.min(i, 8) }}>
                <div className="hlp-head">
                  {a.kind === "speaking" ? <PartTag part={a.part} /> : <span className="badge">{t("nav.writing")} · {t("writing.taskN", { n: a.task })}</span>}
                  <span className="subtle">{fmt.dateShort(a.created_at)}</span>
                </div>
                <h2 className="hlp-q en" lang="en">{a.title}</h2>
                <ul className="hlp-lines">
                  {highlightLines(a.text, a.shown).map((l, j) => <li key={j}><HighlightedText text={l.text} highlights={l.highlights} /></li>)}
                </ul>
                <details className="hlp-full">
                  <summary>{t("hl.whole")}</summary>
                  <HighlightedText text={a.text} highlights={a.shown} />
                </details>
                <Link className="model-all" to={a.to}>{t("hl.open")}<ArrowRight className="flip" aria-hidden="true" /></Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
