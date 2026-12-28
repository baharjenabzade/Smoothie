import { CalendarCheck2, CreditCard, Download, FileCheck2, Mic, Send, Trash2, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { TELEGRAM_URL } from "../components/OnlineClasses";
import { ConfirmDialog, EmptyState, ErrorState, PageSkeleton, useAct, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { money } from "../lib/format";
import { useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { JOURNEY, journeyStep } from "../lib/mockJourney";
import type { MockBookings, MockSlot, MockSummary } from "../lib/types";

/* A speaking mock test with the teacher: pick an open time, pay, get the meeting link, then the evaluation file. */

export const CRITS = ["fluency_coherence", "lexical_resource", "grammar", "pronunciation"] as const;

export function useSlotTime() {
  const { lang } = useI18n();
  const locale = lang === "fa" ? "fa-IR" : "en-GB";
  const f = (o: Intl.DateTimeFormatOptions) => (d: string) => new Intl.DateTimeFormat(locale, o).format(new Date(d));
  return {
    locale,
    day: f({ weekday: "long", day: "numeric", month: "long" }),
    weekday: f({ weekday: "long" }),
    date: f({ day: "numeric" }),
    month: f({ month: "long" }),
    hour: f({ hour: "2-digit", minute: "2-digit" }),
    full: f({ weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }),
  };
}

const JOURNEY_ICONS = { time: CalendarCheck2, pay: CreditCard, link: Video, test: Mic, result: FileCheck2 };

/** Where a booking stands, from the chosen time to the evaluation. */
function Journey({ s }: { s: MockSlot }) {
  const { t, fmt } = useI18n();
  const time = useSlotTime();
  const now = journeyStep(s);
  const when = `${time.date(s.starts_at)} ${time.month(s.starts_at)}`;
  const sub = [
    when, t(now > 1 ? "mock.j.pay.done" : "mock.j.pay.now"), t(now > 2 ? "mock.j.link.done" : "mock.j.link.next"),
    now > 3 ? t("mock.j.test.done") : t("mock.j.test.at", { day: when, hour: time.hour(s.starts_at) }),
    s.evaluated_at ? fmt.dateLong(s.evaluated_at) : t(now === 4 ? "mock.j.result.now" : "mock.j.result.next"),
  ];
  return (
    <ol className="bk-journey" aria-label={t("mock.journey")}>
      {JOURNEY.map((k, i) => {
        const Icon = JOURNEY_ICONS[k];
        return (
          <li key={k} className={i < now ? "is-done" : ""} aria-current={i === now ? "step" : undefined}>
            <span className="bk-j-icon" aria-hidden="true"><Icon /></span>
            <b>{t(`mock.j.${k}` as Key)}{i < now && <span className="sr-only"> ({t("mock.j.done")})</span>}</b>
            <span>{sub[i]}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Booking({ s, journey, connected, onPay, onLetGo }: { s: MockSlot; journey: boolean; connected: boolean; onPay: () => void; onLetGo: () => void }) {
  const { t, fmt } = useI18n();
  const time = useSlotTime();
  return (
    <li className={`bk-mine is-${s.status}`}>
      {s.status === "done" && s.bands && (
        <p className="bk-score"><b className="band">{fmt.band(s.bands.overall)}</b><span>{t("mock.overall")}</span></p>
      )}
      <div className="bk-mine-text">
        <span className="badge">{t(`mock.state.${s.status}` as Key)}</span>
        <b>{time.full(s.starts_at)}</b>
        <p className="subtle">
          {s.status === "held" ? t(connected ? "mock.held.online" : "mock.held.manual", { time: time.full(s.held_until!) })
            : s.status === "done" ? t("mock.done.body") : t(s.link ? "mock.booked.link" : "mock.booked.noLink")}
        </p>
      </div>
      <div className="row">
        {s.status === "held" && <>
          {connected ? <button type="button" className="btn btn-primary" onClick={onPay}>{t("mock.pay")}</button>
            : <a className="btn btn-primary" href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer"><Send aria-hidden="true" />{t("mock.payTelegram")}</a>}
          <button type="button" className="btn btn-quiet" onClick={onLetGo}>{t("mock.letGo")}</button>
        </>}
        {s.status === "booked" && s.link && (
          <a className="btn btn-primary" href={s.link} target="_blank" rel="noopener noreferrer"><Video aria-hidden="true" />{t("mock.join")}</a>
        )}
        {s.status === "done" && <a className="btn btn-primary" href={api.mockEvaluationUrl(s.id)} download><Download aria-hidden="true" />{t("mock.download")}</a>}
      </div>
      {s.status === "done" && s.bands && (
        <dl className="bk-bands">
          {CRITS.map((k) => (
            <div key={k} style={{ ["--v" as string]: s.bands![k] / 9 }}><dt>{t(`crit.short.${k}` as Key)}</dt><dd className="band">{fmt.band(s.bands![k])}</dd></div>
          ))}
        </dl>
      )}
      {journey && <Journey s={s} />}
    </li>
  );
}

function OldReports({ items, onChange }: { items: MockSummary[]; onChange: () => void }) {
  const { t, fmt } = useI18n();
  const nav = useNavigate();
  const toast = useToast();
  const act = useAct();
  const [del, setDel] = useState<number | null>(null);
  if (!items.length) return null;
  return (
    <section aria-labelledby="mk-past">
      <h2 className="h-sec" id="mk-past">{t("mock.past")}</h2>
      <ul className="mk-past">
        {items.map((m) => (
          <li key={m.id}>
            <button type="button" className="mk-past-item" onClick={() => nav(`/app/mock/${m.id}`)}>
              <b className="band">{fmt.band(m.overall_band)}</b>
              <span>{m.finished_at ? fmt.dateLong(m.finished_at) : ""}</span>
              <span className="subtle mk-past-crits">
                {m.bands && CRITS.map((c) => `${t(`crit.short.${c}` as Key)} ${fmt.band(m.bands![c])}`).join(" · ")}
              </span>
            </button>
            <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setDel(m.id)} aria-label={t("mock.delete")}><Trash2 /></button>
          </li>
        ))}
      </ul>
      <ConfirmDialog open={del !== null} title={t("mock.deleteTitle")} body={t("mock.deleteBody")} confirmLabel={t("mock.delete")}
        onCancel={() => setDel(null)}
        onConfirm={() => { const id = del!; setDel(null); act(async () => { await api.deleteMock(id); onChange(); toast(t("mock.deleted")); }); }} />
    </section>
  );
}

export function MockBooking() {
  const { t, fmt, errorText } = useI18n();
  const time = useSlotTime();
  const toast = useToast();
  const q = useQuery(() => api.mockSlots(), []);
  const old = useQuery(() => api.mockTests(), []);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  // back from the gateway: /app/mock?payment=success|cancelled|failed|pending
  const [params, setParams] = useSearchParams();
  const returned = params.get("payment");
  const mine = useRef<HTMLElement>(null);
  const [booked, setBooked] = useState(false);
  useEffect(() => {  // the new booking is above the picker: bring it into view
    if (booked && q.data?.mine.length) { mine.current?.scrollIntoView({ block: "center" }); setBooked(false); }
  }, [booked, q.data]);

  if (q.loading && !q.data) return <PageSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const d = q.data!;
  const days = new Map<string, MockBookings["open"]>();
  for (const s of d.open) days.set(time.day(s.starts_at), [...(days.get(time.day(s.starts_at)) ?? []), s]);
  const today = day && days.has(day) ? day : days.keys().next().value;
  const hours = today ? days.get(today)! : [];
  const pick = hours.find((s) => s.id === slot);
  const price = money(d.price, d.currency, time.locale);

  async function run(work: () => Promise<unknown>) {
    setBusy(true); setErr(null);
    if (returned) setParams({}, { replace: true });
    try { await work(); } catch (e) { setErr(e instanceof ApiError ? e : new Error()); }
    setBusy(false); setSlot(null); q.reload();
  }
  const pay = async (id: number) => window.location.assign((await api.payMockSlot(id)).redirect_url);  // the gateway's own page
  const book = () => run(async () => {
    const s = await api.bookMockSlot(pick!.id);
    if (s.status === "booked") toast(t("mock.confirmed"));
    else if (d.payments_connected) return pay(s.id);
    setBooked(true);
  });

  return (
    <div className="bk">
      <header className="bk-hero">
        <div className="bk-hero-text">
          <h1 tabIndex={-1}>{t("mock.heroTitle")}</h1>
          <p>{t("mock.heroBody", { n: d.minutes })}</p>
        </div>
        <img src="/skills/clay-speaking.webp?v=3" width={1368} height={960} alt="" decoding="async" />
      </header>

      {returned && ["success", "cancelled", "failed", "pending"].includes(returned) && (
        <div className={`alert ${returned === "success" ? "alert-success" : returned === "failed" ? "alert-error" : "alert-info"}`} role="status">
          {t((returned === "success" ? "mock.paySuccess" : `pay.${returned}`) as Key)}
        </div>
      )}
      {err !== null && <div className="alert alert-error" role="alert">{errorText(err)}</div>}

      {d.mine.length > 0 && (
        <section ref={mine} aria-labelledby="bk-mine">
          <h2 className="h-sec" id="bk-mine">{t("mock.mine")}</h2>
          <ul className="bk-list">
            {/* newest first; an old finished test has nothing left to follow */}
            {d.mine.map((s, i) => <Booking key={s.id} s={s} journey={i === 0 || s.status !== "done"} connected={d.payments_connected} onPay={() => run(() => pay(s.id))} onLetGo={() => run(() => api.releaseMockSlot(s.id))} />)}
          </ul>
        </section>
      )}

      <section aria-labelledby="bk-open">
        <h2 className="h-sec" id="bk-open">{t("mock.open")}</h2>
        {!today ? <EmptyState icon={<CalendarCheck2 />} title={t("mock.noTimes")} body={t("mock.noTimesBody")} /> : (
          <div className="bk-book">
            <div className="bk-pick">
              <div className="bk-days" role="group" aria-label={t("mock.date")}>
                {[...days].map(([name, slots]) => (
                  <button key={name} type="button" className="bk-day" aria-pressed={name === today} aria-label={name} onClick={() => { setDay(name); setSlot(null); }}>
                    <span>{time.weekday(slots[0].starts_at)}</span><b>{time.date(slots[0].starts_at)}</b><span>{time.month(slots[0].starts_at)}</span>
                  </button>
                ))}
              </div>
              <div className="bk-hours" role="group" aria-label={t("mock.hour")}>
                {hours.map((s) => <button key={s.id} type="button" className="bk-hour num" aria-pressed={s.id === slot} onClick={() => setSlot(s.id)}>{time.hour(s.starts_at)}</button>)}
              </div>
            </div>
            <aside className="bk-ticket" aria-label={t("mock.ticket")}>
              <dl>
                <div><dt>{t("mock.date")}</dt><dd>{today}</dd></div>
                <div><dt>{t("mock.hour")}</dt><dd>{pick ? time.hour(pick.starts_at) : "–"}</dd></div>
                <div><dt>{t("mock.length")}</dt><dd>{t("mock.minutes", { n: d.minutes })}</dd></div>
                <div className="bk-total"><dt>{t("mock.price")}</dt><dd>{d.credits > 0 ? t("mock.paidAlready") : price}</dd></div>
              </dl>
              <button type="button" className="btn btn-primary btn-lg btn-block" disabled={busy || !pick} onClick={book}>
                {busy && <span className="spinner" aria-hidden="true" />}
                {t(!pick ? "mock.pickHour" : d.credits > 0 || !d.payments_connected ? "mock.book" : "mock.bookPay")}
              </button>
              <p className="subtle">{t(d.credits > 0 ? "mock.confirm.credit" : d.payments_connected ? "mock.confirm.online" : "mock.confirm.manual")}</p>
            </aside>
          </div>
        )}
      </section>

      <section aria-labelledby="bk-how">
        <h2 className="h-sec" id="bk-how">{t("mock.how")}</h2>
        <ol className="bk-steps">
          {([1, 2, 3, 4] as const).map((n) => <li key={n}><b className="num">{fmt.num(n)}</b><h3>{t(`mock.step${n}` as Key)}</h3><p>{t(`mock.step${n}.body` as Key)}</p></li>)}
        </ol>
        <p className="subtle">{t("mock.privacy")}</p>
      </section>

      <OldReports items={old.data ?? []} onChange={old.reload} />
      <p className="muted">{t("mock.practiseAlone")} <Link to="/app/practice">{t("mock.practiseLink")}</Link></p>
    </div>
  );
}
