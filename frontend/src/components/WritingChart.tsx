import "../styles/writing.css";
import type { WritingVisual } from "../lib/types";

/* The Task 1 visual, drawn the plain way IELTS papers draw them: thin axes, labelled ticks, a legend.
   Always left-to-right (charts in the real test are English), whatever the page direction. */

const W = 560, H = 320, PAD = { l: 48, r: 16, t: 16, b: 56 };
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function niceMax(v: number) {
  const step = Math.pow(10, Math.floor(Math.log10(v || 1)));
  return Math.ceil(v / step) * step;
}

function Legend({ names }: { names: string[] }) {
  return (
    <ul className="wchart-legend">
      {names.map((n, i) => <li key={n}><i className={`wc-fill-${i % 6}`} />{n}</li>)}
    </ul>
  );
}

export function WritingChart({ v }: { v: WritingVisual }) {
  if (v.kind === "table") {
    return (
      <figure className="wchart" dir="ltr">
        <figcaption>{v.title}</figcaption>
        <table className="wchart-table">
          <thead><tr><th />{v.series.map((s) => <th key={s.name} scope="col">{s.name}</th>)}</tr></thead>
          <tbody>
            {v.labels.map((label, r) => (
              <tr key={label}><th scope="row">{label}</th>{v.series.map((s) => <td key={s.name}>{fmt(s.values[r])}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </figure>
    );
  }

  if (v.kind === "pie") {
    const vals = v.series[0].values;
    const total = vals.reduce((a, b) => a + b, 0);
    let angle = -Math.PI / 2;
    const cx = 150, cy = 150, r = 120;
    return (
      <figure className="wchart" dir="ltr">
        <figcaption>{v.title}</figcaption>
        <div className="wchart-pie">
          <svg viewBox="0 0 300 300" role="img" aria-label={v.title}>
            {vals.map((val, i) => {
              const a0 = angle, a1 = angle + (val / total) * Math.PI * 2;
              angle = a1;
              const large = a1 - a0 > Math.PI ? 1 : 0;
              const mid = (a0 + a1) / 2;
              const d = `M${cx},${cy} L${cx + r * Math.cos(a0)},${cy + r * Math.sin(a0)} A${r},${r} 0 ${large} 1 ${cx + r * Math.cos(a1)},${cy + r * Math.sin(a1)} Z`;
              return (
                <g key={v.labels[i]}>
                  <path d={d} className={`wc-fill-${i % 6}`} stroke="var(--wc-bg)" strokeWidth="2" />
                  <text x={cx + r * 0.66 * Math.cos(mid)} y={cy + r * 0.66 * Math.sin(mid)} className="wc-pie-label">{val}{v.unit}</text>
                </g>
              );
            })}
          </svg>
          <Legend names={v.labels} />
        </div>
      </figure>
    );
  }

  const all = v.series.flatMap((s) => s.values);
  const max = niceMax(Math.max(...all));
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const y = (val: number) => PAD.t + ih - (val / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const step = iw / v.labels.length;

  return (
    <figure className="wchart" dir="ltr">
      <figcaption>{v.title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={v.title}>
        {ticks.map((tk) => (
          <g key={tk}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(tk)} y2={y(tk)} className="wc-grid" />
            <text x={PAD.l - 8} y={y(tk) + 4} className="wc-tick" textAnchor="end">{fmt(tk)}</text>
          </g>
        ))}
        <line x1={PAD.l} x2={PAD.l} y1={PAD.t} y2={PAD.t + ih} className="wc-axis" />
        <line x1={PAD.l} x2={W - PAD.r} y1={PAD.t + ih} y2={PAD.t + ih} className="wc-axis" />
        {v.labels.map((label, i) => (
          <text key={label} x={PAD.l + step * i + step / 2} y={PAD.t + ih + 18} className="wc-tick" textAnchor="middle">{label}</text>
        ))}
        {v.kind === "bar"
          ? v.series.map((s, si) => {
              const bw = (step * 0.7) / v.series.length;
              return s.values.map((val, i) => (
                <rect key={`${s.name}-${i}`} x={PAD.l + step * i + step * 0.15 + bw * si} y={y(val)} width={bw - 2}
                  height={PAD.t + ih - y(val)} className={`wc-fill-${si % 6}`}><title>{`${s.name}, ${v.labels[i]}: ${val}`}</title></rect>
              ));
            })
          : v.series.map((s, si) => (
              <g key={s.name}>
                <polyline fill="none" strokeWidth="2.5" className={`wc-stroke-${si % 6}`}
                  points={s.values.map((val, i) => `${PAD.l + step * i + step / 2},${y(val)}`).join(" ")} />
                {s.values.map((val, i) => (
                  <circle key={i} cx={PAD.l + step * i + step / 2} cy={y(val)} r="3.5" className={`wc-fill-${si % 6}`}>
                    <title>{`${s.name}, ${v.labels[i]}: ${val}`}</title>
                  </circle>
                ))}
              </g>
            ))}
      </svg>
      <Legend names={v.series.map((s) => s.name)} />
    </figure>
  );
}
