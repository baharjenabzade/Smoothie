import { CheckCircle2, Copy, Download, Gift, Gamepad2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Illo } from "../components/Illustrations";
import { ErrorState, PageHeader, PageSkeleton, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Board } from "./VocabQuiz";


export default function Missions() {
  const { t, fmt, errorText } = useI18n();
  const toast = useToast();
  useDocumentTitle(t("missions.title"));
  const q = useQuery(() => api.missions(), []);
  const [busy, setBusy] = useState<string | null>(null);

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
  const inviter = 100, friend = 50;
  return (
    <>
      <PageHeader art="target" title={t("missions.title")} sub={t("missions.sub")} />
      <div className="missions-top">
        <section className="points-card" aria-label={t("missions.balance")}>
          <Illo name="rocket" size={92} />
          <span>{t("missions.balance")}</span>
          <b className="num">{fmt.num(d.balance)}</b>
          {d.ai_credits > 0 && <span>{t("missions.creditsHave", { n: d.ai_credits })}</span>}
        </section>
        <section className="invite">
          <h2 className="h-sec" style={{ margin: 0 }}><Gift aria-hidden="true" />{t("missions.invite")}</h2>
          <p className="muted">{t("missions.inviteBody", { inviter, friend })}</p>
          <div className="invite-link">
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

      <GamesSection />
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


function GamesSection() {
  const { t, fmt } = useI18n();
  const q = useQuery(() => api.vocabQuiz(), []);
  const d = q.data;
  const a = d?.attempt;
  return (
    <section className="section-gap" aria-labelledby="games-h">
      <h2 className="h-sec" id="games-h"><Gamepad2 aria-hidden="true" />{t("games.title")}</h2>
      <article className="game-card">
        <div className="game-main">
          <span className="game-tag">{t("games.quiz.tag")}</span>
          <h3 className="game-title">{t("games.quiz.title")}</h3>
          <p className="muted">{t("games.quiz.card")}</p>
          {d && (
            <p className="subtle">
              {a?.finished ? t("games.quiz.cardDone", { score: fmt.num(a.score), rank: a.rank ?? "–", players: d.players })
                : t("games.quiz.ends", { when: fmt.relative(d.ends_at) })}
            </p>
          )}
          <Link className={`btn ${a?.finished ? "btn-secondary" : "btn-primary"}`} to="/app/missions/vocab-quiz">
            {a?.finished ? t("games.quiz.seeBoard") : a && a.answered > 0 ? t("games.quiz.resume", { n: a.answered + 1 }) : t("games.quiz.play")}
          </Link>
        </div>
        {d && d.leaderboard.length > 0 && (
          <div className="game-board">
            <span className="subtle">{t("games.quiz.board")}</span>
            <Board rows={d.leaderboard.slice(0, 5)} />
          </div>
        )}
      </article>
    </section>
  );
}
