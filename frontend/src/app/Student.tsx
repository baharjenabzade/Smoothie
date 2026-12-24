import { ArrowLeft, Check, CircleAlert, MessageSquareText, X } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { BandChart } from "../components/BandChart";
import { CriteriaBoard } from "../components/CriteriaBoard";
import { SpeakingStats } from "../components/AnswerProgress";
import { NoteEditor } from "../components/TeacherNotes";
import { ErrorState, Meter, PageHeader, PageSkeleton } from "../components/ui";
import { WritingFeedback } from "../components/WritingFeedback";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { AnswerOut, StudentProfile, StudentWork } from "../lib/types";
import { MockReport } from "./MockTest";
import { TaskPrompt } from "./Writing";

const SKILLS = ["speaking", "writing", "reading", "listening"] as const;
const LINES = [...SKILLS, "mock"] as const;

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

function Profile({ uid }: { uid: number }) {
  const { t, fmt } = useI18n();
  const q = useQuery(() => api.student(uid), [uid]);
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
  return (
    <>
      <Back to="/app/studio?tab=members" label={t("studio.tabs.members")} />
      <PageHeader title={d.member.name} sub={facts.join(" · ")} />
      <p className="subtle"><bdi dir="ltr">{d.member.email}</bdi></p>

      <div className="studio-cards section-gap">
        {SKILLS.map((s) => (
          <div key={s} className="studio-card is-static">
            <span>{t(`sim.skill.${s}` as Key)}</span>
            <b className="num">{d.skills[s].band == null ? "—" : fmt.band(d.skills[s].band)}</b>
            <span className="subtle">{t(s === "speaking" ? "dash.skill.answers" : s === "writing" ? "dash.skill.essays" : "dash.skill.tests", { n: d.skills[s].count })}</span>
          </div>
        ))}
      </div>

      <Growth d={d} />

      <section className="section-gap">
        <h2 className="h-sec">{t("student.notes")}</h2>
        <NoteEditor uid={uid} notes={d.notes} onChange={q.reload} about />
      </section>

      <section className="section-gap">
        <h2 className="h-sec">{t("student.work")}</h2>
        <p className="muted" style={{ marginBottom: 12 }}>{t("student.workSub")}</p>
        {!d.work.length ? <p className="muted">{t("student.noWork")}</p> : (
          <ul className="hist-list" style={{ listStyle: "none" }}>
            {d.work.map((w) => {
              const n = d.notes.filter((x) => x.kind === w.kind && x.page_id === w.id).length;
              return (
                <li key={`${w.kind}-${w.id}`} className="hist-row">
                  <span className="hist-date">{fmt.dateShort(w.created_at)}</span>
                  <Link to={`/app/studio/student/${uid}/${w.kind}/${w.id}`} className="grow">
                    <div className="srow-title">{w.kind === "mock" ? t("mock.title") : t(`sim.skill.${w.skill ?? w.kind}` as Key)}</div>
                    {w.title && <div className="srow-sub swork-title" dir="auto">{w.title}</div>}
                  </Link>
                  {n > 0 && <span className="chip"><MessageSquareText size={14} aria-hidden="true" /> {t("student.commented", { n })}</span>}
                  <span className="srow-band" aria-label={`${t("band.estimate")} ${fmt.band(w.band)}`}>{fmt.band(w.band)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Mistakes d={d} uid={uid} />
    </>
  );
}

function Growth({ d }: { d: StudentProfile }) {
  const { t } = useI18n();
  const have = LINES.filter((k) => d.growth[k].length);
  const [pick, setPick] = useState<(typeof LINES)[number] | null>(null);
  const line = pick ?? have[0];
  if (!line) return <p className="muted section-gap">{t("student.noGrowth")}</p>;
  return (
    <section className="panel section-gap">
      <div className="seg" role="group" aria-label={t("student.growth")} style={{ marginBottom: 16 }}>
        {have.map((k) => (
          <button key={k} type="button" aria-pressed={line === k} onClick={() => setPick(k)}>{k === "mock" ? t("mock.title") : t(`sim.skill.${k}` as Key)}</button>
        ))}
      </div>
      <BandChart key={line} title={t("student.growth")} target={d.target} series={d.growth[line].map((p, i) => ({ ...p, answer_id: i }))} />
    </section>
  );
}

function Mistakes({ d, uid }: { d: StudentProfile; uid: number }) {
  const { t, fmt } = useI18n();
  const rows: [string, number][] = [
    ...(d.criteria ? (["fluency_coherence", "lexical_resource", "grammar"] as const).map((c): [string, number] => [`${t("sim.skill.speaking")} · ${t(`crit.short.${c}` as Key)}`, d.criteria![c]]) : []),
    ...(d.writing_criteria ? (["task_response", "coherence_cohesion", "lexical_resource", "grammar"] as const).map((c): [string, number] =>
      [`${t("sim.skill.writing")} · ${t((c === "task_response" ? "insights.wcrit.task" : `wcrit.${c}`) as Key)}`, d.writing_criteria![c]]) : []),
  ];
  return (
    <>
      <section className="section-gap">
        <h2 className="h-sec">{t("insights.patterns")}</h2>
        {!d.patterns.length ? <p className="muted">{t("student.noMistakes")}</p> : (
          <div className="patterns">
            {d.patterns.map((p) => (
              <article key={p.category} className="pattern">
                <div className="pattern-head">
                  <h3>{t(`gram.${p.category}` as Key).replace(/^./, (c) => c.toUpperCase())}</h3>
                  <span className="subtle">{t("insights.times", { n: p.count })}</span>
                </div>
                <div className="corrections">
                  {p.examples.map((ex, i) => (
                    <div key={i} className="corr">
                      <div className="corr-line"><span className="corr-k">{t("student.wrote")}</span><p className="en"><del>{ex.original}</del></p>
                        {ex.writing_answer_id && <Link className="src-tag src-writing" to={`/app/studio/student/${uid}/writing/${ex.writing_answer_id}`}>{t("sim.skill.writing")}</Link>}</div>
                      <div className="corr-line"><span className="corr-k">{t("result.better")}</span><p className="en"><ins>{ex.correction}</ins></p></div>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <div className="insights-grid section-gap">
        {rows.length > 0 && (
          <section className="panel">
            <h2 className="h-sec">{t("student.criteria")}</h2>
            <div className="crit-table">
              {rows.map(([label, band]) => (
                <div key={label} className="crit-table-row" style={{ gridTemplateColumns: "minmax(0,1.6fr) minmax(0,2fr) 3.5ch" }}>
                  <span>{label}</span><Meter value={band} label={`${label}: ${fmt.band(band)}`} /><b>{fmt.band(band)}</b>
                </div>
              ))}
            </div>
          </section>
        )}
        {d.question_types.length > 0 && (
          <section className="panel">
            <h2 className="h-sec">{t("insights.qtypes")}</h2>
            <ul className="list-rows" style={{ listStyle: "none", padding: 0 }}>
              {d.question_types.map((x) => (
                <li key={`${x.skill}-${x.type}`} className="row-between" style={{ padding: "8px 0" }}>
                  <span>{t(`qtype.${x.type}` as Key)} <span className="subtle">· {t(`sim.skill.${x.skill}` as Key)}</span></span>
                  <span className="num">{t("dash.work.score", { score: fmt.num(x.correct), total: fmt.num(x.total) })}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

function Work({ uid, kind, id }: { uid: number; kind: string; id: number }) {
  const { t, fmt } = useI18n();
  const q = useQuery(() => api.studentWork(uid, kind, id), [uid, kind, id]);
  const title = kind === "mock" ? t("mock.title") : kind === "test" ? q.data?.test?.title ?? "" : t(`sim.skill.${kind}` as Key);
  useDocumentTitle(title);
  if (q.error) return <><Back to={`/app/studio/student/${uid}`} label={t("student.title")} /><ErrorState error={q.error} onRetry={q.reload} /></>;
  if (!q.data) return <PageSkeleton />;
  const d = q.data;
  const date = d.session?.created_at ?? d.writing?.created_at ?? d.mock?.finished_at ?? d.test?.created_at;
  const editor = (itemId: number) => (
    <div className="panel">
      <NoteEditor uid={uid} kind={d.kind} itemId={itemId} notes={d.notes.filter((n) => n.item_id === itemId)} onChange={q.reload} />
    </div>
  );
  return (
    <>
      <Back to={`/app/studio/student/${uid}`} label={d.student} />
      <PageHeader title={title} sub={date ? fmt.dateLong(date) : undefined} />
      {d.session?.answers.map((a) => (
        <section key={a.id} className="answer-block stack">
          <h2 className="qcard-text en">{a.question.text}</h2>
          <SpeakingAnswer a={a} />
          {editor(a.id)}
        </section>
      ))}
      {d.writing && (
        <div className="stack">
          {d.writing.prompt && <details className="panel wresult-prompt"><summary>{t("writing.theTask")}</summary><TaskPrompt p={d.writing.prompt} /></details>}
          <WritingFeedback a={d.writing} teacher />
          {editor(d.writing.id)}
        </div>
      )}
      {d.mock && <div className="stack"><MockReport test={d.mock} />{editor(d.mock.id)}</div>}
      {d.test && <div className="stack"><TestAnswers test={d.test} />{editor(id)}</div>}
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
