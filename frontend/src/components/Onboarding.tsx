import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useI18n, type Key } from "../lib/i18n";
import type { User } from "../lib/types";
import { clearSavedLevelTest, savedLevelTest } from "../pages/LevelTest";
import { LevelMeter } from "./LevelMeter";
import { Modal, useToast } from "./ui";
import { LevelStep } from "./Welcome";
import "../styles/level.css";

const BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];
const SKILLS = ["speaking", "writing", "reading", "listening", "vocabulary"] as const;
const HEARD = ["instagram", "telegram", "friend", "google", "youtube", "teacher", "other"] as const;

/** After sign-up: the level first (only if we don't have one), then goal and weakest skill. Shown once; skipping counts as done.
 *  Leaving for the level test doesn't count: the questions go on when they come back. */
export function Onboarding({ user }: { user: User }) {
  const { t, fmt, errorText } = useI18n();
  const { setUser } = useAuth();
  const toast = useToast();
  const [at, setStep] = useState(-1);
  const [band, setBand] = useState(user.target_band);
  const [examDate, setExamDate] = useState(user.exam_date ?? "");
  const [examType, setExamType] = useState<"academic" | "general" | null>(user.exam_type ?? null);
  const [weak, setWeak] = useState<string | null>(user.weak_skill ?? null);
  const [heard, setHeard] = useState<string | null>(null);
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.parentElement?.scrollTo(0, 0); }, [at]);   // each screen starts at its top
  const pending = savedLevelTest();
  const level = user.level_cefr ?? pending?.result.level;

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
      {level && <div className="onb-level"><span>{t(user.level_cefr ? "onb.level.have" : "onb.level.pending")}</span><LevelMeter level={level} compact /></div>}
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
      <fieldset className="onb-field onb-heard">
        <legend>{t("onb.heard.title")} <span className="subtle">{t("onb.optional")}</span></legend>
        {chips(HEARD, heard, setHeard, "onb.heard")}
      </fieldset>
      {heard === "other" && (
        <label className="onb-field">
          <span className="onb-legend">{t("onb.heard.otherLabel")}</span>
          <input className="input" maxLength={80} value={other} onChange={(e) => setOther(e.target.value)} />
        </label>
      )}
    </>,
  ];

  const first = level ? 0 : -1;   // -1 is the level screen
  const step = Math.max(at, first), last = step === steps.length - 1;
  if (step === -1) return (
    <Modal open onClose={() => !busy && submit(true)} labelledBy="welcome-h">
      <LevelStep body={t("onb.level.body")} busy={busy} onLater={() => setStep(0)} />
    </Modal>
  );
  return (
    <Modal open onClose={() => !busy && submit(true)} labelledBy="onb-h">
      <div className="onb" ref={box}>
        <img className="onb-top" src="/welcome-ice.webp" alt="" width={1104} height={810} />
        <div className="onb-dots" aria-hidden="true">{steps.map((_, i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>
        <span className="sr-only">{t("onb.step", { n: step + 1, total: steps.length })}</span>
        {steps[step]}
        <div className="onb-actions">
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => submit(true)}>{t("onb.skip")}</button>
          <div className="row">
            {step > first && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setStep(step - 1)}>{t("level.back")}</button>}
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => last ? submit(false) : setStep(step + 1)}>
              {last ? t("onb.finish") : t("level.next")}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
