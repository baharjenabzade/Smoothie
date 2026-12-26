import { ArrowRight, BookA, CalendarCheck2, ChartColumn, Check, FileText, LayoutDashboard, Library, Megaphone, MessagesSquare, Plus, Star, TriangleAlert, Users, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { StudioIcon } from "../components/StudioIcons";
import { ErrorState, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { useCountUp, useQuery, type QueryState } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { SiteStats, StudioMember } from "../lib/types";

/* The Studio's frame and first page: the tab bar, what is waiting for the teacher, visitors, and the content shelves. */

export type Tab = "overview" | "bookings" | "members" | "reviews" | "stats" | "news" | "questions" | "words" | "content" | "docs";
const ICONS: Record<Tab, LucideIcon> = {
  overview: LayoutDashboard, bookings: CalendarCheck2, members: Users, reviews: Star, stats: ChartColumn, news: Megaphone,
  questions: MessagesSquare, words: BookA, content: Library, docs: FileText,
};
export const TABS = Object.keys(ICONS) as Tab[];
const link = (tab: Tab, more = "") => (tab === "overview" ? "/app/studio" : `/app/studio?tab=${tab}${more}`);

export function StudioNav({ tab, badges, onGo }: { tab: Tab; badges: Partial<Record<Tab, number>>; onGo: () => void }) {
  const { t, fmt } = useI18n();
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {  // on a phone the bar is wider than the screen: bring the open tab into it
    const el = bar.current?.querySelector<HTMLElement>("[aria-current]");
    if (el) bar.current!.scrollLeft = el.offsetLeft - (bar.current!.clientWidth - el.offsetWidth) / 2;
  }, [tab]);
  return (
    <nav ref={bar} className="sd-nav" aria-label={t("studio.title")} style={{ ["--at" as string]: TABS.indexOf(tab) }}>
      <span className="sd-pill" aria-hidden="true" />
      {TABS.map((k) => {
        const Icon = ICONS[k];
        return (
          <Link key={k} to={link(k)} onClick={onGo} aria-current={tab === k ? "page" : undefined}>
            <span className="sd-nav-icon"><Icon aria-hidden="true" />{!!badges[k] && <span className="sd-badge num">{fmt.num(badges[k])}</span>}</span>
            {t(`studio.tabs.${k}` as Key)}
          </Link>
        );
      })}
    </nav>
  );
}

/** Names with a bar for each count; a row with `to` is a link. */
export function BarList({ rows }: { rows: { name: string; count: number; to?: string }[] }) {
  const { t, fmt } = useI18n();
  if (!rows.length) return <p className="muted">{t("studio.stats.nothing")}</p>;
  const most = Math.max(...rows.map((r) => r.count));
  return (
    <ul className="sd-bars">
      {rows.map((r, i) => {
        const inside = <><span className="sd-bar-name"><bdi>{r.name || "—"}</bdi></span><b className="num">{fmt.num(r.count)}</b><i style={{ ["--w" as string]: r.count / most, ["--i" as string]: i }} /></>;
        return <li key={r.name}>{r.to ? <Link to={r.to}>{inside}</Link> : <span>{inside}</span>}</li>;
      })}
    </ul>
  );
}

const PERIODS = [["today", 1], ["week", 7], ["month", 30]] as const;

export function Visitors({ d }: { d: SiteStats }) {
  const { t, fmt } = useI18n();
  const [period, setPeriod] = useState<(typeof PERIODS)[number][0]>("week");
  const [metric, setMetric] = useState<"visitors" | "views">("visitors");
  const [at, setAt] = useState<number | null>(null);
  const days = [...d.days].reverse();
  const most = Math.max(1, ...days.map((x) => x[metric]));
  const from = days.length - PERIODS.find(([k]) => k === period)![1];
  const totals = d[period];
  const label = { visitors: t("studio.stats.people"), views: t("studio.stats.views") };
  const point = at === null ? null : days[at];
  return (
    <section className="panel sd-visitors">
      <div className="row-between">
        <h2 className="h-sec">{t("studio.stats.visitors")}</h2>
        <div className="seg" role="group" aria-label={t("studio.stats.period")}>
          {PERIODS.map(([k]) => <button key={k} type="button" aria-pressed={period === k} onClick={() => setPeriod(k)}>{t(`studio.stats.${k}` as Key)}</button>)}
        </div>
      </div>
      <div className="sd-totals">
        {(["visitors", "views"] as const).map((m) => (
          <button key={m} type="button" className={`sd-total is-${m}`} aria-pressed={metric === m} onClick={() => setMetric(m)}><b className="num">{fmt.num(totals[m])}</b><span>{label[m]}</span></button>
        ))}
        <div className="sd-total is-signups"><b className="num">{fmt.num(totals.signups)}</b><span>{t("studio.stats.signups")}</span></div>
      </div>
      <div className={`sd-chart is-${metric}`} aria-hidden="true" onPointerLeave={() => setAt(null)}>
        {days.map((x, i) => (
          <span key={x.day} className={`${i >= from ? "is-in" : ""}${at === i ? " is-at" : ""}`} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
            <i key={metric} style={{ height: `${(x[metric] / most) * 100}%`, ["--i" as string]: i }} />
          </span>
        ))}
      </div>
      <p className="subtle sd-read" aria-hidden="true">
        {point ? <>{fmt.dateShort(`${point.day}T12:00`)}: <b>{fmt.num(point[metric])}</b> {label[metric]}</>
          : days.length > 0 && <><span>{fmt.dateShort(`${days[0].day}T12:00`)}</span><span>{t("studio.stats.today")}</span></>}
      </p>
    </section>
  );
}

function Waiting({ members, stats }: { members: QueryState<StudioMember[]>; stats: QueryState<SiteStats> }) {
  const { t, fmt } = useI18n();
  const queue = members.data?.filter((m) => m.waiting) ?? [];
  const most = queue[0]?.waiting ?? 1;
  const errors = stats.data?.errors.length ?? 0;
  return (
    <section className="panel sd-waiting">
      <div className="row-between"><h2 className="h-sec">{t("studio.todo")}</h2><Link className="btn btn-quiet btn-sm" to={link("members")}>{t("studio.todo.all")}</Link></div>
      {members.error ? <ErrorState error={members.error} onRetry={members.reload} /> : !members.data ? <Skeleton h={160} r={14} /> : (
        <ul className="sd-queue">
          {queue.slice(0, 5).map((m, i) => (
            <li key={m.id} style={{ ["--i" as string]: i }}>
              <Link to={`/app/studio/student/${m.id}`}>
                <span className="sd-face" aria-hidden="true">{m.name.trim().charAt(0)}</span>
                <span className="sd-queue-text"><b><bdi>{m.name}</bdi></b><span className="subtle">{t("student.left", { n: fmt.num(m.waiting!) })}</span>
                  <i style={{ ["--w" as string]: m.waiting! / most, ["--i" as string]: i }} /></span>
                <ArrowRight className="sd-go" aria-hidden="true" />
              </Link>
            </li>
          ))}
          {!queue.length && <li className="sd-clear"><Check aria-hidden="true" />{t(members.data.length ? "studio.todo.clear" : "studio.members.empty")}</li>}
          {errors > 0 && (
            <li><Link to={link("stats")}>
              <span className="sd-face is-error" aria-hidden="true"><TriangleAlert /></span>
              <span className="sd-queue-text"><b>{t("studio.todo.errors", { n: errors })}</b></span><ArrowRight className="sd-go" aria-hidden="true" />
            </Link></li>
          )}
        </ul>
      )}
    </section>
  );
}

function Count({ n }: { n: number }) {
  const { fmt } = useI18n();
  return <b className="num" aria-label={fmt.num(n)}>{fmt.num(Math.round(useCountUp(n, 900) ?? n))}</b>;
}

export function OverviewTab({ members, stats, onAdd }: { members: QueryState<StudioMember[]>; stats: QueryState<SiteStats>; onAdd: (tab: Tab) => void }) {
  const { t } = useI18n();
  const ov = useQuery(() => api.studio.overview(), []);
  const d = ov.data;
  const shelves = d && ([
    ["questions", d.questions, "studio.ov.questions", "studio.ov.how1", d.questions_inactive ? t("studio.ov.inactive", { n: d.questions_inactive }) : ""],
    ["words", d.words, "studio.ov.words", "studio.ov.how2", ""],
    ["content", d.content, "studio.ov.content", "studio.ov.how3", ""],
    ["docs", d.docs, "studio.ov.docs", "studio.ov.how4", t("studio.ov.chunks", { n: d.chunks })],
  ] as const);
  return (
    <div className="stack" style={{ gap: 32 }}>
      <div className="sd-two">
        <Waiting members={members} stats={stats} />
        {stats.error ? <ErrorState error={stats.error} onRetry={stats.reload} /> : stats.data ? <Visitors d={stats.data} /> : <Skeleton h={300} r={14} />}
      </div>
      {ov.error ? <ErrorState error={ov.error} onRetry={ov.reload} /> : !shelves ? <Skeleton h={240} r={14} /> : (
        <>
          <section>
            <h2 className="h-sec">{t("studio.ov.material")}</h2>
            <ul className="sd-shelves">
              {shelves.map(([tab, n, label, how, sub], i) => (
                <li key={tab} className="sd-shelf" style={{ ["--i" as string]: i }}>
                  <StudioIcon name={tab} />
                  <div className="sd-shelf-n"><Count n={n} /><Link to={link(tab)}>{t(label)}</Link>{sub && <span className="subtle">{sub}</span>}</div>
                  <p>{t(how)}</p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onAdd(tab)} aria-label={`${t("studio.add")}: ${t(label)}`}><Plus aria-hidden="true" />{t("studio.add")}</button>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="h-sec">{t("studio.ov.sources")}</h2>
            <BarList rows={[...d!.question_sources].sort((a, b) => b.count - a.count)
              .map((s) => ({ name: s.source, count: s.count, to: s.source ? link("questions", `&source=${encodeURIComponent(s.source)}`) : undefined }))} />
          </section>
          <p className="subtle">{t("studio.rights")}</p>
        </>
      )}
    </div>
  );
}
