import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n, type Key } from "../lib/i18n";
import { LangToggle, Logo, ThemeToggle } from "./ui";
import "../styles/landing.css";

/** The public site's top bar: Skills, How it works, About, language, theme and sign-in. Used on all public pages with a footer. */
export function SiteNav() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const path = useLocation().pathname;
  const home = path === "/";   // on other pages the section link points back to the homepage
  const btnRef = useRef<HTMLButtonElement>(null);
  const pages: [string, Key][] = [["/how-it-works", "landing.nav.how"], ["/about", "landing.footer.about"]];
  const go = () => { setOpen(false); window.scrollTo(0, 0); };   // the router would keep this page's scroll position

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
          <a href={home ? "#parts" : "/#parts"} onClick={() => setOpen(false)}>{t("landing.nav.parts")}</a>
          {pages.map(([to, key]) => (
            <Link key={to} to={to} onClick={go} aria-current={path === to ? "page" : undefined}>{t(key)}</Link>
          ))}
          <div className="site-links-mobile-actions">
            {user ? (
              <Link className="btn btn-primary btn-block" to="/app">{t("landing.nav.open")}</Link>
            ) : (
              <>
                <Link className="btn btn-secondary btn-block" to="/level-test">{t("landing.nav.level")}</Link>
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
              <Link className="btn btn-secondary hide-sm" to="/level-test">{t("landing.nav.level")}</Link>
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
