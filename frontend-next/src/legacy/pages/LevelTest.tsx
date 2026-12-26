import { ArrowLeft, ArrowRight, BookOpen, Clock, Gift, ListChecks } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "../lib/navigation";
import { ErrorState, LangToggle, Logo, PageSkeleton, ThemeToggle, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { LevelResult, LevelSkill } from "../lib/types";
import "../styles/level.css";

const KEY = "smoothie.levelTest";

/** The last result and its answers, kept in this browser so a visitor's level can be saved once they sign up. */
export function savedLevelTest(): { answers: Record<string, string>; result: LevelResult } | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; }
}
export function clearSavedLevelTest() { localStorage.removeItem(KEY); }

/** Free placement test, open to visitors: 20 questions from A2 to C1, graded to a CEFR level and a rough IELTS band. */
export default function LevelTest() {
  const { t, fmt, errorText } = useI18n();
  const { user, setUser } = useAuth();
  const toast = useToast();
  useDocumentTitle(t("level.title"));
  const q = useQuery(() => api.levelTest(), []);
  const [step, setStep] = useState<number | null>(null); // null = intro or result
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<LevelResult | null>(() => savedLevelTest()?.result ?? null);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => { heading.current?.focus(); }, [step, result]);

  const qs = q.data?.questions ?? [];
  const cur = step === null ? null : qs[step];

  async function finish() {
    setBusy(true);
    try {
      const r = await api.gradeLevelTest(answers);
      localStorage.setItem(KEY, JSON.stringify({ answers, result: r }));
      setResult(r); setStep(null);
      if (user) setUser({ ...user, level_cefr: r.level });   // the server saved it on the account too
    } catch (e) { toast(errorText(e)); }
    finally { setBusy(false); }
  }

  let body;
  if (q.loading && !q.data) body = <PageSkeleton />;
  else if (q.error) body = <ErrorState error={q.error} onRetry={q.reload} />;
  else if (cur) {
    const picked = answers[cur.id];
    const last = step === qs.length - 1;
    body = (
      <div className="lt-play">
        <div className="lt-top">
          <span className="num subtle">{t("level.progress", { n: step! + 1, total: qs.length })}</span>
          <span className="lt-skill">{t(`level.skill.${cur.skill}` as Key)}</span>
        </div>
        <div className="lt-bar" aria-hidden="true"><span style={{ width: `${(step! / qs.length) * 100}%` }} /></div>
        <section className="lt-card" aria-labelledby="lt-q">
          {cur.passage && <p className="lt-passage en" lang="en">{cur.passage}</p>}
          <h1 id="lt-q" ref={heading} tabIndex={-1} className="lt-prompt en" lang="en">{cur.prompt}</h1>
          <div className="lt-options" role="radiogroup" aria-labelledby="lt-q">
            {cur.options.map((o) => (
              <button key={o} type="button" role="radio" aria-checked={picked === o} lang="en"
                      className={`lt-option en ${picked === o ? "is-on" : ""}`}
                      onClick={() => setAnswers({ ...answers, [cur.id]: o })}>{o}</button>
            ))}
          </div>
          <div className="lt-nav">
            <button type="button" className="btn btn-quiet" disabled={step === 0} onClick={() => setStep(step! - 1)}>
              <ArrowLeft className="flip" aria-hidden="true" />{t("level.back")}
            </button>
            {last ? (
              <button type="button" className="btn btn-primary" disabled={!picked || busy} onClick={finish}>{t("level.finish")}</button>
            ) : (
              <button type="button" className="btn btn-primary" disabled={!picked} onClick={() => setStep(step! + 1)}>
                {t("level.next")}<ArrowRight className="flip" aria-hidden="true" />
              </button>
            )}
          </div>
          <button type="button" className="lt-skip subtle" onClick={() => last ? finish() : setStep(step! + 1)}>{t("level.dontKnow")}</button>
        </section>
      </div>
    );
  } else if (result) {
    body = (
      <section className="lt-result" aria-labelledby="lt-r">
        <span className="subtle">{t("level.yourLevel")}</span>
        <h1 id="lt-r" ref={heading} tabIndex={-1} className="lt-level">{result.level}</h1>
        <p className="lt-name">{t(`cefr.${result.level}` as Key)}</p>
        <p className="lt-band">{t("level.band", { low: fmt.band(result.band_low), high: fmt.band(result.band_high) })}</p>
        <ul className="lt-skills">
          {(Object.keys(result.skills) as LevelSkill[]).map((s) => (
            <li key={s}>
              <span>{t(`level.skill.${s}` as Key)}</span>
              <span className="lt-skill-bar" aria-hidden="true"><i style={{ width: `${(result.skills[s].correct / result.skills[s].total) * 100}%` }} /></span>
              <span className="num">{t("level.score", { n: result.skills[s].correct, total: result.skills[s].total })}</span>
            </li>
          ))}
        </ul>
        <p className="subtle lt-note">{t("level.note")}</p>
        <div className="row" style={{ justifyContent: "center" }}>
          {user ? <Link className="btn btn-primary btn-lg" to="/app">{t("level.toApp")}</Link>
            : <Link className="btn btn-primary btn-lg" to="/register">{t("level.signup")}</Link>}
          <button type="button" className="btn btn-secondary btn-lg" onClick={() => { setAnswers({}); setResult(null); setStep(0); }}>{t("level.retake")}</button>
        </div>
        {!user && <p className="subtle">{t("level.signupKeep")}</p>}
        {user && result.saved && <p className="subtle">{t("level.saved")}</p>}
      </section>
    );
  } else {
    body = (
      <section className="lt-intro" aria-labelledby="lt-h">
        <h1 id="lt-h" ref={heading} tabIndex={-1}>{t("level.title")}</h1>
        <p className="muted">{t("level.sub")}</p>
        <ul className="lt-facts">
          <li><ListChecks aria-hidden="true" />{t("level.fact1", { n: qs.length })}</li>
          <li><Clock aria-hidden="true" />{t("level.fact2")}</li>
          <li><BookOpen aria-hidden="true" />{t("level.fact3")}</li>
          <li><Gift aria-hidden="true" />{t("level.fact4")}</li>
        </ul>
        <button type="button" className="btn btn-primary btn-lg" onClick={() => setStep(0)}>{t("level.start")}</button>
      </section>
    );
  }

  return (
    <div className="lt-page">
      <header className="lt-header">
        <Logo size={28} />
        <div className="row"><LangToggle compact /><ThemeToggle /></div>
      </header>
      <main id="main" className="lt-main">{body}</main>
    </div>
  );
}
