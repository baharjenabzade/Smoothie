import "@fontsource/caveat/latin-600.css";
import { BookOpenText, Plus, Trash2, Wand2, type LucideIcon } from "lucide-react";
import * as React from "react";
import { Cover } from "./Illustrations";
import "../styles/journal.css";

/*
 * The learner's own stories as an open paper journal: one story per double page, turned with a swipe, the arrow
 * keys or a click on a side stack. The left page is lined paper with the title and the start of the story; the right
 * page is a scrapbook: a taped print, the topics on washi tape and how many cue cards the story fits.
 * Adapted from an open-source 3D "journal spread carousel": the page-turn maths is kept, the content is ours.
 */

export type JournalStory = {
  id: number; title: string; body: string; date: string; topics: string[]; fits: string; seed: string;
  /** a picture for the story's topic group, when there is one; otherwise drawn art */
  photo?: string;
};
export type JournalAction = "open" | "check" | "delete" | "new";

const OPEN = 5;     // the centre spread's slight V at the spine, degrees
const SIDE = 80;    // how far a stacked page turns towards the middle
const FOLD = 174;   // a page folding shut over its partner

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
/** 5:4 on wide stages, taller pages on a portrait phone. */
const aspectFor = (w: number, h: number) => (w < 640 && h > w ? 0.86 : 1.25);
function spreadWidth(w: number, h: number) {
  if (w <= 0 || h <= 0) return 0;
  return Math.round(Math.min(w * (w < 640 ? 0.9 : 0.62), h * 0.92 * aspectFor(w, h), 980));
}
/** Where a spread `p` steps from the centre sits: 0 open in the middle, ±1 the first page of each stack. */
function poseFor(p: number, w: number) {
  const d = Math.abs(p), a = d < 1 ? d : 1, s = p < 0 ? -1 : 1, out = d > 1 ? d - 1 : 0;
  const x = s * (a * (w * 0.5 + w * 0.03) + out * w * 0.055);
  const z = -(a * w * 0.42 + out * w * 0.06);
  const fold = a * a;
  const left = p > 0 ? OPEN + (FOLD - OPEN) * fold : OPEN + (SIDE - OPEN) * a;
  const right = p < 0 ? -(OPEN + (FOLD - OPEN) * fold) : -(OPEN + (SIDE - OPEN) * a);
  const shade = (deg: number) => clamp((Math.abs(deg) - OPEN) / 95, 0, 0.62);
  return { x, z, left, right, shadeLeft: shade(left), shadeRight: shade(right), opacity: clamp(7.2 - d, 0, 1), hidden: d > 7.2 };
}
const settle = (pos: number, v: number, n: number) => clamp(Math.round(pos + clamp(v * 0.18, -1.5, 1.5)), 0, Math.max(0, n - 1));
const durationFor = (steps: number) => (steps <= 0 ? 0 : Math.round(560 * Math.sqrt(Math.min(steps, 12))));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function Sheet({ s, more }: { s: JournalStory; more: string }) {
  return (
    <div className="jr-sheet">
      <div className="jr-left">
        <span className="jr-date">{s.date}</span>
        <h3 className="jr-title" dir="auto">{s.title}</h3>
        <svg className="jr-swash" viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true"><path d="M2 7c18-5 34-5 52-2s38 3 64-3" /></svg>
        <p className="jr-body" dir="auto">{s.body}</p>
        <span className="jr-more">{more}</span>
      </div>
      <div className="jr-right">
        <figure className="jr-print">
          {s.photo ? <img className="jr-print-photo" src={s.photo} alt="" draggable={false} loading="lazy" decoding="async" />
            : <Cover seed={s.seed} height={400} className="jr-print-art" />}
          {s.topics[0] && <figcaption dir="auto">{s.topics[0]}</figcaption>}
        </figure>
        <div className="jr-tapes">{s.topics.slice(1, 4).map((tp, i) => <span key={i} className={`jr-tape t${i}`} dir="auto">{tp}</span>)}</div>
        <svg className="jr-doodle" viewBox="0 0 40 40" aria-hidden="true">
          <path d="M20 4l4.2 10.4L35 15.6l-8.4 7 2.7 11L20 27.6l-9.3 6 2.7-11-8.4-7 10.8-1.2z" />
          <path className="jr-doodle-dash" d="M6 36c4-2 7-2 11 0" />
        </svg>
        <div className="jr-note">
          <i className="jr-pin" aria-hidden="true" />
          <p dir="auto">{s.fits}</p>
        </div>
      </div>
    </div>
  );
}

