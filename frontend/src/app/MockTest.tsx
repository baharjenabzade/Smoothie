import { ArrowRight, Check, CircleAlert, ClipboardCheck, Mic, Square, Timer as TimerIcon, Trash2, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AutoCardsNote, SpeakingStats } from "../components/AnswerProgress";
import { ConfirmDialog, EmptyState, ErrorState, Meter, PageHeader, PageSkeleton, useToast } from "../components/ui";
import { Bars, fmtClock } from "../components/VoiceRecorder";
import { NoteList } from "../components/TeacherNotes";
import { api, ApiError } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { recordingSupported, useRecorder, type PauseStats } from "../lib/recorder";
import { speak, stopSpeaking, ttsSupported } from "../lib/speech";
import type { MockDetail, MockQuestion } from "../lib/types";

/*
 * Full mock speaking test, one sitting, voice only:
 * Part 1 (4 short questions) → Part 2 (cue card: 1 minute to prepare, up to 2 minutes to talk) → Part 3 (3 discussion questions).
 * The examiner's voice asks each question; recording starts when it finishes. No feedback until the end,
 * then the whole test is graded at once. Recordings stay in this tab until they are sent, and are not stored.
 */

const SAMPLE_RATE = 12000; // keeps a whole test small enough to grade in one request
const PREP_SECONDS = 60;
type Clip = { blob: Blob; seconds: number; pauses: PauseStats };
type Phase = "intro" | "ask" | "prep" | "answer";

const PART_INTRO: Record<number, Key> = { 1: "mock.part1.intro", 2: "mock.part2.intro", 3: "mock.part3.intro" };

