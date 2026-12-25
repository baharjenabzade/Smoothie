import { ArrowRight, Check, Mic, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { HeroDeck } from "../components/HeroDeck";
import { Intro, shouldPlayIntro } from "../components/Intro";
import { HeroTitle } from "../components/HeroTitle";
import { FeaturesBento } from "../components/FeaturesBento";
import { FeatureTour } from "../components/FeatureTour";
import { FinalCta } from "../components/FinalCta";
import { LandingReviews } from "../components/Reviews";
import { LiquidMetalButton } from "../components/LiquidMetalButton";
import { ExpandingCards } from "../components/ExpandingCards";
import { ScrollPath, useInView } from "../components/ScrollPath";
import { usePrefersReducedMotion } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import "../styles/landing.css";
import { SiteFooter } from "../components/SiteFooter";
import { SiteNav } from "../components/SiteNav";


/* tiny live scenes under each step: pick -> answer -> fix (decorative; play once when the steps come into view) */
/* One small, real-looking screen per step. Each plays once as the connector reaches it; only the skill picker keeps
   rolling and the voice waveform keeps moving. Reduced motion shows every vignette in its finished state. */
const PICKS = [
  ["Speaking · Part 2", "A place you enjoy visiting"],
  ["Writing · Task 1", "Energy use, 1990–2020"],
  ["Reading · 40 questions", "The urban beekeeper"],
  ["Listening · Part 1", "Booking a community hall"],
];

function StepVignette({ n }: { n: number }) {
  if (n === 1) return (
    <div className="sv svp en" dir="ltr" aria-hidden="true">
      <div className="svp-chips"><i className="svp-pill" />{["Speaking", "Writing", "Reading", "Listening"].map((k) => <span key={k}>{k}</span>)}</div>
      <div className="svp-win"><div className="svp-reel">
        {[...PICKS, PICKS[0]].map(([k, q], i) => <span key={i} className="svp-item"><b>{k}</b><span>{q}</span></span>)}
      </div></div>
    </div>
  );
  if (n === 2) return (
    <div className="sv svs en" dir="ltr" aria-hidden="true">
      <div className="svs-rec">
        <span className="svs-mic"><Mic /></span>
        <span className="svs-wave">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ ["--i" as string]: i, ["--h" as string]: `${28 + ((i * 41) % 72)}%` }} />)}</span>
        <span className="svs-time">0:42</span>
      </div>
      <p className="svs-line">Last summer I <del>go</del> <ins>went</ins> to Isfahan with my cousins.</p>
      <div className="svs-crit">{[["FC", 6.5], ["LR", 6], ["GRA", 6.5], ["P", 7]].map(([k, v], i) => <span key={k} style={{ ["--i" as string]: i }}>{k} <b>{Number(v).toFixed(1)}</b></span>)}</div>
    </div>
  );
  if (n === 3) return (
    <div className="sv svw en" dir="ltr" aria-hidden="true">
      <span className="svw-skel" /><span className="svw-skel s2" />
      <p>{"Overall, the benefits of remote work outweigh the drawbacks.".split(" ").map((w, i) => <span key={i} style={{ ["--i" as string]: i }}>{w} </span>)}<i className="sv-caret" /></p>
      <div className="svw-foot"><span className="svw-count" /><span className="sv-clock">38:12 left</span></div>
      <span className="svw-stamp">6.5</span>
    </div>
  );
  return (
    <div className="sv svx en" dir="ltr" aria-hidden="true">
      <div className="svx-head"><b>Reading · Part 1</b><span>59<i>:</i>12</span></div>
      <div className="svx-body">
        <div className="svx-passage"><i /><i className="hl" /><i /><i className="s" /></div>
        <div className="svx-q"><span>Q4</span><em>TRUE</em><em className="pick">FALSE</em><em>NOT GIVEN</em></div>
      </div>
      <div className="svx-nav">{Array.from({ length: 13 }, (_, i) => <i key={i} className={i === 6 ? "flag" : ""} style={{ ["--i" as string]: i }} />)}</div>
      <div className="svx-result"><Check />34 / 40 · band 7.5</div>
    </div>
  );
}

