import { BarChart3, BookOpenText, Layers, MessageSquareText } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePrefersReducedMotion } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";

/*
 * "Everything connects" as a bento grid of live mini-demos, joined by flowing connectors.
 * Connectors are computed from the real tile positions, so they follow any layout (desktop grid,
 * stacked mobile, RTL). Demos play a few cycles while visible, then rest; reduced motion shows final states.
 */

type Link = { d: string; id: string; a: [number, number]; b: [number, number] };

function useConnectors(wrap: React.RefObject<HTMLDivElement | null>) {
  const [links, setLinks] = useState<Link[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const compute = () => {
      const base = el.getBoundingClientRect();
      const tiles = [...el.querySelectorAll<HTMLElement>(".bento-tile")].map((t) => {
        const r = t.getBoundingClientRect();
        return { l: r.left - base.left, t: r.top - base.top, r: r.right - base.left, b: r.bottom - base.top };
      });
      const out: Link[] = [];
      for (let a = 0; a < tiles.length; a++) for (let b = a + 1; b < tiles.length; b++) {
        const A = tiles[a], B = tiles[b];
        const [L, R] = A.l < B.l ? [A, B] : [B, A];
        const vOverlap = Math.min(A.b, B.b) - Math.max(A.t, B.t);
        if (R.l - L.r > 0 && R.l - L.r < 48 && vOverlap > 60) {          // side by side
          const y = Math.max(A.t, B.t) + vOverlap / 2, x1 = L.r - 14, x2 = R.l + 14, mx = (x1 + x2) / 2;
          out.push({ id: `${a}-${b}`, a: [x1, y - 10], b: [x2, y + 10], d: `M${x1} ${y - 10} C ${mx} ${y - 10}, ${mx} ${y + 10}, ${x2} ${y + 10}` });
        }
        const [T, U] = A.t < B.t ? [A, B] : [B, A];
        const hOverlap = Math.min(A.r, B.r) - Math.max(A.l, B.l);
        if (U.t - T.b > 0 && U.t - T.b < 48 && hOverlap > 60) {          // stacked
          const x = Math.max(A.l, B.l) + hOverlap / 2, y1 = T.b - 14, y2 = U.t + 14, my = (y1 + y2) / 2;
          out.push({ id: `${a}-${b}v`, a: [x - 10, y1], b: [x + 10, y2], d: `M${x - 10} ${y1} C ${x - 10} ${my}, ${x + 10} ${my}, ${x + 10} ${y2}` });
        }
      }
      setLinks(out);
      setSize({ w: base.width, h: base.height });
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [wrap]);
  return { links, size };
}

function Tile({ area, icon, title, body, children }: { area: string; icon: ReactNode; title: string; body: string; children: ReactNode }) {
  return (
    <article className={`bento-tile bento-${area}`}>
      <div className="bento-demo" aria-hidden="true">{children}</div>
      <div className="bento-copy">
        <span className="bento-icon" aria-hidden="true">{icon}</span>
        <h3>{title}</h3>
        <p>{body}</p>
      </div>
    </article>
  );
}

export function FeaturesBento() {
  const { t, fmt, topicName } = useI18n();
  const wrap = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const reduced = usePrefersReducedMotion();
  const { links, size } = useConnectors(wrap);
  const [pair, setPair] = useState(0);

  // vocabulary upgrades: two calm cycles while visible, then rest on the first pair
  useEffect(() => {
    if (!live || reduced) return;
    let step = 0;
    const id = setInterval(() => { step += 1; setPair(step % 3); if (step >= 6) clearInterval(id); }, 2400);
    return () => clearInterval(id);
  }, [live, reduced]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setLive(true); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const crit: [Key, number][] = [["crit.short.fluency_coherence", 6.5], ["crit.short.lexical_resource", 6], ["crit.short.grammar", 6.5]];
  const chips = [{ name_en: "Technology", name_fa: "فناوری" }, { name_en: "Social media", name_fa: "شبکه‌های اجتماعی" }, { name_en: "Communication", name_fa: "ارتباطات" }];

  return (
    <div ref={wrap} className={`bento ${live ? "is-live" : ""}`}>
      <svg className="bento-links" width={size.w} height={size.h} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="bento-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--coral)" /><stop offset=".5" stopColor="var(--peach)" /><stop offset="1" stopColor="var(--violet)" />
          </linearGradient>
        </defs>
        {links.map((l) => (
          <g key={l.id}>
            <path d={l.d} className="bl-track" />
            <path d={l.d} className="bl-flow" />
            <circle r="4.5" className="bl-node" cx={l.a[0]} cy={l.a[1]} />
            <circle r="4.5" className="bl-node" cx={l.b[0]} cy={l.b[1]} />
          </g>
        ))}
      </svg>

      <Tile area="eval" icon={<MessageSquareText />} title={t("landing.features.eval.title")} body={t("landing.features.eval.body")}>
        <div className="demo-report">
          <div className="dr-top">
            <span className="dr-label">{t("band.aiEstimate")}</span>
            <span className="dr-band">{fmt.band(6.5)}</span>
          </div>
          <ul className="dr-crit">
            {crit.map(([k, v], i) => (
              <li key={k}><span>{t(k)}</span><span className="dr-bar"><i style={{ ["--w" as string]: `${(v / 9) * 100}%`, animationDelay: `${300 + i * 150}ms` }} /></span><b>{fmt.band(v)}</b></li>
            ))}
          </ul>
          <div className="dr-fix en">
            <span className="dr-was">I go there yesterday</span>
            <span className="dr-now">I went there yesterday</span>
          </div>
        </div>
      </Tile>

      <Tile area="groups" icon={<Layers />} title={t("landing.features.groups.title")} body={t("landing.features.groups.body")}>
        <div className="demo-group">
          <div className="dg-box">
            {chips.map((c, i) => <span key={c.name_en} className={`dg-chip dg-c${i + 1}`}>{topicName(c)}</span>)}
            <span className="dg-count">{t("library.group.questions", { n: 24 })}</span>
          </div>
          <div className="dg-story"><b className="en">Learning to swim at 25</b><span>{t("stories.matches", { n: 6 })}</span></div>
        </div>
      </Tile>

      <Tile area="vocab" icon={<BookOpenText />} title={t("landing.features.vocab.title")} body={t("landing.features.vocab.body")}>
        <div className="demo-vocab en">
          <span className="dv-k">{t("landing.feedback.upgrade")}</span>
          <div className="dv-stack">
            {[["very good", "outstanding"], ["a lot of", "plenty of"], ["big problem", "major setback"]].map(([a, b], i) => (
              <div key={a} className={`dv-pair ${pair === i ? "is-on" : pair === (i + 1) % 3 ? "is-off" : ""}`}><span className="dv-was">{a}</span><span className="dv-arrow">→</span><b>{b}</b></div>
            ))}
          </div>
        </div>
      </Tile>

      <Tile area="insights" icon={<BarChart3 />} title={t("landing.features.insights.title")} body={t("landing.features.insights.body")}>
        <div className="demo-insight">
          <svg viewBox="0 0 160 60" className="di-chart" preserveAspectRatio="none">
            <path d="M2 50 L28 44 L54 47 L80 32 L106 35 L132 20 L158 12" pathLength={1} />
          </svg>
          <div className="di-badge"><span>{t("gram.verb_tense")}</span><b>{t("insights.times", { n: 4 })}</b></div>
        </div>
      </Tile>
    </div>
  );
}
