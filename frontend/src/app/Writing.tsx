import { ArrowLeft, Check, CircleAlert, Clock, FileText, PenLine, Timer as TimerIcon, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ConfirmDialog, EmptyState, ErrorState, PageHeader, PageSkeleton } from "../components/ui";
import { fmtClock } from "../components/Waveform";
import { WritingChart } from "../components/WritingChart";
import { NoteList } from "../components/TeacherNotes";
import { RetryBrief } from "../components/AnswerProgress";
import { WritingFeedback } from "../components/WritingFeedback";
import { api, ApiError } from "../lib/api";
import { StickyNotes } from "../components/StickyNotes";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { useOwnKey } from "../lib/ownKey";
import { checks, words } from "../lib/writingChecks";
import type { WritingAnswer, WritingCriterion, WritingPrompt } from "../lib/types";
import "../styles/writing.css";

/*
 * IELTS Academic Writing.
 * Practice mode: no time limit, a live checklist of what examiners look for beside the editor.
 * Exam mode: the real time limit (20 or 40 minutes), no help, the answer is sent when time runs out.
 * Either way the AI examiner marks the four official criteria and writes notes on every paragraph.
 */

const CRITERIA: WritingCriterion[] = ["task_response", "coherence_cohesion", "lexical_resource", "grammar"];

export function TaskPrompt({ p }: { p: WritingPrompt }) {
  const { t } = useI18n();
  return (
    <div className="wtask" dir="ltr" lang="en">
      <p className="wtask-time" dir="auto">{t("writing.spend", { n: p.minutes })}</p>
      <p className="wtask-text"><b>{p.prompt}</b></p>
      <p className="wtask-text">{p.instruction}</p>
      <p className="wtask-min" dir="auto">{t("writing.writeAtLeast", { n: p.min_words })}</p>
      {p.visual && <WritingChart v={p.visual} />}
      {p.image_url && <img className="wtask-img" src={p.image_url} alt={`Task ${p.task} visual`} />}
    </div>
  );
}

/* ---------------------------------------------------------------- list */
export default function Writing() {
  const { promptId, answerId } = useParams();
  const retry = Number(useSearchParams()[0].get("retry")) || null;
  if (answerId) return <AnswerView id={Number(answerId)} />;
  if (promptId) return <Writer key={`${promptId}:${retry}`} id={promptId} retry={retry} />;
  return <WritingHome />;
}

