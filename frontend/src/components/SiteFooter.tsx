import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n, type Key } from "../lib/i18n";
import "../styles/footer.css";
import { TELEGRAM_URL } from "./OnlineClasses";
import { LangToggle, Logo, ThemeToggle } from "./ui";

/* One big line, then the links. */

const GROUPS: { title: Key; links: [Key, string][] }[] = [
  { title: "footer.practise", links: [["nav.practice", "/app/practice"], ["nav.mock", "/app/mock"], ["nav.writing", "/app/writing"], ["nav.simulator", "/app/simulator"]] },
  { title: "footer.learn", links: [["nav.vocabulary", "/app/vocabulary"], ["nav.library", "/app/library"], ["nav.stories", "/app/stories"], ["nav.clubs", "/app/clubs"], ["nav.missions", "/app/missions"]] },
  { title: "footer.smoothie", links: [["landing.nav.how", "/how-it-works"], ["landing.footer.about", "/about"], ["blog.title", "/blog"], ["footer.levelTest", "/level-test"], ["centers.nav", "/ielts-centers"], ["nav.plans", "/app/plans"], ["landing.footer.privacy", "/privacy"]] },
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
      {/* the word between the stars in the translation is the coloured one */}
      <p className="sf-line">{t("footer.marquee").split("*").map((s, i) => (i === 1 ? <strong key={i}>{s}</strong> : s))}</p>

      <div className="sf-inner">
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
