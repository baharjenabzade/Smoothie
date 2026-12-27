import { Illo, type ClayName } from "./Illustrations";
import { AlertCircle, Eye, EyeOff, Languages, Moon, RotateCcw, Sun } from "lucide-react";
import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
  type InputHTMLAttributes, type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import markUrl from "../assets/logo-mark-tight.webp";
import { useI18n } from "../lib/i18n";
import { PageLoader } from "./Loader";
import { Wordmark } from "./Wordmark";
import { usePrefs } from "../lib/prefs";

/* ---------- logo: the original cup mark + the "talking o" wordmark (SVG, ink follows the theme) ---------- */
export function Logo({ to = "/", size = 30, wordmark = true }: { to?: string; size?: number; wordmark?: boolean }) {
  return (
    <Link to={to} className="logo" aria-label="Smoothie">
      <img src={markUrl} alt="" width={Math.round(size * 0.505)} height={size} style={{ height: size, width: "auto" }} />
      {wordmark && <Wordmark className="logo-word" height={Math.round(size * 0.74)} />}
    </Link>
  );
}

export function ThemeToggle({ className = "btn btn-quiet btn-icon" }: { className?: string }) {
  const { theme, setTheme } = usePrefs();
  const { t } = useI18n();
  const label = theme === "dark" ? t("theme.toLight") : t("theme.toDark");
  return (
    <button type="button" className={className} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label={label} title={label}>
      {theme === "dark" ? <Sun /> : <Moon />}
    </button>
  );
}

export function LangToggle({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = usePrefs();
  const { t } = useI18n();
  const next = lang === "fa" ? "en" : "fa";
  return (
    <button type="button" className={`btn btn-quiet ${compact ? "btn-icon" : "btn-sm"}`} onClick={() => setLang(next)}
      aria-label={t("lang.switchLabel")} title={t("lang.switchLabel")} lang={next}>
      {compact ? <Languages /> : <><Languages /><span>{t("lang.switch")}</span></>}
    </button>
  );
}

/* ---------- form fields ---------- */
interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
  className?: string;
}

export function Field({ label, error, hint, children, className }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`field ${className ?? ""}`}>
      <label htmlFor={id}>{label}</label>
      {children({ id, describedBy, invalid: !!error })}
      {hint && !error && <span id={hintId} className="hint">{hint}</span>}
      {error && <span id={errId} className="error" role="alert">{error}</span>}
    </div>
  );
}

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  const { t } = useI18n();
  return (
    // the password is always typed left-to-right, so the eye button sits on the same side as the input's end padding
    <div className="input-wrap" dir="ltr">
      <input {...props} type={show ? "text" : "password"} className="input" />
      <button type="button" className="btn btn-quiet btn-icon" onClick={() => setShow((s) => !s)}
        aria-label={show ? t("auth.hidePassword") : t("auth.showPassword")} aria-pressed={show}>
        {show ? <EyeOff /> : <Eye />}
      </button>
    </div>
  );
}

/* ---------- dialog (native <dialog>: focus trap, Esc, inert background) ---------- */
export function Modal({ open, onClose, children, wide, labelledBy }: {
  open: boolean; onClose: () => void; children: ReactNode; wide?: boolean; labelledBy?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`dialog ${wide ? "dialog-wide" : ""}`} aria-labelledby={labelledBy}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {open && <div className="dialog-body">{children}</div>}
    </dialog>
  );
}

export function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, danger = true, busy, onConfirm, onCancel }: {
  open: boolean; title: string; body: string; confirmLabel: string; cancelLabel?: string; danger?: boolean; busy?: boolean;
  onConfirm: () => void; onCancel: () => void;
}) {
  const { t } = useI18n();
  const id = useId();
  return (
    <Modal open={open} onClose={onCancel} labelledBy={id}>
      <h2 id={id}>{title}</h2>
      <p className="muted">{body}</p>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} autoFocus>{cancelLabel ?? t("action.cancel")}</button>
        <button type="button" className={`btn ${danger ? "btn-danger" : "btn-primary"}`} onClick={onConfirm} disabled={busy}>
          {busy && <span className="spinner" aria-hidden="true" />}{confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

/* ---------- toasts ---------- */
const ToastCtx = createContext<(msg: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([]);
  const push = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-2), { id, msg }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((i) => <div key={i.id} className="toast">{i.msg}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/** Runs a button's work and says so if it fails. */
export function useAct() {
  const toast = useToast();
  const { errorText } = useI18n();
  return useCallback(async (work: () => Promise<unknown>) => {
    try { await work(); } catch (e) { toast(errorText(e)); }
  }, [toast, errorText]);
}

/* ---------- states ---------- */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t, errorText } = useI18n();
  return (
    <div className="alert alert-error" role="alert">
      <AlertCircle aria-hidden="true" />
      <div className="alert-body">
        <span>{errorText(error)}</span>
        {onRetry && (
          <div><button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}><RotateCcw />{t("action.retry")}</button></div>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ icon, art, title, body, action }: { icon?: ReactNode; art?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className={`empty ${art ? "has-art" : ""}`}>
      {art ?? (icon && <div className="empty-mark" aria-hidden="true">{icon}</div>)}
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}

export interface Start { tone: "sun" | "lilac" | "peach"; label: string; sub: string; to?: string; onClick?: () => void }

/** An empty page that shows where to begin: two or three coloured cards, each a link or a button. */
export function StartCards({ title, body, items }: { title: string; body: string; items: Start[] }) {
  return (
    <section className="starts">
      <h2>{title}</h2>
      <p className="muted">{body}</p>
      <ul>
        {items.map((x) => {
          const inner = <><b>{x.label}</b><small>{x.sub}</small></>;
          return (
            <li key={x.label} data-tone={x.tone}>
              {x.to ? <Link to={x.to}>{inner}</Link> : <button type="button" onClick={x.onClick}>{inner}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Skeleton({ h = 16, w = "100%", r }: { h?: number; w?: number | string; r?: number }) {
  return <div className="skeleton" style={{ height: h, width: w, borderRadius: r }} aria-hidden="true" />;
}

export function PageSkeleton() {
  return <PageLoader />;
}

export function PartTag({ part }: { part: number }) {
  const { t } = useI18n();
  return <span className={`part-tag part-${part}`}>{t("part.short", { n: part })}</span>;
}

export function Meter({ value, max = 9, label }: { value: number; max?: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="meter" role="img" aria-label={label}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Coloured header card with one clay object standing in it. */
export function ObjectHeader({ title, sub, art }: { title: string; sub: string; art: ClayName }) {
  return (
    <header className="pic-hero obj-hero">
      <div className="pic-hero-text">
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="obj-hero-art"><Illo name={art} size={210} /></div>
    </header>
  );
}

export function PageHeader({ title, sub, art, actions }: { title: string; sub?: string; art?: ClayName; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div className="page-head-main">
        {art && <Illo name={art} size={88} />}
        <div className="page-head-text">
          <h1>{title}</h1>
          {sub && <p className="muted">{sub}</p>}
        </div>
      </div>
      {actions && <div className="page-head-actions">{actions}</div>}
    </header>
  );
}
