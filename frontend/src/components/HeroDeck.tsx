import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { HeroBlend } from "./HeroBlend";

/*
 * The hero: three stacked cards that show what Smoothie does — Speaking (the rough-to-smooth answer), Writing (an essay
 * being marked) and the Exam simulator (a test screen filling in). The front card plays its demo; the deck moves on by
 * itself every few seconds until the visitor picks a tab, pauses it, or hovers it. Reduced motion: no rotation, and each
 * card shows its finished state.
 */

const CARDS: { id: string; key: Key }[] = [
  { id: "speaking", key: "landing.deck.speaking" },
  { id: "writing", key: "landing.deck.writing" },
  { id: "exam", key: "landing.deck.exam" },
];
const DWELL = 9500;

/** The mascot looks out from behind the card (from the screen's edge on phones). Each language has its own picture, since the card changes sides. */
export function HeroPeek({ className }: { className: string }) {
  const { lang } = useI18n();
  return <img className={`hero-peek ${className}`} src={`/hero/peek-${lang}.webp?v=2`} width={lang === "fa" ? 607 : 491} height={1100} alt="" decoding="async" />;
}

export function HeroDeck() {
  const { t } = useI18n();
  const reduced = usePrefersReducedMotion();
  const [active, setActive] = useState(0);
  const [runs, setRuns] = useState([0, 0, 0]); // remounting a card restarts its demo
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const show = (i: number) => {
    setActive(i);
    setRuns((r) => r.map((n, j) => (j === i ? n + 1 : n)));
  };

  useEffect(() => {
    if (reduced || paused || hover) return;
    const h = window.setTimeout(() => show((active + 1) % CARDS.length), DWELL);
    return () => window.clearTimeout(h);
  }, [active, reduced, paused, hover]);

  return (
    <div className="hdeck" ref={rootRef} aria-roledescription="carousel" aria-label={t("landing.deck.label")}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="deck-bar">
        <div className="deck-tabs" role="tablist" aria-label={t("landing.deck.label")}>
          {CARDS.map((c, i) => (
            <button key={c.id} type="button" role="tab" id={`deck-tab-${c.id}`} aria-controls={`deck-${c.id}`} aria-selected={active === i}
              className={`deck-tab deck-tab-${c.id}`} onClick={() => { show(i); setPaused(true); }}>
              {t(c.key)}
              {active === i && !reduced && !paused && <i className="deck-timer" style={{ animationPlayState: hover ? "paused" : "running" }} key={runs[i]} aria-hidden="true" />}
            </button>
          ))}
        </div>
        {!reduced && (
          <button type="button" className="deck-pause" onClick={() => setPaused((p) => !p)} aria-label={paused ? t("landing.deck.play") : t("landing.deck.pause")}>
            {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </button>
        )}
      </div>

      <div className="deck-stage">
        {CARDS.map((c, i) => {
          const pos = (i - active + CARDS.length) % CARDS.length;
          return (
            <div key={c.id} id={`deck-${c.id}`} role="tabpanel" aria-labelledby={`deck-tab-${c.id}`} className={`hdeck-card pos-${pos}`}
              aria-hidden={pos !== 0} inert={pos !== 0 ? true : undefined} onClick={pos !== 0 ? () => show(i) : undefined}>
              {c.id === "speaking" ? <HeroBlend key={runs[i]} /> : c.id === "writing" ? <HeroWriting key={runs[i]} /> : <HeroExam key={runs[i]} active={pos === 0} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- writing */
type Bit = string | { m: "col" | "link" | "fix" | "up"; was?: string; s: string };
const ESSAY: Bit[] = [
  "Working from home ", { m: "col", s: "saves commuting time" }, " and lets people plan their own day. ",
  { m: "link", s: "However," }, " many employees ", { m: "fix", was: "feels", s: "feel" }, " isolated, and ",
  { m: "up", was: "a lot of", s: "a considerable number of" }, " managers find it harder to build a team.",
];
const CRIT: [Key, number][] = [
  ["wcrit.task_response.2", 7], ["wcrit.coherence_cohesion", 7], ["wcrit.lexical_resource", 6.5], ["wcrit.grammar", 6.5],
];

function HeroWriting() {
  const { t, fmt } = useI18n();
  let n = 0;
  return (
    <figure className="blend hw">
      <figcaption className="blend-head">
        <span className="blend-label">{t("landing.deck.w.label")}</span>
        <span className="hw-tag">{t("landing.deck.w.task")}</span>
      </figcaption>
      <p className="blend-q hw-q en">{t("landing.deck.w.prompt")}</p>
      <p className="hw-essay en">
        {ESSAY.map((b, i) => {
          if (typeof b === "string") return <span key={i}>{b}</span>;
          const d = { ["--d" as string]: `${600 + n++ * 650}ms` };
          if (b.m === "fix" || b.m === "up") {
            return <span key={i} className={`hw-mark hw-${b.m}`} style={d}><del>{b.was}</del><ins>{b.s}</ins></span>;
          }
          return <mark key={i} className={`hw-mark hw-${b.m}`} style={d}>{b.s}</mark>;
        })}
      </p>
      <div className="hw-score">
        <div className="hw-band" style={{ ["--d" as string]: "3400ms" }}>
          <span>{t("landing.deck.w.overall")}</span>
          <b className="num">{fmt.band(7)}</b>
        </div>
        <ul className="hw-crit">
          {CRIT.map(([k, v], i) => (
            <li key={k} style={{ ["--d" as string]: `${3000 + i * 180}ms`, ["--w" as string]: `${(v / 9) * 100}%` }}>
              <span>{t(k)}</span><i aria-hidden="true"><i /></i><b className="num">{fmt.band(v)}</b>
            </li>
          ))}
        </ul>
      </div>
      <p className="hw-foot subtle">{t("landing.deck.w.marked")}</p>
    </figure>
  );
}

/* ---------------------------------------------------------------- exam simulator */
function HeroExam({ active }: { active: boolean }) {
  const { t } = useI18n();
  const reduced = usePrefersReducedMotion();
  const [secs, setSecs] = useState(58 * 60 + 40);
  useEffect(() => {
    if (!active || reduced) return;
    const h = window.setInterval(() => setSecs((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(h);
  }, [active, reduced]);
  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

  return (
    <figure className="blend hx">
      <figcaption className="blend-head">
        <span className="blend-label">{t("landing.deck.x.label")}</span>
        <span className="hx-tag">{t("landing.deck.exam")}</span>
      </figcaption>
      <div className="hx-screen en" aria-hidden="true" dir="ltr">
        <div className="hx-head"><b>Smoothie</b><span className="hx-clock">{clock}</span><i /></div>
        <div className="hx-part"><b>Part 1</b> Questions 1–13</div>
        <div className="hx-body">
          <div className="hx-passage">
            <b>The return of the urban beekeeper</b>
            <span>Thirty years ago, keeping bees in a city would have struck most people as eccentric.</span>
            <span>Today, <mark className="hx-hl">hives sit on the roofs of hotels</mark>, banks and schools.</span>
            <span>A colony can yield up to 50 kilograms of honey a year.</span>
          </div>
          <div className="hx-qs">
            <p><b>1</b> Urban hives have grown sixfold.</p>
            <div className="hx-opts"><span className="hx-pick">TRUE</span><span>FALSE</span><span>NOT GIVEN</span></div>
            <p><b>7</b> A city hive can produce up to <span className="hx-gap"><span className="hx-type">50</span></span> kg.</p>
          </div>
        </div>
        <div className="hx-nav">{Array.from({ length: 13 }, (_, i) => <span key={i} style={{ ["--d" as string]: `${700 + i * 260}ms` }}>{i + 1}</span>)}</div>
        <div className="hx-result"><b>{t("landing.deck.x.result")}</b></div>
      </div>
      <p className="hw-foot subtle">{t("landing.deck.x.note")}</p>
    </figure>
  );
}
