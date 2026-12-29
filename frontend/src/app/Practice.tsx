import { Eraser, Keyboard, Mic, Repeat2, SkipForward, Square, Volume2, Timer as TimerIcon, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnswerResult } from "../components/AnswerResult";
import { RetryBrief } from "../components/AnswerProgress";
import { IdeaPrompts } from "../components/IdeaPrompts";
import { MemorableSample } from "../components/MemorableSample";
import type { PauseStats } from "../lib/recorder";
import { VoiceRecorder } from "../components/VoiceRecorder";
import { hush, prepare, say } from "../lib/naturalVoice";
import { ConfirmDialog, ErrorState, PartTag, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { StickyNotes } from "../components/StickyNotes";
import { useDebounced, useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { useOwnKey } from "../lib/ownKey";
import type { AnswerOut, Part, QuestionDetail } from "../lib/types";

const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
const MAX_SECONDS: Record<number, number> = { 1: 60, 2: 150, 3: 90 };
const MODE_KEY = "smoothie:answer-mode";

function Timer({ onDone }: { onDone?: () => void }) {
  const { t, fmt } = useI18n();
  const [mode, setMode] = useState<null | "prep" | "speak">(null);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!mode || left <= 0) return;
    const id = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(id);
  }, [mode, left]);
  useEffect(() => { if (mode && left === 0) onDone?.(); }, [mode, left, onDone]);
  const start = (m: "prep" | "speak") => { setMode(m); setLeft(m === "prep" ? 60 : 120); };
  const mm = `${fmt.num(Math.floor(left / 60))}:${String(left % 60).padStart(2, "0").replace(/\d/g, (d) => fmt.num(Number(d)))}`;
  if (!mode) {
    return (
      <div className="row">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => start("prep")}><TimerIcon />{t("practice.timer.prep")}</button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => start("speak")}>{t("practice.timer.speak")}</button>
      </div>
    );
  }
  return (
    <div className={`timer ${left === 0 ? "is-done" : ""}`} role="timer" aria-live={left === 0 ? "assertive" : "off"}>
      <span>{left === 0 ? t("practice.timer.done") : mode === "prep" ? t("practice.timer.preparing") : t("practice.timer.speaking")}</span>
      <b>{mm}</b>
      {left === 0 && mode === "prep" && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => start("speak")}>{t("practice.timer.speak")}</button>
      )}
      <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setMode(null)} aria-label={t("practice.timer.stop")}><X /></button>
    </div>
  );
}

