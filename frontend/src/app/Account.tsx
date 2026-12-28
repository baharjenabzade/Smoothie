import { CalendarClock, Gauge, KeyRound, ShieldCheck, SlidersHorizontal, Target, TriangleAlert, UserRound, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { PasswordStrength } from "../components/PasswordStrength";
import { Field, Modal, PasswordInput, useAct, useToast } from "../components/ui";
import { AvatarArt, AVATAR_KEYS } from "../components/AvatarArt";
import { MyReview } from "../components/Reviews";
import { SecHead } from "../components/SecHead";
import { LevelMeter } from "../components/LevelMeter";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { usePrefs } from "../lib/prefs";

const BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];


export default function Account() {
  const { t, fmt, errorText } = useI18n();
  const { user, setUser } = useAuth();
  const hasPw = user?.has_password !== false; // Google-only accounts have no password yet
  const { theme, setTheme, lang, setLang } = usePrefs();
  const toast = useToast();
  const nav = useNavigate();
  useDocumentTitle(t("account.title"));
  // links like /app/account#review: the review section loads a moment later, so wait for it before scrolling
  const { hash } = useLocation();
  useEffect(() => {
    const id = decodeURIComponent(hash.slice(1));
    if (!id) return;
    let tries = 0;
    const timer = setInterval(() => {
      const el = document.getElementById(id);
      if (el || ++tries > 30) { clearInterval(timer); el?.scrollIntoView({ block: "start" }); }
    }, 100);
    return () => clearInterval(timer);
  }, [hash]);
  const initials = (user?.name ?? "").split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const daysLeft = user?.exam_date ? Math.ceil((new Date(user.exam_date + "T00:00:00").getTime() - Date.now()) / 86400000) : null;

  const [name, setName] = useState(user!.name);
  const [target, setTarget] = useState(user!.target_band);
  const [exam, setExam] = useState(user!.exam_date ?? "");
  const [profileErr, setProfileErr] = useState<{ name?: string; form?: unknown }>({});
  const [savingProfile, setSavingProfile] = useState(false);

  const [pw, setPw] = useState({ current: "", next: "" });
  const [pwErr, setPwErr] = useState<{ current?: string; next?: string; form?: unknown }>({});
  const [savingPw, setSavingPw] = useState(false);

  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState("");
  const [delErr, setDelErr] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (savingProfile) return;
    if (!name.trim()) { setProfileErr({ name: t("auth.err.name") }); return; }
    setSavingProfile(true); setProfileErr({});
    try {
      const u = await api.updateAccount({ name: name.trim(), target_band: target, ...(exam ? { exam_date: exam } : { clear_exam_date: true }) });
      setUser(u);
      toast(t("account.saved"));
    } catch (x) { setProfileErr({ form: x }); } finally { setSavingProfile(false); }
  }

  async function pickAvatar(avatar: string) {
    if (!user || user.avatar === avatar) return;
    const before = user;
    setUser({ ...user, avatar });                     // optimistic: the sidebar updates at once
    try { setUser(await api.updateAccount({ avatar })); } catch (x) { setUser(before); toast(errorText(x)); }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    if (savingPw) return;
    const fe: typeof pwErr = {};
    if (hasPw && !pw.current) fe.current = t("field.required");
    if (pw.next.length < 8) fe.next = t("auth.err.password");
    setPwErr(fe);
    if (Object.keys(fe).length) return;
    setSavingPw(true);
    try {
      await api.changePassword(pw.current, pw.next);
      setPw({ current: "", next: "" });
      if (user && !hasPw) setUser({ ...user, has_password: true });
      toast(t("account.passwordChanged"));
    } catch (x) {
      if (x instanceof ApiError && x.code === "wrong_password") setPwErr({ current: t("error.wrong_password") });
      else setPwErr({ form: x });
    } finally { setSavingPw(false); }
  }

  async function deleteAccount(e: FormEvent) {
    e.preventDefault();
    if (deleting) return;
    if (hasPw && !delPw) { setDelErr(t("field.required")); return; }
    setDeleting(true); setDelErr(null);
    try {
      await api.deleteAccount(delPw);
      setUser(null);
      nav("/", { replace: true });
    } catch (x) {
      setDelErr(x instanceof ApiError && x.code === "wrong_password" ? t("error.wrong_password") : errorText(x));
      setDeleting(false);
    }
  }

  return (
    <>
      <header className="acct-hero">
        <div className="acct-hero-avatar">
          {user!.avatar && AVATAR_KEYS.includes(user!.avatar) ? <AvatarArt id={user!.avatar} size={96} />
            : <span className="acct-hero-initials" aria-hidden="true">{initials}</span>}
        </div>
        <div className="acct-hero-text">
          <h1>{user!.name}</h1>
          <p className="muted"><span dir="ltr">{user!.email}</span> · {t("account.memberSince", { date: fmt.dateLong(user!.created_at) })}</p>
          <ul className="acct-chips">
            <li><Target aria-hidden="true" />{t("partners.target", { band: fmt.band(user!.target_band) })}</li>
            {daysLeft !== null && daysLeft >= 0 && <li><CalendarClock aria-hidden="true" />{fmt.num(daysLeft)} {t("goal.daysLeft")}</li>}
            {user!.level_cefr && <li><Gauge aria-hidden="true" />{t("account.levelChip", { level: user!.level_cefr })}</li>}
            {user!.open_beta && <li className="is-beta">{t("plan.beta")}</li>}
          </ul>
        </div>
      </header>
      <nav className="acct-nav" aria-label={t("account.title")}>
        {[["pf", "account.profile"], ["pr", "account.prefs"], ["cm", "account.community"], ["pw", "account.password"], ["review", "reviews.mineTitle"], ["pv", "account.privacy"], ["dz", "account.danger"]].map(([id, key]) => (
          <a key={id} href={`#${id === "review" ? "review" : id + "-sec"}`}>{t(key as Key)}</a>
        ))}
      </nav>
      <div className="acct">
        <section id="pf-sec" className="acct-sec" aria-labelledby="pf-h">
          <SecHead id="pf-h" icon={UserRound} title={t("account.profile")} />
          <form className="stack" onSubmit={saveProfile} noValidate>
            <div className="field">
              <span className="label" id="av-l">{t("account.avatar")}</span>
              <div className="avatar-pick" role="radiogroup" aria-labelledby="av-l">
                <button type="button" role="radio" aria-checked={!user?.avatar} className="avatar-opt" onClick={() => pickAvatar("")} title={t("account.avatarNone")}>
                  <span className="avatar avatar-initials" aria-hidden="true">{initials}</span>
                  <span className="sr-only">{t("account.avatarNone")}</span>
                </button>
                {AVATAR_KEYS.map((k, i) => (
                  <button key={k} type="button" role="radio" aria-checked={user?.avatar === k} className="avatar-opt" onClick={() => pickAvatar(k)}>
                    <AvatarArt id={k} size={48} /><span className="sr-only">{t("account.avatarN", { n: i + 1 })}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <span className="label">{t("account.level")}</span>
              {user!.level_cefr ? (
                <div className="acct-level">
                  <LevelMeter level={user!.level_cefr} />
                  <span className="hint">{t("account.levelNote", { level: user!.level_cefr })}</span>
                  <Link to="/level-test">{t("account.levelRetake")}</Link>
                </div>
              ) : (
                <div className="acct-level">
                  <span className="hint">{t("account.levelNone")}</span>
                  <Link to="/level-test">{t("onb.level.take")}</Link>
                </div>
              )}
            </div>
            {profileErr.form !== undefined && <div className="alert alert-error" role="alert">{errorText(profileErr.form)}</div>}
            <Field label={t("auth.name")} error={profileErr.name}>
              {({ id, describedBy, invalid }) => <input id={id} className="input" value={name} maxLength={120} autoComplete="name"
                onChange={(e) => setName(e.target.value)} aria-invalid={invalid} aria-describedby={describedBy} />}
            </Field>
            <div className="grid-2">
              <Field label={t("account.targetBand")} hint={t("account.targetHint")}>
                {({ id, describedBy }) => (
                  <select id={id} className="select" value={target} onChange={(e) => setTarget(Number(e.target.value))} aria-describedby={describedBy}>
                    {BANDS.map((b) => <option key={b} value={b}>{fmt.band(b)}</option>)}
                  </select>
                )}
              </Field>
              <Field label={t("account.examDate")} hint={t("account.examDateHint")}>
                {({ id, describedBy }) => <input id={id} type="date" className="input" value={exam} onChange={(e) => setExam(e.target.value)} aria-describedby={describedBy} />}
              </Field>
            </div>
            <div className="row">
              <button type="submit" className="btn btn-primary" disabled={savingProfile}>{savingProfile && <span className="spinner" aria-hidden="true" />}{t("action.save")}</button>
              {exam && <button type="button" className="btn btn-quiet" onClick={() => setExam("")}>{t("account.clearDate")}</button>}
            </div>
          </form>
        </section>

        <section id="pr-sec" className="acct-sec" aria-labelledby="pr-h">
          <SecHead id="pr-h" icon={SlidersHorizontal} title={t("account.prefs")} />
          <div className="stack">
            <div className="field">
              <span className="label" id="theme-l">{t("account.theme")}</span>
              <div className="seg" role="group" aria-labelledby="theme-l">
                <button type="button" aria-pressed={theme === "light"} onClick={() => setTheme("light")}>{t("account.theme.light")}</button>
                <button type="button" aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>{t("account.theme.dark")}</button>
              </div>
            </div>
            <div className="field">
              <span className="label" id="lang-l">{t("account.language")}</span>
              <div className="seg" role="group" aria-labelledby="lang-l">
                <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")} lang="en">English</button>
                <button type="button" aria-pressed={lang === "fa"} onClick={() => setLang("fa")} lang="fa">فارسی</button>
              </div>
              <span className="hint">{t("account.languageHint")}</span>
            </div>
          </div>
        </section>

        <CommunitySettings />

        <section id="pw-sec" className="acct-sec" aria-labelledby="pw-h">
          <SecHead id="pw-h" icon={KeyRound} title={t("account.password")} />
          <form className="stack" onSubmit={savePassword} noValidate>
            {pwErr.form !== undefined && <div className="alert alert-error" role="alert">{errorText(pwErr.form)}</div>}
            {hasPw ? (
              <Field label={t("account.currentPassword")} error={pwErr.current}>
                {({ id, describedBy, invalid }) => <PasswordInput id={id} autoComplete="current-password" value={pw.current}
                  onChange={(e) => setPw({ ...pw, current: e.target.value })} aria-invalid={invalid} aria-describedby={describedBy} />}
              </Field>
            ) : <p className="muted">{t("account.noPasswordYet")}</p>}
            <Field label={t("account.newPassword")} error={pwErr.next} hint={t("auth.passwordHint")}>
              {({ id, describedBy, invalid }) => <>
                <PasswordInput id={id} autoComplete="new-password" value={pw.next}
                  onChange={(e) => setPw({ ...pw, next: e.target.value })} aria-invalid={invalid} aria-describedby={describedBy} />
                <PasswordStrength value={pw.next} />
              </>}
            </Field>
            <div><button type="submit" className="btn btn-secondary" disabled={savingPw}>{savingPw && <span className="spinner" aria-hidden="true" />}{hasPw ? t("account.changePassword") : t("account.setPassword")}</button></div>
          </form>
        </section>

        <MyReview />

        <section id="pv-sec" className="acct-sec" aria-labelledby="pv-h">
          <SecHead id="pv-h" icon={ShieldCheck} title={t("account.privacy")} />
          <p className="muted">{t("account.privacyBody")} <Link to="/privacy">{t("landing.footer.privacy")}</Link></p>
        </section>

        <section id="dz-sec" className="acct-sec acct-danger" aria-labelledby="dz-h">
          <SecHead id="dz-h" icon={TriangleAlert} title={t("account.danger")} tone="danger" />
          <div className="stack">
            <p className="muted">{t("account.dangerBody")}</p>
            <div><button type="button" className="btn btn-danger" onClick={() => setDelOpen(true)}>{t("account.deleteConfirm")}</button></div>
          </div>
        </section>
      </div>

      <Modal open={delOpen} onClose={() => { setDelOpen(false); setDelPw(""); setDelErr(null); }} labelledBy="del-h">
        <form className="stack" onSubmit={deleteAccount} noValidate>
          <h2 id="del-h">{t("account.deleteTitle")}</h2>
          <p className="muted">{t("account.deleteBody")}</p>
          {hasPw ? (
            <Field label={t("auth.password")} error={delErr ?? undefined}>
              {({ id, describedBy, invalid }) => <PasswordInput id={id} autoComplete="current-password" value={delPw}
                onChange={(e) => setDelPw(e.target.value)} aria-invalid={invalid} aria-describedby={describedBy} />}
            </Field>
          ) : delErr && <div className="alert alert-error" role="alert">{delErr}</div>}
          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setDelOpen(false)} autoFocus>{t("action.cancel")}</button>
            <button type="submit" className="btn btn-danger" disabled={deleting}>{deleting && <span className="spinner" aria-hidden="true" />}{t("account.deleteConfirm")}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}


function CommunitySettings() {
  const { t, errorText } = useI18n();
  const { user, setUser } = useAuth();
  const toast = useToast();
  const act = useAct();
  const [bio, setBio] = useState(user!.bio);
  const blocks = useQuery(() => api.blocks(), []);
  async function patch(b: { discoverable?: boolean; show_band?: boolean; bio?: string }) {
    try { setUser(await api.updateAccount(b)); toast(t("account.saved")); } catch (e) { toast(errorText(e)); }
  }
  return (
    <section id="cm-sec" className="acct-sec" aria-labelledby="cm-h">
      <SecHead id="cm-h" icon={Users} title={t("account.community")} />
      <div className="stack">
        <label className="check"><input type="checkbox" checked={user!.discoverable} onChange={(e) => patch({ discoverable: e.target.checked })} />{t("account.discoverable")}</label>
        <label className="check"><input type="checkbox" checked={user!.show_band} onChange={(e) => patch({ show_band: e.target.checked })} />{t("account.showBand")}</label>
        <form className="stack" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); patch({ bio: bio.trim() }); }}>
          <Field label={t("account.bio")} hint={t("account.bioHint")}>
            {({ id, describedBy }) => <textarea id={id} className="textarea" rows={2} maxLength={300} value={bio} onChange={(e) => setBio(e.target.value)} aria-describedby={describedBy} dir="auto" />}
          </Field>
          <div><button type="submit" className="btn btn-secondary btn-sm" disabled={bio === user!.bio}>{t("action.save")}</button></div>
        </form>
        <div className="field">
          <span className="label">{t("account.blocked")}</span>
          {!blocks.data || blocks.data.length === 0 ? <span className="subtle">{t("account.noBlocked")}</span> : (
            <ul className="member-list">
              {blocks.data.map((b) => (
                <li key={b.id} style={{ gridTemplateColumns: "1fr auto" }}>
                  <span>{b.name}</span>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => act(async () => { await api.unblock(b.id); blocks.reload(); })}>{t("account.unblock")}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
