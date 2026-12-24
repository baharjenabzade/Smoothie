import { ArrowRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n, type Key } from "../lib/i18n";
import "../styles/footer.css";
import { TELEGRAM_URL } from "./OnlineClasses";
import { LangToggle, Logo, ThemeToggle } from "./ui";

/* Big moving line that holds in the middle of the screen, then four cards whose shapes shift on hover, then the links. */

const CARDS: { to: string; label: Key; tone: string; art: ReactNode }[] = [
  { to: "/level-test", label: "footer.levelTest", tone: "peach", art: <path d="M-60 190V-10L160 98 148 0 360 66V190Z" /> },
  { to: "/app/practice", label: "nav.practice", tone: "violet", art: <path d="M-60 190V90C20-20 150-20 360 80V190Z" /> },
  { to: "/app/writing", label: "nav.writing", tone: "coral", art: <path d="M-60 190V120C60 60 210-10 236 28 248 50 238 78 222 98L360 58V190Z" /> },
  { to: "/app/simulator", label: "nav.simulator", tone: "lilac", art: <path d="M-60 190V64L360 28V190Z" /> },
];
const GROUPS: { title: Key; links: [Key, string][] }[] = [
  { title: "footer.practise", links: [["nav.practice", "/app/practice"], ["nav.mock", "/app/mock"], ["nav.writing", "/app/writing"], ["nav.simulator", "/app/simulator"]] },
  { title: "footer.learn", links: [["nav.vocabulary", "/app/vocabulary"], ["nav.library", "/app/library"], ["nav.stories", "/app/stories"], ["nav.clubs", "/app/clubs"], ["nav.missions", "/app/missions"]] },
  { title: "footer.smoothie", links: [["landing.footer.about", "/about"], ["footer.levelTest", "/level-test"], ["nav.plans", "/app/plans"], ["landing.footer.privacy", "/privacy"]] },
];

/** The router keeps the scroll position, and from down here the next page would open at its end. */
const toTop = () => window.scrollTo({ top: 0, behavior: "instant" });

export function SiteFooter() {
  const { t } = useI18n();
  const { user } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [bad, setBad] = useState(false);
  return (
    <footer className="sf" onClick={(e) => { if ((e.target as Element).closest("a:not([target])") && !e.ctrlKey && !e.metaKey && !e.shiftKey) toTop(); }}>
      <div className="sf-stage">
        <div className="sf-marquee">
          <p className="sr-only">{t("footer.marquee")}</p>
          <div className="sf-track" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className="sf-item">
                <svg viewBox="0 0 48 48"><path d="M24 2 28 18 44 14 32 25 42 38 27 32 24 46 21 32 6 38 16 25 4 14 20 18Z" /></svg>{t("footer.marquee")}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="sf-inner">
        <div className="sf-top">
          <ul className="sf-cards">
            {CARDS.map((c) => (
              <li key={c.to}>
                <Link className={`sf-card is-${c.tone}`} to={c.to}>
                  <span className="sf-card-head"><span className="sf-arrow"><ArrowRight className="flip" aria-hidden="true" /></span>{t(c.label)}</span>
                  <svg className="sf-art" viewBox="0 0 282 110" preserveAspectRatio="none" aria-hidden="true">{c.art}</svg>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="sf-links">
          <div className="sf-join">
            <Logo size={56} />
            <p className="sf-join-title">{t(user ? "footer.backTitle" : "footer.joinTitle")}</p>
            <p className="sf-join-text">{t("footer.joinText")}</p>
            {user ? <Link className="sf-go" to="/app">{t("nav.dashboard")}</Link> : (
              <form noValidate onSubmit={(e) => {
                e.preventDefault();
                if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setBad(true); return; }
                toTop();
                nav("/register", { state: { email: email.trim() } });  // in memory, not in the address
              }}>
                <input type="email" dir="ltr" autoComplete="email" placeholder={t("auth.email")} aria-label={t("auth.email")} value={email}
                  aria-invalid={bad} aria-describedby={bad ? "sf-err" : undefined} onChange={(e) => { setEmail(e.target.value); setBad(false); }} />
                <button type="submit">{t("footer.join")}</button>
                {bad && <p id="sf-err" className="sf-err" role="alert">{t("auth.err.email")}</p>}
              </form>
            )}
            <div className="sf-prefs"><LangToggle /><ThemeToggle /></div>
          </div>
          <nav className="sf-cols" aria-label={t("footer.nav")}>
            {GROUPS.map((g) => (
              <div key={g.title}>
                <h2>{t(g.title)}</h2>
                <ul>{g.links.map(([k, to]) => <li key={to}><Link to={to}>{t(k)}</Link></li>)}
                  {g.title === "footer.smoothie" && <li><a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer">{t("classes.link")}</a></li>}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="sf-bottom"><p>{t("landing.footer.disclaimer")}</p><span>© 2026 Smoothie</span></div>
      </div>
    </footer>
  );
}
