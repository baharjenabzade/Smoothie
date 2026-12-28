import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n, type Key } from "../lib/i18n";
import { RULES, strength, type Rule } from "../lib/password";
import "../styles/password.css";

/** Four bars and a checklist under a new-password field. Nothing shows until something is typed. */
export function PasswordStrength({ value }: { value: string }) {
  const { t } = useI18n();
  const { score, guessable, met } = strength(value);
  const label = score ? t(`pw.${score}` as Key) : "";
  const text = score ? `${t("pw.label")}: ${label}${guessable ? `. ${t("pw.guessable")}` : ""}` : "";
  // screen readers hear the result once typing pauses, not on every key
  const [said, setSaid] = useState("");
  useEffect(() => { const id = setTimeout(() => setSaid(text), 700); return () => clearTimeout(id); }, [text]);

  return (
    <>
      <p className="sr-only" aria-live="polite">{said}</p>
      {score > 0 && (
        <div className="pw" data-score={score}>
          <div className="pw-bars" aria-hidden="true">{[1, 2, 3, 4].map((n) => <i key={n} className={n <= score ? "on" : ""} />)}</div>
          <p className="pw-say" aria-hidden="true"><b>{label}</b>{guessable && <span>{t("pw.guessable")}</span>}</p>
          <ul>
            {(Object.keys(RULES) as Rule[]).map((r) => (
              <li key={r} className={met[r] ? "met" : ""}>
                <span className="pw-box" aria-hidden="true"><Check /></span>{t(`pw.rule.${r}` as Key)}
                <span className="sr-only">{t(met[r] ? "pw.met" : "pw.unmet")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
