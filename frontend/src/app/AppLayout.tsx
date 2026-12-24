import { AvatarArt, AVATARS } from "../components/AvatarArt";
import {
  Bell, BookA, BookOpen, ClipboardCheck, Flag, Home, Star, PenTool, History, Layers, LayoutDashboard, LineChart, LogOut, MessagesSquare, MoreHorizontal, PenLine, Sparkles, Timer, UserRound, UsersRound,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { CrashGuard } from "../components/CrashGuard";
import { LookupProvider } from "../components/Dictionary";
import { LangToggle, Logo, Modal, ThemeToggle, useAct } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Onboarding } from "../components/Onboarding";
import { useI18n, type Key } from "../lib/i18n";
import "../styles/app.css";

const NAV: { to: string; key: Key; icon: typeof Layers; end?: boolean; mobile?: boolean; short?: Key }[] = [
  { to: "/app", key: "nav.dashboard", icon: LayoutDashboard, end: true, mobile: true },
  { to: "/app/practice", key: "nav.practice", icon: MessagesSquare, mobile: true, short: "nav.practice.short" },
  { to: "/app/mock", key: "nav.mock", icon: ClipboardCheck },
  { to: "/app/library", key: "nav.library", icon: Layers },
  { to: "/app/stories", key: "nav.stories", icon: BookOpen },
  { to: "/app/writing", key: "nav.writing", icon: PenLine },
  { to: "/app/simulator", key: "nav.simulator", icon: Timer },
  { to: "/app/vocabulary", key: "nav.vocabulary", icon: BookA, mobile: true },
  { to: "/app/clubs", key: "nav.clubs", icon: UsersRound, mobile: true },
  { to: "/app/missions", key: "nav.missions", icon: Flag },
  { to: "/app/insights", key: "nav.insights", icon: LineChart },
  { to: "/app/history", key: "nav.history", icon: History },
  { to: "/app/account", key: "nav.account", icon: UserRound },
];

