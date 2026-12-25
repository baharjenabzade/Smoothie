import { ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { HL_KINDS, HighlightSummary, HighlightedText } from "../components/Highlighter";
import { Illo } from "../components/Illustrations";
import { EmptyState, ErrorState, PageHeader, PartTag, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { HighlightKind } from "../lib/types";

/** Every model answer the learner has marked up, for quick review: filter by colour, or show highlights only. */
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
  const [only, setOnly] = useState(true);

  const items = useMemo(() => (q.data ?? [])
    .map((a) => ({ ...a, shown: kind ? a.highlights.filter((h) => h.kind === kind) : a.highlights }))
    .filter((a) => a.shown.length), [q.data, kind]);

  return (
    <>
      <PageHeader art="bulb" title={t("hl.pageTitle")} sub={t("hl.pageSub")} />
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : !q.data ? (
        <div className="stack"><Skeleton h={160} r={18} /><Skeleton h={160} r={18} /></div>
      ) : q.data.length === 0 ? (
        <EmptyState art={<Illo name="books" size={150} />} title={t("hl.pageTitle")} body={t("hl.empty")}
          action={<Link className="btn btn-primary" to="/app/practice">{t("nav.startPractice")}</Link>} />
      ) : (
        <>
          <div className="hlp-tools">
            <div className="hlp-kinds" role="group" aria-label={t("hl.pens")}>
              <button type="button" className="hl-pen" aria-pressed={kind === ""} onClick={() => setKind("")}>{t("hl.filterAll")}</button>
              {HL_KINDS.map((k) => (
                <button key={k} type="button" className="hl-pen" aria-pressed={kind === k} onClick={() => setKind(kind === k ? "" : k)}>
                  <span className={`hl-swatch hl-${k}`} aria-hidden="true" />{t(`hl.kind.${k}` as Key)}
                </button>
              ))}
            </div>
            <label className="hl-only"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />{t("hl.onlyHighlights")}</label>
          </div>
          <ul className="hlp-list">
            {items.map((a, i) => (
              <li key={a.key} className="hlp-card" style={{ ["--i" as string]: Math.min(i, 8) }}>
                <div className="hlp-head">
                  {a.kind === "speaking" ? <PartTag part={a.part} /> : <span className="badge">{t("nav.writing")} · {t("writing.taskN", { n: a.task })}</span>}
                  <span className="subtle">{fmt.dateShort(a.created_at)} · {t("hl.count", { n: fmt.num(a.shown.length) })}</span>
                </div>
                <h2 className="hlp-q en">{a.title}</h2>
                <HighlightedText text={a.text} highlights={a.shown} onlyMarks={only} />
                <HighlightSummary text={a.text} highlights={a.shown} />
                <Link className="model-all" to={a.to}>{t("hl.open")}<ArrowRight className="flip" aria-hidden="true" /></Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
