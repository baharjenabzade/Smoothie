import { CalendarDays, Check, Target } from "lucide-react";
import { useCountUp } from "../lib/hooks";
import { useI18n } from "../lib/i18n";

/*
 * Goal card: a countdown dial for the exam date beside a tappable band ladder.
 * - Dial: the arc fills as the exam gets closer (over the last 90 days); the number counts down once.
 * - Ladder: bands 5.0 to 9.0 as steps; tap one to set the target. Your current estimate is marked on it,
 *   so the gap to the target is visible, not just stated.
 */

const BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];
const WINDOW = 90;

export function GoalCard({ target, current, examDate, days, saving, onTarget, onDate }: {
  target: number; current: number | null; examDate: string | null; days: number | null; saving: boolean;
  onTarget: (b: number) => void; onDate: (d: string | null) => void;
}) {
  const { t, fmt } = useI18n();
  const shown = useCountUp(days !== null && days > 0 ? days : null, 900);
  const R = 46, C = 2 * Math.PI * R;
  const frac = days === null ? 0 : days <= 0 ? 1 : Math.max(0.04, 1 - Math.min(days, WINDOW) / WINDOW);
  const gap = current !== null ? target - current : null;
  const dateLabel = examDate ? fmt.dateLong(examDate) : null;

  return (
    <section className="panel goal" aria-labelledby="goal-h">
      <div className="goal-top">
        <h2 className="h-sec" id="goal-h" style={{ margin: 0 }}>{t("account.goal")}</h2>
        {gap !== null && (
          <span className={`goal-gap ${gap <= 0 ? "is-met" : ""}`}>
            {gap <= 0 ? <><Check aria-hidden="true" />{t("goal.reached")}</> : <><Target aria-hidden="true" />{t("goal.gap", { diff: fmt.band(gap) })}</>}
          </span>
        )}
      </div>

      <div className="goal-body">
        <div className={`goal-dial ${days === null ? "is-empty" : ""}`}>
          <svg viewBox="0 0 110 110" aria-hidden="true">
            <defs>
              <linearGradient id="goal-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="var(--coral)" /><stop offset=".5" stopColor="var(--peach)" /><stop offset="1" stopColor="var(--violet)" />
              </linearGradient>
            </defs>
            <circle cx="55" cy="55" r={R} className="goal-track" />
            {days !== null && (
              <circle cx="55" cy="55" r={R} className="goal-arc" stroke="url(#goal-grad)" strokeDasharray={C}
                style={{ ["--off" as string]: C * (1 - frac), ["--c" as string]: C }} transform="rotate(-90 55 55)" />
            )}
            {Array.from({ length: 12 }, (_, i) => (
              <line key={i} x1="55" y1="3" x2="55" y2="7" className="goal-tick" transform={`rotate(${i * 30} 55 55)`} />
            ))}
          </svg>
          <div className="goal-dial-text">
            {days === null ? <span className="goal-none">{t("goal.noDate")}</span>
              : days > 0 ? <><b>{fmt.num(Math.round(shown ?? days))}</b><span>{days === 1 ? t("goal.dayLeft") : t("goal.daysLeft")}</span></>
              : days === 0 ? <b className="goal-today">{t("goal.today")}</b>
              : <span className="goal-none">{t("goal.past")}</span>}
          </div>
        </div>

        <div className="goal-side">
          <label className="goal-date">
            <span className="goal-date-k"><CalendarDays aria-hidden="true" />{t("goal.examOn")}</span>
            <span className="goal-date-v">{dateLabel ?? t("goal.noDate")}</span>
            <input type="date" className="goal-date-input" value={examDate ?? ""} disabled={saving} aria-label={t("dash.examDate")}
              onChange={(e) => onDate(e.target.value || null)} />
          </label>

          <div className="goal-ladder" role="radiogroup" aria-label={t("goal.ladder")}>
            {BANDS.map((b, i) => {
              const on = b === target;
              const here = current !== null && Math.abs(current - b) < 0.25;
              return (
                <button key={b} type="button" role="radio" aria-checked={on} disabled={saving} onClick={() => onTarget(b)}
                  className={`goal-step ${on ? "is-target" : ""} ${current !== null && b <= current ? "is-reached" : ""}`}
                  style={{ ["--i" as string]: i, ["--h" as string]: `${28 + i * 7}px` }}>
                  <span className="goal-bar" aria-hidden="true" />
                  <span className="goal-num">{fmt.band(b)}</span>
                  {here && <span className="goal-you">{t("goal.you")}</span>}
                </button>
              );
            })}
          </div>
          {current === null && <p className="subtle goal-hint">{t("goal.noEstimate")}</p>}
        </div>
      </div>
    </section>
  );
}
