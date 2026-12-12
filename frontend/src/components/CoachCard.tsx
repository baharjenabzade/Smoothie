import { BookOpen, Headphones, Languages, MessagesSquare, PenLine, Sparkles, SpellCheck, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { api, ApiError } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";

/*
 * The AI coach: reads the learner's own stored mistakes and results (Speaking, Writing, Reading, Listening) and names
 * the three things that cost them most. Made on request, at most once a week, so the AI cost stays bounded.
 * While it is being written the card shows three lines being "read"; the focus items then settle in one by one.
 */

const ICON: Record<string, LucideIcon> = { speaking: MessagesSquare, writing: PenLine, reading: BookOpen, listening: Headphones, grammar: SpellCheck, vocabulary: Languages };

export function CoachCard() {
  const { t, fmt, lang } = useI18n();
  const q = useQuery(() => api.coach(), []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function make() {
    setBusy(true);
    setErr(null);
    try {
      const next = await api.makeCoach(lang);
      q.setData(() => next);
    } catch (e) {
      setErr(e instanceof ApiError && e.code === "coach_recent" ? t("coach.recent") : e instanceof ApiError && e.code === "coach_not_enough" ? t("coach.notReady") : t("error.generic"));
    } finally {
      setBusy(false);
    }
  }

  if (!q.data) return null;
  const { report, next_at, ready } = q.data;
  const canRefresh = ready && (!next_at || new Date(next_at) <= new Date());

  return (
    <section className={`coach ${busy ? "is-busy" : ""}`} aria-labelledby="coach-h" aria-busy={busy}>
      <div className="coach-head">
        <span className="coach-icon" aria-hidden="true"><Sparkles /></span>
        <div>
          <h2 id="coach-h">{t("coach.title")}</h2>
          <p className="muted">{report ? t("coach.madeOn", { date: fmt.relative(report.created_at) }) : ready ? t("coach.sub") : t("coach.notReady")}</p>
        </div>
        {canRefresh && (
          <button type="button" className="btn btn-primary btn-sm coach-btn" onClick={make} disabled={busy}>
            {busy ? t("coach.busy") : report ? t("coach.refresh") : t("coach.make")}
          </button>
        )}
      </div>

      {busy && <div className="coach-reading" aria-hidden="true"><i /><i /><i /></div>}
      {err && <p className="error" role="alert">{err}</p>}

      {report && !busy && (
        <>
          <p className="coach-summary">{report.summary}</p>
          <ol className="coach-focus">
            {report.focus.map((f, i) => {
              const Icon = ICON[f.skill] ?? Sparkles;
              return (
                <li key={i} style={{ ["--i" as string]: i }}>
                  <span className={`coach-skill sk-${f.skill}`}><Icon aria-hidden="true" />{t(`sim.skill.${f.skill}` as Key)}</span>
                  <h3>{f.title}</h3>
                  <p className="muted">{f.why}</p>
                  <p className="coach-practice"><b>{t("coach.practice")}</b> {f.practice}</p>
                </li>
              );
            })}
          </ol>
          {report.plan && report.plan.length > 0 && (
            <section className="coach-plan" aria-labelledby="coach-plan-h">
              <h3 id="coach-plan-h">{t("coach.planTitle")}</h3>
              <ol>
                {report.plan.map((d) => {
                  const Icon = ICON[d.skill] ?? Sparkles;
                  return (
                    <li key={d.day} style={{ ["--i" as string]: d.day }}>
                      <span className="coach-day">{t("coach.day", { n: fmt.num(d.day) })}</span>
                      <span className={`coach-skill sk-${d.skill}`}><Icon aria-hidden="true" />{t(`coach.skill.${d.skill}` as Key)}</span>
                      <p>{d.task}</p>
                      <span className="coach-mins">{t("coach.minutes", { n: fmt.num(d.minutes) })} · {t("coach.forFocus", { n: fmt.num(d.focus) })}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
          {!canRefresh && next_at && <p className="subtle coach-next">{t("coach.next", { date: fmt.dateShort(next_at) })}</p>}
        </>
      )}
    </section>
  );
}