export function JournalSpreads({ stories, rtl, labels, onAction, height = "min(78svh, 720px)" }: {
  stories: JournalStory[];
  rtl: boolean;
  labels: { region: string; more: string; open: string; check: string; delete: string; new: string; spread: (title: string, i: number, n: number) => string };
  onAction: (a: JournalAction, story: JournalStory | null) => void;
  height?: string;
}) {
  const n = stories.length;
  const dir = rtl ? -1 : 1;                      // in Persian the next page lies to the left
  const [index, setIndex] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const stageRef = React.useRef<HTMLDivElement>(null);
  const items = React.useRef<(HTMLDivElement | null)[]>([]);
  const pages = React.useRef<(HTMLDivElement | null)[]>([]);
  const width = React.useRef(0);                 // cached on resize; the frame loop never measures
  const pos = React.useRef(0);
  const target = React.useRef(0);
  const tween = React.useRef<null | { from: number; to: number; t0: number; dur: number; ease: (t: number) => number }>(null);
  const raf = React.useRef(0);
  const drag = React.useRef<null | { id: number; x: number; from: number; lastX: number; lastT: number; v: number; moved: boolean }>(null);
  const reduced = React.useRef(false);

  const paint = React.useCallback(() => {
    const w = width.current;
    if (!w) return;
    for (let i = 0; i < items.current.length; i++) {
      const el = items.current[i];
      if (!el) continue;
      const q = poseFor(dir * (i - pos.current), w);
      if (q.hidden) { el.style.visibility = "hidden"; continue; }
      el.style.visibility = "visible";
      el.style.opacity = String(q.opacity);
      el.style.transform = `translate3d(${q.x.toFixed(2)}px,0,${q.z.toFixed(2)}px)`;
      const l = pages.current[i * 2], r = pages.current[i * 2 + 1];
      if (l) { l.style.transform = `rotateY(${q.left.toFixed(2)}deg)`; l.style.setProperty("--jr-s", q.shadeLeft.toFixed(3)); }
      if (r) { r.style.transform = `rotateY(${q.right.toFixed(2)}deg)`; r.style.setProperty("--jr-s", q.shadeRight.toFixed(3)); }
    }
  }, [dir]);

  const frame = React.useCallback((t: number) => {
    raf.current = 0;
    const tw = tween.current;
    if (tw) {
      const k = tw.dur > 0 ? clamp((t - tw.t0) / tw.dur, 0, 1) : 1;
      pos.current = tw.from + (tw.to - tw.from) * tw.ease(k);
      if (k >= 1) tween.current = null;
    }
    paint();
    if (tween.current) raf.current = requestAnimationFrame(frame);
  }, [paint]);
  const kick = React.useCallback(() => { if (!raf.current) raf.current = requestAnimationFrame(frame); }, [frame]);

  const go = React.useCallback((to: number, ease = easeInOut) => {
    const next = clamp(to, 0, Math.max(0, n - 1));
    if (next !== target.current) { target.current = next; setIndex(next); }
    tween.current = { from: pos.current, to: next, t0: performance.now(), dur: reduced.current ? 0 : durationFor(Math.abs(next - pos.current)), ease };
    kick();
  }, [n, kick]);

  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => { reduced.current = mq.matches; };
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  React.useEffect(() => {
    const stage = stageRef.current, root = rootRef.current;
    if (!stage || !root) return;
    const ro = new ResizeObserver(([e]) => {
      const { width: sw, height: sh } = e.contentRect;
      const w = spreadWidth(sw, sh);
      width.current = w;
      root.style.setProperty("--jr-w", w + "px");
      root.style.setProperty("--jr-h", Math.round(w / aspectFor(sw, sh)) + "px");
      paint();
    });
    ro.observe(stage);
    return () => { ro.disconnect(); cancelAnimationFrame(raf.current); raf.current = 0; };
  }, [paint]);

  React.useEffect(() => { if (pos.current > n - 1) go(n - 1); else paint(); }, [n, go, paint]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || n < 1) return;
    tween.current = null;
    drag.current = { id: e.pointerId, x: e.clientX, from: pos.current, lastX: e.clientX, lastT: e.timeStamp, v: 0, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current, w = width.current;
    if (!d || d.id !== e.pointerId || !w) return;
    const dx = (e.clientX - d.x) * dir;
    if (!d.moved && Math.abs(dx) > 6) { d.moved = true; setDragging(true); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
    if (!d.moved) return;
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.v = d.v * 0.6 + (-((e.clientX - d.lastX) * dir) / (w * 0.42) / (dt / 1000)) * 0.4;
    d.lastX = e.clientX; d.lastT = e.timeStamp;
    pos.current = clamp(d.from - dx / (w * 0.42), -0.3, n - 0.7);
    kick();
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null; setDragging(false);
    if (d.moved) { go(settle(pos.current, d.v, n), easeOut); return; }
    // a tap on a side stack turns to it; a tap on the open spread opens the story
    const hit = (e.target as HTMLElement).closest("[data-i]");
    const i = hit ? Number(hit.getAttribute("data-i")) : target.current;
    if (i === target.current) onAction("open", stories[i] ?? null); else go(i);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    const step: Record<string, number> = { ArrowRight: dir, ArrowLeft: -dir, ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };
    if (e.key in step) go(target.current + step[e.key]);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(n - 1);
    else if (e.key === "Enter") onAction("open", stories[target.current] ?? null);
    else return;
    e.preventDefault();
  };

  // trackpads swipe sideways; a vertical wheel is left to scroll the page
  React.useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let acc = 0, at = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      acc += e.deltaX;
      if (Math.abs(acc) < 40 || e.timeStamp - at < 320) return;
      at = e.timeStamp;
      go(target.current + (acc > 0 ? dir : -dir));
      acc = 0;
    };
    stage.addEventListener("wheel", onWheel, { passive: true });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [go, dir]);

  const current = stories[index] ?? null;
  const actions: { id: JournalAction; label: string; Icon: LucideIcon; primary?: boolean }[] = [
    { id: "open", label: labels.open, Icon: BookOpenText, primary: true },
    { id: "check", label: labels.check, Icon: Wand2 },
    { id: "delete", label: labels.delete, Icon: Trash2 },
    { id: "new", label: labels.new, Icon: Plus },
  ];

  return (
    <div ref={rootRef} className="jr-root" style={{ height }} tabIndex={0} role="region" aria-roledescription="carousel"
      aria-label={labels.region} onKeyDown={onKeyDown}>
      <div className="jr-desk" aria-hidden="true">
        <i className="jr-lamp" />
        <svg className="jr-pencil" viewBox="0 0 200 24">
          <rect x="14" y="4" width="150" height="16" rx="2" fill="#ffa37b" />
          <rect x="14" y="4" width="150" height="5" rx="2" fill="#fff" opacity=".25" />
          <rect x="164" y="4" width="20" height="16" fill="#e9dcc3" />
          <path d="M184 4l14 8-14 8z" fill="#f2d7b0" />
          <path d="M193 9l5 3-5 3z" fill="#2a2742" />
          <rect x="2" y="4" width="14" height="16" rx="3" fill="#f26d5b" />
          <rect x="14" y="4" width="6" height="16" fill="#c9c3d9" />
        </svg>
        <svg className="jr-ring" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="40" fill="none" stroke="#c98a5a" strokeWidth="5" strokeDasharray="190 12 30 20" opacity=".55" />
          <circle cx="52" cy="49" r="37" fill="none" stroke="#c98a5a" strokeWidth="1.5" opacity=".35" />
        </svg>
        <svg className="jr-clip" viewBox="0 0 30 70">
          <path d="M10 60V14a8 8 0 0 1 16 0v40a12 12 0 0 1-24 0V20" fill="none" stroke="#d7d3e6" strokeWidth="3" strokeLinecap="round" />
        </svg>
        {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={`jr-spark s${i}`} />)}
      </div>
      <div ref={stageRef} className="jr-stage" data-drag={dragging ? "" : undefined} dir="ltr"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <div className="jr-floor" aria-hidden="true" />
        <div className="jr-view">
          <div className="jr-scene">
            {stories.map((s, i) => (
              <div key={s.id} ref={(el) => { items.current[i] = el; }} className="jr-item" data-i={i} role="group"
                aria-roledescription="spread" aria-label={labels.spread(s.title, i + 1, n)} aria-hidden={i !== index}>
                {(["l", "r"] as const).map((side, k) => (
                  <div key={side} ref={(el) => { pages.current[i * 2 + k] = el; }} className="jr-page" data-side={side}>
                    <Sheet s={s} more={labels.more} />
                    <div className="jr-gutter" />
                    <div className="jr-shade" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="jr-bar">
        {actions.map(({ id, label, Icon, primary }) => (
          <button key={id} type="button" className={`jr-btn ${primary ? "is-primary" : ""}`} aria-label={label} title={label}
            onClick={() => onAction(id, id === "new" ? null : current)}>
            <Icon aria-hidden="true" />
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{current ? labels.spread(current.title, index + 1, n) : ""}</p>
    </div>
  );
}
