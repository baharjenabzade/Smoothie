import { ArrowRight, BookOpen, Check, Clock, Headphones, Menu, Lock, MessageCircle, Mic, PenLine, RotateCcw, Sparkles, Target, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { SceneFamiliar, SceneListening, SceneReading, SceneWriting } from "../components/PartScenes";
import { ScrollPath, useInView } from "../components/ScrollPath";
import { api } from "../lib/api";
import { usePrefersReducedMotion, useQuery } from "../lib/hooks";
import { money } from "../lib/format";
import { LangToggle, Logo, ThemeToggle } from "../components/ui";
import { useAuth } from "../lib/auth";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import "../styles/landing.css";

function SiteNav() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const links: [string, Key][] = [["#parts", "landing.nav.parts"], ["#features", "landing.nav.features"], ["#beyond", "landing.nav.beyond"], ["#pricing", "landing.nav.pricing"], ["#faq", "landing.nav.faq"]];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btnRef.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="site-nav">
      <div className="site-nav-inner">
        <Logo size={30} />
        <nav className={`site-links ${open ? "is-open" : ""}`} id="site-links" aria-label={t("nav.main")}>
          {links.map(([href, key]) => (
            <a key={href} href={href} onClick={() => setOpen(false)}>{t(key)}</a>
          ))}
          <div className="site-links-mobile-actions">
            {user ? (
              <Link className="btn btn-primary btn-block" to="/app">{t("landing.nav.open")}</Link>
            ) : (
              <>
                <Link className="btn btn-secondary btn-block" to="/login">{t("landing.nav.login")}</Link>
                <Link className="btn btn-primary btn-block" to="/register">{t("landing.nav.start")}</Link>
              </>
            )}
          </div>
        </nav>
        <div className="site-actions">
          <LangToggle compact />
          <ThemeToggle />
          {user ? (
            <Link className="btn btn-primary hide-sm" to="/app">{t("landing.nav.open")}</Link>
          ) : (
            <>
              <Link className="btn btn-quiet hide-sm" to="/login">{t("landing.nav.login")}</Link>
              <Link className="btn btn-primary hide-sm" to="/register">{t("landing.nav.start")}</Link>
            </>
          )}
          <button ref={btnRef} type="button" className="btn btn-quiet btn-icon show-sm" aria-expanded={open}
            aria-controls="site-links" aria-label={t("landing.nav.menu")} onClick={() => setOpen((o) => !o)}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}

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

/* Practice mode vs exam mode, side by side. Each card loops one small scene while it is on screen:
   practice checks an answer and shows the proof; exam runs the clock down and collects the paper. */
const MODE_ROWS = ["timer", "audio", "answers", "writing", "after"] as const;

