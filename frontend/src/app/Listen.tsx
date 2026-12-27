import { ArrowLeft, ArrowRight, BookOpen, Bookmark, BookmarkCheck, CheckCircle2, Clock, ExternalLink, Headphones, Mic, Pause, Play, Podcast, RotateCcw, RotateCw, SkipBack, SkipForward } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Cover } from "../components/Illustrations";
import { Waveform, fmtClock } from "../components/Waveform";
import { ErrorState, PageSkeleton, Skeleton, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { StickyNotes } from "../components/StickyNotes";
import { useDebounced, useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { NARRATION } from "../lib/narration";
import { textPeaks } from "../lib/peaks";
import { sentences, speak, stopSpeaking, ttsSupported } from "../lib/speech";
import type { ContentDetail, ContentKind, ContentSummary, Level } from "../lib/types";

const LEVELS: Level[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
const KINDS: ContentKind[] = ["story", "audiobook", "podcast", "reader"];
const KIND_ICON = { story: BookOpen, audiobook: Headphones, podcast: Podcast, reader: BookOpen };

export function LevelTag({ level }: { level: Level }) {
  const { t } = useI18n();
  return <span className="level-tag" data-level={level} title={t(`listen.cefr.${level}` as Key)}><b>{level}</b>{t(`listen.cefr.${level}` as Key)}</span>;
}

/* ---------------------------------------------------------------- library list */
export function ListenLibrary() {
  const { t, fmt, lang, topicName } = useI18n();
  const [kind, setKind] = useState<ContentKind | "">("");
  const [levels, setLevels] = useState<Level[]>([]);
  const [topic, setTopic] = useState("");
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 250);
  const topics = useQuery(() => api.topics(), []);
  const list = useQuery((s) => api.listen({ kind: kind || undefined, level: levels, topic: topic || undefined, q: dq || undefined }, s), [kind, levels.join(), topic, dq]);
  const toggleLevel = (lv: Level) => setLevels((xs) => (xs.includes(lv) ? xs.filter((x) => x !== lv) : [...xs, lv]));

  return (
    <div>
      <div className="listen-tools">
        <div className="seg" role="group" aria-label={t("listen.kind.all")}>
          <button type="button" aria-pressed={kind === ""} onClick={() => setKind("")}>{t("listen.kind.all")}</button>
          {KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{t(`listen.kind.${k}` as Key)}</button>)}
        </div>
        <div className="listen-levels" role="group" aria-label={t("listen.levels")}>
          {LEVELS.map((lv) => (
            <button key={lv} type="button" className="level-chip" data-level={lv} aria-pressed={levels.includes(lv)} onClick={() => toggleLevel(lv)}
              title={t(`listen.cefr.${lv}` as Key)}>{lv}</button>
          ))}
        </div>
        <select className="select" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label={t("listen.topic")}>
          <option value="">{t("listen.topic.all")}</option>
          {topics.data?.map((c) => (
            <optgroup key={c.key} label={lang === "fa" ? c.name_fa : c.name_en}>
              {c.topics.map((tp) => <option key={tp.slug} value={tp.slug}>{topicName(tp)}</option>)}
            </optgroup>
          ))}
        </select>
        <input type="search" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("listen.search")} aria-label={t("listen.search")} />
      </div>

      {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? (
        <div className="listen-grid">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={180} r={14} />)}</div>
      ) : list.data.items.length === 0 ? <p className="muted">{t("listen.empty")}</p> : (
        <>
          <p className="subtle" style={{ marginBottom: 12 }} aria-live="polite">{t("listen.count", { n: list.data.items.length })}</p>
          <div className="listen-grid">
            {list.data.items.map((c) => <ListenCard key={c.slug} c={c} fmtNum={fmt.num} />)}
          </div>
        </>
      )}
    </div>
  );
}