/* Three example reports — Speaking, Writing and a Reading test — that turn like pages. Each report replays its reveal
   (bars fill, corrections strike through) when it comes to the front. Rotation pauses on hover, on a tab click and
   for reduced motion. */
const FB_TABS: Key[] = ["landing.deck.speaking", "landing.deck.writing", "landing.deck.exam"];

function FeedbackSample() {
  const { t } = useI18n();
  const reduced = usePrefersReducedMotion();
  const [ref, seen] = useInView<HTMLDivElement>(0.35);
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (!seen || reduced || held || hover) return;
    const h = window.setTimeout(() => setActive((a) => (a + 1) % 3), 8000);
    return () => window.clearTimeout(h);
  }, [seen, reduced, held, hover, active]);

  return (
    <div ref={ref} className="fbx" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="deck-tabs fbx-tabs" role="tablist" aria-label={t("landing.feedback.example")}>
        {FB_TABS.map((k, i) => (
          <button key={k} type="button" role="tab" id={`fbx-tab-${i}`} aria-controls={`fbx-${i}`} aria-selected={active === i} className="deck-tab"
            onClick={() => { setActive(i); setHeld(true); }}>
            {t(k)}
            {active === i && seen && !reduced && !held && <i className="deck-timer fbx-timer" key={active} style={{ animationPlayState: hover ? "paused" : "running" }} aria-hidden="true" />}
          </button>
        ))}
      </div>
      <div className="fbx-stage">
        {[<SpeakingReport key="s" />, <WritingReport key="w" />, <ExamReport key="x" />].map((r, i) => (
          <div key={i} id={`fbx-${i}`} role="tabpanel" aria-labelledby={`fbx-tab-${i}`} inert={i !== active ? true : undefined}
            className={`fbx-page ${i === active ? "is-on" : i === (active + 2) % 3 ? "is-past" : "is-next"}`}>
            <div className={`sample ${seen && i === active ? "in-view" : ""}`}>{r}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Crit({ rows }: { rows: [Key, number][] }) {
  const { t, fmt } = useI18n();
  return (
    <ul className="sample-crit">
      {rows.map(([k, v], i) => (
        <li key={k} style={{ ["--i" as string]: i }}>
          <span>{t(k)}</span>
          <span className="sample-bar" aria-hidden="true"><span style={{ width: `${(v / 9) * 100}%` }} /></span>
          <b className="num">{fmt.band(v)}</b>
        </li>
      ))}
    </ul>
  );
}

function ReportTop({ flag, big, small }: { flag: string; big: string; small: string }) {
  return (
    <div className="sample-top">
      <span className="sample-flag">{flag}</span>
      <div className="sample-band"><span className="band">{big}</span><span className="subtle">{small}</span></div>
    </div>
  );
}

function SpeakingReport() {
  const { t, fmt } = useI18n();
  return <>
    <ReportTop flag={t("landing.fb.s.flag")} big={fmt.band(6.0)} small={t("band.aiEstimate")} />
    <ul className="sample-crit">
      {([["crit.fluency_coherence", 6.5], ["crit.lexical_resource", 6], ["crit.grammar", 6]] as [Key, number][]).map(([k, v], i) => (
        <li key={k} style={{ ["--i" as string]: i }}>
          <span>{t(k)}</span>
          <span className="sample-bar" aria-hidden="true"><span style={{ width: `${(v / 9) * 100}%` }} /></span>
          <b className="num">{fmt.band(v)}</b>
        </li>
      ))}
      <li className="is-off"><span>{t("crit.pronunciation")}</span><span className="subtle">{t("landing.feedback.pron")}</span></li>
    </ul>
    <div className="sample-fix">
      <div><span className="sample-k">{t("landing.feedback.said")}</span><p className="en"><del>Last summer I go to Shiraz with my cousins.</del></p></div>
      <div><span className="sample-k">{t("landing.feedback.better")}</span><p className="en"><ins>Last summer I went to Shiraz with my cousins.</ins></p></div>
      <p className="sample-why">{t("landing.feedback.why")}</p>
    </div>
    <div className="sample-up">
      <span className="sample-k">{t("landing.feedback.upgrade")}</span>
      <p className="en"><span className="was">very beautiful</span> <span aria-hidden="true">→</span><span className="sr-only">to</span> <b>breathtaking</b></p>
    </div>
  </>;
}

function WritingReport() {
  const { t, fmt } = useI18n();
  return <>
    <ReportTop flag={t("landing.fb.w.flag")} big={fmt.band(6.5)} small={t("band.aiEstimate")} />
    <Crit rows={[["wcrit.task_response.2", 6.5], ["wcrit.coherence_cohesion", 7], ["wcrit.lexical_resource", 6.5], ["wcrit.grammar", 6]]} />
    <div className="sample-fix">
      <div><span className="sample-k">{t("landing.fb.w.wrote")}</span><p className="en"><del>Many employees feels isolated at home.</del></p></div>
      <div><span className="sample-k">{t("landing.feedback.better")}</span><p className="en"><ins>Many employees feel isolated at home.</ins></p></div>
      <p className="sample-why">{t("landing.fb.w.why")}</p>
    </div>
    <div className="sample-up">
      <span className="sample-k">{t("landing.feedback.upgrade")}</span>
      <p className="en"><span className="was">a lot of</span> <span aria-hidden="true">→</span><span className="sr-only">to</span> <b>a considerable number of</b></p>
    </div>
  </>;
}

function ExamReport() {
  const { t, fmt } = useI18n();
  const rows: [string, string, boolean][] = [["14", "iv", true], ["20", "B", true], ["22", "honey", false], ["27", "FALSE", true]];
  return <>
    <ReportTop flag={t("landing.fb.x.flag")} big={fmt.band(7.5)} small={t("landing.fb.x.score")} />
    <ul className="sample-qs en">
      {rows.map(([q, a, ok], i) => (
        <li key={q} className={ok ? "is-ok" : "is-bad"} style={{ ["--i" as string]: i }}>
          <b>{q}</b><span>{a}</span>{ok ? <Check aria-label="correct" /> : <X aria-label="wrong" />}
        </li>
      ))}
    </ul>
    <div className="sample-fix">
      <div><span className="sample-k">{t("landing.fb.x.given", { n: 22 })}</span><p className="en"><del>honey</del></p></div>
      <div><span className="sample-k">{t("landing.fb.x.correct")}</span><p className="en"><ins>nectar</ins></p></div>
      <p className="sample-why">{t("landing.fb.x.why")}</p>
    </div>
  </>;
}

export function Landing() {
  const { t, fmt, lang } = useI18n();
  const { user } = useAuth();
  useDocumentTitle("");
  const start = user ? "/app/practice" : "/register";
  const [stepsRef, stepsSeen] = useInView<HTMLOListElement>(0.5);
  const [intro, setIntro] = useState(shouldPlayIntro);
  const endIntro = useCallback(() => setIntro(false), []);


  return (
    <div className="landing">
      {intro && <Intro onDone={endIntro} />}
      <a className="skip-link" href="#main">{t("nav.skip")}</a>
      <SiteNav />
      <main id="main">
        <section className="hero wrap">
          <div className="hero-copy">
            <HeroTitle text={t("landing.hero.title")} lang={lang} />
            <p className="hero-sub">{t("landing.hero.sub")}</p>
            <div className="hero-ctas">
              <LiquidMetalButton to={start} icon={<ArrowRight className="flip" aria-hidden="true" />}>{t("landing.hero.cta")}</LiquidMetalButton>
              <LiquidMetalButton href="#how" variant="secondary">{t("landing.hero.secondary")}</LiquidMetalButton>
            </div>
            <p className="hero-note">{t("landing.hero.note")}</p>
          </div>
          <HeroDeck />
        </section>

        <div className="path-zone">
        <ScrollPath />
        <section id="how" className="section wrap" data-station>
          <h2 className="section-title">{t("landing.how.title")}</h2>
          <ol ref={stepsRef} className={`steps ${stepsSeen ? "in-view" : ""}`}>
            {[1, 2, 3, 4].map((n) => (
              <li key={n}>
                <span className="step-n" aria-hidden="true">{fmt.num(n)}</span>
                <h3>{t(`landing.how.${n}.title` as Key)}</h3>
                <p className="muted">{t(`landing.how.${n}.body` as Key)}</p>
                <StepVignette n={n} />
              </li>
            ))}
          </ol>
        </section>

        <section id="level" className="section wrap" data-station>
          <div className="level-card">
          <div className="level-copy">
            <h2 className="section-title">{t("landing.level.title")}</h2>
            <p className="muted">{t("landing.level.sub")}</p>
            <ul className="level-facts">
              <li>{t("landing.level.f1")}</li>
              <li>{t("landing.level.f2")}</li>
              <li>{t("landing.level.f3")}</li>
            </ul>
            <Link className="level-go" to="/level-test">{t("landing.level.cta")}<span className="level-go-i" aria-hidden="true"><ArrowRight className="flip" /></span></Link>
          </div>
          <img src="/level-journey.webp" width={2304} height={1728} loading="lazy" decoding="async" alt={t("landing.level.alt")} />
          </div>
        </section>

        <section id="parts" className="section wrap" data-station>
          <div className="section-intro">
            <h2 className="section-title">{t("landing.parts.title")}</h2>
            <p className="muted">{t("landing.parts.sub")}</p>
          </div>
          <ExpandingCards label={t("landing.parts.title")} items={[
            { id: "speaking", numeral: fmt.num(1), image: "/skills/speaking.webp",
              kicker: t("landing.skills.s.meta"), title: t("sim.skill.speaking"), description: t("landing.skills.s.body"),
              action: <Link className="btn btn-primary btn-sm" to={user ? "/app/practice" : "/register"}>{t("landing.skills.s.cta")}<ArrowRight className="flip" /></Link> },
            { id: "writing", numeral: fmt.num(2), image: "/skills/writing.webp",
              kicker: t("landing.skills.w.meta"), title: t("sim.skill.writing"), description: t("landing.skills.w.body"),
              action: <Link className="btn btn-primary btn-sm" to={user ? "/app/writing" : "/register"}>{t("landing.skills.w.cta")}<ArrowRight className="flip" /></Link> },
            { id: "reading", numeral: fmt.num(3), image: "/skills/reading.webp",
              kicker: t("landing.skills.r.meta"), title: t("sim.skill.reading"), description: t("landing.skills.r.body"),
              action: <Link className="btn btn-primary btn-sm" to={user ? "/exam/academic-reading-1?mode=practice" : "/register"}>{t("landing.skills.r.cta")}<ArrowRight className="flip" /></Link> },
            { id: "listening", numeral: fmt.num(4), image: "/skills/listening.webp",
              kicker: t("landing.skills.l.meta"), title: t("sim.skill.listening"), description: t("landing.skills.l.body"),
              action: <Link className="btn btn-primary btn-sm" to={user ? "/exam/academic-listening-1?mode=practice" : "/register"}>{t("landing.skills.l.cta")}<ArrowRight className="flip" /></Link> },
          ]} />
          <p className="subtle xcards-hint">{t("landing.parts.hint")}</p>
        </section>

        <section className="section wrap feedback-sec" data-station>
          <div className="section-intro">
            <h2 className="section-title">{t("landing.feedback.title")}</h2>
            <p className="muted">{t("landing.feedback.sub")}</p>
          </div>
          <FeedbackSample />
        </section>

        <section id="features" className="section wrap" data-station>
          <h2 className="section-title">{t("landing.features.title")}</h2>
          <FeaturesBento />
        </section>

        <section className="section wrap more-sec" data-station>
          <FeatureTour />
        </section>

        <LandingReviews />

        <section id="faq" className="section wrap faq-sec" data-station>
          <h2 className="section-title">{t("landing.faq.title")}</h2>
          <div className="faq">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <details key={n}>
                <summary>{t(`landing.faq.q${n}` as Key)}</summary>
                <p className="muted">{t(`landing.faq.a${n}` as Key)}</p>
              </details>
            ))}
          </div>
        </section>

        </div>

        <FinalCta title={t("landing.final.title")} cta={t("landing.final.cta")} to={start} />
      </main>

      <SiteFooter />
    </div>
  );
}
