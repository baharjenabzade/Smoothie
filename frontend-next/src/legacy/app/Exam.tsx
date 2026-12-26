import { ArrowLeft, ArrowRight, Check, Eraser, Highlighter, Pause, Play, RotateCcw, Settings, Volume2, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "../lib/navigation";
import { ConfirmDialog, EmptyState, ErrorState, PageSkeleton } from "../components/ui";
import { WritingChart } from "../components/WritingChart";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { sentences, speak, stopSpeaking, ttsSupported } from "../lib/speech";
import { words } from "../lib/writingChecks";
import type { SimGroup, SimMark, SimPaper as SimPaperT, SimPart, SimResult, SimTest, WritingAnswer } from "../lib/types";
import "../styles/exam.css";

/*
 * The exam simulator screen, laid out like the computer-delivered IELTS test: a header with the candidate and
 * the time left, the part's instructions, the paper (passage | questions, or the task | answer box) and a
 * question navigator along the bottom. Text size and colour contrast can be changed as in the real test, and
 * passage text can be highlighted. The paper itself is always English and left-to-right.
 *
 * Exam mode: real time limit, listening audio plays once, no answers until the end.
 * Practice mode: no time limit, audio can be replayed, and each part can be checked with explanations.
 */

type Mode = "practice" | "exam";
type Size = "standard" | "large" | "xlarge";
type Contrast = "bw" | "wb" | "yb";
const FIXED: Record<string, string[]> = { tfng: ["TRUE", "FALSE", "NOT GIVEN"], ynng: ["YES", "NO", "NOT GIVEN"] };

const partNumbers = (p: SimPart) => p.groups.flatMap((g) => Array.from({ length: g.range[1] - g.range[0] + 1 }, (_, i) => g.range[0] + i));
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const floorHalf = (x: number) => Math.floor(x * 2 + 1e-9) / 2;

/* ---------------------------------------------------------------- highlighting */
function wrapRange(range: Range, root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) { const n = walker.currentNode as Text; if (range.intersectsNode(n) && n.data.trim()) nodes.push(n); }
  for (const n of nodes) {
    const start = n === range.startContainer ? range.startOffset : 0;
    const end = n === range.endContainer ? range.endOffset : n.data.length;
    if (end <= start) continue;
    const mid = n.splitText(start);
    mid.splitText(end - start);
    const mark = document.createElement("mark");
    mark.className = "ex-hl";
    mid.parentNode!.replaceChild(mark, mid);
    mark.appendChild(mid);
  }
}
function unwrap(mark: HTMLElement) {
  const parent = mark.parentNode!;
  while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
  parent.removeChild(mark);
  parent.normalize();
}

/*
 * Highlights use the CSS Custom Highlight API where the browser has it: the marks are painted over text ranges
 * without touching the DOM, so they are safe on the question pane, which re-renders as answers are typed. Older
 * browsers fall back to wrapping text in <mark>, which is safe only on static text (the reading passage).
 */
const HL_API = typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";
const painted = HL_API ? new Highlight() : null;
if (painted) CSS.highlights.set("ex-hl", painted);

/** The text position under the pointer, as a collapsed range. */
function pointRange(x: number, y: number): Range | null {
  const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  if (d.caretPositionFromPoint) {
    const p = d.caretPositionFromPoint(x, y);
    if (!p) return null;
    const r = document.createRange();
    r.setStart(p.offsetNode, p.offset);
    return r;
  }
  return document.caretRangeFromPoint?.(x, y) ?? null;
}

/** Text the candidate can highlight (select, then Highlight; click a mark to remove it). `live` marks a pane that
 * re-renders, which can only be highlighted through the Highlight API. Memoised for the static passage, so the timer's
 * re-renders never touch its marked-up DOM. */