function ModeCompare({ start }: { start: string }) {
  const { t } = useI18n();
  const [ref, seen] = useInView<HTMLDivElement>(0.3);
  return (
    <div ref={ref} className={`beyond-grid modes ${seen ? "in-view" : ""}`}>
      {(["p", "x"] as const).map((m) => (
        <article key={m} className={`beyond-card mode-card mode-${m}`}>
          <div className="mode-head">
            <span className="beyond-icon" aria-hidden="true">{m === "p" ? <Target /> : <Clock />}</span>
            <div><h3>{t(`landing.modes.${m}.title` as Key)}</h3><p className="muted">{t(`landing.modes.${m}.sub` as Key)}</p></div>
          </div>
          {m === "p" ? (
            <div className="md md-p en" dir="ltr" aria-hidden="true">
              <div className="md-bar"><span className="md-replay"><RotateCcw /></span><span className="md-track"><i /></span><span>Part 1 · 0:48</span></div>
              <p className="md-q"><b>7</b> A city hive can produce up to <span className="md-gap">50</span> kg of honey.</p>
              <span className="md-btn">Check this part</span>
              <div className="md-proof"><Check /><span><b>Correct.</b> “A colony can yield up to <mark>50 kilograms</mark> of honey a year.”</span></div>
            </div>
          ) : (
            <div className="md md-x en" dir="ltr" aria-hidden="true">
              <div className="md-xhead"><b>Listening · Part 4</b><span className="md-clock" /></div>
              <div className="md-bar"><span className="md-replay is-off"><RotateCcw /></span><span className="md-track"><i /></span><span>Plays once</span></div>
              <div className="md-hidden"><span>Answers</span>{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div>
              <div className="md-lock"><Lock /><span><b>Time is up.</b> Your paper has been collected.</span></div>
            </div>
          )}
          <dl className="mode-rows">
            {MODE_ROWS.map((r) => (
              <div key={r}><dt>{t(`landing.modes.row.${r}` as Key)}</dt><dd>{t(`landing.modes.${m}.${r}` as Key)}</dd></div>
            ))}
          </dl>
          <Link className={`btn ${m === "x" ? "btn-primary" : "btn-secondary"}`} to={start}>
            {t(`landing.modes.${m}.cta` as Key)}<ArrowRight className="flip" aria-hidden="true" />
          </Link>
        </article>
      ))}
    </div>
  );
}

export function Landing() {
  const { t, fmt, lang } = useI18n();
  const { user } = useAuth();
  useDocumentTitle("");
  const start = user ? "/app/practice" : "/register";
  const [stepsRef, stepsSeen] = useInView<HTMLOListElement>(0.5);
  const plans = useQuery(() => api.plans(), []);
  const locale = lang === "fa" ? "fa-IR" : "en-GB";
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

        <section id="level" className="section wrap level-sec" data-station>
          <div className="level-copy">
            <h2 className="section-title">{t("landing.level.title")}</h2>
            <p className="muted">{t("landing.level.sub")}</p>
            <ul className="level-facts">
              <li>{t("landing.level.f1")}</li>
              <li>{t("landing.level.f2")}</li>
              <li>{t("landing.level.f3")}</li>
            </ul>
            <Link className="btn btn-primary btn-lg" to="/level-test">{t("landing.level.cta")}<ArrowRight className="flip" /></Link>
          </div>
          <ol className="level-ladder" aria-label={t("landing.level.ladder")}>
            {([["C1", "7–8"], ["B2", "5.5–6.5"], ["B1", "4–5"], ["A2", "3–4"]] as const).map(([lv, band], i) => (
              <li key={lv} style={{ ["--i" as string]: i }} data-band={lv[0]}>
                <b>{lv}</b><span>{t(`cefr.${lv}` as Key)}</span><span className="num subtle">{t("landing.level.band", { band })}</span>
              </li>
            ))}
          </ol>
        </section>

        <section id="parts" className="section wrap" data-station>
          <div className="section-intro">
            <h2 className="section-title">{t("landing.parts.title")}</h2>
            <p className="muted">{t("landing.parts.sub")}</p>
          </div>
          <ExpandingCards label={t("landing.parts.title")} items={[
            { id: "speaking", tone: "violet", numeral: fmt.num(1), art: <SceneFamiliar />, icon: <MessageCircle />,
              kicker: t("landing.skills.s.meta"), title: t("sim.skill.speaking"), description: t("landing.skills.s.body"),
              action: <Link className="btn btn-sm xcard-btn" to={user ? "/app/practice" : "/register"}>{t("landing.skills.s.cta")}<ArrowRight className="flip" /></Link> },
            { id: "writing", tone: "coral", numeral: fmt.num(2), art: <SceneWriting />, icon: <PenLine />,
              kicker: t("landing.skills.w.meta"), title: t("sim.skill.writing"), description: t("landing.skills.w.body"),
              action: <Link className="btn btn-sm xcard-btn" to={user ? "/app/writing" : "/register"}>{t("landing.skills.w.cta")}<ArrowRight className="flip" /></Link> },
            { id: "reading", tone: "peach", numeral: fmt.num(3), art: <SceneReading />, icon: <BookOpen />,
              kicker: t("landing.skills.r.meta"), title: t("sim.skill.reading"), description: t("landing.skills.r.body"),
              action: <Link className="btn btn-sm xcard-btn" to={user ? "/exam/academic-reading-1?mode=practice" : "/register"}>{t("landing.skills.r.cta")}<ArrowRight className="flip" /></Link> },
            { id: "listening", tone: "violet", numeral: fmt.num(4), art: <SceneListening />, icon: <Headphones />,
              kicker: t("landing.skills.l.meta"), title: t("sim.skill.listening"), description: t("landing.skills.l.body"),
              action: <Link className="btn btn-sm xcard-btn" to={user ? "/exam/academic-listening-1?mode=practice" : "/register"}>{t("landing.skills.l.cta")}<ArrowRight className="flip" /></Link> },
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

        <section id="beyond" className="section wrap beyond-sec" data-station>
          <div className="section-intro">
            <h2 className="section-title">{t("landing.modes.title")}</h2>
            <p className="muted">{t("landing.modes.sub")}</p>
          </div>
          <ModeCompare start={user ? "/app/simulator" : "/register"} />
        </section>

        <section id="pricing" className="section wrap" data-station>
          <div className="section-intro">
            <h2 className="section-title">{t("landing.pricing.title")}</h2>
            <p className="muted">{t("landing.pricing.sub")}</p>
          </div>
          <div className="price-cards">
            <article className="price-card">
              <h3>{t("plan.free")}</h3>
              <p className="price"><b>{plans.data ? money(0, plans.data.currency, locale) : "0"}</b></p>
              <ul className="plan-list">
                {plans.data && (["text_evaluation", "voice_evaluation", "story_adapt"] as const).map((k) => (
                  <li key={k}><Check aria-hidden="true" />{t(({ text_evaluation: "plans.f.text", voice_evaluation: "plans.f.voice", story_adapt: "plans.f.adapt" } as const)[k], { n: plans.data!.free_limits[k] })}</li>
                ))}
                <li><Check aria-hidden="true" />{t("plans.f.always")}</li>
              </ul>
              <Link className="btn btn-secondary btn-lg" to={start}>{t("landing.pricing.free.cta")}</Link>
            </article>
            <article className="price-card is-premium">
              <h3><Sparkles aria-hidden="true" />{t("plan.premium")}</h3>
              {plans.data && (
                <p className="price"><b>{money(plans.data.monthly, plans.data.currency, locale)}</b><span>{t("plans.perMonth")}</span></p>
              )}
              {plans.data && <p className="subtle">{money(plans.data.yearly, plans.data.currency, locale)} {t("plans.perYear")}</p>}
              <ul className="plan-list">
                <li><Check aria-hidden="true" />{t("plans.f.unlimited")}</li>
                <li><Check aria-hidden="true" />{t("plans.f.unlimitedAI")}</li>
                <li><Check aria-hidden="true" />{t("landing.more.missions.body")}</li>
              </ul>
              <Link className="btn btn-primary btn-lg" to={user ? "/app/plans" : "/register"}>{t("landing.pricing.premium.cta")}</Link>
            </article>
          </div>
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

      <footer className="site-foot wrap">
        <div className="row-between">
          <Logo size={26} />
          <nav className="row" aria-label="Footer">
            <Link to="/privacy">{t("landing.footer.privacy")}</Link>
            <LangToggle />
          </nav>
        </div>
        <p className="subtle">{t("landing.footer.disclaimer")}</p>
        <p className="subtle">© 2026 Smoothie</p>
      </footer>
    </div>
  );
}
