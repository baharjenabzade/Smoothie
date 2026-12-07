import { AlertTriangle, ArrowRight, AudioLines, Bookmark, BookmarkCheck, Check, CircleAlert, Info, Mic, Volume2 } from "lucide-react";
import { speak, ttsSupported } from "../lib/speech";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { useI18n, type Key } from "../lib/i18n";
import type { AnswerOut } from "../lib/types";
import { useToast } from "./ui";
import { CriteriaBoard } from "./CriteriaBoard";
import { AutoCardsNote, CompareCard, SpeakingStats } from "./AnswerProgress";
import { ModelHighlighter } from "./Highlighter";
import { LexicalProfilePanel } from "./LexicalProfile";
import { ShadowWithProgress } from "./Shadowing";
import { MemorableSample } from "./MemorableSample";
import { BandSelect, CheckBadge, snapBand } from "./SampleBand";

export function AnswerResult({ answer, actions, showAnswer = false, headingLevel = 2 }: {
  answer: AnswerOut; actions?: React.ReactNode; showAnswer?: boolean; headingLevel?: 2 | 3;
}) {
  const { t, fmt, topicName, lang, errorText } = useI18n();
  const toast = useToast();
  const f = answer.feedback;
  const voice = answer.input_mode === "voice";
  const H = (headingLevel === 2 ? "h2" : "h3") as "h2";
  const [saved, setSaved] = useState<Record<number, "saving" | "saved">>({});
  const [shadowing, setShadowing] = useState(false);
  const [model, setModel] = useState({ text: f.model_answer, band: f.model_band ?? answer.target_band, check: f.model_check,
    criteria: f.model_criteria, highlights: answer.highlights ?? [] });
  const [pick, setPick] = useState(snapBand(model.band));
  const [rewriting, setRewriting] = useState(false);

  async function rewrite() {
    if (model.highlights.length && !window.confirm(t("sample.clearHl"))) return;
    setRewriting(true);
    try {
      const a = await api.modelAnswer(answer.id, pick, lang);
      setModel({ text: a.feedback.model_answer, band: a.feedback.model_band ?? pick, check: a.feedback.model_check,
        criteria: a.feedback.model_criteria, highlights: [] });
      setShadowing(false);
    } catch (e) { toast(errorText(e)); }
    finally { setRewriting(false); }
  }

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
        {voice && <span className="voice-badge"><Mic aria-hidden="true" />{t("result.voiceBadge")}</span>}
        <CriteriaBoard answer={answer} />
        <p className="result-note"><Info size={13} style={{ display: "inline", verticalAlign: "-2px" }} aria-hidden="true" /> {t("result.estimateNote")} {voice ? t("result.pronNoteVoice") : t("result.pronNote")}</p>
      </section>

      {f.compare && <CompareCard c={f.compare} />}
      {voice && answer.metrics && <SpeakingStats m={answer.metrics} />}

      {!f.is_relevant && (
        <div className="alert alert-warning"><AlertTriangle aria-hidden="true" /><span>{t("result.offTopic")}</span></div>
      )}
      {f.limitations && (
        <div className="alert alert-info"><Info aria-hidden="true" /><div className="alert-body"><b>{t("result.limitations")}</b><span>{f.limitations}</span></div></div>
      )}

      {f.lexical_profile ? <LexicalProfilePanel p={f.lexical_profile} text={answer.text} label={voice ? t("result.transcript") : t("result.yourAnswer")} /> : (showAnswer || voice) && (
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

      <AutoCardsNote n={f.auto_cards} />

      {f.vocabulary_upgrades.length > 0 && (
        <section>
          <H className="h-sec" style={{ marginBottom: 4 }}>{t("result.upgrades")}</H>
          <p className="subtle upgrades-note">{t("result.upgradesNote")}</p>
          <div className="upgrades">
            {f.vocabulary_upgrades.map((u, i) => (
              <div key={i} className="upgrade">
                {u.type && <span className={`upgrade-type t-${u.type}`}>{t(`vocab.type.${u.type}` as Key)}</span>}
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

      {model.text && (
        <section className="model" aria-busy={rewriting}>
          <H className="h-sec" style={{ margin: 0 }}>{t("result.model", { band: fmt.band(model.band) })}</H>
          <p className="subtle">{t("result.modelNote")}</p>
          <div className="model-band">
            <BandSelect id={`mb-${answer.id}`} value={pick} onChange={setPick} />
            <button type="button" className="btn btn-secondary btn-sm" onClick={rewrite} disabled={rewriting}>
              {rewriting ? t("sample.rewriting") : t("sample.rewrite")}
            </button>
          </div>
          <CheckBadge check={model.check} target={model.band} criteria={model.criteria} />
          <ModelHighlighter key={model.text} answerId={answer.id} text={model.text} initial={model.highlights} />
          <div className="model-foot">
            <button type="button" className="btn btn-secondary btn-sm" aria-expanded={shadowing} onClick={() => setShadowing((v) => !v)}>
              <AudioLines />{shadowing ? t("shadow.close") : t("shadow.open")}
            </button>
            <Link className="model-all" to="/app/highlights">{t("hl.viewAll")}<ArrowRight className="flip" aria-hidden="true" /></Link>
          </div>
          {shadowing && <ShadowWithProgress text={model.text} />}
        </section>
      )}

      {answer.question.part === 2 && <MemorableSample questionId={answer.question.id} answerId={answer.id} />}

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
