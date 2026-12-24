import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../lib/i18n";
import type { SeriesPoint } from "../lib/types";

type Range = "7" | "30" | "all";
const PAD = { top: 18, right: 64, bottom: 28, left: 32 };
const H = 240;

type Point = Pick<SeriesPoint, "answer_id" | "date" | "band"> & { part?: SeriesPoint["part"] };

export function BandChart({ series, target, title }: { series: Point[]; target: number; title?: string }) {
  const { t, fmt } = useI18n();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [range, setRange] = useState<Range>("all");
  const [active, setActive] = useState<number | null>(null);
  const pointRefs = useRef<(SVGGElement | null)[]>([]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pts = useMemo(() => {
    if (range === "all") return series;
    const since = Date.now() - Number(range) * 86400_000;
    return series.filter((p) => new Date(p.date).getTime() >= since);
  }, [series, range]);

  const geo = useMemo(() => {
    if (!pts.length) return null;
    const times = pts.map((p) => new Date(p.date).getTime());
    let t0 = Math.min(...times), t1 = Math.max(...times);
    const sameTime = t1 - t0 < 60_000;
    const bands = pts.map((p) => p.band).concat(target);
    const y0 = Math.max(0, Math.floor(Math.min(...bands) - 0.5));
    const y1 = Math.min(9, Math.ceil(Math.max(...bands) + 0.5));
    const iw = width - PAD.left - PAD.right;
    const ih = H - PAD.top - PAD.bottom;
    // Time-based x keeps real gaps between practice days visible. Same-moment points fall back to even spacing.
    const x = (i: number) => PAD.left + (pts.length === 1 ? iw / 2 : sameTime ? (i / (pts.length - 1)) * iw : ((times[i] - t0) / (t1 - t0)) * iw);
    const y = (b: number) => PAD.top + (1 - (b - y0) / (y1 - y0)) * ih;
    const ticks: number[] = [];
    for (let v = y0; v <= y1; v++) ticks.push(v);
    const xTicks = sameTime || pts.length === 1 ? [0, pts.length - 1] : [0, Math.floor((pts.length - 1) / 2), pts.length - 1];
    return { x, y, ticks, xTicks: [...new Set(xTicks)], iw, t0, t1 };
  }, [pts, target, width]);

  const summary = pts.length
    ? t("dash.chart.summary", {
        n: pts.length, from: fmt.dateShort(pts[0].date), to: fmt.dateShort(pts[pts.length - 1].date),
        latest: fmt.band(pts[pts.length - 1].band), target: fmt.band(target),
      })
    : t("dash.chart.noRange");

  function nearest(clientX: number) {
    if (!geo || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const px = clientX - rect.left;
    let best = 0, bd = Infinity;
    pts.forEach((_, i) => { const d = Math.abs(geo.x(i) - px); if (d < bd) { bd = d; best = i; } });
    setActive(best);
  }

  function onKey(e: React.KeyboardEvent, i: number) {
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? pts.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const n = Math.max(0, Math.min(pts.length - 1, next));
    pointRefs.current[n]?.focus();
  }

  const a = active !== null && geo ? pts[active] : null;

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row-between">
        <h2 className="h-sec" style={{ margin: 0 }}>{title ?? t("dash.chart.title")}</h2>
        <div className="seg" role="group" aria-label={title ?? t("dash.chart.title")}>
          {(["7", "30", "all"] as Range[]).map((r) => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => { setRange(r); setActive(null); }}>
              {t(`dash.chart.range.${r}` as "dash.chart.range.7")}
            </button>
          ))}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{summary}</p>
      <div className="chart-wrap" ref={wrapRef} dir="ltr" onPointerLeave={() => setActive(null)}>
        {!geo ? (
          <p className="muted" style={{ padding: "48px 0" }}>{t("dash.chart.noRange")}</p>
        ) : (
          <svg className="chart" width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="group" aria-label={summary}
            onPointerMove={(e) => nearest(e.clientX)}>
            <g className="grid axis">
              {geo.ticks.map((v) => (
                <g key={v}>
                  <line x1={PAD.left} x2={width - PAD.right} y1={geo.y(v)} y2={geo.y(v)} />
                  <text x={PAD.left - 10} y={geo.y(v) + 4} textAnchor="end">{fmt.num(v)}</text>
                </g>
              ))}
            </g>
            <g className="axis">
              {geo.xTicks.map((i) => (
                <text key={i} x={geo.x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"}>
                  {fmt.dateShort(pts[i].date)}
                </text>
              ))}
            </g>
            <g className="target">
              <line x1={PAD.left} x2={width - PAD.right} y1={geo.y(target)} y2={geo.y(target)} />
              <text x={width - PAD.right + 8} y={geo.y(target) + 4}>{t("dash.chart.target", { band: fmt.band(target) })}</text>
            </g>
            <g className="series" key={`${range}-${pts.length}`}>
              {pts.length > 1 && <path pathLength={1} className="draw" d={pts.map((p, i) => `${i ? "L" : "M"}${geo.x(i).toFixed(1)} ${geo.y(p.band).toFixed(1)}`).join("")} />}
            </g>
            {pts.map((p, i) => (
              <g key={p.answer_id} className={`pt ${active === i ? "is-active" : ""}`} tabIndex={0}
                style={{ animationDelay: `${600 + (i / Math.max(1, pts.length - 1)) * 700}ms` }}
                ref={(el) => { pointRefs.current[i] = el; }} role="img"
                aria-label={p.part ? t("dash.chart.point", { date: fmt.dateLong(p.date), band: fmt.band(p.band), part: p.part }) : `${fmt.dateLong(p.date)}: ${fmt.band(p.band)}`}
                onFocus={() => setActive(i)} onBlur={() => setActive(null)} onKeyDown={(e) => onKey(e, i)}>
                <circle cx={geo.x(i)} cy={geo.y(p.band)} r={3.5} />
              </g>
            ))}
          </svg>
        )}
        {a && geo && active !== null && (
          <div className="chart-tip" style={{ left: geo.x(active), top: geo.y(a.band) }} aria-hidden="true">
            <b>{fmt.band(a.band)}</b>{fmt.dateShort(a.date)}{a.part && <> · {t("part.short", { n: a.part })}</>}
          </div>
        )}
      </div>
    </div>
  );
}
