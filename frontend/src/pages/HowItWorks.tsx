import { Check, Mic } from "lucide-react";
import { Band } from "../components/Band";
import { Faq } from "../components/Faq";
import { FeaturesBento } from "../components/FeaturesBento";
import { FeatureTour } from "../components/FeatureTour";
import { FinalCta } from "../components/FinalCta";
import { Illo } from "../components/Illustrations";
import { ScrollPath, useInView } from "../components/ScrollPath";
import { SiteFooter } from "../components/SiteFooter";
import { SiteNav } from "../components/SiteNav";
import { useAuth } from "../lib/auth";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import "../styles/landing.css";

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

/** The detail behind the short homepage: the steps, what follows the feedback, and the finer questions. */
export default function HowItWorks() {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  useDocumentTitle(t("how.title"));
  const [stepsRef, stepsSeen] = useInView<HTMLOListElement>(0.2);

  return (
    <div className="landing">
      <a className="skip-link" href="#main">{t("nav.skip")}</a>
      <SiteNav />
      <main id="main">
        <div className="how-top"><header className="how-head wrap">
          <div>
            <h1>{t("how.title")}</h1>
            <p className="muted">{t("how.sub")}</p>
          </div>
          <span className="how-mascot"><Illo name="books" size={320} /><img src="/guide-mascot-sitting.webp" alt="" width={600} height={819} fetchPriority="high" /></span>
        </header></div>

        <div className="path-zone">
        <ScrollPath />
        <Band tone="plain"><section className="section wrap" data-station>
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
        </section></Band>

        <Band tone="peach"><section className="section wrap" data-station>
          <h2 className="section-title">{t("landing.features.title")}</h2>
          <FeaturesBento />
        </section></Band>

        <Band tone="plain"><section className="section wrap more-sec" data-station>
          <FeatureTour />
        </section></Band>

        <Band tone="lilac"><Faq ids={[3, 4, 7, 8, 9]} /></Band>
        </div>

        <FinalCta title={t("landing.final.title")} cta={t("landing.final.cta")} to={user ? "/app/practice" : "/register"} />
      </main>

      <SiteFooter />
    </div>
  );
}
