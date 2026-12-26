import { ArrowLeft, BookOpen, Clock, Headphones, Lock, PenLine, Play, Sparkles, Target } from "lucide-react";
import { Link, useParams } from "../lib/navigation";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { SimSkill } from "../lib/types";
import "../styles/writing.css";

const ORDER: SimSkill[] = ["listening", "reading", "writing"];
const ICON: Record<SimSkill, typeof BookOpen> = { listening: Headphones, reading: BookOpen, writing: PenLine };

/**
 * One test: take it in full (Listening, then Reading, then Writing, in exam mode, as on test day) or pick one skill
 * and sit it in practice mode (no timer, check as you go) or exam mode (timed, results at the end).
 */
export default function SimPaperPage() {
  const { paperId = "" } = useParams();
  const { t, fmt } = useI18n();
  const q = useQuery(() => api.simPaper(paperId), [paperId]);
  useDocumentTitle(q.data?.title ?? t("nav.simulator"));
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <PageSkeleton />;
  const p = q.data;
  const skills = ORDER.filter((s) => p.sections[s]);
  const total = skills.reduce((n, s) => n + (p.sections[s]?.minutes ?? 0), 0);
  const first = skills[0] && p.sections[skills[0]]!.slug;
  const examUrl = (slug: string, mode: "practice" | "exam", full = false) => `/exam/${slug}?mode=${mode}&paper=${p.id}${full ? "&full=1" : ""}`;

  return (
    <>
      <Link to="/app/simulator" className="btn btn-quiet btn-sm sim-back"><ArrowLeft className="flip" aria-hidden="true" />{t("sim.all")}</Link>
      <PageHeader title={p.title}
        sub={skills.length ? `${skills.map((s) => t(`sim.skill.${s}`)).join(" · ")} · ${t("sim.total", { h: fmt.num(Math.floor(total / 60)), m: fmt.num(total % 60) })}` : undefined} />

      {p.status === "soon" && <EmptyState title={t("sim.soonTitle")} body={t("sim.soonBody")} />}

      {p.status === "locked" && (
        <div className="panel sim-lock">
          <Lock aria-hidden="true" />
          <div>
            <h2>{t("sim.lockedTitle")}</h2>
            <p className="muted">{t("sim.lockedBody")}</p>
          </div>
          <Link to="/app/plans" className="btn btn-primary"><Sparkles aria-hidden="true" />{t("sim.unlock")}</Link>
        </div>
      )}

      {p.status === "open" && first && (
        <>
          <section className="panel sim-full" aria-labelledby="sim-full-h">
            <div>
              <h2 id="sim-full-h">{t("sim.fullTitle")}</h2>
              <p className="muted">{t("sim.fullSub")}</p>
            </div>
            <ol className="sim-route">
              {skills.map((s) => {
                const Icon = ICON[s];
                return <li key={s} className={`sim-${s}`}><Icon aria-hidden="true" /><b>{t(`sim.skill.${s}`)}</b><span className="subtle">{t("writing.minutes", { n: p.sections[s]!.minutes })}</span></li>;
              })}
            </ol>
            <Link to={examUrl(first, "exam", true)} className="btn btn-primary"><Play aria-hidden="true" />{t("sim.startFull")}</Link>
          </section>

          <h2 className="sim-h">{t("sim.oneSkill")}</h2>
          <div className="wmodes">
            <div className="panel wmode is-practice"><span className="wmode-icon"><Target aria-hidden="true" /></span><div><h3>{t("sim.practice")}</h3><p className="muted">{t("sim.practiceSub")}</p></div></div>
            <div className="panel wmode is-exam"><span className="wmode-icon"><Clock aria-hidden="true" /></span><div><h3>{t("sim.exam")}</h3><p className="muted">{t("sim.examSub")}</p></div></div>
          </div>
          <ul className="simlist">
            {skills.map((s) => {
              const sec = p.sections[s]!;
              const Icon = ICON[s];
              return (
                <li key={s} className={`panel simcard sim-${s}`}>
                  <span className="simcard-icon" aria-hidden="true"><Icon /></span>
                  <div className="simcard-body">
                    <h3>{t(`sim.skill.${s}`)}</h3>
                    <p className="subtle">
                      {t("writing.minutes", { n: sec.minutes })} · {s === "writing" ? t("sim.twoTasks") : t("sim.questions", { n: 40 })}
                      {sec.best_band != null && <> · <b>{t("sim.best", { band: fmt.band(sec.best_band) })}</b></>}
                    </p>
                  </div>
                  <div className="simcard-actions">
                    <Link className="btn btn-secondary btn-sm" to={examUrl(sec.slug, "practice")}><Target aria-hidden="true" />{t("sim.practice")}</Link>
                    <Link className="btn btn-primary btn-sm" to={examUrl(sec.slug, "exam")}><Play aria-hidden="true" />{t("sim.exam")}</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
