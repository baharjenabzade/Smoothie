import { AlertCircle, ArrowRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { PasswordStrength } from "../components/PasswordStrength";
import { Field, PasswordInput } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { AuthShell } from "../components/AuthShell";
import { GoogleButton } from "../components/GoogleButton";
import { useI18n, type Key } from "../lib/i18n";
import "../styles/auth.css";

type Errors = Partial<Record<"name" | "email" | "password", string>>;

export default function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { t, errorText } = useI18n();
  const { setUser, sessionExpired } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const from = (loc.state as { from?: string } | null)?.from ?? "/app";
  const isReg = mode === "register";
  const [search] = useSearchParams();
  const ref = search.get("ref") || sessionStorage.getItem("smoothie:ref");
  if (search.get("ref")) sessionStorage.setItem("smoothie:ref", search.get("ref")!);
  useDocumentTitle(isReg ? t("auth.register.title") : t("auth.login.title"));

  const [name, setName] = useState("");
  const [email, setEmail] = useState((loc.state as { email?: string } | null)?.email ?? "");  // typed in the site footer
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const providers = useQuery(() => api.authProviders(), []);

  async function google(credential: string) {
    if (busy) return;   // the prompt can answer while the form is being sent
    setFormError(null);
    setBusy(true);
    try {
      setUser(await api.googleSignIn(credential, ref));
      nav(from, { replace: true });
    } catch (err) { setFormError(err); } finally { setBusy(false); }
  }

  function validate(): Errors {
    const e: Errors = {};
    if (isReg && !name.trim()) e.name = t("auth.err.name");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = t("auth.err.email");
    if (isReg ? password.length < 8 : !password) e.password = t("auth.err.password");
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (busy) return;
    const e = validate();
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length) {
      (document.querySelector<HTMLElement>(`[name="${Object.keys(e)[0]}"]`))?.focus();
      return;
    }
    setBusy(true);
    try {
      const user = isReg ? await api.register(name.trim(), email.trim(), password, ref) : await api.login(email.trim(), password);
      setUser(user);
      nav(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) {
        const fe: Errors = {};
        const fallback: Record<string, Key> = { name: "auth.err.name", email: "auth.err.email", password: "auth.err.password" };
        for (const [k, code] of Object.entries(err.fields)) {
          // known error codes get their own message; raw validator text is replaced by our field message
          fe[k as keyof Errors] = code.includes(" ") ? t(fallback[k] ?? "error.validation_error") : t(`error.${code}` as Key);
        }
        setErrors(fe);
      } else {
        setFormError(err);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
        <form key={mode} className="auth-form" onSubmit={submit} noValidate>
          <div className="auth-head">
            <h1>{isReg ? t("auth.register.title") : t("auth.login.title")}</h1>
            <p className="muted">{isReg ? t("auth.register.sub") : t("auth.login.sub")}</p>
          </div>

          {sessionExpired && !isReg && <div className="alert alert-info">{t("auth.expired")}</div>}
          {isReg && ref && <div className="alert alert-success">{t("auth.invited")}</div>}
          {formError !== null && (
            <div className="alert alert-error" role="alert"><AlertCircle aria-hidden="true" /><span>{errorText(formError)}</span></div>
          )}

          {isReg && (
            <Field label={t("auth.name")} error={errors.name}>
              {({ id, describedBy, invalid }) => (
                <input id={id} name="name" className="input" autoComplete="name" value={name} maxLength={120}
                  onChange={(e) => setName(e.target.value)} aria-invalid={invalid} aria-describedby={describedBy} />
              )}
            </Field>
          )}
          <Field label={t("auth.email")} error={errors.email}>
            {({ id, describedBy, invalid }) => (
              <input id={id} name="email" type="email" className="input" dir="ltr" autoComplete="email" inputMode="email"
                value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={invalid} aria-describedby={describedBy} />
            )}
          </Field>
          <Field label={t("auth.password")} error={errors.password} hint={isReg ? t("auth.passwordHint") : undefined}>
            {({ id, describedBy, invalid }) => (
              <>
                <PasswordInput id={id} name="password" autoComplete={isReg ? "new-password" : "current-password"}
                  value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={invalid} aria-describedby={describedBy} />
                {isReg && <PasswordStrength value={password} />}
              </>
            )}
          </Field>
          {!isReg && providers.data?.password_reset && (
            <Link className="auth-forgot" to="/forgot-password">{t("auth.forgot.link")}</Link>
          )}

          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            {isReg ? (busy ? t("auth.register.submitting") : t("auth.register.submit"))
              : (busy ? t("auth.login.submitting") : t("auth.login.submit"))}
            {!busy && <ArrowRight className="flip" aria-hidden="true" />}
          </button>

          {providers.data?.google_client_id && (
            <>
              <div className="auth-or" role="separator"><span>{t("auth.or")}</span></div>
              <GoogleButton clientId={providers.data.google_client_id} register={isReg} onCredential={google} />
            </>
          )}

          {isReg && <p className="subtle">{t("auth.privacyNote")} <Link to="/privacy">{t("landing.footer.privacy")}</Link></p>}

          <p className="auth-switch">
            {isReg ? t("auth.toLogin") : t("auth.toRegister")}{" "}
            <Link to={isReg ? "/login" : "/register"} state={loc.state}>{isReg ? t("auth.toLoginLink") : t("auth.toRegisterLink")}</Link>
          </p>
        </form>
    </AuthShell>
  );
}
