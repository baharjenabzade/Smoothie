import { ArrowRight, BookOpen, Headphones, MessagesSquare, PenLine, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Link } from "../lib/navigation";
import { useCountUp } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { Dashboard, SkillName } from "../lib/types";

/*
 * Overall band and one band per skill. The dial is split into four quarters, one per skill; each quarter fills to
 * that skill's band out of 9, one after another. Hovering or focusing a skill tile lights its quarter and dims the rest.
 * Reduced motion: useCountUp and the CSS skip the animation and show the final state.
 */

const SKILLS: { id: SkillName; icon: LucideIcon; to: string; cta: Key }[] = [
  { id: "speaking", icon: MessagesSquare, to: "/app/practice", cta: "dash.skill.cta.speaking" },
  { id: "writing", icon: PenLine, to: "/app/writing", cta: "dash.skill.cta.writing" },
  { id: "reading", icon: BookOpen, to: "/app/simulator", cta: "dash.skill.cta.reading" },
  { id: "listening", icon: Headphones, to: "/app/simulator", cta: "dash.skill.cta.listening" },
];

const R = 54, C = 2 * Math.PI * R, GAP = 10, Q = C / 4 - GAP;

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values) - 0.5, hi = Math.max(...values) + 0.5;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - lo) / (hi - lo)) * 26}`).join(" ");
  return <svg className="sk-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points={pts} pathLength={1} /></svg>;
}

export function SkillBoard({ d }: { d: Pick<Dashboard, "overall" | "skills"> }) {
  const { t, fmt } = useI18n();
  const [focus, setFocus] = useState<SkillName | null>(null);
  const overall = useCountUp(d.overall.band, 1200);

  return (
    <section className={`skillboard ${focus ? "has-focus" : ""}`} aria-labelledby="sk-h">
      <div className="sk-dial">
        <svg viewBox="0 0 140 140" aria-hidden="true">
          {SKILLS.map((s, i) => {
            const band = d.skills[s.id].band;
            const len = band ? (band / 9) * Q : 0;
            return (
              <g key={s.id} className={`sk-q sk-${s.id} ${focus === s.id ? "is-on" : ""}`} transform={`rotate(${-90 + i * 90 + (GAP / C) * 180} 70 70)`}>
                <circle className="sk-track" cx="70" cy="70" r={R} strokeDasharray={`${Q} ${C}`} />
                <circle className="sk-fill" cx="70" cy="70" r={R} strokeDasharray={`${len} ${C}`}
                  style={{ ["--len" as string]: len, ["--i" as string]: i }} />
              </g>
            );
          })}
        </svg>
        <div className="sk-center">
          <span className="sk-k" id="sk-h">{t("dash.overall")}</span>
          <b className="num">{d.overall.band === null ? "–" : fmt.band(overall === null ? d.overall.band : Math.round(overall * 10) / 10)}</b>
          <span className="subtle">{d.overall.from === 4 ? t("dash.overall.all") : t("dash.overall.from", { n: d.overall.from })}</span>
        </div>
      </div>

      <ul className="sk-tiles">
        {SKILLS.map(({ id, icon: Icon, to, cta }, i) => {
          const s = d.skills[id];
          return (
            <li key={id} className={`sk-tile sk-${id}`} style={{ ["--i" as string]: i }}
              onMouseEnter={() => setFocus(id)} onMouseLeave={() => setFocus(null)} onFocus={() => setFocus(id)} onBlur={() => setFocus(null)}>
              <Link to={to} className="sk-link">
                <span className="sk-icon" aria-hidden="true"><Icon /></span>
                <span className="sk-name">{t(`sim.skill.${id}` as Key)}</span>
                {s.band !== null ? (
                  <>
                    <b className="sk-band num">{fmt.band(s.band)}</b>
                    <Spark values={s.history} />
                    <span className="sk-meta subtle">{t(id === "speaking" ? "dash.skill.answers" : id === "writing" ? "dash.skill.essays" : "dash.skill.tests", { n: s.count })}
                      {s.last && <> · {fmt.relative(s.last)}</>}</span>
                  </>
                ) : (
                  <span className="sk-empty">{t(cta)}<ArrowRight className="flip" aria-hidden="true" /></span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
