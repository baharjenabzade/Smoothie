import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { usePrefersReducedMotion } from "../lib/hooks";
import { usePrefs } from "../lib/prefs";
import { Illo } from "./Illustrations";
import { AnimatedGradient, type GradientParams } from "./AnimatedGradient";

/*
 * Closing call-to-action: "Your next answer can be smoother than your last."
 * Three jagged voice lines (coral, peach, violet) relax into the logo's smooth S-wave as the band scrolls in,
 * which is the headline, acted out. The words settle one by one and the button arrives last.
 * The morph uses SMIL (works in all modern browsers, Safari included); both shapes share the same command
 * structure so they interpolate point by point. The lowest line is also the top edge of the footer below: its colour
 * fills the space under the line. After the morph the wave sways slowly; reduced motion shows the smooth state, still.
 */

const W = 1200, N = 16;

// brand ink, deep violet and coral from tokens.css, slow and soft so the headline stays readable
const GRADIENT: GradientParams = {
  colors: ["#231f42", "#4b36b0", "#f26d5b"], rotation: -30, proportion: 22, scale: 0.35, speed: 10,
  distortion: 20, swirl: 50, swirlIterations: 8, softness: 100, offset: 200, shape: "checks", shapeSize: 30,
};

// light mode: the same swirl as a fruit smoothie, all bright enough for ink text
const GRADIENT_LIGHT: GradientParams = { ...GRADIENT, colors: ["#ffb08c", "#ff8577", "#b3a8ff"], proportion: 40 };

function rand(seed: number) { const x = Math.sin(seed * 12.9898) * 43758.5453; return x - Math.floor(x); }

function build(kind: "rough" | "smooth" | "sway", line: number) {
  const mid = 318 + line * 18, step = W / N, amp = 34 - line * 6;
  const angle = (i: number) => (i / N) * Math.PI * 2 - (kind === "sway" ? 1.5 : 0.6) + line * 0.35;
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const x = i * step;
    const y = kind === "rough"
      ? mid + (rand(i * 7 + line * 31) - 0.5) * (56 - line * 10) * (i % 2 ? 1 : -0.7)
      : mid - Math.sin(angle(i)) * amp;
    return [x, y] as const;
  });
  let d = `M${pts[0][0]} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    // rough: control points hug the endpoints (sharp corners); otherwise they follow the slope of the wave
    const k = kind === "rough" ? 0.08 : 1 / 3;
    const rise = (j: number) => kind === "rough" ? 0 : (-Math.cos(angle(j)) * amp * Math.PI * 2 / N) * k;
    d += ` C${(x0 + step * k).toFixed(1)} ${(y0 + rise(i - 1)).toFixed(1)}, ${(x1 - step * k).toFixed(1)} ${(y1 - rise(i)).toFixed(1)}, ${x1} ${y1.toFixed(1)}`;
  }
  return d;
}

export function FinalCta({ title, cta, to }: { title: string; cta: string; to: string }) {
  const ref = useRef<HTMLElement>(null);
  const [live, setLive] = useState(false);
  const [gl, setGl] = useState(false);
  const reduced = usePrefersReducedMotion();
  const { theme } = usePrefs();
  const lines = useMemo(() => [0, 1, 2].map((l) => ({ rough: build("rough", l), smooth: build("smooth", l), sway: build("sway", l) })), []);
  const words = title.split(" ");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reducedNow = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      setLive(true);
      if (reducedNow) return;
      el.querySelectorAll<SVGAnimateElement>("animate.fc-morph").forEach((a) => a.beginElement());
      el.querySelectorAll<SVGAnimateElement>("animate.fc-sway").forEach((a) => a.beginElementAt(1.8));
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={ref} className={`final ${live ? "is-live" : ""} ${gl ? "has-gl" : ""}`}>
      <AnimatedGradient className="fc-gradient" params={theme === "dark" ? GRADIENT : GRADIENT_LIGHT} onReady={setGl} />
      <svg className="fc-waves" viewBox={`0 270 ${W} 130`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {[{ line: 2, cls: "fc-shore", close: ` L${W} 401 L0 401 Z` }, ...lines.map((_, i) => ({ line: i, cls: `fc-line fc-l${i + 1}`, close: "" }))].map(({ line, cls, close }) => {
          const l = lines[line], rough = l.rough + close, smooth = l.smooth + close;
          return (
            <path key={cls} className={cls} d={reduced ? smooth : rough}>
              {/* starts rough; animates to smooth when triggered (fill=freeze keeps the end state) */}
              <animate className="fc-morph" attributeName="d" values={`${rough};${smooth}`} dur="1.8s" begin="indefinite"
                fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.6 0 0.2 1" />
              <animate className="fc-sway" attributeName="d" values={`${smooth};${l.sway + close};${smooth}`} dur="12s" begin="indefinite"
                repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines="0.45 0 0.55 1;0.45 0 0.55 1" />
            </path>
          );
        })}
      </svg>
      <div className="wrap final-inner">
        <h2 aria-label={title}>
          {words.map((w, i) => (
            <span key={i} aria-hidden="true">
              <span className="fc-word" style={{ ["--i" as string]: i }}>{w}</span>{i < words.length - 1 ? " " : ""}
            </span>
          ))}
        </h2>
        <Link className="final-btn" to={to}>
          <span>{cta}</span><Illo name="plane" size={62} />
        </Link>
      </div>
    </section>
  );
}
