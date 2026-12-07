import type { ReactNode } from "react";
import { usePrefs } from "../lib/prefs";
import { useI18n } from "../lib/i18n";
import { SmokeCanvas } from "./SmokeCanvas";
import { LangToggle, Logo, ThemeToggle } from "./ui";

/** Split layout shared by sign-in, sign-up and password recovery: live smoke on a paper panel, the form beside it. */
export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { theme } = usePrefs();
  return (
    <div className="auth">
      <aside className="auth-panel">
        <div className="auth-sheet auth-sheet-2" aria-hidden="true" />
        <div className="auth-sheet auth-sheet-1" aria-hidden="true" />
        <div className="auth-paper">
          <SmokeCanvas dark={theme === "dark"} />
          <div className="auth-grain" aria-hidden="true" />
          <div className="auth-paper-top"><Logo size={30} /></div>
          <div className="auth-paper-copy">
            <p className="auth-paper-title">{t("auth.panel.title")}</p>
            <p className="auth-paper-sub">{t("auth.panel.sub")}</p>
          </div>
        </div>
      </aside>
      <main className="auth-side">
        <div className="auth-tools"><LangToggle compact /><ThemeToggle /></div>
        <div className="auth-col">{children}</div>
      </main>
    </div>
  );
}
