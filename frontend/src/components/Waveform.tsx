import { useState, type CSSProperties } from "react";

export function fmtClock(s: number, num: (n: number) => string) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${num(m)}:${sec < 10 ? num(0) : ""}${num(sec)}`;
}

/** The brand blend (coral, peach, violet) at a point from 0 to 1. */
const blendAt = (f: number) => (f < 0.48
  ? `color-mix(in srgb, var(--peach) ${(f / 0.48) * 100}%, var(--coral))`
  : `color-mix(in srgb, var(--violet) ${((f - 0.48) / 0.52) * 100}%, var(--peach))`);

/** Bars that are also the seek bar. A real range input lies over them, so dragging, touch and the keyboard work the
 *  native way. `at` is the played part (0-1); `ends` are the texts under the bars.
 *  Idea from PrequelUI Animate's AudioWaveform (MIT). */
export function Waveform({ peaks, at, value, max, step, format, ends, label, onSeek }: {
  peaks: number[]; at: number; value: number; max: number; step: number;
  format: (v: number) => string; ends: [string, string]; label: string; onSeek: (v: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div className="wave">
      <div className="wave-box">
        <input type="range" min={0} max={max} step={step} value={value} onChange={(e) => onSeek(Number(e.target.value))}
          aria-label={label} aria-valuetext={ends.join(" / ")}
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))); }}
          onPointerLeave={() => setHover(null)} />
        <div className="wave-bars" aria-hidden="true">
          {peaks.map((p, i) => {
            const f = (i + 0.5) / peaks.length;
            return <span key={i} className={f <= at ? "is-played" : hover !== null && f <= hover ? "is-near" : undefined}
              style={{ height: `${p}%`, "--c": blendAt(f) } as CSSProperties} />;
          })}
        </div>
        {hover !== null && <span className="wave-tip" style={{ left: `${hover * 100}%` }} aria-hidden="true">{format(hover * max)}</span>}
      </div>
      <div className="wave-times" aria-hidden="true"><span>{ends[0]}</span><span>{ends[1]}</span></div>
    </div>
  );
}