function WritingHome() {
  const { t, fmt } = useI18n();
  useDocumentTitle(t("nav.writing"));
  const [task, setTask] = useState<1 | 2>(2);
  const [mode, setMode] = useState<"practice" | "exam">("practice");
  const prompts = useQuery(() => api.writingPrompts(), []);
  const history = useQuery(() => api.writingAnswers(), []);
  if (prompts.error) return <ErrorState error={prompts.error} onRetry={prompts.reload} />;
  if (!prompts.data) return <PageSkeleton />;
  const items = prompts.data.items.filter((p) => p.task === task);
  const byId = new Map(prompts.data.items.map((p) => [p.id, p]));

  return (
    <>
      <header className="pic-hero whero">
        <div className="pic-hero-text">
          <h1>{t("nav.writing")}</h1>
          <p>{t("writing.sub")}</p>
          <Link to="/app/simulator" className="btn whero-btn"><TimerIcon aria-hidden="true" />{t("nav.simulator")}</Link>
        </div>
        <img src="/skills/clay-writing.webp" width={1368} height={960} alt="" decoding="async" />
      </header>

      {/* chosen once here, so each question below is a single tap */}
      <div className="wpick" role="group" aria-label={t("writing.mode")}>
        {(["practice", "exam"] as const).map((m) => (
          <button key={m} type="button" className={`wpick-card is-${m}`} aria-pressed={mode === m} onClick={() => setMode(m)}>
            <span className="wmode-icon">{m === "exam" ? <Clock aria-hidden="true" /> : <PenLine aria-hidden="true" />}</span>
            <span className="wpick-text"><b>{t(`writing.${m}`)}</b><span>{t(`writing.${m}Sub`)}</span></span>
            <span className="wpick-tick" aria-hidden="true"><Check /></span>
          </button>
        ))}
      </div>

      <div className="row-between">
        <div className="seg" role="tablist" aria-label={t("writing.task")}>
          {([1, 2] as const).map((n) => (
            <button key={n} type="button" role="tab" aria-selected={task === n} className={task === n ? "is-on" : ""} onClick={() => setTask(n)}>
              {t("writing.taskN", { n })} · {t(n === 1 ? "writing.task1Kind" : "writing.task2Kind")}
            </button>
          ))}
        </div>
        {items[0] && (
          <span className="wcard-meta">
            <span><FileText aria-hidden="true" />{t("writing.minWords", { n: items[0].min_words })}</span>
            <span><Clock aria-hidden="true" />{t("writing.minutes", { n: items[0].minutes })}</span>
          </span>
        )}
      </div>

      <ul className="wlist">
        {items.map((p) => (
          <li key={p.id}>
            <Link className="panel wcard" to={`/app/writing/${p.id}?mode=${mode}`}>
              <span className="wcard-topic" dir="ltr" lang="en">{p.topic}</span>
              <span className="wcard-prompt" dir="ltr" lang="en">{p.prompt}</span>
              <span className={`wcard-go is-${mode}`}>{t(`writing.${mode}`)}<ArrowLeft aria-hidden="true" /></span>
            </Link>
          </li>
        ))}
      </ul>

      <h2 className="h-sec">{t("writing.history")}</h2>
      {history.data && history.data.items.length === 0 && <EmptyState icon={<FileText />} title={t("writing.noHistory")} />}
      {history.data && history.data.items.length > 0 && (
        <ul className="whist">
          {history.data.items.map((a) => (
            <li key={a.id}>
              <Link to={`/app/writing/answers/${a.id}`} className="panel whist-row">
                <b className="whist-band" data-tier={a.overall_band == null ? "none" : a.overall_band >= 7 ? "hi" : a.overall_band >= 6 ? "mid" : "lo"}>{fmt.band(a.overall_band)}</b>
                <span className="whist-text">
                  <span dir="ltr" lang="en">{byId.get(a.prompt_id)?.prompt.slice(0, 90) ?? a.prompt_id}…</span>
                  <span className="subtle">{t("writing.taskN", { n: a.task })} · {t(a.mode === "exam" ? "writing.exam" : "writing.practice")} · {t("writing.words", { n: a.word_count })} · {fmt.dateShort(a.created_at)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- writer */
/** `retry`: the marked answer being rewritten; the editor starts with its text. */
function Writer({ id, retry }: { id: string; retry: number | null }) {
  const { t, fmt, lang, errorText } = useI18n();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const exam = !retry && sp.get("mode") === "exam";
  const prev = useQuery(() => (retry ? api.writingAnswer(retry) : Promise.resolve(null)), [retry]);
  const prompts = useQuery(() => api.writingPrompts(), []);
  const p = prompts.data?.items.find((x) => x.id === id);
  useDocumentTitle(p ? t("writing.taskN", { n: p.task }) : t("nav.writing"));
  const draftKey = useOwnKey()(`smoothie:wdraft:${id}${retry ? `:${retry}` : ""}`);
  const [text, setText] = useState(() => { try { return exam ? "" : localStorage.getItem(draftKey) ?? ""; } catch { return ""; } });
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [confirm, setConfirm] = useState(false);
  const sent = useRef(false);

  useEffect(() => { const h = setInterval(() => setElapsed((e) => e + 1), 1000); return () => clearInterval(h); }, []);
  useEffect(() => { if (!exam) try { localStorage.setItem(draftKey, text); } catch { /* storage off */ } }, [text, exam, draftKey]);
  useEffect(() => { if (prev.data?.text) setText((x) => x || prev.data!.text!); }, [prev.data]);
  const same = !!prev.data && text.trim() === prev.data.text?.trim();  // marking it again would only use up a try
  const limit = (p?.minutes ?? 40) * 60;
  const left = Math.max(0, limit - elapsed);

  async function submit() {
    if (!p || busy || sent.current) return;
    setConfirm(false);
    setErr(null);
    setBusy(true);
    try {
      const a = await api.evaluateWriting({ prompt_id: p.id, text, mode: exam ? "exam" : "practice", seconds: elapsed, feedback_language: lang, retry_of: retry });
      sent.current = true;
      try { localStorage.removeItem(draftKey); } catch { /* storage off */ }
      nav(`/app/writing/answers/${a.id}`, { replace: true });
    } catch (x) {
      setErr(x);
      // the limit opens the pricing page: keep an exam-mode answer as a draft, after any draft already there
      if (exam && x instanceof ApiError && x.code === "quota_reached") try {
        localStorage.setItem(draftKey, [localStorage.getItem(draftKey), text].filter(Boolean).join("\n\n"));
      } catch { /* storage off */ }
    } finally { setBusy(false); }
  }
  // exam mode: the paper is collected when time is up
  useEffect(() => { if (exam && p && left === 0 && !sent.current && words(text) >= 20) submit(); }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => (p ? checks(p.task, text, p.min_words) : []), [p, text]);
  if (prompts.error || prev.error) return <ErrorState error={prompts.error ?? prev.error} onRetry={() => { prompts.reload(); prev.reload(); }} />;
  if (!prompts.data || (retry && !prev.data)) return <PageSkeleton />;
  if (!p) return <EmptyState icon={<FileText />} title={t("writing.notFound")} action={<Link to="/app/writing" className="btn btn-secondary">{t("nav.writing")}</Link>} />;
  const n = words(text);

  return (
    <div className={`writer ${exam ? "is-exam" : ""}`}>
      <h1 className="sr-only">{t("writing.taskN", { n: p.task })}</h1>
      <div className="writer-bar">
        <Link to="/app/writing" className="btn btn-quiet btn-sm"><ArrowLeft className="flip" aria-hidden="true" />{t("nav.writing")}</Link>
        <span className="badge">{t(exam ? "writing.exam" : "writing.practice")}</span>
        <span className={`writer-clock ${exam && left < 300 ? "is-low" : ""}`} role="timer" aria-live="off">
          <Clock aria-hidden="true" />{exam ? t("writing.left", { t: fmtClock(left, fmt.num) }) : fmtClock(elapsed, fmt.num)}
        </span>
      </div>

      {prev.data && <RetryBrief written prev={prev.data} onCancel={() => nav(`/app/writing/${id}`, { replace: true })} />}
      <div className="writer-grid">
        <section className="panel writer-prompt"><TaskPrompt p={p} /></section>
        <section className="writer-main">
          <textarea className="input writer-text" dir="ltr" lang="en" spellCheck={false} value={text} disabled={busy}
            onChange={(e) => setText(e.target.value)} aria-label={t("writing.yourAnswer")} placeholder={t("writing.placeholder")} />
          <div className="writer-foot">
            <span className={n >= p.min_words ? "writer-count is-ok" : "writer-count"}>{t("writing.words", { n })} / {p.min_words}</span>
            <button type="button" className="btn btn-primary" disabled={busy || n < 20 || same} onClick={() => (n < p.min_words ? setConfirm(true) : submit())}>
              {busy && <span className="spinner" aria-hidden="true" />}{busy ? t("writing.marking") : t("writing.submit")}
            </button>
          </div>
          {same && <p className="subtle">{t("rewrite.unchanged")}</p>}
          {err !== null && <div className="alert alert-error" role="alert"><CircleAlert aria-hidden="true" /><span>{err instanceof ApiError && err.code === "quota_reached" ? t("writing.quota") : errorText(err)}</span></div>}
        </section>

        {!exam && (
          <aside className="panel writer-checks" aria-label={t("writing.checklist")}>
            <h3>{t("writing.checklist")}</h3>
            <p className="subtle">{t("writing.checklistNote")}</p>
            {CRITERIA.map((c) => {
              const mine = list.filter((x) => x.criterion === c);
              if (!mine.length) return null;
              return (
                <div key={c} className="wcheck-group">
                  <h4>{t(`wcrit.${c}${c === "task_response" ? `.${p.task}` : ""}` as Key)}</h4>
                  <ul>
                    {mine.map((x) => (
                      <li key={x.key} className={x.ok ? "is-ok" : ""}>
                        {x.ok ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
                        <span>{t(`wcheck.${x.key}` as Key, { n: x.value ?? "", min: p.min_words })}</span>
                        <span className="sr-only">{x.ok ? t("writing.done") : t("writing.notYet")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            <details className="wcheck-more">
              <summary>{t("writing.band7")}</summary>
              <ul>{CRITERIA.map((c) => <li key={c}><b>{t(`wcrit.${c}${c === "task_response" ? `.${p.task}` : ""}` as Key)}:</b> {t(`wband7.${c}.${c === "task_response" ? p.task : "x"}` as Key)}</li>)}</ul>
            </details>
          </aside>
        )}
      </div>

      <ConfirmDialog open={confirm} title={t("writing.shortTitle")} body={t("writing.shortBody", { n, min: p.min_words })}
        confirmLabel={t("writing.submitAnyway")} danger={false} onConfirm={submit} onCancel={() => setConfirm(false)} />
    </div>
  );
}

/* ---------------------------------------------------------------- result */
function AnswerView({ id }: { id: number }) {
  const { t, fmt } = useI18n();
  const q = useQuery(() => api.writingAnswer(id), [id]);
  const notes = useQuery(() => api.teacherNotes(), []);
  useDocumentTitle(t("writing.result"));
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <PageSkeleton />;
  const a: WritingAnswer = q.data;
  return (
    <>
      <Link to="/app/writing" className="btn btn-quiet btn-sm" style={{ marginBottom: 12, marginInlineStart: -12 }}><ArrowLeft className="flip" aria-hidden="true" />{t("nav.writing")}</Link>
      <PageHeader title={t("writing.result")}
        sub={`${t("writing.taskN", { n: a.task })} · ${t(a.mode === "exam" ? "writing.exam" : "writing.practice")} · ${t("writing.words", { n: a.word_count })} · ${fmtClock(a.seconds, fmt.num)}`}
        actions={<>
          {a.prompt && <Link className="btn btn-primary" to={`/app/writing/${a.prompt_id}?mode=practice&retry=${a.id}`}><PenLine aria-hidden="true" />{t("rewrite.start")}</Link>}
          <Link className="btn btn-secondary" to="/app/writing">{t("writing.again")}</Link>
        </>} />
      {a.prompt && <details className="panel wresult-prompt"><summary>{t("writing.theTask")}</summary><TaskPrompt p={a.prompt} /></details>}
      <NoteList notes={(notes.data ?? []).filter((n) => n.kind === "writing" && n.item_id === a.id)} />
      <WritingFeedback a={a} />
      <StickyNotes page={`/app/writing/answers/${a.id}`} title={a.prompt?.prompt ?? t("writing.taskN", { n: a.task })} />
    </>
  );
}
