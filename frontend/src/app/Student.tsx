import { ArrowLeft, ArrowRight, Check, CircleAlert, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { BandChart } from "../components/BandChart";
import { CriteriaBoard } from "../components/CriteriaBoard";
import { SpeakingStats } from "../components/AnswerProgress";
import { SkillBoard } from "../components/SkillBoard";
import { NoteEditor, type Quote } from "../components/TeacherNotes";
import { ErrorState, Meter, PageHeader, PageSkeleton } from "../components/ui";
import { WritingFeedback } from "../components/WritingFeedback";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { nextOpen, openWork } from "../lib/review";
import type { AnswerOut, StudentProfile, StudentWork } from "../lib/types";
import { MockReport } from "./MockTest";
import { TaskPrompt } from "./Writing";
import "../styles/student.css";

const LINES = ["speaking", "writing", "reading", "listening", "mock"] as const;
type Lens = (typeof LINES)[number];
const workLink = (uid: number, w: { kind: string; id: number }) => `/app/studio/student/${uid}/${w.kind}/${w.id}`;

function Back({ to, label }: { to: string; label: string }) {
  return <Link to={to} className="btn btn-quiet btn-sm" style={{ marginBottom: 12, marginInlineStart: -12 }}><ArrowLeft className="flip" aria-hidden="true" />{label}</Link>;
}

/** Admins only: one student's progress, recurring mistakes and work, with the teacher's comments. */
export default function Student() {
  const { user } = useAuth();
  const { uid, kind, id } = useParams();
  if (!user?.is_admin) return <Navigate to="/app" replace />;
  return kind ? <Work key={`${kind}-${id}`} uid={Number(uid)} kind={kind} id={Number(id)} /> : <Profile uid={Number(uid)} />;
}

function useLensName() {
  const { t } = useI18n();
  return (k: Lens) => (k === "mock" ? t("mock.title") : t(`sim.skill.${k}` as Key));
}

function Profile({ uid }: { uid: number }) {
  const { t, fmt } = useI18n();
  const q = useQuery(() => api.student(uid), [uid]);
  const [lens, setLens] = useState<Lens | null>(null);  // the skill the whole page shows; null = all of them
  const name = useLensName();
  useDocumentTitle(q.data?.member.name ?? t("student.title"));
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <PageSkeleton />;
  const d = q.data;
  const facts = [
    t("student.target", { band: fmt.band(d.target) }),
    d.exam_date && t("student.exam", { date: fmt.dateLong(d.exam_date) }),
    d.level && t("student.level", { level: d.level }),
    t("student.joined", { date: fmt.dateLong(d.member.created_at) }),
  ].filter(Boolean);
  const next = nextOpen(d.work, d.notes);
  const pick = (k: Lens) => setLens(lens === k ? null : k);
  const quotes = d.patterns.flatMap((p) => p.examples).filter((e) => !lens || e.source === lens).map((e) => ({ from: e.original, to: e.correction }));
  return (
    <>
      <Back to="/app/studio?tab=members" label={t("studio.tabs.members")} />
      <PageHeader title={d.member.name} sub={facts.join(" · ")} actions={next && (
        <div className="tp-next">
          <Link className="btn btn-primary" to={workLink(uid, next)}>{t("student.start")}<ArrowRight className="flip" aria-hidden="true" /></Link>
          <span className="subtle">{t("student.left", { n: openWork(d.work, d.notes).length })}</span>
        </div>
      )} />
      <p className="subtle tp-mail"><bdi dir="ltr">{d.member.email}</bdi></p>

      <SkillBoard d={d} picked={lens === "mock" ? null : lens} onPick={pick} />
      <div className="seg tp-lens" role="group" aria-label={t("student.show")}>
        <button type="button" aria-pressed={!lens} onClick={() => setLens(null)}>{t("student.all")}</button>
        {LINES.filter((k) => k === lens || d.growth[k].length).map((k) => <button key={k} type="button" aria-pressed={lens === k} onClick={() => pick(k)}>{name(k)}</button>)}
      </div>

      <div className="tp">
        <div className="tp-main">
          <Growth d={d} lens={lens} />
          <Lists key={lens ?? "all"} d={d} uid={uid} lens={lens} />
        </div>
        <aside className="panel tp-side">
          <h2 className="h-sec">{t("student.notes")}</h2>
          <NoteEditor key={uid} uid={uid} notes={d.notes} onChange={q.reload} about quotes={quotes} />
        </aside>
      </div>
    </>
  );
}

function Growth({ d, lens }: { d: StudentProfile; lens: Lens | null }) {
  const { t } = useI18n();
  const name = useLensName();
  const line = lens ?? LINES.reduce((a, b) => (d.growth[b].length > d.growth[a].length ? b : a));  // all skills: the one practised most
  if (!d.growth[line].length) return <p className="muted">{t("student.noGrowth")}</p>;
  return (
    <section className="panel">
      <BandChart key={line} title={t("student.growthOf", { skill: name(line) })} target={d.target} series={d.growth[line].map((p, i) => ({ ...p, answer_id: i }))} />
    </section>
  );
}

function Lists({ d, uid, lens }: { d: StudentProfile; uid: number; lens: Lens | null }) {
  const { t, fmt } = useI18n();
  const name = useLensName();
  const [tab, setTab] = useState<"work" | "mistakes" | "criteria">("work");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [all, setAll] = useState(false);
  const has = (s: Lens) => !lens || lens === s;

  const work = d.work.filter((w) => has((w.skill ?? w.kind) as Lens));
  const open = openWork(work, d.notes);
  const rows = onlyOpen ? open : work;
  const patterns = d.patterns.map((p) => ({ ...p, count: lens ? p.sources?.[lens as "speaking" | "writing"] ?? 0 : p.count, examples: p.examples.filter((e) => !lens || e.source === lens) }))
    .filter((p) => p.count > 0).sort((a, b) => b.count - a.count);
  const qtypes = d.question_types.filter((x) => has(x.skill)).sort((a, b) => a.accuracy - b.accuracy);
  const criteria: [string, number][] = [
    ...(d.criteria && has("speaking") ? (["fluency_coherence", "lexical_resource", "grammar"] as const).map((c): [string, number] => [`${name("speaking")} · ${t(`crit.short.${c}` as Key)}`, d.criteria![c]]) : []),
    ...(d.writing_criteria && has("writing") ? (["task_response", "coherence_cohesion", "lexical_resource", "grammar"] as const).map((c): [string, number] =>
      [`${name("writing")} · ${t((c === "task_response" ? "insights.wcrit.task" : `wcrit.${c}`) as Key)}`, d.writing_criteria![c]]) : []),
  ];
  const most = patterns[0]?.count ?? 1;

  return (
    <section>
      <div className="row-between tp-tabs">
        <div className="seg" role="group" aria-label={t("student.show")}>
          {([["work", work.length], ["mistakes", patterns.length + qtypes.length], ["criteria", criteria.length]] as const).map(([k, n]) => (n > 0 || k === "work") && (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{t(`student.tab.${k}`)}{k === "work" && <span className="tp-n num">{fmt.num(n)}</span>}</button>
          ))}
        </div>
        {tab === "work" && work.length > 0 && <button type="button" className="chip" aria-pressed={onlyOpen} onClick={() => setOnlyOpen(!onlyOpen)}>{t("student.onlyOpen")}<span className="num">{fmt.num(open.length)}</span></button>}
      </div>

      {tab === "work" && (!rows.length ? <p className="muted">{t(work.length ? "student.allDone" : "student.noWork")}</p> : (
        <>
          <ul className="hist-list tp-in" key={String(onlyOpen)} style={{ listStyle: "none" }}>
            {rows.slice(0, all ? undefined : 8).map((w, i) => {
              const n = d.notes.filter((x) => x.kind === w.kind && x.page_id === w.id).length;
              return (
                <li key={`${w.kind}-${w.id}`} style={{ ["--i" as string]: Math.min(i, 8) }}>
                  <Link to={workLink(uid, w)} className="tp-row">
                    <span className={`tp-dot${n ? " is-done" : ""}`} aria-hidden="true">{n > 0 && <Check />}</span>
                    <span className="grow">
                      <span className="srow-title">{name((w.skill ?? w.kind) as Lens)}</span>
                      {w.title && <span className="srow-sub swork-title" dir="auto">{w.title}</span>}
                      <span className="srow-sub">{fmt.dateShort(w.created_at)}{n > 0 && <> · {t("student.commented", { n })}</>}</span>
                    </span>
                    <span className="srow-band" aria-label={`${t("band.estimate")} ${fmt.band(w.band)}`}>{fmt.band(w.band)}</span>
                    <ArrowRight className="flip tp-go" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
          {!all && rows.length > 8 && <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 12 }} onClick={() => setAll(true)}>{t("action.viewAll")} ({fmt.num(rows.length)})</button>}
        </>
      ))}

      {tab === "mistakes" && (
        <div className="stack tp-in" style={{ gap: 24 }}>
          {patterns.length > 0 && (
            <div>
              <h3 className="tp-h">{t("insights.patterns")}</h3>
              <ul className="qtypes">
                {patterns.map((p, i) => (
                  <li key={p.category} className="is-weak" style={{ ["--i" as string]: i, ["--acc" as string]: p.count / most }}>
                    <details open={i === 0}>
                      <summary>
                        <span className="qt-name">{t(`gram.${p.category}` as Key).replace(/^./, (c) => c.toUpperCase())}</span>
                        <span className="qt-bar" aria-hidden="true"><i /></span>
                        <span className="qt-score num">{t("insights.times", { n: p.count })}</span>
                      </summary>
                      <ul className="qt-ex">
                        {p.examples.map((ex, j) => (
                          <li key={j}>
                            <p className="en" dir="ltr"><del>{ex.original}</del></p>
                            <p className="en" dir="ltr"><ins>{ex.correction}</ins></p>
                            {ex.writing_answer_id && <Link className="src-tag src-writing" style={{ justifySelf: "start" }} to={`/app/studio/student/${uid}/writing/${ex.writing_answer_id}`}>{name("writing")}</Link>}
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {qtypes.length > 0 && (
            <div>
              <h3 className="tp-h">{t("insights.qtypes")}</h3>
              <ul className="qtypes">
                {qtypes.map((x, i) => (
                  <li key={`${x.skill}-${x.type}`} className={x.accuracy < 0.6 ? "is-weak" : ""} style={{ ["--i" as string]: i, ["--acc" as string]: x.accuracy }}>
                    <details>
                      <summary>
                        <span className="qt-name">{t(`qtype.${x.type}` as Key)} <span className="subtle">· {name(x.skill)}</span></span>
                        <span className="qt-bar" aria-hidden="true"><i /></span>
                        <span className="qt-score num">{t("dash.work.score", { score: fmt.num(x.correct), total: fmt.num(x.total) })}</span>
                      </summary>
                      {x.examples.length ? (
                        <ul className="qt-ex">{x.examples.map((e) => (
                          <li key={`${e.test}-${e.n}`}><p className="en" dir="ltr"><b>{e.n}.</b> {e.question}</p><p className="en" dir="ltr"><del>{e.given || "—"}</del> <ins>{e.answer}</ins></p></li>
                        ))}</ul>
                      ) : <p className="subtle qt-ex">{t("insights.qt.allRight")}</p>}
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {tab === "criteria" && (
        <div className="panel tp-in">
          <h3 className="tp-h">{t("student.criteria")}</h3>
          <div className="crit-table">
            {criteria.map(([label, band]) => (
              <div key={label} className="crit-table-row" style={{ gridTemplateColumns: "minmax(0,1.6fr) minmax(0,2fr) 3.5ch" }}>
                <span>{label}</span><Meter value={band} label={`${label}: ${fmt.band(band)}`} /><b>{fmt.band(band)}</b>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

const quotesOf = (cs: { original: string; corrected: string }[]): Quote[] => cs.map((c) => ({ from: c.original, to: c.corrected }));

function Work({ uid, kind, id }: { uid: number; kind: string; id: number }) {
  const { t, fmt } = useI18n();
  const q = useQuery(() => api.studentWork(uid, kind, id), [uid, kind, id]);
  const p = useQuery(() => api.student(uid), [uid]);  // for their target and what to review next
  const title = kind === "mock" ? t("mock.title") : kind === "test" ? q.data?.test?.title ?? "" : t(`sim.skill.${kind}` as Key);
  useDocumentTitle(title);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, []);
  if (q.error) return <><Back to={`/app/studio/student/${uid}`} label={t("student.title")} /><ErrorState error={q.error} onRetry={q.reload} /></>;
  if (!q.data || (p.loading && !p.data)) return <PageSkeleton />;
  const d = q.data;
  const date = d.session?.created_at ?? d.writing?.created_at ?? d.mock?.finished_at ?? d.test?.created_at;
  const next = p.data && nextOpen(p.data.work, p.data.notes, kind, id);
  const block = (itemId: number, content: ReactNode, quotes: Quote[] = []) => (
    <div key={itemId} className="tp tp-work">
      <div className="tp-main">{content}</div>
      <aside className="panel tp-side">
        <NoteEditor uid={uid} kind={d.kind} itemId={itemId} notes={d.notes.filter((n) => n.item_id === itemId)} quotes={quotes} onChange={() => { q.reload(); p.reload(); }} />
      </aside>
    </div>
  );
  return (
    <>
      <Back to={`/app/studio/student/${uid}`} label={d.student} />
      <PageHeader title={title} sub={date ? fmt.dateLong(date) : undefined}
        actions={next && <Link className="btn btn-secondary" to={workLink(uid, next)}>{t("student.next")}<ArrowRight className="flip" aria-hidden="true" /></Link>} />
      {d.session?.answers.map((a) => block(a.id, <><h2 className="qcard-text en">{a.question.text}</h2><SpeakingAnswer a={a} /></>, quotesOf(a.feedback.corrections)))}
      {d.writing && block(d.writing.id, <>
        {d.writing.prompt && <details className="panel wresult-prompt"><summary>{t("writing.theTask")}</summary><TaskPrompt p={d.writing.prompt} /></details>}
        <WritingFeedback a={d.writing} studentTarget={p.data?.target ?? 7} />
      </>, quotesOf(d.writing.feedback?.corrections ?? []))}
      {d.mock && block(d.mock.id, <MockReport test={d.mock} />)}
      {d.test && block(id, <TestAnswers test={d.test} />, d.test.items.filter((i) => !i.correct && i.given).map((i) => ({ from: `${i.n}. ${i.given}`, to: i.answer })))}
    </>
  );
}

function SpeakingAnswer({ a }: { a: AnswerOut }) {
  const { t } = useI18n();
  const f = a.feedback;
  return (
    <>
      <h3>{t(a.input_mode === "voice" ? "result.transcript" : "student.answer")}</h3>
      <p className="your-answer en">{a.text}</p>
      <CriteriaBoard answer={a} />
      {a.metrics && <SpeakingStats m={a.metrics} />}
      {f.corrections.length > 0 && (
        <section>
          <h3 className="h-sec">{t("result.corrections")}</h3>
          <div className="corrections">
            {f.corrections.map((c, i) => (
              <div key={i} className="corr">
                <div className="corr-line"><span className="corr-k">{t("student.wrote")}</span><p className="en"><del>{c.original}</del></p></div>
                <div className="corr-line"><span className="corr-k">{t("result.better")}</span><p className="en"><ins>{c.corrected}</ins></p></div>
                {c.explanation && <p className="corr-why">{c.explanation}</p>}
              </div>
            ))}
          </div>
        </section>
      )}
      {f.priorities.length > 0 && (
        <section>
          <h3 className="h-sec">{t("result.priorities")}</h3>
          <ul className="bullets fix">{f.priorities.map((s, i) => <li key={i}><CircleAlert aria-hidden="true" />{s}</li>)}</ul>
        </section>
      )}
    </>
  );
}

function TestAnswers({ test }: { test: NonNullable<StudentWork["test"]> }) {
  const { t, fmt } = useI18n();
  const [all, setAll] = useState(false);
  const items = test.items.filter((i) => all || !i.correct);
  return (
    <section className="stack">
      <p><b>{t("band.estimate")} {fmt.band(test.band)}</b> · {t("dash.work.score", { score: fmt.num(test.score), total: fmt.num(test.total) })}</p>
      <div className="seg" role="group" aria-label={t("student.testAnswers")}>
        <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>{t("student.onlyWrong")}</button>
        <button type="button" aria-pressed={all} onClick={() => setAll(true)}>{t("student.allAnswers")}</button>
      </div>
      {!items.length && <p className="muted">{t(test.items.length ? "insights.qt.allRight" : "student.noPaper")}</p>}
      <ul className="studio-list">
        {items.map((i) => (
          <li key={i.n}>
            {i.correct ? <Check size={18} aria-label={t("student.right")} /> : <X size={18} aria-label={t("student.wrong")} />}
            <div className="grow">
              <p className="en"><b>{i.n}.</b> {i.question}</p>
              <p className="en">{i.correct ? i.given : <><del>{i.given || "—"}</del> <ins>{i.answer}</ins></>}</p>
              {!i.correct && i.explain && <p className="subtle en">{i.explain}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
