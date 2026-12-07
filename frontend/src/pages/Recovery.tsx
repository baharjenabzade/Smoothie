import { AlertCircle, MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthArt } from "../components/AuthArt";
import { Field, LangToggle, Logo, PasswordInput, ThemeToggle } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import "../styles/auth.css";

/** "Forgot password" (asks for the email) and "reset password" (the page the emailed link opens). */
export default function Recovery({ mode }: { mode: "forgot" | "reset" }) {
  const { t, errorText } = useI18n();
  const { setUser } = useAuth();
  const nav = useNavigate();
  useDocumentTitle(mode === "forgot" ? t("auth.forgot.title") : t("auth.reset.title"));
  // the token is in the #fragment, so it never reaches server logs or other sites' Referer headers
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "");
  const [value, setValue] = useState("");
  const [fieldErr, setFieldErr] = useState<string>();
  const [formErr, setFormErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setFormErr(null);
    if (mode === "forgot" && !/^\S+@\S+\.\S+$/.test(value.trim())) return setFieldErr(t("auth.err.email"));
    if (mode === "reset" && value.length < 8) return setFieldErr(t("auth.err.password"));
    setFieldErr(undefined);
    setBusy(true);
    try {
      if (mode === "forgot") {
        await api.forgotPassword(value.trim());
        setSent(true);
      } else {
        const user = await api.resetPassword(token, value);
        history.replaceState(null, "", window.location.pathname); // drop the used token from the address bar
        setUser(user);
        nav("/app", { replace: true });
      }
    } catch (x) {
      if (x instanceof ApiError && x.code === "reset_link_invalid") setFormErr(t("auth.reset.invalid"));
      else setFormErr(x);
    } finally { setBusy(false); }
  }

  const noToken = mode === "reset" && !token;
  return (
    <div className="auth">
      <header className="auth-top">
        <Logo size={28} />
        <div className="row"><LangToggle compact /><ThemeToggle /></div>
      </header>
      <main className="auth-main">
        <div className="auth-art" aria-hidden="true"><AuthArt variant="login" /></div>
        <form className="auth-card" onSubmit={submit} noValidate>
          <div className="auth-head">
            <h1>{mode === "forgot" ? t("auth.forgot.title") : t("auth.reset.title")}</h1>
            <p className="muted">{mode === "forgot" ? t("auth.forgot.sub") : t("auth.reset.sub")}</p>
          </div>

          {formErr !== null && (
            <div className="alert alert-error" role="alert">
              <AlertCircle aria-hidden="true" /><span>{typeof formErr === "string" ? formErr : errorText(formErr)}</span>
            </div>
          )}

          {sent ? (
            <div className="alert alert-success" role="status"><MailCheck aria-hidden="true" /><span>{t("auth.forgot.sent")}</span></div>
          ) : noToken ? (
            <div className="alert alert-error" role="alert"><AlertCircle aria-hidden="true" /><span>{t("auth.reset.invalid")}</span></div>
          ) : (
            <>
              <Field label={mode === "forgot" ? t("auth.email") : t("account.newPassword")} error={fieldErr}
                hint={mode === "reset" ? t("auth.passwordHint") : undefined}>
                {({ id, describedBy, invalid }) => mode === "forgot" ? (
                  <input id={id} name="email" type="email" className="input" dir="ltr" autoComplete="email" inputMode="email"
                    value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={invalid} aria-describedby={describedBy} />
                ) : (
                  <PasswordInput id={id} name="password" autoComplete="new-password" value={value}
                    onChange={(e) => setValue(e.target.value)} aria-invalid={invalid} aria-describedby={describedBy} />
                )}
              </Field>
              <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
                {busy && <span className="spinner" aria-hidden="true" />}
                {mode === "forgot" ? t("auth.forgot.submit") : t("auth.reset.submit")}
              </button>
            </>
          )}

          <p className="auth-switch">
            {noToken ? <Link to="/forgot-password">{t("auth.forgot.again")}</Link> : <Link to="/login">{t("auth.forgot.back")}</Link>}
          </p>
        </form>
      </main>
    </div>
  );
}
