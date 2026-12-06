import { useId } from "react";
import { usePrefersReducedMotion } from "../lib/hooks";

/*
 * Brand art for the auth pages, built from Smoothie's own ideas rather than generic people:
 * - login ("welcome back"): a speech bubble whose jagged voice line relaxes into the smooth S-wave, with a band chip.
 * - register ("join"): two speech bubbles (coral + violet) slide together and meet along the logo's split-S curve.
 * Decorative only. Motion plays once on load (plus a gentle float); reduced motion shows the final scene.
 */

// same command structure (8 cubic segments) so SMIL can morph one into the other point by point
function voice(kind: "rough" | "smooth") {
  const jag = [0, -16, 14, -20, 18, -14, 16, -10, 4];
  const pts = Array.from({ length: 9 }, (_, i) => {
    const x = 96 + i * 16;
    const y = kind === "rough" ? 126 + jag[i] : 126 - Math.sin((i / 8) * Math.PI * 2) * 13;
    return [x, y] as const;
  });
  const k = kind === "rough" ? 0.1 : 0.5;
  let d = `M${pts[0][0]} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    d += ` C${(x0 + 16 * k).toFixed(1)} ${y0.toFixed(1)}, ${(x1 - 16 * k).toFixed(1)} ${y1.toFixed(1)}, ${x1} ${y1.toFixed(1)}`;
  }
  return d;
}
const ROUGH = voice("rough");
const SMOOTH = voice("smooth");

function Defs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="var(--coral)" /><stop offset=".5" stopColor="var(--peach)" /><stop offset="1" stopColor="var(--violet)" />
      </linearGradient>
      <linearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--coral)" /><stop offset="1" stopColor="var(--peach)" /></linearGradient>
      <linearGradient id={`${id}v`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--violet)" /><stop offset="1" stopColor="var(--violet-deep)" /></linearGradient>
      <radialGradient id={`${id}g`}><stop offset="0" stopColor="var(--violet)" stopOpacity=".32" /><stop offset=".6" stopColor="var(--coral)" stopOpacity=".12" /><stop offset="1" stopColor="var(--coral)" stopOpacity="0" /></radialGradient>
    </defs>
  );
}

function Login({ id, still }: { id: string; still: boolean }) {
  return (
    <>
      <circle className="aa-glow" cx="160" cy="146" r="128" fill={`url(#${id}g)`} />
      <g className="aa-float">
        <path className="aa-bubble" pathLength={1} fill="var(--surface)" stroke={`url(#${id}b)`} strokeWidth="3"
          d="M88 66 h144 a26 26 0 0 1 26 26 v70 a26 26 0 0 1 -26 26 h-108 l-26 24 v-24 h-10 a26 26 0 0 1 -26 -26 v-70 a26 26 0 0 1 26 -26 z" />
        <path className="aa-voice" d={still ? SMOOTH : ROUGH} fill="none" stroke={`url(#${id}b)`} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          {!still && <animate attributeName="d" values={`${ROUGH};${ROUGH};${SMOOTH}`} keyTimes="0;0.35;1" dur="2.6s" begin="0.4s" fill="freeze"
            calcMode="spline" keySplines="0 0 1 1; 0.6 0 0.2 1" />}
        </path>
        {!still && (
          <circle r="4.5" fill="#fff" className="aa-rider">
            <animateMotion path={SMOOTH} dur="4.2s" begin="3.2s" repeatCount="indefinite" />
          </circle>
        )}
      </g>
      <g className="aa-chip">
        <rect x="214" y="34" width="86" height="34" rx="17" fill="var(--surface)" stroke={`url(#${id}b)`} strokeWidth="2" />
        <circle cx="234" cy="51" r="8" fill={`url(#${id}v)`} />
        <path d="M230 51 l3 3 l5 -6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <text x="248" y="56" fontFamily="Young Serif, Georgia, serif" fontSize="15" fill="var(--ink)">7.0</text>
      </g>
      <g className="aa-pill">
        <rect x="26" y="210" width="98" height="26" rx="13" fill="var(--surface-2)" stroke="var(--line-strong)" />
        <circle cx="42" cy="223" r="5" fill="var(--coral)" />
        <rect x="54" y="219" width="56" height="8" rx="4" fill="var(--line-strong)" />
      </g>
    </>
  );
}

function Register({ id }: { id: string }) {
  // two bubbles meeting along an S-curve (the gap in the logo), then a conversation starts
  const S = "M160 54 C 128 96, 196 120, 160 160 S 186 222, 160 244";
  return (
    <>
      <circle className="aa-glow" cx="160" cy="150" r="128" fill={`url(#${id}g)`} />
      <g className="aa-left">
        <path fill={`url(#${id}c)`} d="M160 60 H92 a36 36 0 0 0 -36 36 v74 a36 36 0 0 0 36 36 h10 v26 l28 -26 h30 z" />
        <g className="aa-dots" fill="#fff">
          <circle cx="92" cy="133" r="5" /><circle cx="110" cy="133" r="5" /><circle cx="128" cy="133" r="5" />
        </g>
      </g>
      <g className="aa-right">
        <path fill={`url(#${id}v)`} d="M160 84 h68 a36 36 0 0 1 36 36 v74 a36 36 0 0 1 -36 36 h-10 v26 l-28 -26 h-30 z" />
        <path className="aa-wave" pathLength={1} d="M186 158 c 8 -12, 16 -12, 22 0 s 14 12, 22 0" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      </g>
      <path className="aa-cut" pathLength={1} d={S} fill="none" stroke="var(--bg)" strokeWidth="9" strokeLinecap="round" />
      <g className="aa-chips" fontFamily="Onest Variable, sans-serif" fontSize="11" fontWeight="600">
        <g className="aa-c1"><rect x="18" y="26" width="92" height="24" rx="12" fill="var(--surface)" stroke="var(--line-strong)" /><text x="64" y="42" textAnchor="middle" fill="var(--ink-2)">collocations</text></g>
        <g className="aa-c2"><rect x="226" y="18" width="76" height="24" rx="12" fill="var(--surface)" stroke="var(--line-strong)" /><text x="264" y="34" textAnchor="middle" fill="var(--ink-2)">fluency</text></g>
        <g className="aa-c3"><rect x="232" y="252" width="70" height="24" rx="12" fill="var(--surface)" stroke="var(--line-strong)" /><text x="267" y="268" textAnchor="middle" fill="var(--ink-2)">band 7</text></g>
      </g>
    </>
  );
}

export function AuthArt({ variant }: { variant: "login" | "register" }) {
  const id = useId().replace(/:/g, "");
  const still = usePrefersReducedMotion();
  return (
    <svg className={`auth-scene is-${variant}`} viewBox="0 0 320 290" width="340" height="308" aria-hidden="true" focusable="false">
      <Defs id={id} />
      {variant === "login" ? <Login id={id} still={still} /> : <Register id={id} />}
    </svg>
  );
}