// Two faces in one card. At rest the scene fills the card, with the title and facts over a soft scrim.
// On hover or keyboard focus the scene draws back into a rounded frame and the title, summary and start button
// settle in below it. Touch screens show the open face; reduced motion switches faces without movement.
function ListenCard({ c }: { c: ContentSummary; fmtNum: (n: number) => string }) {
  const { t, topicName } = useI18n();
  const Icon = KIND_ICON[c.kind];
  const to = `/app/listen/${c.slug}`;
  const kindName = t(`listen.kind1.${c.kind}` as Key);
  const facts = (
    <>
      <span><Clock aria-hidden="true" />{t("listen.minutes", { n: c.minutes })}</span>
      {c.source === "external" ? <span className="lcard-ext"><ExternalLink aria-hidden="true" />{c.attribution}</span>
        : c.topics.slice(0, 2).map((tp) => <span key={tp.id}>{topicName(tp)}</span>)}
      {c.completed && <span className="badge-done"><CheckCircle2 aria-hidden="true" />{t("listen.done")}</span>}
    </>
  );
  return (
    <article className={`lcard lcard-${c.kind}`}>
      <div className="lcard-art">
        <Cover seed={c.slug} story={c.title} height={380} className="lcard-cover" />
        <span className="lcard-scrim" aria-hidden="true" />
        <div className="lcard-tags">
          <span className="lcard-pill"><Icon aria-hidden="true" />{kindName}</span>
          <LevelTag level={c.level} />
        </div>
      </div>
      <div className="lcard-rest" aria-hidden="true">
        <p className="lcard-rest-title">{c.title}</p>
        <div className="lcard-facts">{facts}</div>
      </div>
      <div className="lcard-open">
        <h3><Link to={to}>{c.title}</Link></h3>
        <p className="lcard-sum">{c.summary}</p>
        <div className="lcard-foot">
          <div className="lcard-facts">{facts}</div>
          <span className="btn btn-primary btn-sm lcard-cta" aria-hidden="true">{t("listen.start")}<ArrowRight className="flip" /></span>
        </div>
      </div>
    </article>
  );
}

/* ---------------------------------------------------------------- reader / player */
interface Utter { key: string; text: string; voice: number }

