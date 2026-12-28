import { ArrowRight } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Band } from "../components/Band";
import { HeroDeck, HeroPeek } from "../components/HeroDeck";
import { Intro, shouldPlayIntro } from "../components/Intro";
import { HeroTitle } from "../components/HeroTitle";
import { Faq } from "../components/Faq";
import { FinalCta } from "../components/FinalCta";
import { PostCards } from "../components/PostCards";
import { LandingReviews } from "../components/Reviews";
import { LiquidMetalButton } from "../components/LiquidMetalButton";
import { ExpandingCards } from "../components/ExpandingCards";
import { Welcome } from "../components/Welcome";
import { ToolCards } from "../components/ToolCards";
import { ScrollPath } from "../components/ScrollPath";
import { useAuth } from "../lib/auth";
import { POSTS } from "../lib/blog";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import "../styles/landing.css";
import { SiteFooter } from "../components/SiteFooter";
import { SiteNav } from "../components/SiteNav";

export function Landing() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  useDocumentTitle("");
  const start = user ? "/app/practice" : "/register";
  const [intro, setIntro] = useState(shouldPlayIntro);
  const endIntro = useCallback(() => setIntro(false), []);
  // "/#parts" from another page: the browser looks for the section before React has drawn it
  useEffect(() => { if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, []);


  return (
    <div className="landing">
      {intro ? <Intro onDone={endIntro} /> : <Welcome />}
      <a className="skip-link" href="#main">{t("nav.skip")}</a>
      <SiteNav />
      <main id="main">
        <section className="hero wrap">
          <div className="hero-copy">
            <HeroTitle text={t("landing.hero.title")} lang={lang} />
            <p className="hero-sub">{t("landing.hero.sub")}</p>
            <div className="hero-ctas">
              <LiquidMetalButton to={start} icon={<ArrowRight className="flip" aria-hidden="true" />}>{t("landing.hero.cta")}</LiquidMetalButton>
              <LiquidMetalButton to="/how-it-works" variant="secondary" onClick={() => window.scrollTo(0, 0)}>{t("landing.hero.secondary")}</LiquidMetalButton>
            </div>
            <p className="hero-note">{t("landing.hero.note")}</p>
            <HeroPeek className="on-phone" />
          </div>
          <div className="hero-side"><HeroDeck /><HeroPeek className="on-desk" /></div>
        </section>

        <div className="path-zone">
        <ScrollPath />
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
          <picture>
            <source media="(max-width: 640px)" srcSet="/level-journey-clay.webp?v=3" width={2304} height={1728} />
            <img src="/level-scene-clay.webp?v=3" width={3912} height={1200} loading="lazy" decoding="async" alt={t("landing.level.alt")} />
          </picture>
          </div>
        </section>

        <section id="parts" className="section wrap" data-station>
          <div className="section-intro">
            <h2 className="section-title">{t("landing.parts.title")}</h2>
            <p className="muted">{t("landing.parts.sub")}</p>
          </div>
          <ExpandingCards label={t("landing.parts.title")} items={[
            { id: "speaking", image: "/skills/clay-speaking.webp?v=3",
              kicker: t("landing.skills.s.meta"), title: t("sim.skill.speaking"), description: t("landing.skills.s.body"),
              action: <Link className="btn btn-primary" to={user ? "/app/practice" : "/register"}>{t("landing.skills.s.cta")}<ArrowRight className="flip" /></Link> },
            { id: "writing", image: "/skills/clay-writing.webp?v=3",
              kicker: t("landing.skills.w.meta"), title: t("sim.skill.writing"), description: t("landing.skills.w.body"),
              action: <Link className="btn btn-primary" to={user ? "/app/writing" : "/register"}>{t("landing.skills.w.cta")}<ArrowRight className="flip" /></Link> },
            { id: "reading", image: "/skills/clay-reading.webp?v=3",
              kicker: t("landing.skills.r.meta"), title: t("sim.skill.reading"), description: t("landing.skills.r.body"),
              action: <Link className="btn btn-primary" to={user ? "/exam/academic-reading-1?mode=practice" : "/register"}>{t("landing.skills.r.cta")}<ArrowRight className="flip" /></Link> },
            { id: "listening", image: "/skills/clay-listening.webp?v=3",
              kicker: t("landing.skills.l.meta"), title: t("sim.skill.listening"), description: t("landing.skills.l.body"),
              action: <Link className="btn btn-primary" to={user ? "/exam/academic-listening-1?mode=practice" : "/register"}>{t("landing.skills.l.cta")}<ArrowRight className="flip" /></Link> },
          ]} />
        </section>

        <Band tone="violet"><ToolCards /></Band>

        <Band tone="plain">
          <LandingReviews />
        </Band>

        <Band tone="sun">
          <section id="blog" className="section wrap">
            <div className="blog-top">
              <div className="section-intro">
                <h2 className="section-title">{t("blog.title")}</h2>
                <p className="muted">{t("blog.sub")}</p>
              </div>
              <Link className="btn btn-secondary" to="/blog" onClick={() => window.scrollTo({ top: 0, behavior: "instant" })}>{t("blog.all")}</Link>
            </div>
            <PostCards posts={POSTS.slice(0, 3)} feature />
          </section>
        </Band>

        <Band tone="plain">
          <Faq ids={[1, 2, 5, 6, 10]} />
        </Band>
        </div>

        <FinalCta title={t("landing.final.title")} cta={t("landing.final.cta")} to={start} />
      </main>

      <SiteFooter />
    </div>
  );
}
