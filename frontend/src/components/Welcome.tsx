import { X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n } from "../lib/i18n";
import { savedLevelTest } from "../pages/LevelTest";
import "../styles/welcome.css";
import { Modal } from "./ui";

const KEY = "smoothie:welcomed";
/** Never seen here before and no level saved. Without storage we can't remember, so it stays away instead of coming back every time. */
function firstVisit() {
  try { return !localStorage.getItem(KEY) && !savedLevelTest(); } catch { return false; }
}

/** A newcomer's first screen on the homepage: start by finding your level. Shown once. */
export function Welcome() {
  const { t } = useI18n();
  const { user, status } = useAuth();
  const [open, setOpen] = useState(firstVisit);
  const close = () => { try { localStorage.setItem(KEY, "1"); } catch { /* not remembered */ } setOpen(false); };
  return (
    <Modal open={open && status !== "loading" && !user} onClose={close} labelledBy="welcome-h">
      <div className="welcome">
        <img src="/welcome-ice.webp" alt="" width={1104} height={810} />
        <h2 id="welcome-h">{t("welcome.title")}</h2>
        <p>{t("welcome.body")}</p>
        <Link className="btn btn-primary btn-lg btn-block" to="/level-test" onClick={close}>{t("welcome.cta")}</Link>
        <p className="welcome-alt">{t("auth.toLogin")} <Link to="/login" onClick={close}>{t("auth.toLoginLink")}</Link></p>
        {/* last, so the dialog's first focus is the level test */}
        <button type="button" className="btn btn-icon welcome-x" onClick={close} aria-label={t("action.close")}><X /></button>
      </div>
    </Modal>
  );
}
