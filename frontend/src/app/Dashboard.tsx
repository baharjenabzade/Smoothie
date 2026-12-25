import { ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, Headphones, MessagesSquare, Mic, Minus, PenLine, Sparkles, TrendingUp } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { BandChart } from "../components/BandChart";
import { TodayPlan } from "../components/TodayPlan";
import { BandPath } from "../components/BandPath";
import { ExamReview } from "../components/ExamReview";
import { GoalCard } from "../components/GoalCard";
import { OnlineClasses } from "../components/OnlineClasses";
import { SkillBoard } from "../components/SkillBoard";
import { recView } from "../components/recs";
import { EmptyState, ErrorState, PageHeader, PageSkeleton, PartTag, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useCountUp, useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { Dashboard as D, SkillName } from "../lib/types";
import type { Key } from "../lib/i18n";


function greetingKey() {
  const h = new Date().getHours();
  return h < 12 ? "dash.morning" : h < 18 ? "dash.afternoon" : "dash.evening";
}

function Stat({ value, label, kind }: { value: number | null; label: string; kind: "num" | "band" }) {
  const { fmt } = useI18n();
  const v = useCountUp(value);
  return (
    <div className="stat"><b>{v === null ? "–" : kind === "band" ? fmt.band(Math.round(v * 10) / 10) : fmt.num(Math.round(v))}</b><span>{label}</span></div>
  );
}

const WORK_ICON: Record<SkillName, typeof BookOpen> = { speaking: MessagesSquare, writing: PenLine, reading: BookOpen, listening: Headphones };

function daysUntil(date: string) {
  const d = new Date(date + "T00:00:00");
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - now.getTime()) / 86400000);
}

