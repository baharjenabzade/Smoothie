
import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { recView } from "../components/recs";
import { SpeakingTrend } from "../components/AnswerProgress";
import { NoteList } from "../components/TeacherNotes";
import { CoachCard } from "../components/CoachCard";
import { ErrorState, Meter, ObjectHeader, PageSkeleton, StartCards } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { Criterion, WritingCriterion } from "../lib/types";

const CRITS: Criterion[] = ["fluency_coherence", "lexical_resource", "grammar"];
const WCRITS: WritingCriterion[] = ["task_response", "coherence_cohesion", "lexical_resource", "grammar"];

export default function Insights() {
  const { t, fmt } = useI18n();
  useDocumentTitle(t("insights.title"));
  const q = useQuery(() => api.insights(), []);
  const loc = useLocation();
  const notes = useQuery(() => api.teacherNotes(), []);

  useEffect(() => {
    if (!q.data || notes.loading || !loc.hash) return;
    const el = document.getElementById(loc.hash.slice(1));
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    el?.querySelector<HTMLElement>("h3")?.focus();
  }, [q.data, notes.loading, loc.hash]);

  if (q.loading && !q.data) return <PageSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const d = q.data!;

  const teacher = !!notes.data?.length && (
    <section className="section-gap" id="teacher" style={{ scrollMarginTop: 80 }}>
      <h2 className="h-sec">{t("teacher.title")}</h2>
      <NoteList notes={notes.data} about />
    </section>
  );

  const qtypes = d.question_types ?? [];
  if (d.answers === 0 && d.patterns.length === 0 && qtypes.length === 0 && !d.writing_criteria) {
    return (
      <>
        <ObjectHeader art="growth" title={t("insights.title")} sub={t("insights.sub")} />
        {teacher}
        <StartCards title={t("insights.empty.title")} body={t("insights.empty.body")} items={[
          { tone: "sun", label: t("start.speaking"), sub: t("start.speaking.sub"), to: "/app/practice?part=1" },
          { tone: "lilac", label: t("start.writing"), sub: t("start.writing.sub"), to: "/app/writing" },
          { tone: "peach", label: t("start.exam"), sub: t("start.exam.sub"), to: "/app/simulator" },
        ]} />
      </>
    );
  }

  const recs = d.recommendations.map((r) => recView(r, t, fmt.band));

  return (
    <>
      <ObjectHeader art="growth" title={t("insights.title")} sub={t("insights.sub")} />

      {teacher}

      <CoachCard />

      {recs.length > 0 && <section className="section-gap" aria-labelledby="plan-h">
        <h2 className="h-sec" id="plan-h">{t("insights.plan")}</h2>
        <ol className="plan">
          {recs.map((r) => (
            <li key={r.title}>
              <div className="stack" style={{ gap: 6 }}>
                <h3>{r.title}</h3>
                <p className="muted">{r.body}</p>
                {r.tip && <p className="subtle">{r.tip}</p>}
                <div><Link to={r.to} className="btn btn-secondary btn-sm">{r.cta}</Link></div>
              </div>
            </li>
          ))}
        </ol>
      </section>}

      <section className="section-gap" aria-labelledby="pat-h">
        <h2 className="h-sec" id="pat-h">{t("insights.patterns")}</h2>
        {d.patterns.length === 0 ? <p className="muted">{t("insights.patterns.empty")}</p> : (
          <div className="patterns">
            {d.patterns.map((p) => (
              <article key={p.category} id={`gram-${p.category}`} className="pattern" style={{ scrollMarginTop: 80 }}>
                <div className="pattern-head">
                  <h3 tabIndex={-1}>{t(`gram.${p.category}` as Key).replace(/^./, (c) => c.toUpperCase())}</h3>
                  <span className="subtle">{t("insights.times", { n: p.count })}
                    {p.sources && Object.keys(p.sources).length > 1 && <> · {t("insights.split", { s: fmt.num(p.sources.speaking ?? 0), w: fmt.num(p.sources.writing ?? 0) })}</>}</span>
                  <div className="pattern-count" aria-hidden="true">{Array.from({ length: Math.min(p.count, 20) }, (_, i) => <i key={i} />)}</div>
                  <Link className="btn btn-secondary btn-sm pattern-drill" to={`/app/drill?category=${p.category}`}>{t("drill.practise")}</Link>
                </div>
                <div className="corrections">
                  {p.examples.map((ex, i) => (
                    <div key={i} className="corr">
                      <div className="corr-line"><span className="corr-k">{t(ex.source === "writing" ? "insights.youWrote" : "result.youSaid")}</span><p className="en"><del>{ex.original}</del></p>
                        <Link className={`src-tag src-${ex.source ?? "speaking"}`} to={ex.source === "writing" ? `/app/writing/answers/${ex.writing_answer_id}` : `/app/practice`}>{t(ex.source === "writing" ? "sim.skill.writing" : "sim.skill.speaking")}</Link></div>
                      <div className="corr-line"><span className="corr-k">{t("result.better")}</span><p className="en"><ins>{ex.correction}</ins></p></div>
                      {ex.explanation && <p className="corr-why">{ex.explanation}</p>}
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {qtypes.length > 0 && (
        <section className="section-gap" aria-labelledby="qt-h">
          <h2 className="h-sec" id="qt-h">{t("insights.qtypes")}</h2>
          <p className="muted" style={{ marginBottom: 12 }}>{t("insights.qtypes.sub")}</p>
          <ul className="qtypes">
            {qtypes.map((x, i) => (
              <li key={`${x.skill}-${x.type}`} className={x.accuracy < 0.6 ? "is-weak" : ""} style={{ ["--i" as string]: i, ["--acc" as string]: x.accuracy }}>
                <details>
                  <summary>
                    <span className="qt-name">{t(`qtype.${x.type}` as Key)} <span className="subtle">· {t(`sim.skill.${x.skill}` as Key)}</span></span>
                    <span className="qt-bar" aria-hidden="true"><i /></span>
                    <span className="qt-score num">{t("dash.work.score", { score: fmt.num(x.correct), total: fmt.num(x.total) })}</span>
                  </summary>
                  {x.examples.length > 0 ? (
                    <ul className="qt-ex">
                      {x.examples.map((e) => (
                        <li key={`${e.test}-${e.n}`}>
                          <p className="en"><b>{e.n}.</b> {e.question}</p>
                          <p className="en"><span className="corr-k">{t("insights.qt.given")}</span> <del>{e.given || "—"}</del> <span className="corr-k">{t("insights.qt.answer")}</span> <ins>{e.answer}</ins></p>
                          <p className="corr-why en">{e.explain}</p>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="subtle">{t("insights.qt.allRight")}</p>}
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(d.speaking?.length ?? 0) > 0 && (
        <section className="section-gap" aria-labelledby="trend-h">
          <h2 className="h-sec" id="trend-h">{t("trend.title")}</h2>
          <p className="muted" style={{ marginBottom: 12 }}>{t("trend.sub")}</p>
          <SpeakingTrend points={d.speaking!} />
        </section>
      )}

      <div className="insights-grid section-gap">
        {d.writing_criteria && (
          <section className="panel" aria-labelledby="wcrit-h">
            <h2 className="h-sec" id="wcrit-h">{t("insights.wcriteria")}</h2>
            <div className="crit-table">
              {WCRITS.map((c) => (
                <div key={c} className="crit-table-row" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,2fr) 3.5ch" }}>
                  <span>{t((c === "task_response" ? "insights.wcrit.task" : `wcrit.${c}`) as Key)}</span>
                  <Meter value={d.writing_criteria![c]} label={`${t((c === "task_response" ? "insights.wcrit.task" : `wcrit.${c}`) as Key)}: ${fmt.band(d.writing_criteria![c])}`} />
                  <b>{fmt.band(d.writing_criteria![c])}</b>
                </div>
              ))}
            </div>
            <p className="subtle" style={{ marginTop: 12 }}>{t("insights.wcriteria.basis", { n: d.writing_criteria.count })}</p>
          </section>
        )}
        {d.answers > 0 && <section className="panel" aria-labelledby="crit-h">
          <h2 className="h-sec" id="crit-h">{t("insights.criteria")}</h2>
          <div className="crit-table">
            <div className="crit-table-row crit-table-head" aria-hidden="true">
              <span /> <span /> <span style={{ textAlign: "end" }}>{t("insights.criteria.recent")}</span><span style={{ textAlign: "end" }}>{t("insights.criteria.all")}</span>
            </div>
            {CRITS.map((c) => (
              <div key={c} className="crit-table-row">
                <span>{t(`crit.short.${c}` as Key)}</span>
                <Meter value={d.criteria_recent?.[c] ?? 0} label={`${t(`crit.${c}` as Key)}: ${fmt.band(d.criteria_recent?.[c])}`} />
                <b aria-label={`${t("insights.criteria.recent")} ${fmt.band(d.criteria_recent?.[c])}`}>{fmt.band(d.criteria_recent?.[c])}</b>
                <b className="muted" aria-label={`${t("insights.criteria.all")} ${fmt.band(d.criteria_all?.[c])}`}>{fmt.band(d.criteria_all?.[c])}</b>
              </div>
            ))}
            <div className="crit-table-row"><span className="subtle">{t("crit.pronunciation")}</span><span className="subtle">{t("crit.notAssessed")}</span></div>
          </div>
        </section>}
        {d.answers > 0 && <section className="panel" aria-labelledby="parts-h">
          <h2 className="h-sec" id="parts-h">{t("insights.parts")}</h2>
          <div className="crit-table">
            {[1, 2, 3].map((p) => {
              const pd = d.parts[String(p)];
              return (
                <div key={p} className="crit-table-row" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,2fr) 3.5ch" }}>
                  <span>{t("part.label", { n: p })} <span className="subtle">({pd ? t("history.answers", { n: pd.count }) : t("dash.parts.none")})</span></span>
                  <Meter value={pd?.band ?? 0} label={`${t("part.label", { n: p })}: ${fmt.band(pd?.band)}`} />
                  <b>{fmt.band(pd?.band)}</b>
                </div>
              );
            })}
          </div>
          {d.top_topics.length > 0 && (
            <>
              <h3 style={{ fontSize: "var(--fs-md)", marginTop: 24, marginBottom: 8, fontFamily: "var(--font-ui)", fontWeight: 620 }}>{t("insights.topics")}</h3>
              <ul className="list-rows" style={{ listStyle: "none" }}>
                {d.top_topics.map((x) => <li key={x.title} className="row-between" style={{ padding: "8px 0" }}><span>{x.title}</span><span className="subtle num">{fmt.num(x.count)}</span></li>)}
              </ul>
            </>
          )}
        </section>}
      </div>
    </>
  );
}
