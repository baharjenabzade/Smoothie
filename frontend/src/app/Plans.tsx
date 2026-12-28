import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { ErrorState, Meter, PageSkeleton } from "../components/ui";
import { api, ApiError, type Upgrade } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { Checkout, QuotaKind } from "../lib/types";
import { money } from "../lib/format";

const QUOTA_LABEL: Record<QuotaKind, Key> = {
  text_evaluation: "plans.f.text", voice_evaluation: "plans.f.voice", story_adapt: "plans.f.adapt", sample_answer: "plans.f.samples",
  vocab_generate: "plans.f.vocab", dictionary_ai: "plans.f.dict", writing_evaluation: "plans.f.writing",
};

export default function Plans() {
  const { t, fmt, lang, errorText } = useI18n();
  useDocumentTitle(t("plans.title"));
  const b = useQuery(() => api.billing(), []);
  const [months, setMonths] = useState(12);
  const [code, setCode] = useState("");
  const [codeErr, setCodeErr] = useState<string | null>(null);
  const [quote, setQuote] = useState<Checkout | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const locale = lang === "fa" ? "fa-IR" : "en-GB";
  // back from the gateway: /app/plans?payment=success|cancelled|failed|pending
  const [params, setParams] = useSearchParams();
  const why = (useLocation().state as { why?: Upgrade } | null)?.why;  // sent here by a limit
  const returned = params.get("payment") as "success" | "cancelled" | "failed" | "pending" | null;

  if (b.loading && !b.data) return <PageSkeleton />;
  if (b.error) return <ErrorState error={b.error} onRetry={b.reload} />;
  const d = b.data!;
  const premium = d.plan === "premium";
  const periods = d.prices.periods;
  const canBuy = !d.open_beta && (!premium || !!d.premium_until);  // time-limited Premium can be extended
  const limits = d.limits;

  async function pay() {
    setBusy(true); setCodeErr(null); setErr(null);
    try {
      const q = quote ?? await api.checkout(months, code.trim() || undefined);
      setQuote(q);
      if (!q.payments_connected) { setBusy(false); return; }
      const { redirect_url } = await api.pay(months, code.trim() || undefined);
      window.location.assign(redirect_url);  // to the gateway's own page; it sends the learner back to the callback
      return;
    } catch (x) {
      if (x instanceof ApiError && x.code === "invalid_code") setCodeErr(t("error.invalid_code"));
      else setErr(x);
    }
    setBusy(false);
  }

  async function price(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true); setCodeErr(null); setErr(null);
    try { setQuote(await api.checkout(months, code.trim() || undefined)); }
    catch (x) {
      if (x instanceof ApiError && x.code === "invalid_code") setCodeErr(t("error.invalid_code"));
      else setErr(x);
    } finally { setBusy(false); }
  }

  return (
    <>
      <header className="pic-hero hist-hero plan-hero">
        <div className="pic-hero-text">
          <h1>{t("plans.title")}</h1>
          <p>{t(d.open_beta ? "plans.beta" : "plans.sub")}</p>
        </div>
        <img src="/hero/plans.webp" width={1740} height={1004} alt="" decoding="async" />
      </header>
      {why && !premium && !returned && <div className="alert alert-info" role="status" style={{ marginBottom: 20 }}>{t(why === "premium_required" ? "sim.lockedBody" : "error.quota_reached")}</div>}
      {returned && (
        <div className={`alert ${returned === "success" ? "alert-success" : returned === "cancelled" ? "alert-info" : "alert-error"}`} role="status" style={{ marginBottom: 20 }}>
          <div className="alert-body">
            <span>{t(`pay.${returned}` as Key)}</span>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setParams({}, { replace: true })}>{t("action.close")}</button>
          </div>
        </div>
      )}

      {/* light colours in both themes, like the other pastel panels */}
      <div className="plans" data-theme="light">
        <section className={`plan-panel is-premium ${canBuy ? "can-buy" : ""}`} aria-labelledby="prem-h">
          <div className="plan-top">
            <h2 id="prem-h">{t("plan.premium")}</h2>
            {premium && <span className="plan-badge">{t("plans.active")}</span>}
          </div>
          <fieldset className="periods">
            <legend className="sr-only">{t("plans.length")}</legend>
            {periods.map((p) => {
              const save = Math.round((1 - p.price / (periods[0].price * p.months)) * 100);
              const Tile = canBuy ? "label" : "div";  // nothing to choose while Premium can't be bought
              return (
                <Tile key={p.months} className="period">
                  {canBuy && <input className="sr-only" type="radio" name="months" checked={months === p.months} onChange={() => { setMonths(p.months); setQuote(null); }} />}
                  <span className="period-name">{p.months === 1 ? t("plans.oneMonth") : t("plans.months", { n: p.months })}</span>
                  <b>{money(p.price, d.prices.currency, locale)}</b>
                  {p.months > 1 && <span className="period-per">{fmt.num(Math.round(p.price / p.months / 100) * 100)} {t("plans.perMonth")}</span>}
                  {save > 0 && <span className="save">{t("plans.save", { n: save })}</span>}
                </Tile>
              );
            })}
          </fieldset>
          <div className="plan-buy">
            <ul className="plan-list">
              <li><Check aria-hidden="true" />{t("plans.f.unlimited")}</li>
              <li><Check aria-hidden="true" />{t("plans.f.unlimitedAI")}</li>
              {d.premium_until && premium && <li><Check aria-hidden="true" />{t("plans.activeUntil", { date: fmt.dateLong(d.premium_until) })}{canBuy && <> · {t("plans.extend")}</>}</li>}
            </ul>
            {canBuy && (
              <form className="checkout" onSubmit={price} noValidate>
                <label className="label" htmlFor="code">{t("plans.code")}</label>
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  <input id="code" className="input en" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setQuote(null); }}
                    placeholder="SMOOTH-XXXXXX" aria-invalid={!!codeErr} maxLength={24} />
                  <button type="submit" className="btn btn-secondary" disabled={busy}>{t("plans.apply")}</button>
                </div>
                {codeErr && <span className="error" role="alert" style={{ color: "var(--danger)", fontSize: 13 }}>{codeErr}</span>}
                {err !== null && <div className="alert alert-error">{errorText(err)}</div>}
                {quote && (
                  <dl className="quote">
                    <div><dt>{t("plans.price")}</dt><dd>{money(quote.price, quote.currency, locale)}</dd></div>
                    {quote.discount_percent > 0 && <div><dt>{t("plans.discount", { n: quote.discount_percent })}</dt><dd>−{money(quote.price - quote.total, quote.currency, locale)}</dd></div>}
                    <div className="quote-total"><dt>{t("plans.total")}</dt><dd>{money(quote.total, quote.currency, locale)}</dd></div>
                  </dl>
                )}
                <button type="button" className="btn btn-primary btn-lg btn-block" disabled={busy} onClick={pay}>
                  {busy && <span className="spinner" aria-hidden="true" />}{t("plans.checkout")}
                </button>
                {d.payments_connected && <p className="subtle pay-note">{t("pay.via")}</p>}
                {quote && !quote.payments_connected && <p className="alert alert-info">{t("plans.notConnected")}</p>}
              </form>
            )}
          </div>
        </section>

        <section className="plan-panel is-free" aria-labelledby="free-h">
          <div className="plan-top">
            <h2 id="free-h">{t("plan.free")}</h2>
            {!premium && <span className="plan-badge">{t("plans.current")}</span>}
          </div>
          <ul className="plan-limits">
            {(Object.keys(QUOTA_LABEL) as QuotaKind[]).map((k) => {
              const used = Math.min(d.usage[k], limits[k]);
              return (
                <li key={k}>
                  {t(QUOTA_LABEL[k], { n: limits[k] })}
                  {!premium && <><small>{t("plans.usage")}: {fmt.num(used)} / {fmt.num(limits[k])}</small><Meter value={used} max={limits[k]} /></>}
                </li>
              );
            })}
          </ul>
          <p>{t("plans.f.always")}</p>
        </section>
      </div>
    </>
  );
}