export default function Dashboard() {
  const { t, fmt } = useI18n();
  const { user, setUser } = useAuth();
  const toast = useToast();
  useDocumentTitle(t("nav.dashboard"));
  const q = useQuery(() => api.dashboard(), []);
  const [savingGoal, setSavingGoal] = useState(false);
  const bandAnim = useCountUp(q.data?.estimate.current ?? null, 1100);

  if (q.loading && !q.data) return <PageSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const d = q.data as D;
  const first = (user?.name ?? "").split(" ")[0];
  const est = d.estimate;
  const has = est.current !== null;

  let summary = t("dash.summary.empty");
  if (has && est.previous !== null && est.current! - est.previous >= 0.5) summary = t("dash.summary.up", { diff: fmt.band(est.current! - est.previous) });
  else if (has && est.previous !== null && est.previous - est.current! >= 0.5) summary = t("dash.summary.down", { diff: fmt.band(est.previous - est.current!) });
  else if (has) summary = t("dash.summary.flat", { n: d.stats.answers });

  async function saveGoal(patch: { target_band?: number; exam_date?: string | null }) {
    setSavingGoal(true);
    try {
      const body = patch.exam_date === null ? { clear_exam_date: true } : patch;
      const u = await api.updateAccount(body);
      setUser(u);
      q.setData((prev) => prev && { ...prev, estimate: { ...prev.estimate, target: u.target_band }, exam_date: u.exam_date });
      toast(t("dash.saved"));
      if ("exam_date" in patch) q.reload();  // a near date brings the review list
    } catch {
      toast(t("error.generic"));
    } finally {
      setSavingGoal(false);
    }
  }

  const [main, ...more] = d.recommendations.map((r) => recView(r, t, fmt.band));
  const days = d.exam_date ? daysUntil(d.exam_date) : null;
  const diffToTarget = has ? est.target - est.current! : null;

  return (
    <>
      <PageHeader art="panel" title={t(greetingKey(), { name: first })} sub={summary}
        actions={<Link className="btn btn-primary" to="/app/practice">{t("nav.startPractice")}</Link>} />

      {d.exam_review && <ExamReview days={d.exam_review.days_left} items={d.exam_review.items} />}

      <SkillBoard d={d} />

      {d.today && <TodayPlan plan={d.today} />}

      <div className="dash-top" style={has ? undefined : { gridTemplateColumns: "1fr" }}>
        <section className="estimate" aria-labelledby="est-h">
          <h2 id="est-h">{t("dash.estimate.title")}</h2>
          {has ? (
            <>
              <div className="est-hero">
                <div className="estimate-row">
                  <span className="band" aria-label={`${t("band.estimate")} ${fmt.band(est.current)}`}>
                    <span aria-hidden="true">{fmt.band(bandAnim === null ? est.current : Math.round(bandAnim * 10) / 10)}</span>
                  </span>
                  <div className="estimate-meta">
                    {est.previous !== null && (
                      <span className="trend">
                        {est.current! > est.previous ? <ArrowUpRight aria-hidden="true" /> : est.current! < est.previous ? <ArrowDownRight aria-hidden="true" /> : <Minus aria-hidden="true" />}
                        {est.current! > est.previous ? t("dash.estimate.trendUp", { diff: fmt.band(est.current! - est.previous) })
                          : est.current! < est.previous ? t("dash.estimate.trendDown", { diff: fmt.band(est.previous - est.current!) })
                          : t("dash.estimate.trendFlat")}
                      </span>
                    )}
                    <span>{diffToTarget! > 0 ? t("dash.estimate.toTarget", { diff: fmt.band(diffToTarget!), target: fmt.band(est.target) })
                      : t("dash.estimate.reached", { target: fmt.band(est.target) })}</span>
                  </div>
                </div>
                <BandPath value={bandAnim ?? est.current} target={est.target} />
              </div>
              <div className="estimate-parts">
                {[1, 2, 3].map((p) => {
                  const pd = d.parts[String(p)];
                  return (
                    <div key={p}>
                      <span className="subtle">{t("part.label", { n: p })}</span>
                      <b>{pd ? fmt.band(pd.band) : "–"}</b>
                      {!pd && <span className="subtle" style={{ fontSize: 12 }}>{t("dash.parts.none")}</span>}
                    </div>
                  );
                })}
              </div>
              <p className="subtle" style={{ fontSize: 12 }}>{t("dash.estimate.basis", { n: est.based_on })}</p>
            </>
          ) : (
            <div className="est-hero">
              <div className="estimate-empty">
                <p>{t("dash.estimate.empty")}</p>
                <ol className="est-steps">
                  {([[Mic, "dash.estimate.step1"], [Sparkles, "dash.estimate.step2"], [TrendingUp, "dash.estimate.step3"]] as const).map(([Icon, k], i) => (
                    <li key={k} style={{ ["--i" as string]: i }}><span aria-hidden="true"><Icon /></span>{t(k)}</li>
                  ))}
                </ol>
                <Link className="btn btn-primary btn-lg" to="/app/practice?part=1">{t("dash.firstCta")}<ArrowRight className="flip" aria-hidden="true" /></Link>
              </div>
              <BandPath value={null} target={est.target} empty />
            </div>
          )}
        </section>

        {main && has && (
          <section className="next" aria-labelledby="next-h">
            <h2 className="sr-only" id="next-h">{t("dash.next")}</h2>
            <div className="next-stop is-now">
              <span className="next-node" aria-hidden="true" />
              <div className="next-body">
                <h3>{main.title}</h3>
                <p className="next-why">{main.body}</p>
                {main.tip && <p className="tip">{main.tip}</p>}
                <Link className="btn btn-primary" to={main.to}>{main.cta}<ArrowRight className="flip" aria-hidden="true" /></Link>
              </div>
            </div>
            {more.length > 0 && (
              <div className="next-later">
                <span className="next-later-k">{t("dash.after")}</span>
                <ul>
                  {more.slice(0, 2).map((r) => (
                    <li key={r.title} className="next-stop">
                      <span className="next-node" aria-hidden="true" />
                      <Link to={r.to}>{r.title}<ArrowRight className="flip" aria-hidden="true" /></Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </div>

      <div className="stats">
        <Stat value={d.stats.answers} label={t("dash.stats.answers")} kind="num" />
        <Stat value={d.stats.average_band} label={t("dash.stats.average")} kind="band" />
        <Stat value={d.stats.vocabulary} label={t("dash.stats.vocab")} kind="num" />
        <Stat value={d.stats.streak_days > 1 ? d.stats.streak_days : d.stats.this_week}
          label={t(d.stats.streak_days > 1 ? "dash.stats.streak" : "dash.stats.week")} kind="num" />
      </div>

      <div className="dash-mid">
        <section className="panel">
          {d.series.length >= 2 ? <BandChart series={d.series} target={est.target} /> : (
            <>
              <h2 className="h-sec">{t("dash.chart.title")}</h2>
              <p className="muted">{t("dash.chart.empty")}</p>
              <svg className="chart-ghost" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true">
                {[10, 57, 104, 151].map((y) => <line key={y} x1="0" x2="400" y1={y} y2={y} vectorEffect="non-scaling-stroke" />)}
                <path d="M4 132C60 128 80 104 130 108S210 82 250 78 330 40 396 26" />
              </svg>
            </>
          )}
        </section>

        <GoalCard target={est.target} current={est.current} examDate={d.exam_date} days={days} saving={savingGoal}
          onTarget={(b) => saveGoal({ target_band: b })} onDate={(v) => saveGoal({ exam_date: v })} />
      </div>

      <div className="section-gap oc-pair">
      <section aria-labelledby="recent-h">
        <div className="row-between" style={{ marginBottom: 8 }}>
          <h2 className="h-sec" id="recent-h" style={{ margin: 0 }}>{t("dash.recent")}</h2>
          {d.recent_sessions.length > 0 && <Link className="btn btn-secondary btn-sm" to="/app/history">{t("action.viewAll")}<ArrowRight className="flip" aria-hidden="true" /></Link>}
        </div>
        {d.recent_work.length === 0 ? (
          <EmptyState title={t("dash.recent.empty")} />
        ) : (
          <ul className="work-feed">
            {d.recent_work.map((r) => {
              const Icon = WORK_ICON[r.kind];
              const to = r.kind === "speaking" ? `/app/history/${r.id}` : r.kind === "writing" ? `/app/writing/answers/${r.id}` : "/app/simulator";
              const detail = r.kind === "speaking" ? (r.count === 1 ? t("history.answer1") : t("history.answers", { n: r.count ?? 0 }))
                : r.kind === "writing" ? t("writing.taskN", { n: r.task ?? 2 })
                : t("dash.work.score", { score: fmt.num(r.score ?? 0), total: fmt.num(r.total ?? 40) });
              const tier = r.band === null ? "none" : r.band >= 7 ? "hi" : r.band >= 6 ? "mid" : "lo";
              return (
                <li key={`${r.kind}-${r.id}`}>
                  <Link to={to} className="wrow">
                    <span className={`wrow-icon work-${r.kind}`}><Icon aria-hidden="true" /></span>
                    <span className="wrow-main">
                      <span className="wrow-title" dir="auto">{r.title}</span>
                      <span className="wrow-meta">
                        {r.kind === "speaking" && r.part && <PartTag part={r.part} />}
                        <span>{t(`sim.skill.${r.kind}` as Key)} · {detail} · {fmt.relative(r.created_at)}</span>
                      </span>
                    </span>
                    <span className="wrow-band" data-tier={tier}>{fmt.band(r.band)}</span>
                    <ArrowRight className="flip wrow-go" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <OnlineClasses />
      </div>
    </>
  );
}
