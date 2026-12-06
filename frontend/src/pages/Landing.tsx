import { ArrowRight, Check, Menu, MessageCircle, Scale, ScrollText, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { HeroBlend } from "../components/HeroBlend";
import { Intro, shouldPlayIntro } from "../components/Intro";
import { HeroTitle } from "../components/HeroTitle";
import { FeaturesBento } from "../components/FeaturesBento";
import { FeatureTour } from "../components/FeatureTour";
import { FinalCta } from "../components/FinalCta";
import { LandingReviews } from "../components/Reviews";
import { LiquidMetalButton } from "../components/LiquidMetalButton";
import { ExpandingCards } from "../components/ExpandingCards";
import { SceneDiscussion, SceneFamiliar, SceneLongTurn } from "../components/PartScenes";
import { ScrollPath, useInView } from "../components/ScrollPath";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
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
  const links: [string, Key][] = [["#how", "landing.nav.how"], ["#parts", "landing.nav.parts"], ["#features", "landing.nav.features"], ["#pricing", "landing.nav.pricing"], ["#faq", "landing.nav.faq"]];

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
function StepVignette({ n }: { n: number }) {
  const { fmt } = useI18n();
  if (n === 1) return (
    <div className="sv sv-pick en" aria-hidden="true">
      <span className="sv-card c3" /><span className="sv-card c2" />
      <span className="sv-card c1"><b>P1</b><i>Cafés</i><span>What makes a café a good place to relax?</span></span>
    </div>
  );
  if (n === 2) return (
    <div className="sv sv-type en" aria-hidden="true">
      <p>{"Honestly, I'd say it's the atmosphere more than the coffee.".split(" ").map((w, i) => <span key={i} style={{ ["--i" as string]: i }}>{w} </span>)}<i className="sv-caret" /></p>
      <span className="sv-saved"><i />Draft saved</span>
    </div>
  );
  return (
    <div className="sv sv-fix en" aria-hidden="true">
      <span className="sv-band">{fmt.band(6.5)}</span>
      <span className="sv-line"><del>I go there yesterday</del><ins>I went there yesterday</ins></span>
    </div>
  );
}

function FeedbackSample() {
  const { t, fmt } = useI18n();
  const [ref, seen] = useInView<HTMLDivElement>(0.4);
  const rows: [Key, number][] = [["crit.fluency_coherence", 6.5], ["crit.lexical_resource", 6], ["crit.grammar", 6]];
  return (
    <div ref={ref} className={`sample ${seen ? "in-view" : ""}`} aria-label={t("landing.feedback.example")}>
      <div className="sample-top">
        <span className="sample-flag">{t("landing.feedback.example")}</span>
        <div className="sample-band">
          <span className="band">{fmt.band(6.0)}</span>
          <span className="subtle">{t("band.aiEstimate")}</span>
        </div>
      </div>
      <ul className="sample-crit">
        {rows.map(([k, v], i) => (
          <li key={k} style={{ ["--i" as string]: i }}>
            <span>{t(k)}</span>
            <span className="sample-bar" aria-hidden="true"><span style={{ width: `${(v / 9) * 100}%` }} /></span>
            <b className="num">{fmt.band(v)}</b>
          </li>
        ))}
        <li className="is-off">
          <span>{t("crit.pronunciation")}</span>
          <span className="subtle">{t("landing.feedback.pron")}</span>
        </li>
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
          <HeroBlend />
        </section>

        <div className="path-zone">
        <ScrollPath />
        <section id="how" className="section wrap" data-station>
          <h2 className="section-title">{t("landing.how.title")}</h2>
          <ol ref={stepsRef} className={`steps ${stepsSeen ? "in-view" : ""}`}>
            {[1, 2, 3].map((n) => (
              <li key={n}>
                <span className="step-n" aria-hidden="true">{fmt.num(n)}</span>
                <h3>{t(`landing.how.${n}.title` as Key)}</h3>
                <p className="muted">{t(`landing.how.${n}.body` as Key)}</p>
                <StepVignette n={n} />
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
            { id: "p1", tone: "violet", numeral: fmt.num(1), art: <SceneFamiliar />, icon: <MessageCircle />,
              kicker: `${t("part.label", { n: 1 })} · ${t("landing.parts.1.time")}`, title: t("landing.parts.1.title"), description: t("landing.parts.1.body"),
              action: <Link className="btn btn-sm xcard-btn" to={user ? "/app/practice?part=1" : "/register"}>{t("landing.parts.try", { n: 1 })}<ArrowRight className="flip" /></Link> },
            { id: "p2", tone: "coral", numeral: fmt.num(2), art: <SceneLongTurn />, icon: <ScrollText />,
              kicker: `${t("part.label", { n: 2 })} · ${t("landing.parts.2.time")}`, title: t("landing.parts.2.title"), description: t("landing.parts.2.body"),
              action: <Link className="btn btn-sm xcard-btn" to={user ? "/app/practice?part=2" : "/register"}>{t("landing.parts.try", { n: 2 })}<ArrowRight className="flip" /></Link> },
            { id: "p3", tone: "peach", numeral: fmt.num(3), art: <SceneDiscussion />, icon: <Scale />,
              kicker: `${t("part.label", { n: 3 })} · ${t("landing.parts.3.time")}`, title: t("landing.parts.3.title"), description: t("landing.parts.3.body"),
              action: <Link className="btn btn-sm xcard-btn" to={user ? "/app/practice?part=3" : "/register"}>{t("landing.parts.try", { n: 3 })}<ArrowRight className="flip" /></Link> },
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
            {[1, 2, 3, 4, 5].map((n) => (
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
