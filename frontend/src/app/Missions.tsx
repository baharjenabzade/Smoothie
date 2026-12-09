import { CheckCircle2, Copy, Download, Gift, Ticket } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog, ErrorState, Meter, PageHeader, PageSkeleton, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { Mission } from "../lib/types";

const GO: Record<string, string> = {
  daily_answer: "/app/practice", daily_words: "/app/vocabulary", daily_listen: "/app/stories", daily_lookup: "/app/vocabulary",
  weekly_answers: "/app/practice", weekly_parts: "/app/practice", weekly_voice: "/app/practice", weekly_community: "/app/clubs",
  once_story: "/app/stories?tab=mine&new=1", once_group: "/app/library?tab=groups", once_club: "/app/clubs",
};

export default function Missions() {
  const { t, fmt, errorText } = useI18n();
  const toast = useToast();
  useDocumentTitle(t("missions.title"));
  const q = useQuery(() => api.missions(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [redeemPct, setRedeemPct] = useState<number | null>(null);

  if (q.loading && !q.data) return <PageSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const d = q.data!;
  const link = `${window.location.origin}/register?ref=${d.referral_code}`;

  async function claim(fn: () => Promise<{ points: number; balance: number }>, key: string) {
    setBusy(key);
    try { const r = await fn(); toast(t("missions.claimedToast", { n: r.points })); q.reload(); }
    catch (e) { toast(errorText(e)); }
    finally { setBusy(null); }
  }
  async function redeem() {
    if (redeemPct === null) return;
    setBusy("redeem");
    try { const r = await api.redeem(redeemPct); toast(t("missions.redeemedToast", { code: r.code })); q.reload(); }
    catch (e) { toast(errorText(e)); }
    finally { setBusy(null); setRedeemPct(null); }
  }

  const group = (period: Mission["period"]) => d.missions.filter((m) => m.period === period);
  const MissionRow = ({ m }: { m: Mission }) => {
    const complete = m.progress >= m.target;
    return (
      <li className={`mission ${m.claimed ? "is-claimed" : complete ? "is-ready" : ""}`}>
        <div className="mission-main">
          <span className="mission-title">{t(`missions.m.${m.key}` as Key)}</span>
          <div className="mission-progress">
            <Meter value={m.progress} max={m.target} />
            <span className="num subtle">{t("missions.progress", { done: m.progress, target: m.target })}</span>
          </div>
        </div>
        <span className="mission-pts num">{t("missions.pts", { n: m.points })}</span>
        {m.claimed ? <span className="badge-done"><CheckCircle2 aria-hidden="true" />{t("missions.claimed")}</span>
          : complete ? <button type="button" className="btn btn-primary btn-sm" disabled={busy === m.key} onClick={() => claim(() => api.claimMission(m.key), m.key)}>{t("missions.claim", { n: m.points })}</button>
          : <Link className="btn btn-secondary btn-sm" to={GO[m.key] ?? "/app"}>{t("missions.go")}</Link>}
      </li>
    );
  };

  const inviter = 100, friend = 50;
  const cost = d.rewards.find((r) => r.percent === redeemPct)?.points ?? 0;

  return (
    <>
      <PageHeader title={t("missions.title")} sub={t("missions.sub")} />
      <div className="missions-top">
        <section className="points-card" aria-label={t("missions.balance")}>
          <span>{t("missions.balance")}</span>
          <b className="num">{fmt.num(d.balance)}</b>
        </section>
        <section className="invite">
          <h2 className="h-sec" style={{ margin: 0 }}><Gift aria-hidden="true" />{t("missions.invite")}</h2>
          <p className="muted">{t("missions.inviteBody", { inviter, friend })}</p>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input className="input en" readOnly value={link} aria-label={t("missions.invite")} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn btn-primary" onClick={() => navigator.clipboard?.writeText(link).then(() => toast(t("missions.linkCopied")))}><Copy />{t("missions.copyLink")}</button>
          </div>
          <InviteQr link={link} />
          {d.referrals.length > 0 && (
            <ul className="ref-list">
              {d.referrals.map((r) => (
                <li key={r.ref}>
                  <span>{r.kind === "welcome" ? (r.ready ? t("missions.welcome") : t("missions.welcomeWaiting"))
                    : r.ready ? t("missions.friendReady", { name: r.friend ?? "" }) : t("missions.friendWaiting", { name: r.friend ?? "" })}</span>
                  {r.claimed ? <span className="badge-done"><CheckCircle2 aria-hidden="true" />{t("missions.claimed")}</span>
                    : r.ready && <button type="button" className="btn btn-primary btn-sm" disabled={busy === r.ref} onClick={() => claim(() => api.claimReferral(r.ref), r.ref)}>{t("missions.claim", { n: r.points })}</button>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mission-groups">
        {(["daily", "weekly", "once"] as const).map((p) => (
          <section key={p} aria-labelledby={`mg-${p}`}>
            <h2 className="h-sec" id={`mg-${p}`}>{t(`missions.${p}` as Key)}</h2>
            <ul className="missions">{group(p).map((m) => <MissionRow key={m.key} m={m} />)}</ul>
          </section>
        ))}
      </div>

      <section className="section-gap" aria-labelledby="rw-h">
        <h2 className="h-sec" id="rw-h">{t("missions.rewards")}</h2>
        <div className="rewards">
          {d.rewards.map((r) => {
            const enough = d.balance >= r.points;
            return (
              <div key={r.percent} className={`reward ${enough ? "is-ready" : ""}`}>
                <Ticket aria-hidden="true" />
                <b>{t("missions.rewardOff", { n: r.percent })}</b>
                <span className="subtle">{t("missions.pts", { n: r.points })}</span>
                {enough ? <button type="button" className="btn btn-primary btn-sm" onClick={() => setRedeemPct(r.percent)}>{t("missions.redeem", { n: r.points })}</button>
                  : <span className="subtle">{t("missions.needMore", { n: r.points - d.balance })}</span>}
              </div>
            );
          })}
        </div>
        <h3 style={{ fontFamily: "var(--font-ui)", fontSize: "var(--fs-md)", fontWeight: 620, margin: "24px 0 8px" }}>{t("missions.codes")}</h3>
        {d.codes.length === 0 ? <p className="subtle">{t("missions.noCodes")}</p> : (
          <ul className="codes">
            {d.codes.map((c) => (
              <li key={c.code} className={c.used ? "is-used" : ""}>
                <code className="en">{c.code}</code>
                <span>{t("missions.rewardOff", { n: c.percent })}</span>
                <span className="subtle">{c.used ? t("missions.codeUsed") : t("missions.codeExpires", { date: fmt.dateShort(c.expires_at) })}</span>
                {!c.used && <Link to="/app/plans" className="btn btn-quiet btn-sm">{t("missions.codeUse")}</Link>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog open={redeemPct !== null} danger={false} busy={busy === "redeem"}
        title={t("missions.redeemTitle", { pts: cost })} body={t("missions.redeemBody", { pct: redeemPct ?? 0 })}
        confirmLabel={t("missions.redeem", { n: cost })} onCancel={() => setRedeemPct(null)} onConfirm={redeem} />
    </>
  );
}

/** Scan-to-join code for the invite link, drawn in the page's ink so it follows the theme, plus a PNG download. */
function InviteQr({ link }: { link: string }) {
  const { t } = useI18n();
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let alive = true;
    import("qrcode").then((QR) => QR.toString(link, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#231f42", light: "#ffffff" } }))
      .then((s) => { if (alive) setSvg(s); }).catch(() => {});
    return () => { alive = false; };
  }, [link]);
  async function download() {
    const QR = await import("qrcode");
    const a = document.createElement("a");
    a.href = await QR.toDataURL(link, { width: 720, margin: 2, errorCorrectionLevel: "M", color: { dark: "#231f42", light: "#ffffff" } });
    a.download = "smoothie-invite-qr.png";
    a.click();
  }
  return (
    <div className="invite-qr">
      {/* the code stays dark-on-white in both themes: phone cameras read that most reliably */}
      <div className="invite-qr-code" role="img" aria-label={t("missions.qrAlt")} dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="invite-qr-text">
        <b>{t("missions.qrTitle")}</b>
        <p className="muted">{t("missions.qrBody")}</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={download} disabled={!svg}><Download aria-hidden="true" />{t("missions.qrDownload")}</button>
      </div>
    </div>
  );
}