function escapeRe(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function withExpressions(text: string, re: RegExp | null, meanings: Map<string, string>) {
  if (!re) return text;
  return text.split(re).map((part, i) => {
    const m = meanings.get(part.toLowerCase());
    return m ? <mark key={i} className="expr" title={m}>{part}</mark> : <Fragment key={i}>{part}</Fragment>;
  });
}

export default function ListenItem() {
  const { slug } = useParams();
  const { t, fmt, lang } = useI18n();
  const toast = useToast();
  const q = useQuery(() => api.listenItem(slug!), [slug]);
  useDocumentTitle(q.data?.title ?? t("stories.tabs.listen"));
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(-1);
  const rec = NARRATION[slug!];
  const [rate, setRate] = useState(rec ? 1 : 0.95);
  const [done, setDone] = useState(false);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const run = useRef(0); // bumps on every play/pause, so a cancelled sentence's end event is ignored
  const audio = useRef<HTMLAudioElement | null>(null);
  const raf = useRef(0);
  const [time, setTime] = useState(0);

  useEffect(() => { setDone(!!q.data?.completed); }, [q.data?.completed]);
  useEffect(() => () => { run.current++; stopSpeaking(); }, []);

  useEffect(() => {
    if (!rec) return;
    const a = new Audio(rec.src);
    // "metadata" would fetch the file in two requests, and download managers (IDM) answer the second one with nothing
    a.preload = "none";
    a.onerror = () => { setPlaying(false); toast(t("error.generic")); };
    audio.current = a;
    return () => { cancelAnimationFrame(raf.current); a.pause(); audio.current = null; setPlaying(false); setCurrent(-1); setTime(0); };
  }, [rec]); // eslint-disable-line react-hooks/exhaustive-deps

  const { utters, speakers } = useMemo(() => buildUtters(q.data), [q.data]);
  const lineShape = useMemo(() => (utters.length ? textPeaks(utters.map((u) => u.text), 64) : []), [utters]);
  const exprRe = useMemo(() => {
    const ex = q.data?.expressions ?? [];
    return ex.length ? new RegExp(`(${ex.map((e) => escapeRe(e.phrase)).sort((a, b) => b.length - a.length).join("|")})`, "gi") : null;
  }, [q.data]);
  const meanings = useMemo(() => new Map((q.data?.expressions ?? []).map((e) => [e.phrase.toLowerCase(), e.meaning])), [q.data]);

  if (q.loading && !q.data) return <PageSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const c = q.data as ContentDetail;

  /** The recorded voice: plays from `at` (or where it was paused) and the highlight follows it. With `until`, one sentence. */
  function playRecording(at?: number, until = Infinity) {
    const a = audio.current;
    if (!a) return;
    cancelAnimationFrame(raf.current);
    a.playbackRate = rate;
    if (a.error) { a.load(); at ??= time; } // the connection broke: load again and go on from the same place
    if (at !== undefined) a.currentTime = at;
    a.onended = () => { rewind(); if (until === Infinity) markDone(); };
    setPlaying(true);
    const follow = () => {
      if (a.paused || a.error) return;
      showTime(a.currentTime);
      if (a.currentTime >= until) { a.pause(); setPlaying(false); setCurrent(-1); return; }
      raf.current = requestAnimationFrame(follow);
    };
    a.play().then(follow).catch((e: Error) => {
      if (e.name === "AbortError" || a.error) return; // paused before it started, or already reported by onerror
      setPlaying(false); setCurrent(-1); toast(t("error.generic"));
    });
  }
  function showTime(s: number) {
    setTime(Math.floor(s * 5) / 5); // five steps a second: smooth enough, without a render every frame
    setCurrent(Math.max(0, rec.cues.filter(([start]) => start <= s).length - 1));
  }
  function rewind() { setPlaying(false); setCurrent(-1); setTime(0); if (audio.current) audio.current.currentTime = 0; }
  function seek(s: number) {
    const to = Math.min(rec.duration - 0.1, Math.max(0, s));
    if (playing) playRecording(to);
    else if (audio.current) audio.current.currentTime = to;
    showTime(to);
  }
  function playFrom(i: number, single = false) {
    if (rec) { playRecording(...rec.cues[i]); return; } // only a tapped sentence comes here
    stopSpeaking();
    const id = ++run.current;
    if (i >= utters.length) { setPlaying(false); setCurrent(-1); markDone(); return; }
    setPlaying(true);
    setCurrent(i);
    speak(utters[i].text, {
      rate, voiceIndex: utters[i].voice,
      onEnd: () => {
        if (run.current !== id) return;
        if (single) { setPlaying(false); setCurrent(-1); return; }
        playFrom(i + 1);
      },
    });
  }
  function goTo(i: number) {
    const to = Math.min(utters.length - 1, Math.max(0, i));
    if (playing) playFrom(to); else setCurrent(to);
  }
  function pause() { run.current++; setPlaying(false); audio.current?.pause(); stopSpeaking(); }

  async function markDone() {
    if (done) return;
    try { await api.completeListen(c.slug); setDone(true); toast(t("listen.marked")); } catch { /* ignore */ }
  }

  async function saveExpr(phrase: string, meaning: string) {
    const example = utters.find((u) => u.text.toLowerCase().includes(phrase.toLowerCase()))?.text ?? "";
    try {
      await api.addVocab({ term: phrase, type: "expression", meaning, example, topic: c.title, source: "manual" });
    } catch (e) { if (!(e instanceof ApiError && e.code === "duplicate_term")) { toast(t("error.generic")); return; } }
    setSaved((s) => new Set(s).add(phrase));
    toast(t("dict.saved"));
  }

  const canPlay = !!rec || ttsSupported();
  let idx = -1;
  const sentenceSpan = (text: string) => {
    idx += 1;
    const i = idx;
    return (
      <span key={i} className={`sent ${current === i ? "is-current" : ""}`} onClick={() => canPlay && getSelection()?.isCollapsed !== false && playFrom(i, true)}>
        {withExpressions(text, exprRe, meanings)}{" "}
      </span>
    );
  };

  const speedPicker = (
    <label className="player-speed">
      <span className="sr-only">{t("listen.speed")}</span>
      <select className="select" value={rate} onChange={(e) => {
        const r = Number(e.target.value);
        setRate(r);
        if (audio.current) audio.current.playbackRate = r;
        else if (playing) pause();
      }}>
        {(rec ? [0.75, 0.85, 1, 1.2] : [0.75, 0.85, 0.95, 1.05, 1.2]).map((r) => <option key={r} value={r}>{r}×</option>)}
      </select>
    </label>
  );

  return (
    <>
      <Link to="/app/stories" className="btn btn-quiet btn-sm" style={{ marginBottom: 16, marginInlineStart: -12 }}><ArrowLeft className="flip" />{t("listen.back")}</Link>
      <Cover seed={c.slug} story={c.title} height={150} className="reader-cover" />
      <header className="reader-head">
        <div className="row" style={{ gap: 8 }}>
          <span className="lcard-kind">{t(`listen.kind1.${c.kind}` as Key)}</span>
          <LevelTag level={c.level} />
          <span className="subtle">{t("listen.minutes", { n: c.minutes })}</span>
          {done && <span className="badge-done"><CheckCircle2 aria-hidden="true" />{t("listen.done")}</span>}
        </div>
        <h1 className="en">{c.title}</h1>
        <p className="muted en">{c.summary}</p>
      </header>

      {c.source === "external" ? (
        <div className="panel stack" style={{ maxWidth: 640 }}>
          <p className="muted">{t("listen.externalNote", { source: c.attribution })}</p>
          <div><a className="btn btn-primary" href={c.external_url} target="_blank" rel="noopener noreferrer"><ExternalLink />{t("listen.openExternal", { source: c.attribution })}</a></div>
        </div>
      ) : (
        <div className="reader">
          <div className="reader-main">
            {canPlay && utters.length > 0 && (
              <div className="player" role="group" aria-label={t("listen.play")} dir="ltr">
                <div className="player-keys">
                  <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => (rec ? seek((audio.current?.currentTime ?? 0) - 5) : goTo(current - 1))}
                    aria-label={t(rec ? "listen.back5" : "listen.prev")}>{rec ? <RotateCcw /> : <SkipBack />}</button>
                  <button type="button" className="player-btn" onClick={() => (playing ? pause() : rec ? playRecording() : playFrom(Math.max(0, current)))}
                    aria-label={t(playing ? "listen.pause" : time > 0 || current >= 0 ? "listen.resume" : "listen.play")}>{playing ? <Pause /> : <Play />}</button>
                  <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => (rec ? seek((audio.current?.currentTime ?? 0) + 5) : goTo(current + 1))}
                    aria-label={t(rec ? "listen.forward5" : "listen.next")}>{rec ? <RotateCw /> : <SkipForward />}</button>
                </div>
                {rec ? (
                  <Waveform peaks={rec.peaks} at={time / rec.duration} value={time} max={rec.duration} step={0.5} format={(s) => fmtClock(s, fmt.num)}
                    ends={[fmtClock(time, fmt.num), fmtClock(rec.duration, fmt.num)]} label={t("listen.seek")} onSeek={seek} />
                ) : (
                  <Waveform peaks={lineShape} at={(current + 1) / utters.length} value={Math.max(0, current)} max={utters.length - 1} step={1}
                    format={(i) => fmt.num(Math.round(i) + 1)} ends={[fmt.num(current + 1), fmt.num(utters.length)]} label={t("listen.seekLine")} onSeek={goTo} />
                )}
                {speedPicker}
              </div>
            )}
            {canPlay && <p className="subtle" style={{ fontSize: 12, margin: "8px 0 24px" }}>{t(rec ? "listen.recorded" : "listen.deviceVoice")}</p>}

            <div className="reader-text en lookup-scope" lang="en">
              {c.body.map((sec, si) => (
                <section key={si}>
                  {sec.title && <h2>{sec.title}</h2>}
                  {sec.paragraphs?.map((p, pi) => <p key={pi}>{sentences(p).map(sentenceSpan)}</p>)}
                  {sec.lines?.map((l, li) => (
                    <p key={li} className={`pod-line spk-${speakers.indexOf(l.speaker) % 2}`}>
                      <b>{l.speaker}</b>
                      <span>{sentences(l.text).map(sentenceSpan)}</span>
                    </p>
                  ))}
                </section>
              ))}
            </div>
          </div>

          <aside className="reader-side">
            {c.expressions.length > 0 && (
              <section>
                <h2 className="h-sec" style={{ fontSize: "var(--fs-lg)" }}>{t("listen.expressions")}</h2>
                <ul className="expr-list">
                  {c.expressions.map((e) => (
                    <li key={e.phrase} className="expr-card">
                      <div className="expr-head">
                        <b className="expr-phrase en" lang="en">{e.phrase}</b>
                        {e.level && <LevelTag level={e.level} />}
                        <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => saveExpr(e.phrase, e.meaning)} disabled={saved.has(e.phrase)}
                          aria-label={`${t("listen.saveExpr")}: ${e.phrase}`}>{saved.has(e.phrase) ? <BookmarkCheck /> : <Bookmark />}</button>
                      </div>
                      {lang === "fa" && e.meaning_fa && <p className="expr-fa">{e.meaning_fa}</p>}
                      <p className="expr-mean en" lang="en">{e.meaning}</p>
                      {e.synonyms && e.synonyms.length > 0 && (
                        <div className="expr-syn">
                          <span className="expr-syn-label">{t("listen.synonyms")}</span>
                          <ul>{e.synonyms.map((w) => <li key={w} className="en" lang="en">{w}</li>)}</ul>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {c.cue_question && (
              <section className="retell">
                <h2 className="h-sec" style={{ fontSize: "var(--fs-lg)", marginBottom: 8 }}>{t("listen.retell")}</h2>
                <p className="subtle">{t("listen.retellBody")}</p>
                <p className="en" style={{ fontFamily: "Young Serif, Georgia, serif" }}>{c.cue_question.text}</p>
                <Link className="btn btn-primary btn-sm" to={`/app/practice?part=2&q=${c.cue_question.id}`}><Mic />{t("practice.title")}</Link>
              </section>
            )}
            <button type="button" className="btn btn-secondary" onClick={markDone} disabled={done}>
              <CheckCircle2 />{done ? t("listen.marked") : t("listen.markDone")}
            </button>
          </aside>
        </div>
      )}
      <StickyNotes page={`/app/listen/${c.slug}`} title={c.title} />
    </>
  );
}

function buildUtters(c?: ContentDetail) {
  const utters: Utter[] = [];
  const speakers: string[] = [];
  c?.body.forEach((sec, si) => {
    sec.paragraphs?.forEach((p, pi) => sentences(p).forEach((s, k) => utters.push({ key: `${si}-${pi}-${k}`, text: s, voice: 0 })));
    sec.lines?.forEach((l, li) => {
      if (!speakers.includes(l.speaker)) speakers.push(l.speaker);
      sentences(l.text).forEach((s, k) => utters.push({ key: `${si}-${li}-${k}`, text: s, voice: speakers.indexOf(l.speaker) }));
    });
  });
  return { utters, speakers };
}
