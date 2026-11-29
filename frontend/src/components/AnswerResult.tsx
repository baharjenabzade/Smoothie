import { AlertTriangle, Bookmark, BookmarkCheck, Check, CircleAlert, Info, Mic, Volume2 } from "lucide-react";
import { speak, ttsSupported } from "../lib/speech";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { useI18n, type Key } from "../lib/i18n";
import type { AnswerOut, Criterion } from "../lib/types";
import { Meter, useToast } from "./ui";

const CRITS: Criterion[] = ["fluency_coherence", "lexical_resource", "grammar"];

export function AnswerResult({ answer, actions, showAnswer = false, headingLevel = 2 }: {
  answer: AnswerOut; actions?: React.ReactNode; showAnswer?: boolean; headingLevel?: 2 | 3;
}) {
  const { t, fmt, topicName } = useI18n();
  const toast = useToast();
  const f = answer.feedback;
  const voice = answer.input_mode === "voice";
  const pron = f.criteria.pronunciation;
  const H = (headingLevel === 2 ? "h2" : "h3") as "h2";
  const [saved, setSaved] = useState<Record<number, "saving" | "saved">>({});

  async function saveUpgrade(i: number) {
    const u = f.vocabulary_upgrades[i];
    setSaved((s) => ({ ...s, [i]: "saving" }));
    try {
      await api.addVocab({
        term: u.upgrade, type: (u.type as never) || "word", meaning: u.meaning, example: u.example,
        topic: answer.question.topics[0] ? topicName(answer.question.topics[0]) : "", source: "suggestion",
      });
      setSaved((s) => ({ ...s, [i]: "saved" }));
      toast(t("result.savedWord"));
    } catch (e) {
      if (e instanceof ApiError && e.code === "duplicate_term") setSaved((s) => ({ ...s, [i]: "saved" }));
      else { setSaved((s) => { const n = { ...s }; delete n[i]; return n; }); toast(t("error.generic")); }
    }
  }

  return (
    <div className="result lookup-scope">
      <section className="result-head" aria-label={t("result.title")}>
        <div className="result-band">
          {voice && <span className="voice-badge"><Mic aria-hidden="true" />{t("result.voiceBadge")}</span>}
          <span className="subtle">{t("band.aiEstimate")}</span>
          <span className="band">{fmt.band(answer.overall_band)}</span>
          <span className="subtle">{t("band.target")} {fmt.band(answer.target_band)}</span>
        </div>
        <ul className="crit-list">
          {CRITS.map((c) => (
            <li key={c} className="crit">
              <div className="crit-top"><span>{t(`crit.${c}` as Key)}</span><b>{fmt.band(f.criteria[c].band)}</b></div>
              <Meter value={f.criteria[c].band} label={`${t(`crit.${c}` as Key)} ${fmt.band(f.criteria[c].band)}`} />
              {f.criteria[c].comment && <p>{f.criteria[c].comment}</p>}
            </li>
          ))}
          {pron.assessed ? (
            <li className="crit">
              <div className="crit-top"><span>{t("crit.pronunciation")}</span><b>{fmt.band(pron.band)}</b></div>
              <Meter value={pron.band} label={`${t("crit.pronunciation")} ${fmt.band(pron.band)}`} />
              {pron.comment && <p>{pron.comment}</p>}
            </li>
          ) : (
            <li className="crit is-off">
              <div className="crit-top"><span>{t("crit.pronunciation")}</span><span className="subtle">{t("crit.notAssessed")}</span></div>
            </li>
          )}
        </ul>
        <p className="result-note"><Info size={13} style={{ display: "inline", verticalAlign: "-2px" }} aria-hidden="true" /> {t("result.estimateNote")} {voice ? t("result.pronNoteVoice") : t("result.pronNote")}</p>
      </section>

      {!f.is_relevant && (
        <div className="alert alert-warning"><AlertTriangle aria-hidden="true" /><span>{t("result.offTopic")}</span></div>
      )}
      {f.limitations && (
        <div className="alert alert-info"><Info aria-hidden="true" /><div className="alert-body"><b>{t("result.limitations")}</b><span>{f.limitations}</span></div></div>
      )}

      {(showAnswer || voice) && (
        <section className="stack" style={{ gap: 8 }}>
          <H className="h-sec" style={{ margin: 0 }}>{voice ? t("result.transcript") : t("result.yourAnswer")}</H>
          <p className="your-answer en">{answer.text}</p>
        </section>
      )}

      {voice && (f.pronunciation_issues?.length ?? 0) > 0 && (
        <section>
          <H className="h-sec">{t("result.pronIssues")}</H>
          <div className="pron-list">
            {f.pronunciation_issues!.map((p, i) => (
              <div key={i} className="pron-item">
                <b className="en">{p.word}
                  {ttsSupported() && <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => speak(p.word, { rate: 0.8 })} aria-label={`${t("dict.playDevice")}: ${p.word}`}><Volume2 /></button>}
                </b>
                <div><p>{p.issue}</p><p className="subtle">{p.tip}</p></div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="two-col">
        <section>
          <H className="h-sec">{t("result.strengths")}</H>
          <ul className="bullets good">{f.strengths.map((s, i) => <li key={i}><Check aria-hidden="true" />{s}</li>)}</ul>
        </section>
        <section>
          <H className="h-sec">{t("result.priorities")}</H>
          <ul className="bullets fix">{f.priorities.map((s, i) => <li key={i}><CircleAlert aria-hidden="true" />{s}</li>)}</ul>
        </section>
      </div>

      <section>
        <H className="h-sec">{t("result.corrections")}</H>
        {f.corrections.length === 0 ? <p className="muted">{t("result.corrections.none")}</p> : (
          <div className="corrections">
            {f.corrections.map((c, i) => (
              <div key={i} className="corr">
                <div className="corr-line"><span className="corr-k">{t("result.youSaid")}</span><p className="en"><del>{c.original}</del></p></div>
                <div className="corr-line"><span className="corr-k">{t("result.better")}</span><p className="en"><ins>{c.corrected}</ins></p></div>
                {c.natural_alternative && c.natural_alternative !== c.corrected && (
                  <div className="corr-line"><span className="corr-k">{t("result.natural")}</span><p className="en">{c.natural_alternative}</p></div>
                )}
                {c.explanation && <p className="corr-why">{c.explanation}</p>}
              </div>
            ))}
          </div>
        )}
      </section>

      {f.vocabulary_upgrades.length > 0 && (
        <section>
          <H className="h-sec">{t("result.upgrades")}</H>
          <div className="upgrades">
            {f.vocabulary_upgrades.map((u, i) => (
              <div key={i} className="upgrade">
                <div className="upgrade-term en"><span className="was">{u.original}</span><b>{u.upgrade}</b></div>
                {u.meaning && <p>{u.meaning}</p>}
                {u.example && <p className="en"><i>{u.example}</i></p>}
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => saveUpgrade(i)} disabled={!!saved[i]}
                  aria-label={`${saved[i] === "saved" ? t("result.savedWord") : t("result.saveWord")}: ${u.upgrade}`}>
                  {saved[i] === "saved" ? <BookmarkCheck /> : <Bookmark />}
                  {saved[i] === "saved" ? t("result.savedWord") : t("result.saveWord")}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {f.model_answer && (
        <section className="model">
          <H className="h-sec" style={{ margin: 0 }}>{t("result.model", { band: fmt.band(answer.target_band) })}</H>
          <p className="en">{f.model_answer}</p>
          <p className="subtle">{t("result.modelNote")}</p>
        </section>
      )}

      {f.follow_up_questions.length > 0 && (
        <section>
          <H className="h-sec">{t("result.followUps")}</H>
          <div className="followups">
            {f.follow_up_questions.map((q, i) => <div key={i} className="followup en">{q}</div>)}
          </div>
        </section>
      )}

      <div className="result-actions">
        {actions}
        {answer.question.part === 2 && (
          <Link className="btn btn-secondary" to={`/app/stories?new=1&from_answer=${answer.id}`}>{t("result.saveStory")}</Link>
        )}
      </div>
      {(f.references?.length ?? 0) > 0 && (
        <p className="result-meta">{t("result.references", { titles: f.references!.map((r) => r.title).join(", ") })}</p>
      )}
      <p className="result-meta">{t("result.meta", { date: fmt.dateTime(answer.created_at), model: answer.model })}</p>
    </div>
  );
}
