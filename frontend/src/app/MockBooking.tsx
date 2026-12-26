import { CalendarCheck2, Download, Send, Trash2, Video } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { TELEGRAM_URL } from "../components/OnlineClasses";
import { ConfirmDialog, EmptyState, ErrorState, PageSkeleton, useAct, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { money } from "../lib/format";
import { useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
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
    hour: f({ hour: "2-digit", minute: "2-digit" }),
    full: f({ weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }),
  };
}

function Booking({ s, connected, onPay, onLetGo }: { s: MockSlot; connected: boolean; onPay: () => void; onLetGo: () => void }) {
  const { t, fmt } = useI18n();
  const time = useSlotTime();
  return (
    <li className={`bk-mine is-${s.status}`}>
      <div className="bk-mine-text">
        <span className="badge">{t(`mock.state.${s.status}` as Key)}</span>
        <b>{time.full(s.starts_at)}</b>
        <p className="subtle">
          {s.status === "held" ? t(connected ? "mock.held.online" : "mock.held.manual", { time: time.full(s.held_until!) })
            : s.status === "done" ? t("mock.done.body") : t(s.link ? "mock.booked.link" : "mock.booked.noLink")}
        </p>
      </div>
      {s.status === "done" && s.bands && (
        <dl className="bk-bands">
          {(["overall", ...CRITS] as const).map((k) => (
            <div key={k}><dt>{t(k === "overall" ? "mock.overall" : `crit.short.${k}` as Key)}</dt><dd className="band">{fmt.band(s.bands![k])}</dd></div>
          ))}
        </dl>
      )}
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
    <section className="section-gap" aria-labelledby="mk-past">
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
  const [pick, setPick] = useState<MockBookings["open"][number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  // back from the gateway: /app/mock?payment=success|cancelled|failed|pending
  const [params, setParams] = useSearchParams();
  const returned = params.get("payment");

  if (q.loading && !q.data) return <PageSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const d = q.data!;
  const price = money(d.price, d.currency, time.locale);
  const days = new Map<string, MockBookings["open"]>();
  for (const s of d.open) days.set(time.day(s.starts_at), [...(days.get(time.day(s.starts_at)) ?? []), s]);

  async function run(work: () => Promise<unknown>) {
    setBusy(true); setErr(null);
    if (returned) setParams({}, { replace: true });
    try { await work(); } catch (e) { setErr(e instanceof ApiError ? e : new Error()); }
    setBusy(false); setPick(null); q.reload();
  }
  const pay = async (id: number) => window.location.assign((await api.payMockSlot(id)).redirect_url);  // the gateway's own page
  const book = () => run(async () => {
    const s = await api.bookMockSlot(pick!.id);
    if (s.status === "booked") toast(t("mock.confirmed"));
    else if (d.payments_connected) await pay(s.id);
  });

  return (
    <>
      {returned && ["success", "cancelled", "failed", "pending"].includes(returned) && (
        <div className={`alert ${returned === "success" ? "alert-success" : returned === "failed" ? "alert-error" : "alert-info"} bk-alert`} role="status">
          {t((returned === "success" ? "mock.paySuccess" : `pay.${returned}`) as Key)}
        </div>
      )}
      {err !== null && <div className="alert alert-error bk-alert" role="alert">{errorText(err)}</div>}

      <section className="mk-hero">
        <div className="mk-hero-copy">
          <h2>{t("mock.heroTitle")}</h2>
          <p className="muted">{t("mock.heroBody", { n: d.minutes })}</p>
          <ol className="bk-steps">
            {([1, 2, 3] as const).map((n) => <li key={n}><b className="num">{fmt.num(n)}</b><span>{t(`mock.step${n}` as Key)}</span></li>)}
          </ol>
        </div>
        <div className="mk-hero-cta">
          <p className="bk-price"><b>{price}</b><span className="subtle">{t("mock.perTest", { n: d.minutes })}</span></p>
          {d.credits > 0 && <p className="alert alert-success">{t("mock.credit", { n: d.credits })}</p>}
          <p className="subtle">{t("mock.privacy")}</p>
        </div>
      </section>

      {d.mine.length > 0 && (
        <section className="section-gap" aria-labelledby="bk-mine">
          <h2 className="h-sec" id="bk-mine">{t("mock.mine")}</h2>
          <ul className="bk-list">
            {d.mine.map((s) => <Booking key={s.id} s={s} connected={d.payments_connected} onPay={() => run(() => pay(s.id))} onLetGo={() => run(() => api.releaseMockSlot(s.id))} />)}
          </ul>
        </section>
      )}

      <section className="section-gap" aria-labelledby="bk-open">
        <h2 className="h-sec" id="bk-open">{t("mock.open")}</h2>
        {days.size === 0 ? <EmptyState icon={<CalendarCheck2 />} title={t("mock.noTimes")} body={t("mock.noTimesBody")} /> : (
          <div className="bk-days">
            {[...days].map(([day, slots]) => (
              <div key={day} className="bk-day">
                <h3>{day}</h3>
                <div className="row">
                  {slots.map((s) => <button key={s.id} type="button" className="btn btn-secondary" disabled={busy} onClick={() => setPick(s)}>{time.hour(s.starts_at)}</button>)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <OldReports items={old.data ?? []} onChange={old.reload} />
      <p className="muted section-gap">{t("mock.practiseAlone")} <Link to="/app/practice">{t("mock.practiseLink")}</Link></p>

      <ConfirmDialog open={pick !== null} danger={false} busy={busy} title={pick ? time.full(pick.starts_at) : ""}
        body={d.credits > 0 ? t("mock.confirm.credit") : t(d.payments_connected ? "mock.confirm.online" : "mock.confirm.manual", { price })}
        confirmLabel={t(d.credits > 0 || !d.payments_connected ? "mock.book" : "mock.bookPay")} onCancel={() => setPick(null)} onConfirm={book} />
    </>
  );
}
