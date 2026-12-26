import { ArrowRight, BookOpen, Headphones, Languages, MessagesSquare, PenLine, Sparkles, SpellCheck, type LucideIcon } from "lucide-react";
import { Link } from "../lib/navigation";
import { useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";

/*
 * The AI coach: reads the learner's own stored mistakes and results (Speaking, Writing, Reading, Listening) and names
 * the three things that cost them most. Made on request, at most once a week, so the AI cost stays bounded.
 * While it is being written the card shows three lines being "read"; the focus items then settle in one by one.
 */

const ICON: Record<string, LucideIcon> = { speaking: MessagesSquare, writing: PenLine, reading: BookOpen, listening: Headphones, grammar: SpellCheck, vocabulary: Languages };

// where each kind of task is done in the app
const ROUTE: Record<string, string> = {
  speaking: "/app/practice", writing: "/app/writing", reading: "/app/simulator", listening: "/app/simulator",
  grammar: "/app/drill", vocabulary: "/app/vocabulary",
};

export function CoachCard() {
  const { t, fmt, lang } = useI18n();
  const q = useQuery(() => api.coach(), []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // ticked plan days, kept in this browser per report (a new report starts a fresh week)
  const key = q.data?.report ? `smoothie.coachDone.${q.data.report.created_at}` : null;
  const [done, setDone] = useState<Set<number>>(new Set());
  useEffect(() => {
    if (!key) return;
    try { setDone(new Set(JSON.parse(localStorage.getItem(key) ?? "[]") as number[])); } catch { setDone(new Set()); }
  }, [key]);
  const toggle = (day: number) => setDone((s) => {
    const n = new Set(s);
    if (n.has(day)) n.delete(day); else n.add(day);
    try { if (key) localStorage.setItem(key, JSON.stringify([...n])); } catch { /* private mode: still works for this visit */ }
    return n;
  });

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

      {report && !busy && (() => {
        const dir = report.language === "fa" ? "rtl" : "ltr";   // the report's own language, not the UI's
        const plan = report.plan ?? [];
        const today = Math.min(plan.length, Math.max(1, Math.floor((Date.now() - new Date(report.created_at).getTime()) / 86400000) + 1));
        const doneCount = plan.filter((d) => done.has(d.day)).length;
        return (
        <>
          <p className="coach-summary" dir={dir}>{report.summary}</p>
          <ol className="coach-focus">
            {report.focus.map((f, i) => {
              const Icon = ICON[f.skill] ?? Sparkles;
              return (
                <li key={i} style={{ ["--i" as string]: i }}>
                  <span className="coach-rank" aria-hidden="true">{fmt.num(i + 1)}</span>
                  <div className="coach-focus-body">
                    <span className={`coach-skill sk-${f.skill}`}><Icon aria-hidden="true" />{t(`sim.skill.${f.skill}` as Key)}</span>
                    <h3 dir={dir}>{f.title}</h3>
                    <p className="muted" dir={dir}>{f.why}</p>
                    <div className="coach-practice">
                      <b>{t("coach.practice")}</b>
                      <p dir={dir}>{f.practice}</p>
                      <Link className="btn btn-secondary btn-sm" to={ROUTE[f.skill] ?? "/app/practice"}>{t("coach.start")}<ArrowRight className="flip" aria-hidden="true" /></Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          {plan.length > 0 && (
            <section className="coach-plan" aria-labelledby="coach-plan-h">
              <div className="coach-plan-head">
                <h3 id="coach-plan-h">{t("coach.planTitle")}</h3>
                <span className="coach-progress" aria-label={t("coach.doneN", { n: fmt.num(doneCount), total: fmt.num(plan.length) })}>
                  <span style={{ width: `${(doneCount / plan.length) * 100}%` }} />
                </span>
                <span className="subtle">{t("coach.doneN", { n: fmt.num(doneCount), total: fmt.num(plan.length) })}</span>
              </div>
              <ol>
                {plan.map((d) => {
                  const Icon = ICON[d.skill] ?? Sparkles;
                  const isDone = done.has(d.day);
                  return (
                    <li key={d.day} className={`${isDone ? "is-done" : ""} ${d.day === today ? "is-today" : ""}`} style={{ ["--i" as string]: d.day }}>
                      <div className="coach-day-top">
                        <span className="coach-day">{t("coach.day", { n: fmt.num(d.day) })}</span>
                        {d.day === today && <span className="coach-today">{t("coach.today")}</span>}
                        <label className="coach-check">
                          <input type="checkbox" checked={isDone} onChange={() => toggle(d.day)} />
                          <span className="sr-only">{t("coach.markDone", { n: fmt.num(d.day) })}</span>
                        </label>
                      </div>
                      <span className={`coach-skill sk-${d.skill}`}><Icon aria-hidden="true" />{t(`coach.skill.${d.skill}` as Key)}</span>
                      <p dir={dir}>{d.task}</p>
                      <span className="coach-mins">{t("coach.minutes", { n: fmt.num(d.minutes) })} · {t("coach.forFocus", { n: fmt.num(d.focus) })}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
          {!canRefresh && next_at && <p className="subtle coach-next">{t("coach.next", { date: fmt.dateShort(next_at) })}</p>}
        </>
        );
      })()}
    </section>
  );
}
