import { useState } from "react";
import { Link } from "../lib/navigation";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useI18n, type Key } from "../lib/i18n";
import type { User } from "../lib/types";
import { clearSavedLevelTest, savedLevelTest } from "../pages/LevelTest";
import { LevelMeter } from "./LevelMeter";
import { Modal, useToast } from "./ui";
import "../styles/level.css";

const BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];
const SKILLS = ["speaking", "writing", "reading", "listening", "vocabulary"] as const;
const HEARD = ["instagram", "telegram", "friend", "google", "youtube", "teacher", "other"] as const;

/** First-visit questionnaire: goal, weakest skill and how they found Smoothie. Shown once; skipping counts as done. */
export function Onboarding({ user }: { user: User }) {
  const { t, fmt, errorText } = useI18n();
  const { setUser } = useAuth();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [band, setBand] = useState(user.target_band);
  const [examDate, setExamDate] = useState(user.exam_date ?? "");
  const [examType, setExamType] = useState<"academic" | "general" | null>(user.exam_type ?? null);
  const [weak, setWeak] = useState<string | null>(user.weak_skill ?? null);
  const [heard, setHeard] = useState<string | null>(null);
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = savedLevelTest();

  async function submit(skip: boolean) {
    setBusy(true);
    try {
      let u = await api.onboarding(skip ? { skip: true } : {
        target_band: band, exam_date: examDate || undefined, exam_type: examType ?? undefined,
        weak_skill: weak ?? undefined, heard_from: heard ?? undefined, heard_other: heard === "other" ? other : undefined,
      });
      if (pending && !u.level_cefr) { // a test taken before signing up: grade it again, now on this account
        await api.gradeLevelTest(pending.answers);
        clearSavedLevelTest();
        u = await api.me();
      }
      setUser(u);
      if (!skip) toast(t("onb.done"));
    } catch (e) { toast(errorText(e)); setBusy(false); }
  }

  const chips = <T extends string>(items: readonly T[], value: string | null, set: (v: T) => void, prefix: string) => (
    <div className="onb-chips">
      {items.map((v) => (
        <button key={v} type="button" className="chip onb-chip" aria-pressed={value === v} onClick={() => set(v)}>
          {t(`${prefix}.${v}` as Key)}
        </button>
      ))}
    </div>
  );

  const steps = [
    <>
      <h2 id="onb-h" className="onb-title">{t("onb.goal.title")}</h2>
      <p className="muted">{t("onb.goal.sub")}</p>
      <fieldset className="onb-field">
        <legend>{t("onb.goal.band")}</legend>
        <div className="onb-chips">
          {BANDS.map((b) => (
            <button key={b} type="button" className="chip onb-chip num" aria-pressed={band === b} onClick={() => setBand(b)}>{fmt.band(b)}</button>
          ))}
        </div>
      </fieldset>
      <fieldset className="onb-field">
        <legend>{t("onb.goal.type")}</legend>
        {chips(["academic", "general"] as const, examType, setExamType, "onb.type")}
      </fieldset>
      <label className="onb-field">
        <span className="onb-legend">{t("onb.goal.date")} <span className="subtle">{t("onb.optional")}</span></span>
        <input type="date" className="input" value={examDate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setExamDate(e.target.value)} />
      </label>
    </>,
    <>
      <h2 id="onb-h" className="onb-title">{t("onb.weak.title")}</h2>
      <p className="muted">{t("onb.weak.sub")}</p>
      {chips(SKILLS, weak, setWeak, "onb.skill")}
    </>,
    <>
      <h2 id="onb-h" className="onb-title">{t("onb.heard.title")}</h2>
      <p className="muted">{t("onb.heard.sub")}</p>
      {chips(HEARD, heard, setHeard, "onb.heard")}
      {heard === "other" && (
        <label className="onb-field">
          <span className="onb-legend">{t("onb.heard.otherLabel")}</span>
          <input className="input" maxLength={80} value={other} onChange={(e) => setOther(e.target.value)} />
        </label>
      )}
      <div className="onb-level">
        {user.level_cefr ? <><span>{t("onb.level.have")}</span><LevelMeter level={user.level_cefr} compact /></>
          : pending ? <><span>{t("onb.level.pending")}</span><LevelMeter level={pending.result.level} compact /></>
          : <><span>{t("onb.level.none")}</span><Link to="/level-test" onClick={() => submit(false)}>{t("onb.level.take")}</Link></>}
      </div>
    </>,
  ];

  const last = step === steps.length - 1;
  return (
    <Modal open onClose={() => !busy && submit(true)} labelledBy="onb-h">
      <div className="onb">
        <div className="onb-dots" aria-hidden="true">{steps.map((_, i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>
        <span className="sr-only">{t("onb.step", { n: step + 1, total: steps.length })}</span>
        {steps[step]}
        <div className="onb-actions">
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => submit(true)}>{t("onb.skip")}</button>
          <div className="row">
            {step > 0 && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setStep(step - 1)}>{t("level.back")}</button>}
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => last ? submit(false) : setStep(step + 1)}>
              {last ? t("onb.finish") : t("level.next")}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
