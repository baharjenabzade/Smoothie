import { useId, useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "../lib/i18n";

/*
 * The "band path": bands 1–9 laid along a rising S-curve (the logo's split S). A marker rides the curve to the
 * learner's estimated band, driven by the same count-up as the big number, and a flag marks their target.
 * Empty state: a faint dashed guide with a softly breathing marker at the start.
 * In Persian the curve is mirrored so the climb reads right to left; the numbers and flag label stay upright.
 * Decorative: the card's text carries the same information.
 */

const D = "M18 150 C 96 152, 118 112, 160 92 S 232 26, 302 22";
const D_RTL = "M302 150 C 224 152, 202 112, 160 92 S 88 26, 18 22"; // D mirrored across x = 160

export function BandPath({ value, target, empty }: { value: number | null; target: number; empty?: boolean }) {
  const { fmt, t, dir } = useI18n();
  const rtl = dir === "rtl";
  const d = rtl ? D_RTL : D;
  const id = useId().replace(/:/g, "");
  const ref = useRef<SVGPathElement>(null);
  const [len, setLen] = useState(0);
  useLayoutEffect(() => { if (ref.current) setLen(ref.current.getTotalLength()); }, [d]);

  const at = (band: number) => {
    const p = ref.current && len ? ref.current.getPointAtLength(len * Math.min(1, Math.max(0, (band - 1) / 8))) : null;
    return p ? { x: p.x, y: p.y } : { x: rtl ? 302 : 18, y: 150 };
  };
  const frac = value === null ? 0 : Math.min(1, Math.max(0, (value - 1) / 8));
  const m = at(value ?? 1);
  const tg = at(target);

  return (
    <svg className={`bandpath ${empty ? "is-empty" : ""}`} viewBox="0 0 320 180" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}g`} x1={rtl ? 1 : 0} y1="1" x2={rtl ? 0 : 1} y2="0">
          <stop offset="0" stopColor="var(--coral)" /><stop offset=".5" stopColor="var(--peach)" /><stop offset="1" stopColor="var(--violet)" />
        </linearGradient>
        <radialGradient id={`${id}r`}><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
      </defs>

      <path ref={ref} d={d} className="bp-track" />
      {!empty && <path d={d} className="bp-fill" stroke={`url(#${id}g)`} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - frac} />}

      {len > 0 && Array.from({ length: 9 }, (_, i) => {
        const b = i + 1, p = at(b), reached = !empty && value !== null && value >= b;
        return (
          <g key={b} className={`bp-node ${reached ? "is-reached" : ""}`} style={{ ["--i" as string]: i }}>
            <circle cx={p.x} cy={p.y} r={reached ? 3.6 : 2.6} />
            <text x={p.x} y={p.y + 17} textAnchor="middle">{fmt.num(b)}</text>
          </g>
        );
      })}

      {len > 0 && (
        <g className="bp-flag" transform={`translate(${tg.x} ${tg.y})`}>
          <path d="M0 0 V-30" />
          <path d={rtl ? "M0 -30 h-22 l5 6 l-5 6 h22 z" : "M0 -30 h22 l-5 6 l5 6 h-22 z"} className="bp-flag-cloth" />
          <text x={rtl ? 6 : -6} y="-36" textAnchor="start" direction={rtl ? "rtl" : "ltr"}>{t("dash.estimate.targetShort", { band: fmt.band(target) })}</text>
        </g>
      )}

      {len > 0 && (
        <g className="bp-marker" transform={`translate(${m.x} ${m.y})`}>
          <circle r="18" fill={`url(#${id}r)`} className="bp-halo" />
          {empty && <circle r="9" className="bp-breath" />}
          <circle r="7.5" className="bp-dot" />
        </g>
      )}
    </svg>
  );
}