const Highlightable = memo(function Highlightable({ children, className, live = false }: {
  children: React.ReactNode; className: string; live?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<{ x: number; y: number } | null>(null);
  const rangeRef = useRef<Range | null>(null);
  const mine = useRef(new Set<Range>());
  const usable = HL_API || !live;
  useEffect(() => () => { mine.current.forEach((r) => painted?.delete(r)); }, []);
  const onUp = () => {
    const sel = window.getSelection();
    if (!usable || !sel || sel.isCollapsed || !ref.current?.contains(sel.anchorNode)) return setTool(null);
    const r = sel.getRangeAt(0);
    rangeRef.current = r.cloneRange();
    const b = r.getBoundingClientRect();
    setTool({ x: b.left + b.width / 2, y: b.top });
  };
  const add = () => {
    const r = rangeRef.current;
    if (r && ref.current) {
      if (painted) { painted.add(r); mine.current.add(r); } else wrapRange(r, ref.current);
    }
    window.getSelection()?.removeAllRanges();
    setTool(null);
  };
  const clear = () => {
    mine.current.forEach((r) => painted?.delete(r));
    mine.current.clear();
    ref.current?.querySelectorAll<HTMLElement>("mark.ex-hl").forEach(unwrap);
    setTool(null);
  };
  const onClick = (e: ReactMouseEvent) => {
    if (!window.getSelection()?.isCollapsed) return;
    if (painted) {
      const at = pointRange(e.clientX, e.clientY);
      if (!at) return;
      for (const r of mine.current) {
        if (r.isPointInRange(at.startContainer, at.startOffset)) { painted.delete(r); mine.current.delete(r); return; }
      }
      return;
    }
    const m = (e.target as HTMLElement).closest("mark.ex-hl") as HTMLElement | null;
    if (m) unwrap(m);
  };
  return (
    <div ref={ref} className={className} onMouseUp={onUp} onClick={onClick}>
      {children}
      {tool && (
        <div className="ex-hltool" style={{ left: tool.x, top: tool.y }} role="toolbar" onMouseDown={(e) => e.preventDefault()}>
          <button type="button" onClick={add}><Highlighter aria-hidden="true" />Highlight</button>
          <button type="button" onClick={clear}><Eraser aria-hidden="true" />Clear</button>
        </div>
      )}
    </div>
  );
});

function Mark({ m }: { m?: SimMark }) {
  if (!m) return null;
  return (
    <span className={`ex-mark ${m.correct ? "is-ok" : "is-bad"}`}>
      {m.correct ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
      <span>{m.correct ? "Correct." : <>Answer: <b>{m.answer}</b>.</>} {m.explain}</span>
    </span>
  );
}

function Group({ g, answers, set, marks, current, onFocus }: {
  g: SimGroup; answers: Record<string, string>; set: (n: number, v: string) => void;
  marks: Record<number, SimMark>; current: number; onFocus: (n: number) => void;
}) {
  const label = g.range[0] === g.range[1] ? `Question ${g.range[0]}` : `Questions ${g.range[0]}–${g.range[1]}`;
  const qcls = (n: number) => `ex-q ${current === n ? "is-current" : ""}`;
  return (
    <section className="ex-group">
      <h3>{label}</h3>
      <p className="ex-instr">{g.instructions}</p>
      {g.type === "match" && g.options && (
        <ul className="ex-optbox">{g.options.map((o) => <li key={o}>{o}</li>)}</ul>
      )}
      {g.type === "gap" && g.lines && (
        <div className="ex-gaps">
          {g.title && <h4>{g.title}</h4>}
          {g.lines.map((line, i) => (
            <div key={i} className="ex-line">
              {line.split(/(\[\[\d+\]\])/).map((part, j) => {
                const m = part.match(/^\[\[(\d+)\]\]$/);
                if (!m) return <span key={j}>{part}</span>;
                const n = Number(m[1]);
                return (
                  <span key={j} id={`q-${n}`} className={qcls(n)}>
                    <input className="ex-input" maxLength={200} aria-label={`Question ${n}`} placeholder={String(n)} autoComplete="off" spellCheck={false}
                      value={answers[n] ?? ""} onChange={(e) => set(n, e.target.value)} onFocus={() => onFocus(n)} />
                  </span>
                );
              })}
              {[...line.matchAll(/\[\[(\d+)\]\]/g)].map(([, n]) => marks[Number(n)] && <Mark key={n} m={marks[Number(n)]} />)}
            </div>
          ))}
        </div>
      )}
      {g.questions?.map((q) => {
        const opts = FIXED[g.type] ?? (g.type === "choice" ? q.options : null);
        return (
          <div key={q.n} id={`q-${q.n}`} className={qcls(q.n)} onFocusCapture={() => onFocus(q.n)}>
            <p className="ex-qtext"><b>{q.n}</b> {q.text}</p>
            {g.type === "match" ? (
              <select className="ex-select" aria-label={`Question ${q.n}`} value={answers[q.n] ?? ""} onChange={(e) => set(q.n, e.target.value)}>
                <option value="" />
                {g.option_keys!.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            ) : (
              <div className="ex-opts" role="radiogroup" aria-label={`Question ${q.n}`}>
                {opts!.map((o, i) => {
                  const value = g.type === "choice" ? "ABCDEFG"[i] : o;
                  return (
                    <label key={o} className={answers[q.n] === value ? "is-on" : ""}>
                      <input type="radio" name={`q${q.n}`} checked={answers[q.n] === value} onChange={() => set(q.n, value)} />
                      {g.type === "choice" && <b>{value}</b>}<span>{o}</span>
                    </label>
                  );
                })}
              </div>
            )}
            {marks[q.n] && <Mark m={marks[q.n]} />}
          </div>
        );
      })}
    </section>
  );
}

/* ---------------------------------------------------------------- listening audio */
function useListening(parts: SimPart[], mode: Mode, onPart: (i: number) => void) {
  const [playing, setPlaying] = useState<number | null>(null);
  const run = useRef(0);
  const file = useRef<HTMLAudioElement | null>(null);
  // a licensed recording (Cambridge) plays as it is: it carries its own announcements and reading time
  const playFile = (url: string) => new Promise<void>((done) => {
    const a = file.current ?? (file.current = new Audio());
    a.onended = a.onerror = a.onpause = () => done();
    a.src = url;
    a.play().catch(() => done());
  });
  const halt = () => { file.current?.pause(); stopSpeaking(); };
  const say = (text: string, voice: number) => new Promise<void>((done) => { if (!speak(text, { voiceIndex: voice, onEnd: done, rate: 0.95 })) done(); });
  const wait = (ms: number, id: number) => new Promise<void>((done) => { const h = setInterval(() => { if (run.current !== id) { clearInterval(h); done(); } }, 200); setTimeout(() => { clearInterval(h); done(); }, ms); });

  const playPart = useCallback(async (i: number, id: number, intro: boolean) => {
    const p = parts[i];
    const nums = partNumbers(p);
    setPlaying(i);
    onPart(i);
    if (p.audio_url) {
      await playFile(p.audio_url);
      return run.current === id;
    }
    if (intro) {
      await say(`${p.title}. You will now hear part ${i + 1}. First, you have some time to look at questions ${nums[0]} to ${nums[nums.length - 1]}.`, 1);
      await wait(mode === "exam" ? 20000 : 3000, id);
    }
    for (const line of p.script ?? []) {
      for (const s of sentences(line.text)) { if (run.current !== id) return false; await say(s, line.voice); }
    }
    if (run.current !== id) return false;
    await say(`That is the end of part ${i + 1}.`, 1);
    return true;
  }, [parts, mode, onPart]);

  const playAll = useCallback(async () => {
    const id = ++run.current;
    for (let i = 0; i < parts.length; i++) {
      if (!(await playPart(i, id, true)) || run.current !== id) return;
      await wait(5000, id);
    }
    if (run.current === id) {
      if (!parts.some((p) => p.audio_url)) await say("That is the end of the listening test. You now have two minutes to check your answers.", 1);
      setPlaying(null);
    }
  }, [parts, playPart]);

  const playOne = useCallback(async (i: number) => {
    halt();
    const id = ++run.current;
    await playPart(i, id, false);
    if (run.current === id) setPlaying(null);
  }, [playPart]);

  const stop = useCallback(() => { run.current++; halt(); setPlaying(null); }, []);
  // practice only: jump back 10 seconds in a recorded file (spoken scripts can only be replayed from the start)
  const back10 = useCallback(() => { const a = file.current; if (a && !a.paused) a.currentTime = Math.max(0, a.currentTime - 10); }, []);
  useEffect(() => () => { run.current++; halt(); }, []);
  return { playing, playAll, playOne, stop, back10 };
}

/* ---------------------------------------------------------------- screen */
export default function Exam() {
  const { slug = "" } = useParams();
  const [sp] = useSearchParams();
  const mode: Mode = sp.get("mode") === "practice" ? "practice" : "exam";
  const paperId = sp.get("paper");
  const full = sp.get("full") === "1";
  const q = useQuery(() => api.simTest(slug), [slug]);
  const pq = useQuery(() => (paperId ? api.simPaper(paperId) : Promise.resolve(null)), [paperId]);
  useDocumentTitle(q.data?.title ?? "IELTS");
  const back = paperId ? `/app/simulator/${paperId}` : "/app/simulator";
  if (q.error instanceof ApiError && q.error.code === "premium_required") {
    return (
      <div className="exam-err">
        <EmptyState title="This test is part of Premium" body="Upgrade to open every Cambridge test."
          action={<Link to="/app/plans" className="btn btn-primary">See plans</Link>} />
      </div>
    );
  }
  if (q.error) return <div className="exam-err"><ErrorState error={q.error} onRetry={q.reload} /></div>;
  if (!q.data) return <PageSkeleton />;
  // in a full test the sections follow each other: Listening, Reading, then Writing
  const order = (["listening", "reading", "writing"] as const).map((s) => pq.data?.sections[s]?.slug).filter(Boolean) as string[];
  const nextSlug = full ? order[order.indexOf(slug) + 1] : undefined;
  const next = nextSlug ? { href: `/exam/${nextSlug}?mode=exam&paper=${paperId}&full=1`, skill: content(nextSlug, pq.data) } : undefined;
  return <Sitting key={slug} test={q.data} mode={mode} back={back} next={next} full={full} />;
}

function content(slug: string, paper: SimPaperT | null | undefined) {
  const s = (["listening", "reading", "writing"] as const).find((k) => paper?.sections[k]?.slug === slug) ?? "reading";
  return s[0].toUpperCase() + s.slice(1);
}

function Sitting({ test, mode, back, next, full }: { test: SimTest; mode: Mode; back: string; next?: { href: string; skill: string }; full: boolean }) {
  const { user } = useAuth();
  const { lang } = useI18n();
  const nav = useNavigate();
  const writing = test.skill === "writing";
  const parts: SimPart[] = useMemo(() => test.parts ?? (test.tasks ?? []).map((_, i) => ({ title: `Part ${i + 1}`, instructions: "", groups: [] })), [test]);
  const [started, setStarted] = useState(false);
  const [part, setPart] = useState(0);
  const [current, setCurrent] = useState(1);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [texts, setTexts] = useState<string[]>(["", ""]);
  const [marks, setMarks] = useState<Record<number, SimMark>>({});
  const [elapsed, setElapsed] = useState(0);
  const [size, setSize] = useState<Size>("standard");
  const [contrast, setContrast] = useState<Contrast>("bw");
  const [settings, setSettings] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [result, setResult] = useState<SimResult | null>(null);
  const [wresult, setWresult] = useState<(WritingAnswer | null)[] | null>(null);
  const [split, setSplit] = useState(50);
  const audio = useListening(parts, mode, setPart);
  const [played, setPlayed] = useState<Set<number>>(new Set());   // practice: parts already played, so the button reads "Play again"

  const limit = (test.minutes + (test.skill === "listening" ? 2 : 0)) * 60;
  const left = Math.max(0, limit - elapsed);
  useEffect(() => {
    if (!started || result || wresult) return;
    const h = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(h);
  }, [started, result, wresult]);
  // a page reload or a stray back gesture would lose the paper: ask first
  useEffect(() => {
    if (!started || result || wresult) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [started, result, wresult]);

  const set = useCallback((n: number, v: string) => setAnswers((a) => ({ ...a, [n]: v })), []);
  const focusQ = (n: number) => {
    const pi = parts.findIndex((p) => partNumbers(p).includes(n));
    if (pi >= 0) setPart(pi);
    setCurrent(n);
    requestAnimationFrame(() => {
      const el = document.getElementById(`q-${n}`);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      el?.querySelector<HTMLElement>("input, select")?.focus({ preventScroll: true });
    });
  };

  async function finish() {
    setConfirm(false);
    setBusy(true);
    setErr(null);
    audio.stop();
    try {
      if (writing) {
        const out = await Promise.all((test.tasks ?? []).map((tk, i) =>
          words(texts[i]) >= 20
            ? api.evaluateWriting({ prompt_id: tk.id, text: texts[i], mode, seconds: elapsed, feedback_language: lang })
            : Promise.resolve(null)));
        setWresult(out);
      } else {
        setResult(await api.simSubmit(test.slug, answers, mode));
      }
    } catch (x) { setErr(x); } finally { setBusy(false); }
  }
  useEffect(() => { if (mode === "exam" && started && left === 0 && !result && !wresult && !busy) finish(); }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  async function checkPart() {
    const nums = partNumbers(parts[part]);
    const mine = Object.fromEntries(nums.map((n) => [String(n), answers[n] ?? ""]));
    const r = await api.simCheck(test.slug, mine);
    setMarks((m) => ({ ...m, ...Object.fromEntries(r.items.map((i) => [i.n, i])) }));
  }

  const cls = `exam size-${size} contrast-${contrast}`;
  const candidate = user?.name ?? "Candidate";

  /* ---------- start screen ---------- */
  if (!started) {
    return (
      <div className={cls} dir="ltr" lang="en">
        <div className="ex-start">
          <h1>{test.title}</h1>
          <p className="ex-mode">{mode === "exam" ? "Exam mode" : "Practice mode"}</p>
          <dl>
            <dt>Time</dt><dd>{mode === "exam" ? `${test.minutes} minutes` : "No time limit"}</dd>
            <dt>Candidate</dt><dd>{candidate}</dd>
          </dl>
          <h2>Instructions to candidates</h2>
          <ul>
            {writing ? <>
              <li>Answer both parts. You should spend about 20 minutes on Part 1 and 40 minutes on Part 2.</li>
              <li>Part 2 contributes twice as much as Part 1 to your writing score.</li>
            </> : <>
              <li>Answer all the questions.</li>
              <li>You can change your answers at any time during the test.</li>
              <li>There are 40 questions in this test. Each question carries one mark.</li>
              {test.skill === "listening" && <li>{mode === "exam" ? "You will hear each recording ONCE only." : "In practice mode you can play each part again."}</li>}
            </>}
            <li>Use the navigation bar at the bottom of the screen to move between questions.</li>
          </ul>
          {test.skill === "listening" && !ttsSupported() && !parts.some((p) => p.audio_url) && <p className="ex-warn">Your browser cannot play the recordings. Try Chrome or Edge.</p>}
          <div className="ex-start-actions">
            <Link to={back} className="ex-btn ex-btn-quiet">Back</Link>
            <button type="button" className="ex-btn" onClick={() => { setStarted(true); if (test.skill === "listening" && mode === "exam") audio.playAll(); }}>Start test</button>
          </div>
          <p className="ex-fine">{test.slug.startsWith("cambridge-")
            ? "Cambridge IELTS practice test, used under licence. Bands are estimates, not official IELTS results."
            : "Smoothie practice simulation. Original questions in the IELTS format; not an official IELTS test."}</p>
        </div>
      </div>
    );
  }

  /* ---------- results ---------- */
  if (result || wresult) {
    return (
      <div className={cls} dir="ltr" lang="en">
        <div className="ex-results">
          <h1>{test.title} — results</h1>
          {result && <>
            <div className="ex-score"><div><span>Score</span><b>{result.score} / {result.total}</b></div><div><span>Estimated band</span><b>{result.band.toFixed(1)}</b></div></div>
            <table className="ex-table">
              <thead><tr><th>Q</th><th>Your answer</th><th>Correct answer</th><th>Explanation</th></tr></thead>
              <tbody>
                {result.items.map((m) => (
                  <tr key={m.n} className={m.correct ? "is-ok" : "is-bad"}>
                    <td>{m.n}</td><td>{m.given || "—"} {m.correct ? <Check aria-label="correct" /> : <X aria-label="wrong" />}</td><td>{m.answer}</td><td>{m.explain}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {test.skill === "listening" && (
              <details className="ex-transcript"><summary>Transcripts</summary>
                {parts.map((p) => <div key={p.title}><h3>{p.title}</h3>{p.script?.map((l, i) => <p key={i}>{l.text}</p>)}</div>)}
              </details>
            )}
          </>}
          {wresult && (() => {
            const b = wresult.map((a) => a?.overall_band ?? 0);
            return <>
              <div className="ex-score">
                <div><span>Task 1</span><b>{wresult[0] ? b[0].toFixed(1) : "—"}</b></div>
                <div><span>Task 2</span><b>{wresult[1] ? b[1].toFixed(1) : "—"}</b></div>
                <div><span>Writing band</span><b>{floorHalf((b[0] + 2 * b[1]) / 3).toFixed(1)}</b></div>
              </div>
              <p>Task 2 counts twice as much as Task 1. A task with fewer than 20 words was not marked.</p>
              <ul className="ex-links">{wresult.map((a, i) => a && <li key={i}><Link to={`/app/writing/answers/${a.id}`}>Full examiner feedback for Task {i + 1}</Link></li>)}</ul>
            </>;
          })()}
          <div className="ex-start-actions">
            {next ? <>
              <Link to={back} className="ex-btn ex-btn-quiet">Stop here</Link>
              <Link to={next.href} className="ex-btn">Continue to {next.skill}</Link>
            </> : <>
              {!full && <button type="button" className="ex-btn ex-btn-quiet" onClick={() => nav(0)}>Try again</button>}
              <Link to={back} className="ex-btn">{full ? "Finish the test" : "Back to the test"}</Link>
            </>}
          </div>
        </div>
      </div>
    );
  }

  /* ---------- the paper ---------- */
  const p = parts[part];
  const nums = writing ? [] : partNumbers(p);
  const task = writing ? test.tasks![part] : null;

  return (
    <div className={cls} dir="ltr" lang="en">
      <header className="ex-head">
        <span className="ex-brand">Smoothie</span>
        <span className="ex-cand">{candidate}</span>
        <span className={`ex-timer ${mode === "exam" && left < 300 ? "is-low" : ""}`} role="timer">
          {mode === "exam" ? `${Math.ceil(left / 60)} minutes left` : `Practice · ${clock(elapsed)}`}
        </span>
        <span className="ex-head-tools">
          {test.skill === "listening" && audio.playing !== null && <span className="ex-playing"><Volume2 aria-hidden="true" />Playing</span>}
          <button type="button" className="ex-icon" aria-label="Settings" aria-expanded={settings} onClick={() => setSettings((s) => !s)}><Settings /></button>
        </span>
        {settings && (
          <div className="ex-settings" role="dialog" aria-label="Settings">
            <p>Text size</p>
            <div>{(["standard", "large", "xlarge"] as Size[]).map((s) => <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)}>{s === "xlarge" ? "Extra large" : s[0].toUpperCase() + s.slice(1)}</button>)}</div>
            <p>Colour</p>
            <div>{([["bw", "Black on white"], ["wb", "White on black"], ["yb", "Yellow on black"]] as [Contrast, string][]).map(([c, l]) =>
              <button key={c} type="button" aria-pressed={contrast === c} onClick={() => setContrast(c)}>{l}</button>)}</div>
          </div>
        )}
      </header>

      <div className="ex-part">
        <b>{p.title}</b>
        <span>{writing ? (part === 0 ? "You should spend about 20 minutes on this task." : "You should spend about 40 minutes on this task.") : p.instructions}</span>
        {test.skill === "listening" && mode === "practice" && (
          audio.playing === part ? (
            <span className="ex-audio-ctl">
              <button type="button" className="ex-btn ex-btn-sm" onClick={audio.stop}><Pause aria-hidden="true" />Stop</button>
              <button type="button" className="ex-btn ex-btn-sm" onClick={() => audio.playOne(part)}><RotateCcw aria-hidden="true" />Replay</button>
              {p.audio_url && <button type="button" className="ex-btn ex-btn-sm" onClick={audio.back10} aria-label="Go back 10 seconds">−10 s</button>}
            </span>
          ) : (
            <button type="button" className="ex-btn ex-btn-sm" onClick={() => { audio.playOne(part); setPlayed((s) => new Set(s).add(part)); }}>
              {played.has(part) ? <RotateCcw aria-hidden="true" /> : <Play aria-hidden="true" />}{played.has(part) ? "Play again" : `Play ${p.title}`}
            </button>
          )
        )}
      </div>

      <main className={`ex-body ${test.skill === "listening" ? "is-single" : ""}`} style={{ ["--split" as string]: `${split}%` }}>
        {test.skill === "reading" && p.passage && (
          <Highlightable key={part} className="ex-pane ex-passage">
            <h2>{p.passage.title}</h2>
            {p.passage.paragraphs.map((t, i) => <p key={i}>{t}</p>)}
          </Highlightable>
        )}
        {writing && task && (
          <Highlightable key={part} className="ex-pane ex-passage">
            <p><b>{task.prompt}</b></p>
            <p>{task.instruction}</p>
            <p>Write at least {task.min_words} words.</p>
            {task.visual && <WritingChart v={task.visual} />}
            {task.image_url && <img className="ex-chart" src={task.image_url} alt={`Task ${task.task} visual`} />}
          </Highlightable>
        )}
        {test.skill !== "listening" && (
          <div className="ex-divider" role="separator" aria-orientation="vertical" aria-label="Resize"
            onPointerDown={(e) => {
              const body = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
              const move = (ev: PointerEvent) => setSplit(Math.min(75, Math.max(25, ((ev.clientX - body.left) / body.width) * 100)));
              const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
              window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
            }} />
        )}
        <div className="ex-pane ex-questions">
          {writing ? (
            <div className="ex-write">
              <textarea aria-label={`${p.title} answer`} spellCheck={false} value={texts[part]}
                onChange={(e) => setTexts((x) => x.map((v, i) => (i === part ? e.target.value : v)))} />
              <p className="ex-wc">Word count: {words(texts[part])}</p>
            </div>
          ) : (
            <Highlightable live key={`${test.slug}-${part}`} className="ex-groups">
              {p.groups.map((g) => <Group key={g.range[0]} g={g} answers={answers} set={set} marks={marks} current={current} onFocus={setCurrent} />)}
            </Highlightable>
          )}
          {test.skill === "listening" && mode === "practice" && Object.keys(marks).some((n) => nums.includes(Number(n))) && (
            <details className="ex-transcript"><summary>Transcript</summary>{p.script?.map((l, i) => <p key={i}>{l.text}</p>)}</details>
          )}
        </div>
      </main>

      <footer className="ex-nav">
        <nav aria-label="Questions">
          {parts.map((pp, pi) => {
            const pn = writing ? [] : partNumbers(pp);
            const done = writing ? (words(texts[pi]) > 0 ? 1 : 0) : pn.filter((n) => (answers[n] ?? "").trim()).length;
            return (
              <div key={pp.title} className={`ex-navpart ${pi === part ? "is-current" : ""}`}>
                <button type="button" className="ex-navlabel" onClick={() => (writing ? setPart(pi) : focusQ(pn[0]))}>
                  {pp.title}{pi !== part && <span> {done} of {writing ? 1 : pn.length}</span>}
                </button>
                {pi === part && !writing && pn.map((n) => (
                  <button key={n} type="button" onClick={() => focusQ(n)} aria-label={`Question ${n}`}
                    className={`ex-num ${(answers[n] ?? "").trim() ? "is-answered" : ""} ${current === n ? "is-current" : ""} ${marks[n] ? (marks[n].correct ? "is-ok" : "is-bad") : ""}`}>{n}</button>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="ex-nav-actions">
          {mode === "practice" && !writing && <button type="button" className="ex-btn ex-btn-quiet" onClick={checkPart}>Check this part</button>}
          <button type="button" className="ex-icon" aria-label="Previous" disabled={writing ? part === 0 : current <= 1}
            onClick={() => (writing ? setPart(part - 1) : focusQ(current - 1))}><ArrowLeft /></button>
          <button type="button" className="ex-icon" aria-label="Next" disabled={writing ? part === parts.length - 1 : current >= (test.total ?? 40)}
            onClick={() => (writing ? setPart(part + 1) : focusQ(current + 1))}><ArrowRight /></button>
          <button type="button" className="ex-btn ex-finish" onClick={() => setConfirm(true)} disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}<Check aria-hidden="true" />{busy ? (writing ? "Marking…" : "Submitting…") : "Finish"}
          </button>
        </div>
      </footer>
      {err !== null && <div className="ex-error" role="alert">Something went wrong while submitting. Your answers are still here — try again.</div>}

      <ConfirmDialog open={confirm} danger={false} title="Finish the test?"
        body={writing ? "Your answers will be sent to the examiner for marking." : `You have answered ${Object.values(answers).filter((v) => v.trim()).length} of ${test.total ?? 40} questions. You cannot change your answers after this.`}
        confirmLabel="Finish" onConfirm={finish} onCancel={() => setConfirm(false)} />
    </div>
  );
}