export default function AppLayout() {
  // soft fades at the menu's top/bottom edge only while there is more to scroll in that direction
  const navRef = useRef<HTMLElement>(null);
  const updateFades = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    el.dataset.fadeTop = el.scrollTop > 2 ? "1" : "";
    el.dataset.fadeBottom = el.scrollTop + el.clientHeight < el.scrollHeight - 2 ? "1" : "";
  }, []);
  useEffect(() => {
    updateFades();
    const ro = new ResizeObserver(updateFades);
    if (navRef.current) ro.observe(navRef.current);
    return () => ro.disconnect();
  }, [updateFades]);

  const { t } = useI18n();
  const { user, logout, sessionExpired } = useAuth();
  const act = useAct();
  const nav = useNavigate();
  const loc = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => { setMoreOpen(false); }, [loc.pathname]);

  // unread notifications: checked on every page change and once a minute; the Notifications page clears it
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    const check = () => api.unreadNotifications().then((r) => alive && setUnread(r.unread)).catch(() => {});
    check();
    // no polling from background tabs; catch up when the tab comes back
    const id = window.setInterval(() => { if (!document.hidden) check(); }, 60_000);
    const onVisible = () => { if (!document.hidden) check(); };
    document.addEventListener("visibilitychange", onVisible);
    const cleared = () => setUnread(0);
    window.addEventListener("smoothie:notifications-read", cleared);
    return () => { alive = false; window.clearInterval(id); window.removeEventListener("smoothie:notifications-read", cleared); document.removeEventListener("visibilitychange", onVisible); };
  }, [loc.pathname]);
  const bellLabel = unread ? t("notif.navUnread", { n: unread }) : t("nav.notifications");
  const badge = unread > 0 && <span className="notif-badge" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>;
  useEffect(() => {
    // move focus to the page heading on navigation, for keyboard and screen-reader users
    const h = document.querySelector<HTMLElement>("#app-main h1");
    if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  useEffect(() => {
    if (sessionExpired) nav("/login", { replace: true, state: { from: loc.pathname } });
  }, [sessionExpired, nav, loc.pathname]);

  const doLogout = () => act(async () => {
    await logout();
    nav("/", { replace: true });
  });

  const initials = (user?.name ?? "?").trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const moreActive = NAV.some((n) => !n.mobile && loc.pathname.startsWith(n.to));

  return (
    <div className="shell">
      <a className="skip-link" href="#app-main">{t("nav.skip")}</a>

      <aside className="sidebar">
        <div className="sidebar-logo"><Logo size={28} /></div>
        <nav aria-label={t("nav.main")} className="sidenav" ref={navRef} onScroll={updateFades}>
          <NavLink to="/app/notifications" className="sidenav-link" aria-label={bellLabel}>
            <span className="notif-icon"><Bell aria-hidden="true" />{badge}</span><span>{t("nav.notifications")}</span>
          </NavLink>
          {NAV.map(({ to, key, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="sidenav-link">
              <Icon aria-hidden="true" /><span>{t(key)}</span>
            </NavLink>
          ))}
          {user?.is_admin && (
            <NavLink to="/app/studio" className="sidenav-link sidenav-admin"><PenTool aria-hidden="true" /><span>{t("nav.studio")}</span></NavLink>
          )}
        </nav>
        <div className="sidebar-foot">
          {user?.open_beta ? (
            <NavLink to="/app/plans" className="plan-link is-premium is-beta"><Sparkles aria-hidden="true" />{t("plan.beta")}</NavLink>
          ) : user?.plan === "premium" ? (
            <NavLink to="/app/plans" className="plan-link is-premium"><Sparkles aria-hidden="true" />{t("plan.premium")}</NavLink>
          ) : (
            <NavLink to="/app/plans" className="plan-link"><Sparkles aria-hidden="true" />{t("plan.goPremium")}</NavLink>
          )}
          <div className="sidebar-links">
            <NavLink to="/app/account#review" className="sidebar-mini"><Star aria-hidden="true" />{t("nav.rate")}</NavLink>
            <Link to="/" className="sidebar-mini"><Home aria-hidden="true" />{t("nav.homepage")}</Link>
          </div>
          <div className="row" style={{ gap: 2 }}>
            <ThemeToggle />
            <LangToggle />
          </div>
          <div className="sidebar-user">
            {user?.avatar && AVATARS[user.avatar] ? <AvatarArt id={user.avatar} size={30} /> : <span className="avatar" aria-hidden="true">{initials}</span>}
            <span className="grow sidebar-user-name" title={user?.email}>{user?.name}</span>
            <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={doLogout} aria-label={t("nav.logout")} title={t("nav.logout")}>
              <LogOut className="flip" />
            </button>
          </div>
        </div>
      </aside>

      <header className="topbar">
        <Logo size={26} />
        <div className="row" style={{ gap: 0 }}>
          <NavLink to="/app/notifications" className="btn btn-quiet btn-icon notif-top" aria-label={bellLabel} title={bellLabel}>
            <span className="notif-icon"><Bell aria-hidden="true" />{badge}</span>
          </NavLink>
          <LangToggle compact />
          <ThemeToggle />
        </div>
      </header>

      <main id="app-main" className="main">
        <LookupProvider>
          <CrashGuard><Outlet /></CrashGuard>
        </LookupProvider>
      </main>
      {user && !user.onboarded_at && <Onboarding user={user} />}

      <nav className="tabbar" aria-label={t("nav.main")}>
        {NAV.filter((n) => n.mobile).map(({ to, key, short, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="tab" aria-label={short ? t(key) : undefined}>
            <Icon aria-hidden="true" /><span>{t(short ?? key)}</span>
          </NavLink>
        ))}
        <button type="button" className={`tab ${moreActive ? "active" : ""}`} onClick={() => setMoreOpen(true)} aria-haspopup="dialog">
          <MoreHorizontal aria-hidden="true" /><span>{t("nav.more")}</span>
        </button>
      </nav>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)}>
        <div className="row-between">
          <h2>{t("nav.more")}</h2>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setMoreOpen(false)}>{t("action.close")}</button>
        </div>
        <nav className="more-list" aria-label={t("nav.more")}>
          {NAV.filter((n) => !n.mobile).map(({ to, key, icon: Icon }) => (
            <NavLink key={to} to={to} className="sidenav-link"><Icon aria-hidden="true" /><span>{t(key)}</span></NavLink>
          ))}
          {user?.is_admin && <NavLink to="/app/studio" className="sidenav-link"><PenTool aria-hidden="true" /><span>{t("nav.studio")}</span></NavLink>}
          <NavLink to="/app/plans" className="sidenav-link"><Sparkles aria-hidden="true" /><span>{user?.open_beta ? t("plan.beta") : user?.plan === "premium" ? t("plan.premium") : t("plan.goPremium")}</span></NavLink>
          <button type="button" className="sidenav-link" onClick={doLogout}><LogOut className="flip" aria-hidden="true" /><span>{t("nav.logout")}</span></button>
        </nav>
      </Modal>
    </div>
  );
}
