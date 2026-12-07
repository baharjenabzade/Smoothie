import { BookOpen, Clock, Headphones, Info, PenLine, Play, Target } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState, PageHeader, PageSkeleton } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { SimSkill } from "../lib/types";
import "../styles/writing.css";

const ICON: Record<SimSkill, typeof BookOpen> = { listening: Headphones, reading: BookOpen, writing: PenLine };

/** The exam simulator: full IELTS Academic papers on a screen laid out like the computer-delivered test. */
export default function Simulator() {
  const { t, fmt } = useI18n();
  useDocumentTitle(t("nav.simulator"));
  const q = useQuery(() => api.simTests(), []);
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <PageSkeleton />;

  return (
    <>
      <PageHeader title={t("nav.simulator")} sub={t("sim.sub")} />
      <div className="wmodes">
        <div className="panel wmode"><Target aria-hidden="true" /><div><h3>{t("sim.practice")}</h3><p className="muted">{t("sim.practiceSub")}</p></div></div>
        <div className="panel wmode"><Clock aria-hidden="true" /><div><h3>{t("sim.exam")}</h3><p className="muted">{t("sim.examSub")}</p></div></div>
      </div>

      <ul className="simlist">
        {q.data.items.map((x) => {
          const Icon = ICON[x.skill];
          return (
            <li key={x.slug} className={`panel simcard sim-${x.skill}`}>
              <span className="simcard-icon" aria-hidden="true"><Icon /></span>
              <div className="simcard-body">
                <h3>{t(`sim.skill.${x.skill}`)}</h3>
                <p className="muted">{x.title}</p>
                <p className="subtle">
                  {t("writing.minutes", { n: x.minutes })} · {x.skill === "writing" ? t("sim.twoTasks") : t("sim.questions", { n: 40 })}
                  {x.best_band != null && <> · <b>{t("sim.best", { band: fmt.band(x.best_band) })}</b></>}
                </p>
              </div>
              <div className="simcard-actions">
                <Link className="btn btn-secondary btn-sm" to={`/exam/${x.slug}?mode=practice`}><Target aria-hidden="true" />{t("sim.practice")}</Link>
                <Link className="btn btn-primary btn-sm" to={`/exam/${x.slug}?mode=exam`}><Play aria-hidden="true" />{t("sim.exam")}</Link>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="subtle sim-note"><Info aria-hidden="true" />{t("sim.disclaimer")}</p>
    </>
  );
}