/** One recorded answer. Starts recording on mount, reports the clip when stopped or out of time. */
function AnswerRecorder({ maxSeconds, onDone }: { maxSeconds: number; onDone: (c: Clip) => void }) {
  const { t, fmt } = useI18n();
  const r = useRecorder(maxSeconds, { wav: true, sampleRate: SAMPLE_RATE });
  const sent = useRef(false);
  useEffect(() => { r.start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (r.state === "done" && r.blob && !sent.current) {
      sent.current = true;
      onDone({ blob: r.blob, seconds: r.elapsed, pauses: { ...r.pauses.current } });
    }
  }, [r.state, r.blob]); // eslint-disable-line react-hooks/exhaustive-deps

  if (r.state === "denied") return <div className="alert alert-error" role="alert">{t("rec.denied")}</div>;
  if (r.state === "error") return <div className="alert alert-error" role="alert">{t("error.generic")}</div>;
  const left = Math.max(0, maxSeconds - r.elapsed);
  return (
    <div className="mk-rec">
      <div className="mk-rec-top">
        <span className="rec-status" aria-live="polite">
          {r.state === "recording" ? <><span className="rec-dot" />{t("rec.recording")}</>
            : r.state === "processing" ? t("rec.processing") : t("rec.permission")}
        </span>
        <span className="mk-left num" aria-label={t("mock.timeLeft")}>{fmtClock(left, fmt.num)}</span>
      </div>
      <Bars level={r.level} active={r.state === "recording"} />
      <span className="mk-time-bar" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, r.elapsed / maxSeconds)})` }} /></span>
      <button type="button" className="btn btn-primary btn-lg" onClick={r.stop} disabled={r.state !== "recording"}>
        <Square />{t("mock.doneAnswering")}
      </button>
    </div>
  );
}

function PrepTimer({ onDone }: { onDone: () => void }) {
  const { t, fmt } = useI18n();
  const [left, setLeft] = useState(PREP_SECONDS);
  useEffect(() => {
    if (left <= 0) { onDone(); return; }
    const id = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(id);
  }, [left, onDone]);
  return (
    <div className="mk-prep">
      <div className="mk-rec-top">
        <span className="rec-status"><TimerIcon aria-hidden="true" />{t("mock.preparing")}</span>
        <b className="mk-left num">{fmtClock(left, fmt.num)}</b>
      </div>
      <span className="mk-time-bar is-prep" aria-hidden="true"><i style={{ transform: `scaleX(${1 - left / PREP_SECONDS})` }} /></span>
      <label className="mk-notes">
        <span className="subtle">{t("mock.notes")}</span>
        <textarea className="textarea en" rows={5} lang="en" dir="ltr" placeholder={t("mock.notesHint")} />
      </label>
      <button type="button" className="btn btn-primary" onClick={onDone}><Mic />{t("mock.startTalking")}</button>
    </div>
  );
}

function Runner({ test, onFinished }: { test: MockDetail; onFinished: (t: MockDetail) => void }) {
  const { t, lang, fmt, errorText } = useI18n();
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>("intro");
  const [clips, setClips] = useState<Clip[]>([]);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const q: MockQuestion | undefined = test.questions[idx];
  const total = test.questions.length;
  const finished = clips.length === total;

  // keep the learner from losing a test half way by closing the tab
  useEffect(() => {
    if (finished) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [finished]);
  useEffect(() => () => stopSpeaking(), []);

  const ask = useCallback((question: MockQuestion) => {
    setPhase("ask");
    const next: Phase = question.part === 2 ? "prep" : "answer";
    const script = question.part === 2
      ? `${question.text} You should say: ${question.cue_points.join(". ")}. You have one minute to prepare.`
      : question.text;
    if (!ttsSupported()) { setTimeout(() => setPhase(next), 1200); return; }
    stopSpeaking();
    speak(script, { rate: 0.95, onEnd: () => setTimeout(() => setPhase(next), 350) });
  }, []);

  // a new part opens with a short introduction screen; later questions in the same part are asked straight away
  useEffect(() => {
    if (!q || finished) return;
    const prev = test.questions[idx - 1];
    if (!prev || prev.part !== q.part) setPhase("intro");
    else ask(q);
  }, [idx]); // eslint-disable-line react-hooks/exhaustive-deps

  function startPart() {
    if (!q) return;
    if (ttsSupported()) speak(t(PART_INTRO[q.part]), { rate: 0.95, onEnd: () => ask(q) });
    else ask(q);
  }

  function saveClip(c: Clip) {
    setClips((cs) => [...cs, c]);
    if (q?.part === 2 && ttsSupported()) speak("Thank you.", { rate: 0.95 });
    setIdx((i) => i + 1);
  }

  async function submit() {
    setSending(true); setErr(null);
    const f = new FormData();
    clips.forEach((c, i) => f.append(`audio_${i}`, c.blob, `answer-${i + 1}.wav`));
    f.append("stats", JSON.stringify(clips.map((c) => ({
      duration_seconds: Math.round(c.seconds * 10) / 10, pauses: c.pauses.pauses, long_pauses: c.pauses.longPauses }))));
    f.append("feedback_language", lang);
    try { onFinished(await api.submitMock(test.id, f)); }
    catch (e) { setErr(e); } finally { setSending(false); }
  }

  useEffect(() => { if (finished && !sending && err === null) submit(); }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  if (finished) {
    return (
      <section className="mk-stage mk-grading" aria-live="polite">
        {err === null ? (
          <>
            <span className="blend-dots" aria-hidden="true"><i /><i /><i /></span>
            <h2>{t("mock.grading")}</h2>
            <p className="muted">{t("mock.gradingSub")}</p>
          </>
        ) : (
          <>
            <CircleAlert className="mk-err-icon" aria-hidden="true" />
            <h2>{t("mock.gradeFailed")}</h2>
            <p className="muted">{errorText(err)}</p>
            <button type="button" className="btn btn-primary" onClick={submit} disabled={sending}>
              {sending && <span className="spinner" aria-hidden="true" />}{t("action.retry")}
            </button>
          </>
        )}
      </section>
    );
  }
  if (!q) return null;
  const maxSeconds = test.max_seconds[String(q.part) as "1" | "2" | "3"];

  return (
    <section className="mk-stage" aria-labelledby="mk-q">
      <ol className="mk-steps" aria-label={t("mock.progress", { n: fmt.num(idx + 1), total: fmt.num(total) })}>
        {test.questions.map((x, i) => (
          <li key={i} className={`part-${x.part} ${i < idx ? "is-done" : i === idx ? "is-now" : ""}`} />
        ))}
      </ol>
      <p className="mk-part">{t("part.label", { n: q.part })} · {t("mock.questionOf", { n: fmt.num(idx + 1), total: fmt.num(total) })}</p>

      {phase === "intro" ? (
        <div className="mk-intro" key={`intro-${q.part}`}>
          <h2 id="mk-q">{t(`mock.part${q.part}.title` as Key)}</h2>
          <p className="muted">{t(PART_INTRO[q.part])}</p>
          <button type="button" className="btn btn-primary btn-lg" onClick={startPart}>{t("mock.begin")}<ArrowRight className="flip" /></button>
        </div>
      ) : (
        <div className="mk-q" key={idx}>
          <h2 id="mk-q" className="en">{q.text}</h2>
          {q.part === 2 && q.cue_points.length > 0 && (
            <div className="cue mk-cue">
              <p className="en muted">{t("practice.cue.youShouldSay")}</p>
              <ul className="en">{q.cue_points.map((c) => <li key={c}>{c}</li>)}</ul>
            </div>
          )}
          {phase === "ask" && (
            <p className="mk-asking"><Volume2 aria-hidden="true" />{t("mock.examinerAsking")}
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => { stopSpeaking(); setPhase(q.part === 2 ? "prep" : "answer"); }}>{t("mock.skipVoice")}</button>
            </p>
          )}
          {phase === "prep" && <PrepTimer onDone={() => { stopSpeaking(); setPhase("answer"); }} />}
          {phase === "answer" && <AnswerRecorder key={`rec-${idx}`} maxSeconds={maxSeconds} onDone={saveClip} />}
        </div>
      )}
    </section>
  );
}

const CRITS = ["fluency_coherence", "lexical_resource", "grammar", "pronunciation"] as const;

export function MockReport({ test }: { test: MockDetail }) {
  const { t, fmt } = useI18n();
  const f = test.feedback!;
  return (
    <div className="mk-report">
      <section className="mk-score" aria-label={t("mock.result")}>
        <div className="mk-overall">
          <span className="subtle">{t("mock.overall")}</span>
          <b className="band">{fmt.band(test.overall_band)}</b>
          <span className="subtle">{test.finished_at ? fmt.dateLong(test.finished_at) : ""}</span>
        </div>
        <ul className="mk-crits">
          {CRITS.map((c, i) => (
            <li key={c} style={{ ["--i" as string]: i }}>
              <div className="mk-crit-top"><span>{t(`crit.${c}` as Key)}</span><b className="num">{fmt.band(f.criteria[c].band)}</b></div>
              <Meter value={f.criteria[c].band} label={`${t(`crit.${c}` as Key)}: ${fmt.band(f.criteria[c].band)}`} />
              <p className="subtle">{f.criteria[c].comment}</p>
            </li>
          ))}
        </ul>
      </section>

      {!f.is_relevant && <div className="alert alert-warning"><CircleAlert aria-hidden="true" /><span>{t("result.offTopic")}</span></div>}
      {f.limitations && <div className="alert alert-info"><div className="alert-body"><b>{t("result.limitations")}</b><span>{f.limitations}</span></div></div>}

      <section className="mk-summary">
        <h2 className="h-sec">{t("mock.examiner")}</h2>
        <p>{f.examiner_summary}</p>
      </section>

      <section>
        <h2 className="h-sec">{t("mock.byPart")}</h2>
        <div className="mk-parts">
          {(["1", "2", "3"] as const).map((p) => (
            <article key={p} className={`mk-part-card part-${p}`}>
              <span className={`part-tag part-${p}`}>{t("part.short", { n: Number(p) })}</span>
              <p>{f.part_comments[p] || "—"}</p>
            </article>
          ))}
        </div>
      </section>

      {test.metrics?.total && <SpeakingStats m={test.metrics.total} />}

      <div className="two-col">
        <section>
          <h2 className="h-sec">{t("result.strengths")}</h2>
          <ul className="bullets good">{f.strengths.map((s, i) => <li key={i}><Check aria-hidden="true" />{s}</li>)}</ul>
        </section>
        <section>
          <h2 className="h-sec">{t("result.priorities")}</h2>
          <ul className="bullets fix">{f.priorities.map((s, i) => <li key={i}><CircleAlert aria-hidden="true" />{s}</li>)}</ul>
        </section>
      </div>

      {f.corrections.length > 0 && (
        <section>
          <h2 className="h-sec">{t("result.corrections")}</h2>
          <div className="corrections">
            {f.corrections.map((c, i) => (
              <div key={i} className="corr">
                <div className="corr-line"><span className="corr-k">{t("result.youSaid")}</span><p className="en"><del>{c.original}</del></p></div>
                <div className="corr-line"><span className="corr-k">{t("result.better")}</span><p className="en"><ins>{c.corrected}</ins></p></div>
                {c.explanation && <p className="corr-why">{c.explanation}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <AutoCardsNote n={f.auto_cards} />

      {f.pronunciation_issues.length > 0 && (
        <section>
          <h2 className="h-sec">{t("result.pronIssues")}</h2>
          <div className="pron-list">
            {f.pronunciation_issues.map((p, i) => (
              <div key={i} className="pron-item">
                <b className="en">{p.word}
                  {ttsSupported() && <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => speak(p.word, { rate: 0.8 })} aria-label={`${t("dict.playDevice")}: ${p.word}`}><Volume2 /></button>}
                </b>
                <div><p>{p.issue}</p><p className="subtle">{p.tip}</p></div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="h-sec">{t("mock.transcripts")}</h2>
        <div className="mk-transcripts">
          {test.questions.map((q, i) => (
            <details key={i}>
              <summary><span className={`part-tag part-${q.part}`}>{t("part.short", { n: q.part })}</span><span className="en">{q.text}</span></summary>
              <p className="your-answer en">{f.transcripts[i] || <span className="subtle">{t("mock.silent")}</span>}</p>
            </details>
          ))}
        </div>
      </section>
      <p className="result-meta">{t("mock.note")}</p>
    </div>
  );
}

function Intro({ onStart }: { onStart: (t: MockDetail) => void }) {
  const { t, fmt, errorText } = useI18n();
  const q = useQuery(() => api.mockTests(), []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const nav = useNavigate();
  const toast = useToast();
  const [del, setDel] = useState<number | null>(null);

  async function start() {
    setBusy(true); setErr(null);
    try { onStart(await api.startMock()); } catch (e) { setErr(e); } finally { setBusy(false); }
  }
  async function remove() {
    if (del === null) return;
    const id = del; setDel(null);
    try { await api.deleteMock(id); q.reload(); toast(t("mock.deleted")); } catch { toast(t("error.generic")); }
  }

  if (q.loading && !q.data) return <PageSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const a = q.data!.allowance;
  const out = !a.premium && a.remaining === 0;
  const canRecord = recordingSupported();

  return (
    <>
      <section className="mk-hero">
        <div className="mk-hero-copy">
          <h2>{t("mock.heroTitle")}</h2>
          <p className="muted">{t("mock.heroBody")}</p>
          <ul className="mk-facts">
            <li><b>{t("part.label", { n: 1 })}</b>{t("mock.fact1")}</li>
            <li><b>{t("part.label", { n: 2 })}</b>{t("mock.fact2")}</li>
            <li><b>{t("part.label", { n: 3 })}</b>{t("mock.fact3")}</li>
          </ul>
          <p className="subtle">{t("mock.tips")}</p>
        </div>
        <div className="mk-hero-cta">
          {!canRecord ? <div className="alert alert-warning">{t("rec.unsupported")}</div> : (
            <>
              <button type="button" className="btn btn-primary btn-lg" onClick={start} disabled={busy}>
                {busy ? <span className="spinner" aria-hidden="true" /> : <Mic />}{t("mock.start")}
              </button>
              <span className="subtle">
                {a.premium ? t("mock.unlimited") : out
                  ? t("mock.usedUp", { date: a.next_at ? fmt.dateLong(a.next_at) : "" })
                  : t("mock.freeLeft", { n: fmt.num(a.remaining ?? 0) })}
              </span>
              {out && <Link className="btn btn-secondary btn-sm" to="/app/plans">{t("quota.upgrade")}</Link>}
            </>
          )}
          {err !== null && <div className="alert alert-error" role="alert">{errorText(err)}</div>}
        </div>
      </section>

      <section className="section-gap" aria-labelledby="mk-past">
        <h2 className="h-sec" id="mk-past">{t("mock.past")}</h2>
        {q.data!.items.length === 0 ? (
          <EmptyState icon={<ClipboardCheck />} title={t("mock.noneYet")} body={t("mock.noneYetBody")} />
        ) : (
          <ul className="mk-past">
            {q.data!.items.map((m) => (
              <li key={m.id}>
                <button type="button" className="mk-past-item" onClick={() => nav(`/app/mock/${m.id}`)}>
                  <b className="band">{fmt.band(m.overall_band)}</b>
                  <span>{m.finished_at ? fmt.dateLong(m.finished_at) : ""}</span>
                  <span className="subtle mk-past-crits">
                    {m.bands && CRITS.map((c) => `${t(`crit.short.${c}` as Key)} ${fmt.band(m.bands![c])}`).join(" · ")}
                  </span>
                </button>
                <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setDel(m.id)} aria-label={t("mock.delete")}><Trash2 /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <ConfirmDialog open={del !== null} title={t("mock.deleteTitle")} body={t("mock.deleteBody")} confirmLabel={t("mock.delete")}
        onCancel={() => setDel(null)} onConfirm={remove} />
    </>
  );
}

export default function MockTestPage() {
  const { t } = useI18n();
  useDocumentTitle(t("mock.title"));
  const { id } = useParams();
  const nav = useNavigate();
  const [running, setRunning] = useState<MockDetail | null>(null);
  const notes = useQuery(() => (id ? api.teacherNotes() : Promise.resolve([])), [id]);
  const saved = useQuery(() => (id ? api.mockTest(Number(id)) : Promise.resolve(null)), [id]);

  if (id) {
    if (saved.loading && !saved.data) return <PageSkeleton />;
    if (saved.error) return <ErrorState error={saved.error} onRetry={saved.reload} />;
    const d = saved.data;
    if (!d || d.status !== "done" || !d.feedback) {
      return <ErrorState error={new ApiError(404, "not_found", t("mock.notFinished"))} />;
    }
    return (
      <>
        <PageHeader title={t("mock.reportTitle")} actions={<Link className="btn btn-secondary" to="/app/mock">{t("mock.backToTests")}</Link>} />
        <NoteList notes={(notes.data ?? []).filter((n) => n.kind === "mock" && n.item_id === d.id)} />
        <MockReport test={d} />
      </>
    );
  }

  return (
    <>
      <PageHeader art="clock" title={t("mock.title")} sub={running ? undefined : t("mock.sub")} />
      {running
        ? <Runner test={running} onFinished={(d) => { setRunning(null); nav(`/app/mock/${d.id}`, { replace: true }); }} />
        : <Intro onStart={setRunning} />}
    </>
  );
}
