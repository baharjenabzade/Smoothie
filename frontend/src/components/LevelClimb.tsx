import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n, type Key } from "../lib/i18n";

/*
 * Homepage teaser for the level test: a staircase from A1 to C1 with a "?" marker hopping up it, asking
 * "where are you?". One real B1 question sits on top; answering it lands the marker on a step
 * (B1 if right, A2 if not), so the visitor gets a taste of the test before starting it.
 * The steps rise as the panel scrolls in; under reduced motion everything is still.
 */

const LEVELS = [["A1", "2.5–3"], ["A2", "3–4"], ["B1", "4–5"], ["B2", "5.5–6.5"], ["C1", "7–8"]] as const;
const OPTIONS = ["relieved", "ashamed"];
const ANSWER = "relieved";

export function LevelClimb() {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || picked || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setAt((a) => (a + 1) % LEVELS.length), 1100);
    return () => window.clearInterval(id);
  }, [inView, picked]);

  const right = picked === ANSWER;
  function choose(o: string) {
    if (picked) return;
    setPicked(o);
    setAt(o === ANSWER ? 2 : 1);
  }

  return (
    <div ref={ref} className={`lv-stage ${inView ? "is-in" : ""} ${picked ? "is-done" : ""}`}>
      <div className="lv-try">
        <span className="lv-try-k">{t("landing.level.try")}</span>
        <p className="lv-try-q en" lang="en">She was ___ when she heard she had passed the exam.</p>
        <div className="lv-try-opts">
          {OPTIONS.map((o) => (
            <button key={o} type="button" lang="en" disabled={!!picked} aria-pressed={picked === o}
                    className={`lv-opt en ${picked ? (o === ANSWER ? "is-right" : o === picked ? "is-wrong" : "") : ""}`}
                    onClick={() => choose(o)}>
              {picked && o === ANSWER && <Check aria-hidden="true" />}
              {picked === o && o !== ANSWER && <X aria-hidden="true" />}
              {o}
            </button>
          ))}
        </div>
        <p className="lv-try-out" aria-live="polite">
          {picked && <>{right ? t("landing.level.right") : t("landing.level.wrong")} {t("landing.level.more")}</>}
        </p>
      </div>

      <div className="lv-stairs" aria-hidden="true" style={{ ["--at" as string]: at }}>
        {LEVELS.map(([lv, band], i) => (
          <div key={lv} className={`lv-step ${i === at ? "is-at" : ""}`} style={{ ["--i" as string]: i }}>
            <b>{lv}</b>
            <span className="num">{band}</span>
          </div>
        ))}
        <div className="lv-hop">
          <span className={`lv-you ${picked ? (right ? "is-right" : "is-wrong") : ""}`}>
            {picked ? LEVELS[at][0] : "?"}
          </span>
        </div>
      </div>
      <ul className="sr-only">
        {LEVELS.map(([lv, band]) => <li key={lv}>{t("landing.level.srStep", { level: lv, name: t(`cefr.${lv}` as Key), band })}</li>)}
      </ul>
    </div>
  );
}
