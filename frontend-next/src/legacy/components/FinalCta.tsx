import { ArrowRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "../lib/navigation";
import { usePrefersReducedMotion } from "../lib/hooks";
import { AnimatedGradient, type GradientParams } from "./AnimatedGradient";

/*
 * Closing call-to-action: "Your next answer can be smoother than your last."
 * Three jagged voice lines (coral, peach, violet) relax into the logo's smooth S-wave as the band scrolls in,
 * which is the headline, acted out. The words settle one by one and the button arrives last.
 * The morph uses SMIL (works in all modern browsers, Safari included); both shapes share the same command
 * structure so they interpolate point by point. Plays once; reduced motion shows the smooth end state.
 */

const W = 1200, N = 16;

// brand ink, deep violet and coral from tokens.css, slow and soft so the headline stays readable
const GRADIENT: GradientParams = {
  colors: ["#231f42", "#4b36b0", "#f26d5b"], rotation: -30, proportion: 22, scale: 0.35, speed: 10,
  distortion: 20, swirl: 50, swirlIterations: 8, softness: 100, offset: 200, shape: "checks", shapeSize: 30,
};

function rand(seed: number) { const x = Math.sin(seed * 12.9898) * 43758.5453; return x - Math.floor(x); }

function build(kind: "rough" | "smooth", line: number) {
  const mid = 318 + line * 18, step = W / N;
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const x = i * step;
    const y = kind === "rough"
      ? mid + (rand(i * 7 + line * 31) - 0.5) * (56 - line * 10) * (i % 2 ? 1 : -0.7)
      : mid - Math.sin((i / N) * Math.PI * 2 - 0.6 + line * 0.35) * (34 - line * 6);
    return [x, y] as const;
  });
  let d = `M${pts[0][0]} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    // rough: control points hug the endpoints (sharp corners); smooth: horizontal tangents (flowing curve)
    const k = kind === "rough" ? 0.08 : 0.5;
    d += ` C${(x0 + step * k).toFixed(1)} ${y0.toFixed(1)}, ${(x1 - step * k).toFixed(1)} ${y1.toFixed(1)}, ${x1} ${y1.toFixed(1)}`;
  }
  return d;
}

export function FinalCta({ title, cta, to }: { title: string; cta: string; to: string }) {
  const ref = useRef<HTMLElement>(null);
  const [live, setLive] = useState(false);
  const [gl, setGl] = useState(false);
  const reduced = usePrefersReducedMotion();
  const lines = useMemo(() => [0, 1, 2].map((l) => ({ rough: build("rough", l), smooth: build("smooth", l) })), []);
  const words = title.split(" ");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reducedNow = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      setLive(true);
      if (!reducedNow) el.querySelectorAll<SVGAnimateElement>("animate.fc-morph").forEach((a) => a.beginElement());
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={ref} className={`final ${live ? "is-live" : ""} ${gl ? "has-gl" : ""}`}>
      <AnimatedGradient className="fc-gradient" params={GRADIENT} onReady={setGl} />
      <svg className="fc-waves" viewBox={`0 0 ${W} 400`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {lines.map((l, i) => (
          <path key={i} className={`fc-line fc-l${i + 1}`} d={reduced ? l.smooth : l.rough} pathLength={1}>
            {/* starts rough; animates to smooth when triggered (fill=freeze keeps the end state) */}
            <animate className="fc-morph" attributeName="d" values={`${l.rough};${l.smooth}`} dur="1.8s" begin="indefinite"
              fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.6 0 0.2 1" />
          </path>
        ))}
      </svg>
      <div className="wrap final-inner">
        <h2 aria-label={title}>
          {words.map((w, i) => (
            <span key={i} aria-hidden="true">
              <span className="fc-word" style={{ ["--i" as string]: i }}>{w}</span>{i < words.length - 1 ? " " : ""}
            </span>
          ))}
        </h2>
        <Link className="btn btn-lg final-btn" to={to}>
          <span>{cta}</span><ArrowRight className="flip" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
