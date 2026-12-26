import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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

const W = 600, H = 240, N = 64;
const TOPS = [26, 98, 170]; // where each layer of the smoothie starts

const swell = (i: number, u: number, t: number) => TOPS[i] + 7 * Math.sin(u * Math.PI * 2.4 + t * 1.2 + i * 2.1);

/** One finished layer, filled down to the bottom, with a slow swell on top. */
function layerPath(i: number, t: number): string {
  let d = `M0 ${H}`;
  for (let p = 0; p <= N; p++) d += `L${((p / N) * W).toFixed(1)} ${swell(i, p / N, t).toFixed(1)}`;
  return `${d}L${W} ${H}Z`;
}

type Rgb = [number, number, number];
const CW = 300, CH = 160;
const RND = Float32Array.from({ length: 4096 }, () => Math.random() * 2 - 1);

/** Smooth random field, about -1 to 1: neighbouring points get close values, so it draws round lumps. */
function lumps(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const at = (a: number, b: number) => RND[(a * 57 + b * 911) & 4095];
  const a = at(xi, yi), c = at(xi, yi + 1);
  const top = a + (at(xi + 1, yi) - a) * sx;
  return top + (c + (at(xi + 1, yi + 1) - c) * sx - top) * sy;
}

/**
 * The same three layers before they are blended. `chaos` 1 is unmixed lumps of fruit, the middle is a swirl, 0 is exactly
 * the layers of layerPath: every point asks which layer it belongs to after being pushed up or down by lump and swirl.
 */
function drawMix(ctx: CanvasRenderingContext2D, img: ImageData, colors: Rgb[], t: number, chaos: number) {
  const px = img.data;
  const lump = 300 * Math.pow(Math.max(0, (chaos - 0.25) / 0.75), 1.2);
  const swirl = 85 * Math.min(1, chaos * 1.7) * (1 - 0.6 * Math.max(0, chaos - 0.5) * 2);
  const soft = 3 + lump * 0.16 + swirl * 0.12; // how creamy the edge between two colours is
  const [a, b, c] = colors;
  const mix = (d: number) => { const k = Math.min(1, Math.max(0, d / soft + 0.5)); return k * k * (3 - 2 * k); };
  for (let x = 0; x < CW; x++) {
    const u = x / CW, X = u * W;
    const s0 = swell(0, u, t), s1 = swell(1, u, t), s2 = swell(2, u, t);
    const top = s0 + chaos * 10 * Math.sin(X * 0.045 + t * 3) * Math.sin(X * 0.021 - t * 1.7);
    for (let y = 0; y < CH; y++) {
      const o = (y * CW + x) * 4, Y = (y / CH) * H;
      if (Y < top) { px[o + 3] = 0; continue; }
      let v = Y + swirl * (Math.sin(X * 0.017 + 2.1 * Math.sin(Y * 0.024 + t * 1.3) + t * 1.6) + 0.55 * Math.sin(X * 0.034 - Y * 0.041 - t * 2.1));
      if (lump > 0) v += lump * lumps(X / 52 + 0.5 * Math.sin(Y * 0.03 + t), Y / 42 + 0.5 * Math.sin(X * 0.02 + t * 1.2));
      const k1 = mix(v - s1), k2 = mix(v - s2);
      for (let n = 0; n < 3; n++) { const ab = a[n] + (b[n] - a[n]) * k1; px[o + n] = ab + (c[n] - ab) * k2; }
      px[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function HeroBlend() {
  const { t, fmt } = useI18n();
  const reduced = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const mixRef = useRef<HTMLCanvasElement>(null);
  const countsRef = useRef<HTMLUListElement>(null);
  const [segState, setSegState] = useState<("rough" | "out" | "in")[]>(() => CHANGES.map(() => "rough"));
  const [fading, setFading] = useState(false);
  const [done, setDone] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const lastKey = useRef("");

  useEffect(() => {
    const canvas = mixRef.current, ctx = canvas?.getContext("2d");
    const img = ctx?.createImageData(CW, CH);
    const css = canvas && getComputedStyle(canvas);
    const colors = ["--l1", "--l2", "--l3"].map((v) => (css?.getPropertyValue(v).match(/[0-9a-f]{2}/gi) ?? []).map((h) => parseInt(h, 16)) as Rgb);
    const draw = (time: number, chaos: number) => {
      pathRefs.current.forEach((p, i) => p?.setAttribute("d", layerPath(i, time)));
      if (canvas && ctx && img) {
        canvas.style.opacity = String(chaos < 0.005 ? 0 : Math.min(1, chaos / 0.12)); // hands over to the crisp layers
        if (chaos >= 0.005) drawMix(ctx, img, colors, time, chaos);
      }
      if (countsRef.current) countsRef.current.style.opacity = String(Math.min(1, Math.max(0, (0.4 - chaos) / 0.3)));
    };
    if (reduced) {
      setSegState(CHANGES.map(() => "in"));
      setFading(false);
      setDone(true);
      draw(0.6, 0);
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
        draw(wave * calm, chaos);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [reduced, runKey]);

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

      <div className="pour" aria-hidden="true">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
          {TOPS.map((_, i) => <path key={i} ref={(el) => { pathRefs.current[i] = el; }} d={layerPath(i, 0)} />)}
        </svg>
        <canvas ref={mixRef} width={CW} height={CH} />
        <ul ref={countsRef}>
          <li><b className="num">{fmt.num(fillers)}</b> {t("landing.demo.fillers")}</li>
          <li><b className="num">{fmt.num(grammar)}</b> {t("landing.demo.grammar")}</li>
          <li><b className="num">{fmt.num(words)}</b> {t("landing.demo.words")}</li>
        </ul>
      </div>

      {done && !reduced && (
        <button type="button" className="btn btn-quiet btn-sm blend-replay" onClick={() => { lastKey.current = ""; setRunKey((k) => k + 1); }}>
          <RotateCcw />{t("landing.demo.replay")}
        </button>
      )}
    </figure>
  );
}
