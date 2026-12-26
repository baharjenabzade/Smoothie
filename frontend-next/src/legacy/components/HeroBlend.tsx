import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../lib/hooks";
import { useI18n } from "../lib/i18n";

/* An example spoken answer, as said and as smoothed. Kinds drive the counters. */
type Seg = { k: string } | { r: string; s: string; kind: "filler" | "grammar" | "word" };
const SEGS: Seg[] = [
  { r: "Um, ", s: "", kind: "filler" },
  { r: "I like", s: "I love", kind: "word" },
  { k: " my hometown because" },
  { r: ", uh,", s: "", kind: "filler" },
  { k: " it " },
  { r: "have", s: "has", kind: "grammar" },
  { k: " " },
  { r: "a lot of, like,", s: "lots of", kind: "filler" },
  { k: " old cafés, and the people " },
  { r: "is", s: "are", kind: "grammar" },
  { k: " " },
  { r: "very nice", s: "really welcoming", kind: "word" },
  { k: "." },
];
const CHANGES = SEGS.map((s, i) => ("r" in s ? i : -1)).filter((i) => i >= 0);

// timeline (ms)
const ROUGH_HOLD = 1500;
const STEP = 560;
const OUT = 280;
const SMOOTH_AT = ROUGH_HOLD + CHANGES.length * STEP;
const HOLD_END = SMOOTH_AT + 3600;
const LOOP = HOLD_END + 700;
const MAX_LOOPS = 2;

const W = 600, H = 132, MID = H / 2, N = 64;
const STRANDS = [
  { color: "var(--coral)", offset: -24, phase: 0 },
  { color: "var(--peach)", offset: 0, phase: 1.1 },
  { color: "var(--violet)", offset: 24, phase: 2.2 },
];

function strandPath(i: number, t: number, chaos: number): string {
  const s = STRANDS[i];
  let d = "";
  for (let p = 0; p <= N; p++) {
    const x = (p / N) * W;
    const u = p / N;
    const env = Math.pow(Math.sin(Math.PI * u), 0.7); // ends taper into a point
    const smooth = (12 + 6 * chaos) * Math.sin(u * Math.PI * 2.4 + t * 1.2 + s.phase * chaos);
    const jag = chaos * (10 * Math.sin(x * 0.14 + t * 3.3 + i * 1.7) + 7 * Math.sin(x * 0.37 - t * 5.1 + i * 2.9)
      + 4 * Math.sin(x * 0.81 + t * 7.3 + i));
    const y = MID + env * (smooth + jag + s.offset * chaos);
    d += `${p === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

export function HeroBlend() {
  const { t, fmt } = useI18n();
  const reduced = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const [segState, setSegState] = useState<("rough" | "out" | "in")[]>(() => CHANGES.map(() => "rough"));
  const [fading, setFading] = useState(false);
  const [done, setDone] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const lastKey = useRef("");

  const drawStatic = useCallback((chaos: number) => {
    pathRefs.current.forEach((p, i) => p?.setAttribute("d", strandPath(i, 0.6, chaos)));
  }, []);

  useEffect(() => {
    if (reduced) {
      setSegState(CHANGES.map(() => "in"));
      setFading(false);
      setDone(true);
      drawStatic(0);
      return;
    }
    let raf = 0;
    let visible = true;
    let timeline = 0;
    let wave = 0;
    let last = performance.now();
    let chaos = 1;
    let loops = 0;
    setDone(false);

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.15 });
    if (rootRef.current) io.observe(rootRef.current);

    const frame = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      if (visible && !document.hidden) {
        wave += dt / 1000;
        const finished = loops >= MAX_LOOPS - 1 && timeline >= SMOOTH_AT;
        if (!finished) timeline += dt;
        if (timeline >= LOOP) { timeline = 0; loops++; }

        const states = CHANGES.map((_, i) => {
          const at = ROUGH_HOLD + i * STEP;
          return timeline < at ? "rough" : timeline < at + OUT ? "out" : "in";
        }) as ("rough" | "out" | "in")[];
        const fade = timeline > HOLD_END;
        const key = states.join() + fade + finished;
        if (key !== lastKey.current) {
          lastKey.current = key;
          setSegState(states);
          setFading(fade);
          if (finished) setDone(true);
        }
        const progress = Math.min(1, Math.max(0, (timeline - ROUGH_HOLD) / (SMOOTH_AT - ROUGH_HOLD)));
        const target = fade ? 1 : 1 - progress;
        chaos += (target - chaos) * Math.min(1, dt / 260);
        const calm = finished ? 0.35 : 1; // slow the drift once the demo settles
        pathRefs.current.forEach((p, i) => p?.setAttribute("d", strandPath(i, wave * calm, chaos)));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [reduced, runKey, drawStatic]);

  let fillers = 0, grammar = 0, words = 0;
  CHANGES.forEach((idx, i) => {
    if (segState[i] !== "in") return;
    const s = SEGS[idx] as Extract<Seg, { kind: string }>;
    if (s.kind === "filler") fillers += s.r.split(",").filter((x) => /um|uh|like/i.test(x)).length || 1;
    else if (s.kind === "grammar") grammar++;
    else words++;
  });

  const smoothNow = segState.every((s) => s === "in");

  return (
    <figure className="blend" ref={rootRef} aria-labelledby="blend-caption">
      <figcaption id="blend-caption" className="blend-head">
        <span className="blend-label">{t("landing.demo.label")}</span>
        <span className="part-tag part-1">{t("part.short", { n: 1 })}</span>
      </figcaption>
      <p className="blend-q en">{t("landing.demo.question")}</p>

      <div className={`blend-stage ${fading ? "is-fading" : ""}`}>
        <span className="blend-state" aria-hidden="true">{smoothNow ? t("landing.demo.after") : t("landing.demo.before")}</span>
        <p className="blend-text en" aria-hidden="true">
          {SEGS.map((s, idx) => {
            if ("k" in s) return <span key={idx}>{s.k}</span>;
            const st = segState[CHANGES.indexOf(idx)];
            if (st === "in") return s.s ? <span key={idx} className={`seg-in seg-${s.kind}`}>{s.s}</span> : null;
            return <span key={idx} className={`seg-rough seg-${s.kind} ${st === "out" ? "is-out" : ""}`}>{s.r}</span>;
          })}
        </p>
        {/* accessible version of the example, without the animation */}
        <p className="sr-only en">
          As spoken: Um, I like my hometown because, uh, it have a lot of, like, old cafés, and the people is very nice.
          Smoothed: I love my hometown because it has lots of old cafés, and the people are really welcoming.
        </p>
      </div>

      <svg className="blend-ribbon" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {STRANDS.map((s, i) => (
          <path key={i} ref={(el) => { pathRefs.current[i] = el; }} d={strandPath(i, 0, 1)} stroke={s.color}
            fill="none" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </svg>

      <ul className="blend-counts" aria-hidden="true">
        <li><b className="num">{fmt.num(fillers)}</b> {t("landing.demo.fillers")}</li>
        <li><b className="num">{fmt.num(grammar)}</b> {t("landing.demo.grammar")}</li>
        <li><b className="num">{fmt.num(words)}</b> {t("landing.demo.words")}</li>
      </ul>

      {done && !reduced && (
        <button type="button" className="btn btn-quiet btn-sm blend-replay" onClick={() => { lastKey.current = ""; setRunKey((k) => k + 1); }}>
          <RotateCcw />{t("landing.demo.replay")}
        </button>
      )}
    </figure>
  );
}
