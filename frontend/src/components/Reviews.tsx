import { ArrowLeft, ArrowRight, PenLine, Star } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { usePrefersReducedMotion } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { PublicReview, ReviewsOut } from "../lib/types";
import { ConfirmDialog, Field, useToast } from "./ui";
import { SecHead } from "./SecHead";

/*
 * Real learner reviews. Everything shown comes from signed-in users through /api/reviews:
 * first name + last initial, an initials avatar (no photos), their rating, words and how many answers they've practised.
 * Until there are enough reviews the homepage invites the first ones instead of padding with invented quotes.
 */

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  const { t } = useI18n();
  return (
    <span className="stars" role="img" aria-label={t("reviews.starsLabel", { n: value })}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} width={size} height={size} aria-hidden="true" className={i <= Math.round(value) ? "on" : ""} />
      ))}
    </span>
  );
}

/** Reviews are plain text; people often type **bold** out of habit. Render that as bold instead of showing the stars. */
export function richText(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part);
}

function hue(name: string) { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 3; return h; }

export function Avatar({ name }: { name: string }) {
  const initials = name.replace(/\./g, "").split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  return <span className={`rv-avatar tone-${hue(name)}`} aria-hidden="true">{initials}</span>;
}

export function ReviewCard({ r, i = 0 }: { r: PublicReview; i?: number }) {
  const { t, fmt } = useI18n();
  return (
    <figure className="rv-card" style={{ ["--i" as string]: i }}>
      <svg className="rv-quote" width="34" height="30" viewBox="0 0 44 40" aria-hidden="true">
        <defs><linearGradient id={`rvq${r.id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--coral)" /><stop offset="1" stopColor="var(--violet)" /></linearGradient></defs>
        <path fill={`url(#rvq${r.id})`} d="M33.2 5.5q2.5 0 4.5 1.5a7.4 7.4 0 0 1 2.7 4 13 13 0 0 1 .5 3.6q0 2.9-1.1 5.9a23 23 0 0 1-3.1 5.6 33 33 0 0 1-4.6 4.9A35 35 0 0 1 26.5 35l-3.4-3.4q5.3-4.2 7.2-6.6 2-2.3 2-4.6-2.9-.3-4.8-2.5-1.9-2.1-1.9-5 0-3.1 2.2-5.3 2.2-2.2 5.3-2.2m-20.6 0q2.5 0 4.5 1.5a7.4 7.4 0 0 1 2.7 4 13 13 0 0 1 .5 3.6q0 2.9-1.1 5.9a23 23 0 0 1-3.1 5.6 33 33 0 0 1-4.6 4.9A35 35 0 0 1 5.9 35l-3.4-3.4q5.3-4.2 7.2-6.6 2-2.3 2-4.6-2.9-.3-4.8-2.5-1.9-2.1-1.9-5 0-3.1 2.2-5.3 2.2-2.2 5.3-2.2" />
      </svg>
      <Stars value={r.rating} />
      <blockquote dir="auto">{richText(r.text)}</blockquote>
      <figcaption>
        <Avatar name={r.name} />
        <span className="rv-who">
          <b dir="auto">{r.name}</b>
          <span className="subtle">{[r.context, r.answers ? t("reviews.answers", { n: fmt.num(r.answers) }) : ""].filter(Boolean).join(" · ")}</span>
        </span>
      </figcaption>
    </figure>
  );
}

const AUTOPLAY_MS = 6500;
// rotation per depth in the stack: alternating sides, a little uneven so it looks placed by hand
const ROT = ["0deg", "4deg", "-3.5deg", "1.8deg"];

/**
 * The review deck: cards sit in a loose, slightly rotated stack. The front card is readable and tilts gently
 * toward the pointer; every few seconds it is tossed aside and slides to the back while the next one comes up.
 * Autoplay pauses on hover, focus, when the deck is off screen, when the tab is hidden, and never runs with reduced motion.
 * With a single review the stack shows two blank sheets behind it, so the section still has depth.
 */
function ReviewDeck({ items }: { items: PublicReview[] }) {
  const { t, fmt } = useI18n();
  const reduced = usePrefersReducedMotion();
  const n = items.length;
  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState<{ idx: number; dir: 1 | -1 } | null>(null);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [tabHidden, setTabHidden] = useState(typeof document !== "undefined" && document.hidden);
  const deckRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ x: number; t: number; id: number } | null>(null);

  const go = useCallback((dir: 1 | -1) => {
    if (n < 2) return;
    setActive((a) => {
      setLeaving({ idx: a, dir });
      return (a + dir + n) % n;
    });
  }, [n]);

  // the tossed card returns to the stack once its exit has played
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => setLeaving(null), reduced ? 0 : 420);
    return () => window.clearTimeout(id);
  }, [leaving, reduced]);

  useEffect(() => {
    const el = deckRef.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  const playing = n > 1 && !reduced && !paused && visible && !tabHidden;
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => go(1), AUTOPLAY_MS);
    return () => window.clearTimeout(id);
  }, [playing, active, go]);

  // pointer tilt on the front card: transform is written directly, the CSS transition smooths it
  function onMove(e: RPointerEvent<HTMLDivElement>) {
    const el = tiltRef.current;
    if (!el || reduced || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg)`;
  }
  function resetTilt() { if (tiltRef.current) tiltRef.current.style.transform = ""; }

  // a quick horizontal flick on touch also changes card
  function onDown(e: RPointerEvent<HTMLDivElement>) {
    if (n < 2 || drag.current || e.pointerType === "mouse") return;
    drag.current = { x: e.clientX, t: performance.now(), id: e.pointerId };
  }
  function onUp(e: RPointerEvent<HTMLDivElement>) {
    const d = drag.current; drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, v = Math.abs(dx) / Math.max(1, performance.now() - d.t);
    if (Math.abs(dx) > 60 || (Math.abs(dx) > 16 && v > 0.11)) go(dx < 0 ? 1 : -1);
  }

  const sheets = n === 1 ? [1, 2] : [];
  return (
    <div className="rv-deck-wrap">
      <div ref={deckRef} className={`rv-deck ${n === 1 ? "is-single" : ""}`} aria-roledescription="carousel"
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => { setPaused(false); resetTilt(); }}
        onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
        onPointerMove={onMove} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }}>
        {sheets.map((d) => <div key={`sheet${d}`} className="rv-slot is-sheet" style={{ ["--d" as string]: d, ["--rot" as string]: ROT[d] }} aria-hidden="true" />)}
        {items.map((r, i) => {
          const d = (i - active + n) % n;
          const out = leaving?.idx === i;
          return (
            <div key={r.id} className={`rv-slot ${d === 0 ? "is-front" : ""} ${out ? "is-out" : ""} ${d > 2 && !out ? "is-hidden" : ""}`}
              style={{ ["--d" as string]: Math.min(d, 3), ["--rot" as string]: ROT[Math.min(d, 3)], ["--dir" as string]: leaving?.dir ?? 1, zIndex: out ? 20 : 10 - d }}
              aria-hidden={d !== 0} inert={d !== 0}
              role="group" aria-roledescription="slide" aria-label={t("reviews.position", { i: fmt.num(i + 1), n: fmt.num(n) })}>
              <div className="rv-tilt" ref={d === 0 ? (el) => { tiltRef.current = el; } : undefined}>
                <ReviewCard r={r} />
              </div>
            </div>
          );
        })}
      </div>
      {n > 1 && (
        <div className="rv-controls">
          <button type="button" className="btn btn-quiet btn-icon rv-nav" onClick={() => go(-1)} aria-label={t("reviews.prev")}><ArrowLeft /></button>
          <span className="rv-count" aria-live="polite">
            <b>{String(active + 1).padStart(2, "0")}</b><span>/</span>{String(n).padStart(2, "0")}
          </span>
          <span className={`rv-timer ${playing ? "is-on" : ""}`} aria-hidden="true"><i key={active} style={{ animationDuration: `${AUTOPLAY_MS}ms` }} /></span>
          <button type="button" className="btn btn-quiet btn-icon rv-nav" onClick={() => go(1)} aria-label={t("reviews.next")}><ArrowRight /></button>
        </div>
      )}
    </div>
  );
}

/** Homepage section: real reviews, or an honest invitation while there are none yet. */
export function LandingReviews() {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const [data, setData] = useState<ReviewsOut | null>(null);
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => { api.reviews(9).then(setData).catch(() => setData({ items: [], count: 0, average: null })); }, []);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.2 });
    io.observe(el); return () => io.disconnect();
  }, []);
  // signed in: straight to the form; otherwise sign in first, then land on the form
  const write = user ? "/app/account#review" : "/login";
  const writeState = user ? undefined : { from: "/app/account#review" };
  const has = !!data && data.items.length > 0;

  return (
    <section ref={ref} id="reviews" className={`section wrap rv-sec ${has ? "has-deck" : ""} ${seen ? "in-view" : ""}`} data-station>
      <div className="rv-head">
        <div>
          <h2 className="section-title">{t("reviews.title")}</h2>
          <p className="muted">{t("reviews.sub")}</p>
        </div>
        {data && data.count > 0 && data.average !== null && (
          <div className="rv-summary">
            <b>{fmt.band(data.average)}</b>
            <span><Stars value={data.average} size={18} />
              <span className="subtle">{data.count === 1 ? t("reviews.countOne") : t("reviews.count", { n: fmt.num(data.count) })}</span></span>
          </div>
        )}
        {has && <Link className="btn btn-secondary rv-write" to={write} state={writeState}><PenLine />{t("reviews.writeYours")}</Link>}
      </div>
      {data === null ? null : !has ? (
        <div className="rv-empty">
          <span className="rv-empty-stars" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <Star key={i} style={{ ["--i" as string]: i }} />)}</span>
          <h3>{t("reviews.emptyTitle")}</h3>
          <p className="muted">{t("reviews.emptyBody")}</p>
          <Link className="btn btn-primary" to={write} state={writeState}><PenLine />{t("reviews.write")}</Link>
        </div>
      ) : (
        <ReviewDeck items={data.items} />
      )}
    </section>
  );
}

/** Account page: write, edit or delete your own review. */
export function MyReview() {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const [mine, setMine] = useState<PublicReview | null | undefined>(undefined);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [context, setContext] = useState("");
  const [err, setErr] = useState<{ rating?: string; text?: string; form?: unknown }>({});
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [hover, setHover] = useState(0);

  useEffect(() => {
    api.myReview().then((r) => { setMine(r); if (r) { setRating(r.rating); setText(r.text); setContext(r.context); } }).catch(() => setMine(null));
    if (window.location.hash === "#review") setTimeout(() => document.getElementById("review")?.scrollIntoView({ block: "start", behavior: "smooth" }), 350);
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const fe: typeof err = {};
    if (!rating) fe.rating = t("reviews.pickStars");
    if (text.trim().length < 20) fe.text = t("reviews.tooShort");
    setErr(fe);
    if (fe.rating || fe.text) return;
    setBusy(true);
    try { const r = await api.saveReview({ rating, text: text.trim(), context: context.trim() }); setMine(r); toast(t("reviews.saved")); }
    catch (x) { setErr({ form: x }); } finally { setBusy(false); }
  }

  async function remove() {
    setConfirm(false);
    try { await api.deleteReview(); setMine(null); setRating(0); setText(""); setContext(""); toast(t("reviews.deleted")); }
    catch { toast(t("error.generic")); }
  }

  if (mine === undefined) return null;
  return (
    <section id="review" className="acct-sec" aria-labelledby="rv-h">
      <SecHead id="rv-h" icon={Star} title={t("reviews.mineTitle")} />
      <form className="stack" onSubmit={submit} noValidate>
        <p className="muted">{t("reviews.mineBody")}</p>
        {mine?.hidden && <div className="alert alert-info">{t("reviews.hiddenNote")}</div>}
        {err.form !== undefined && <div className="alert alert-error" role="alert">{errorText(err.form)}</div>}
        <fieldset className="rv-pick">
          <legend>{t("reviews.yourRating")}</legend>
          <div className="rv-pick-stars" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className={(hover || rating) >= n ? "on" : ""} onMouseEnter={() => setHover(n)}>
                <input type="radio" name="rv-rating" value={n} checked={rating === n} onChange={() => setRating(n)} />
                <Star aria-hidden="true" />
                <span className="sr-only">{t("reviews.starsLabel", { n })}</span>
              </label>
            ))}
          </div>
          {err.rating && <p className="field-error" role="alert">{err.rating}</p>}
        </fieldset>
        <Field label={t("reviews.textLabel")} error={err.text} hint={t("reviews.textHint")}>
          {({ id, describedBy, invalid }) => <textarea id={id} className="textarea" rows={4} maxLength={600} value={text} dir="auto"
            onChange={(e) => setText(e.target.value)} aria-invalid={invalid} aria-describedby={describedBy} />}
        </Field>
        <Field label={t("reviews.contextLabel")} hint={t("reviews.contextHint")}>
          {({ id, describedBy }) => <input id={id} className="input" maxLength={60} value={context} onChange={(e) => setContext(e.target.value)} aria-describedby={describedBy} />}
        </Field>
        <div className="row" style={{ gap: 8 }}>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" aria-hidden="true" />}{mine ? t("reviews.update") : t("reviews.publish")}</button>
          {mine && <button type="button" className="btn btn-quiet" onClick={() => setConfirm(true)}>{t("reviews.delete")}</button>}
        </div>
      </form>
      <ConfirmDialog open={confirm} title={t("reviews.deleteTitle")} body={t("reviews.deleteBody")} confirmLabel={t("reviews.delete")}
        onCancel={() => setConfirm(false)} onConfirm={remove} />
    </section>
  );
}