export default function Practice() {
  const { t, lang, topicName, errorText } = useI18n();
  useDocumentTitle(t("practice.title"));
  const own = useOwnKey();
  const DRAFT = (id: number) => own(`smoothie:draft:${id}`);
  const [params, setParams] = useSearchParams();
  const part = (Number(params.get("part")) || 1) as Part;
  const topic = params.get("topic") ?? "";
  const group = params.get("group") ? Number(params.get("group")) : null;
  const storyId = params.get("story") ? Number(params.get("story")) : null;
  const qParam = params.get("q") ? Number(params.get("q")) : null;

  const topics = useQuery(() => api.topics(), []);
  const groups = useQuery(() => api.groups(), []);
  const story = useQuery(() => (storyId ? api.story(storyId) : Promise.resolve(null)), [storyId]);

  const [question, setQuestion] = useState<QuestionDetail | null>(null);
  const [qLoading, setQLoading] = useState(true);
  const [qError, setQError] = useState<unknown>(null);
  const seen = useRef<number[]>([]);

  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [tooShort, setTooShort] = useState(false);
  const [result, setResult] = useState<AnswerOut | null>(null);
  const [sessionId, setSessionId] = useState<number | null>(null);
  // "answer again": the earlier attempt this answer will be compared with
  const [retryOf, setRetryOf] = useState<AnswerOut | null>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [search, setSearch] = useState("");
  const [side, setSide] = useState<"related" | "all">("related");
  const dSearch = useDebounced(search, 250);
  const resultRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [mode, setModeState] = useState<"type" | "voice">(() => (localStorage.getItem(MODE_KEY) === "voice" ? "voice" : "type"));
  const setMode = (m: "type" | "voice") => { setModeState(m); localStorage.setItem(MODE_KEY, m); setSubmitError(null); };
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => hush(), []);

  const filters = useMemo(() => ({ part, topic: topic || undefined, group: group ?? undefined }), [part, topic, group]);
  const browse = useQuery((s) => api.questions({ ...filters, q: dSearch || undefined, limit: 200 }, s), [filters, dSearch]);
  // later pages of the list, appended by "Show more"; cleared whenever the filters change
  const [more, setMore] = useState<{ id: number; text: string }[]>([]);
  const [moreBusy, setMoreBusy] = useState(false);
  useEffect(() => { setMore([]); }, [filters, dSearch]);
  const shown = browse.data ? [...browse.data.items, ...more] : [];
  async function showMore() {
    setMoreBusy(true);
    try {
      const r = await api.questions({ ...filters, q: dSearch || undefined, limit: 200, offset: shown.length });
      setMore((m) => [...m, ...r.items]);
    } catch { /* the button stays, so the learner can try again */ }
    finally { setMoreBusy(false); }
  }

  const setParam = useCallback((patch: Record<string, string | null>) => {
    setParams((p) => {
      const n = new URLSearchParams(p);
      for (const [k, v] of Object.entries(patch)) (v === null || v === "" ? n.delete(k) : n.set(k, v));
      return n;
    }, { replace: true });
  }, [setParams]);

  const loadQuestion = useCallback(async (id: number) => {
    setQLoading(true); setQError(null);
    try {
      const q = await api.question(id);
      setQuestion(q);
      if (!seen.current.includes(q.id)) seen.current.push(q.id);
    } catch (e) { setQError(e); } finally { setQLoading(false); }
  }, []);

  const loadRandom = useCallback(async () => {
    setQLoading(true); setQError(null);
    try {
      const q = await api.randomQuestion({ ...filters, exclude: seen.current.slice(-60) });
      setParam({ q: String(q.id) });
    } catch (e) { setQError(e); setQLoading(false); }
  }, [filters, setParam]);

  // the question id lives in the URL so refresh/back keep context
  const filtersKey = qParam ? "" : JSON.stringify(filters);
  useEffect(() => {
    if (qParam) loadQuestion(qParam);
    else loadRandom();
  }, [qParam, filtersKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // switching question: restore its draft, clear the previous result
  useEffect(() => {
    if (!question) return;
    setText(localStorage.getItem(DRAFT(question.id)) ?? "");
    setResult(null); setSubmitError(null); setTooShort(false); setRetryOf(null);
    hush(); setSpeaking(false);
  }, [question?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // autosave draft on this device
  useEffect(() => {
    if (!question) return;
    const id = setTimeout(() => {
      if (text.trim()) localStorage.setItem(DRAFT(question.id), text);
      else localStorage.removeItem(DRAFT(question.id));
    }, 400);
    return () => clearTimeout(id);
  }, [text, question]); // eslint-disable-line react-hooks/exhaustive-deps

  function changeFilter(patch: Record<string, string | null>) {
    seen.current = [];
    setParams((p) => {
      const n = new URLSearchParams(p);
      for (const [k, v] of Object.entries(patch)) (v === null || v === "" ? n.delete(k) : n.set(k, v));
      n.delete("q");
      return n;
    }, { replace: true });
  }

  async function submit() {
    if (!question || busy) return;
    if (wordCount(text) < 5) { setTooShort(true); textRef.current?.focus(); return; }
    // a used-up limit opens the pricing page: keep the answer, and let Back return to this question
    localStorage.setItem(DRAFT(question.id), text);
    window.history.replaceState(window.history.state, "", `?q=${question.id}`);
    setBusy(true); setSlow(false); setSubmitError(null); setTooShort(false);
    const slowTimer = setTimeout(() => setSlow(true), 12000);
    try {
      const r = await api.submitAnswer({
        question_id: question.id, text, session_id: sessionId, group_id: group, story_id: storyId, feedback_language: lang,
        retry_of: retryOf?.id ?? null,
      });
      setResult(r); setRetryOf(null);
      setSessionId(r.session_id);
      localStorage.removeItem(DRAFT(question.id));
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setSubmitError(e);
    } finally {
      clearTimeout(slowTimer);
      setBusy(false);
    }
  }

  const script = !question ? "" : question.part === 2 && question.cue_points.length
    ? `${question.text} You should say: ${question.cue_points.join(". ")}.`
    : question.text;
  useEffect(() => { if (script) prepare(script, 1); }, [script]);  // ready before the tap
  function playQuestion() {
    if (!question) return;
    if (speaking) { hush(); setSpeaking(false); return; }
    setSpeaking(true);
    say(script, { speaker: 1, onEnd: () => setSpeaking(false) });
  }

  function answerAgain(prev: AnswerOut) {
    setRetryOf(prev); setResult(null); setSubmitError(null); setTooShort(false);
    // typed answers start from what was written, so the fixes can be made in place
    if (mode === "type") setText(prev.text);
    requestAnimationFrame(() => {
      answerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (mode === "type") textRef.current?.focus({ preventScroll: true });
    });
  }

  async function submitVoice(blob: Blob, seconds: number, pauses: PauseStats) {
    if (!question || busy) return;
    setBusy(true); setSlow(false); setSubmitError(null);
    const slowTimer = setTimeout(() => setSlow(true), 15000);
    const f = new FormData();
    f.append("question_id", String(question.id));
    f.append("feedback_language", lang);
    if (sessionId) f.append("session_id", String(sessionId));
    if (group) f.append("group_id", String(group));
    if (storyId) f.append("story_id", String(storyId));
    if (retryOf) f.append("retry_of", String(retryOf.id));
    f.append("duration_seconds", seconds.toFixed(1));
    f.append("pauses", String(pauses.pauses));
    f.append("long_pauses", String(pauses.longPauses));
    f.append("audio", blob, "answer.wav");
    try {
      const r = await api.submitVoiceAnswer(f);
      setResult(r); setRetryOf(null);
      setSessionId(r.session_id);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setSubmitError(e);
    } finally {
      clearTimeout(slowTimer);
      setBusy(false);
    }
  }

  const words = wordCount(text);
  const related = question?.related ?? [];
  const showRelated = side === "related" && related.length > 0;
  const groupName = group ? groups.data?.find((g) => g.id === group)?.name : null;

  return (
    <>
      <header className="pic-hero prac-hero">
        <div className="pic-hero-text">
          <h1>{t("practice.title")}</h1>
          <p>{t("practice.sub")}</p>
          <div className="prac-controls" role="group" aria-label={t("practice.filters")}>
            <div className="seg" role="group" aria-label={t("part.all")}>
              {([1, 2, 3] as Part[]).map((p) => (
                <button key={p} type="button" aria-pressed={part === p} onClick={() => { setSessionId(null); changeFilter({ part: String(p) }); }}>
                  {t("part.label", { n: p })}
                </button>
              ))}
            </div>
            <select className="select" value={topic} aria-label={t("practice.topic")} onChange={(e) => changeFilter({ topic: e.target.value, group: null })}>
              <option value="">{t("practice.topic.all")}</option>
              {topics.data?.map((c) => (
                <optgroup key={c.key} label={lang === "fa" ? c.name_fa : c.name_en}>
                  {c.topics.map((tp) => <option key={tp.slug} value={tp.slug}>{topicName(tp)}</option>)}
                </optgroup>
              ))}
            </select>
            {groups.data && groups.data.length > 0 && (
              <select className="select" value={group ?? ""} aria-label={t("practice.group")} onChange={(e) => changeFilter({ group: e.target.value, topic: null })}>
                <option value="">{t("practice.group.none")}</option>
                {groups.data.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            )}
          </div>
        </div>
        <img src="/skills/clay-listening.webp" width={1368} height={960} alt="" decoding="async" />
      </header>

      {groupName && (
        <p className="context-note">{t("practice.inGroup", { name: groupName })}
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => changeFilter({ group: null })}><X />{t("action.clear")}</button>
        </p>
      )}
      {story.data && (
        <p className="context-note">{t("practice.withStory", { title: story.data.title })}
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setParam({ story: null })}><X />{t("action.clear")}</button>
        </p>
      )}

      <div className="prac">
        <div>
          {qError ? <ErrorState error={qError} onRetry={() => (qParam ? loadQuestion(qParam) : loadRandom())} /> : !question || qLoading ? (
            <div className="qcard" aria-busy="true" aria-label={t("practice.loadingQuestion")}>
              <Skeleton h={14} w={120} /><div style={{ height: 14 }} /><Skeleton h={28} w="85%" /><div style={{ height: 8 }} /><Skeleton h={28} w="60%" />
            </div>
          ) : (
            <article className="qcard lookup-scope" data-part={question.part} aria-labelledby="qtext">
              <div className="qcard-meta">
                <PartTag part={question.part} />
                {question.topics.map((tp) => <span key={tp.id} className="chip">{topicName(tp)}</span>)}
              </div>
              <h2 id="qtext" className="qcard-text en">{question.text}</h2>
              {question.part === 2 && question.cue_points.length > 0 && (
                <div className="cue">
                  <p className="en muted">{t("practice.cue.youShouldSay")}</p>
                  <ul className="en">{question.cue_points.map((c) => <li key={c}>{c}</li>)}</ul>
                  <p className="subtle">{t("practice.cue.prep")}</p>
                  <Timer />
                  <IdeaPrompts questionId={question.id} />
                  <MemorableSample key={question.id} questionId={question.id} />
                </div>
              )}
              {story.data && question.part === 2 && (
                <details style={{ marginTop: 16 }}>
                  <summary className="link-btn">{story.data.title}</summary>
                  <p className="story-body subtle" style={{ marginTop: 8 }}>{story.data.body}</p>
                </details>
              )}
              <div className="qcard-actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={playQuestion} aria-pressed={speaking}>
                  {speaking ? <Square /> : <Volume2 />}{speaking ? t("practice.stopListen") : t("practice.listen")}
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={loadRandom} disabled={busy}><SkipForward className="flip" />{t("practice.next")}</button>
              </div>
              <p className="subtle qcard-tip">{t("practice.lookupTip")}</p>
            </article>
          )}

          {question && !qLoading && (
            <div ref={answerRef} className="answer-zone">
            {retryOf && <RetryBrief prev={retryOf} onCancel={() => setRetryOf(null)} />}
            <div className="mode-switch">
              <span className="label" id="mode-l">{t("practice.answer")}</span>
              <div className="seg" role="group" aria-labelledby="mode-l">
                <button type="button" aria-pressed={mode === "type"} onClick={() => setMode("type")} disabled={busy}><Keyboard size={16} style={{ display: "inline", verticalAlign: "-3px", marginInlineEnd: 6 }} />{t("practice.mode.type")}</button>
                <button type="button" aria-pressed={mode === "voice"} onClick={() => setMode("voice")} disabled={busy}><Mic size={16} style={{ display: "inline", verticalAlign: "-3px", marginInlineEnd: 6 }} />{t("practice.mode.voice")}</button>
              </div>
            </div>
            {mode === "voice" ? (
              <div className="answer-box" style={{ marginTop: 12 }}>
                <span className="subtle">{t(`practice.suggested.${question.part}` as Key)}</span>
                <VoiceRecorder key={question.id} maxSeconds={MAX_SECONDS[question.part]} busy={busy} submitLabel={t("rec.submit")} onSubmit={submitVoice} />
                <p className="subtle" style={{ fontSize: 12 }}>{t("rec.privacy")}</p>
              </div>
            ) : (
            <div className="answer-box" style={{ marginTop: 12 }}>
              <label htmlFor="answer" className="sr-only">{t("practice.answer")}</label>
              <span id="answer-hint" className="subtle">{t("practice.answerHint")} {t(`practice.suggested.${question.part}` as Key)}</span>
              <textarea id="answer" ref={textRef} className="textarea en" value={text} lang="en" dir="ltr" spellCheck
                onChange={(e) => { setText(e.target.value); if (tooShort) setTooShort(false); }}
                aria-describedby={`answer-hint${tooShort ? " answer-err" : ""}`} aria-invalid={tooShort}
                disabled={busy} rows={9}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit(); }} />
              <div className="answer-foot">
                <span className="num">{t("practice.words", { n: words })}</span>
                {text.trim() && <span>{t("practice.draftSaved")}</span>}
              </div>
              {tooShort && <span id="answer-err" className="error" role="alert" style={{ color: "var(--danger)", fontSize: 13 }}>{t("practice.tooShort")}</span>}
              <div className="answer-actions">
                <button type="button" className="btn btn-primary btn-lg" onClick={submit} disabled={busy}>
                  {busy && <span className="spinner" aria-hidden="true" />}{busy ? t("practice.submitting") : t("practice.submit")}
                </button>
                <span className="subtle hide-sm"><span className="kbd">Ctrl</span> + <span className="kbd">Enter</span></span>
                {text && !busy && (
                  <button type="button" className="btn btn-quiet" onClick={() => setConfirmClear(true)}><Eraser />{t("practice.clear")}</button>
                )}
              </div>
            </div>
            )}
              {busy && (
                <div className="eval-wait" role="status">
                  <span className="blend-dots" aria-hidden="true"><i /><i /><i /></span>
                  {slow ? t("practice.submittingSlow") : t("practice.submitting")}
                </div>
              )}
              {submitError !== null && !busy && (
                <div className="alert alert-error" role="alert" style={{ marginTop: 12 }}>
                  <div className="alert-body">
                    <span>{errorText(submitError)}</span>
                    {(submitError as { code?: string }).code === "quota_reached" ? (
                      <div><Link className="btn btn-primary btn-sm" to="/app/plans">{t("quota.upgrade")}</Link></div>
                    ) : (submitError as { retryable?: boolean }).retryable !== false && mode === "type" && (
                      <div><button type="button" className="btn btn-secondary btn-sm" onClick={submit}>{t("action.retry")}</button></div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {result && <StickyNotes page={`/app/history/${result.session_id}`} title={result.question.text} />}
          <div ref={resultRef}>
            {result && (
              <AnswerResult answer={result} actions={
                <>
                  <button type="button" className="btn btn-primary" onClick={loadRandom}>{t("result.nextQuestion")}</button>
                  <button type="button" className="btn btn-secondary" onClick={() => answerAgain(result)}><Repeat2 />{t("retry.answerAgain")}</button>
                </>
              } />
            )}
          </div>
        </div>

        <aside className="browse prac-side">
          {related.length > 0 && (
            <div className="seg" role="group" aria-label={t("practice.browse")}>
              <button type="button" aria-pressed={showRelated} onClick={() => setSide("related")}>{t("practice.related")}</button>
              <button type="button" aria-pressed={!showRelated} onClick={() => setSide("all")}>{t("practice.browse")}</button>
            </div>
          )}
          {showRelated ? (
            <div className="browse-list">
              {related.map((r) => (
                <button key={r.id} type="button" className="browse-item" onClick={() => setParam({ q: String(r.id), part: String(r.part) })}>
                  {r.part !== question?.part && <PartTag part={r.part} />}<span className="en">{r.text}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              {related.length === 0 && <h2 className="h-sec">{t("practice.browse")}</h2>}
              <input type="search" className="input" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder={t("practice.searchPlaceholder")} aria-label={t("practice.search")} />
              <span className="subtle" aria-live="polite">{browse.data ? t("practice.browse.count", { n: browse.data.total }) : t("state.loading")}</span>
              {browse.error ? <ErrorState error={browse.error} onRetry={browse.reload} /> : browse.data && browse.data.items.length === 0 ? (
                <p className="subtle">{t("practice.browse.empty")}</p>
              ) : (
                <div className="browse-list">
                  {shown.map((b) => (
                    <button key={b.id} type="button" className="browse-item" aria-current={question?.id === b.id}
                      onClick={() => setParam({ q: String(b.id) })}>
                      <span className="en">{b.text}</span>
                    </button>
                  ))}
                  {browse.data && shown.length < browse.data.total && (
                    <button type="button" className="btn btn-secondary btn-sm" disabled={moreBusy} onClick={showMore}>
                      {t("practice.browse.more", { n: browse.data.total - shown.length })}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </aside>
      </div>

      <ConfirmDialog open={confirmClear} title={t("practice.clearConfirm.title")} body={t("practice.clearConfirm.body")}
        confirmLabel={t("practice.clear")} onCancel={() => setConfirmClear(false)}
        onConfirm={() => { setText(""); if (question) localStorage.removeItem(DRAFT(question.id)); setConfirmClear(false); textRef.current?.focus(); }} />
    </>
  );
}
