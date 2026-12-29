import { ArrowRight, BookA, CheckCircle2, Layers, ListChecks, Shapes, Target } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { CompareCard } from "./AnswerProgress";
import { HelpfulAsk } from "./HelpfulAsk";
import { ModelHighlighter } from "./Highlighter";
import { UpgradeCard } from "./UpgradeCard";
import { CefrText, LexicalProfilePanel } from "./LexicalProfile";
import { useAuth } from "../lib/auth";
import { useI18n, type Key } from "../lib/i18n";
import type { WritingAnswer, WritingCriterion } from "../lib/types";
import { BandRing, Tile } from "./CriteriaBoard";

const TILES: { c: WritingCriterion; icon: typeof Target; tone: string }[] = [
  { c: "task_response", icon: Target, tone: "violet" },
  { c: "coherence_cohesion", icon: Layers, tone: "coral" },
  { c: "lexical_resource", icon: BookA, tone: "peach" },
  { c: "grammar", icon: Shapes, tone: "ink" },
];

/** The examiner's report on one writing task: bands, comments, notes per paragraph, corrections, a model answer.
 *  `studentTarget`: set when the teacher reads it; bands compare with the student's target and the model-answer highlighter is left out. */
export function WritingFeedback({ a, studentTarget }: { a: WritingAnswer; studentTarget?: number }) {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const f = a.feedback!;
  const target = studentTarget ?? user?.target_band ?? 7;
  const paras = (a.text ?? "").split(/\n\s*\n/).filter((p) => p.trim());
  const crit = (c: WritingCriterion) => t(`wcrit.${c}${c === "task_response" ? (a.task === 1 ? ".1" : ".2") : ""}` as Key);

  return (
    <div className="wfb">
      <div className="cb">
        <BandRing band={a.overall_band} target={target} label={t("writing.taskBand", { n: a.task })} />
        <ul className="cb-tiles cb-tiles-4">
          {TILES.map(({ c, icon, tone }, i) => (
            <Tile key={c} i={i} label={crit(c)} band={f.criteria[c].band} target={target} comment={f.criteria[c].comment} tone={tone} Icon={icon} />
          ))}
        </ul>
      </div>

      {f.compare && <CompareCard c={f.compare} task={a.task} />}
      {!f.is_relevant && <div className="alert alert-error">{f.limitations || t("writing.offTopic")}</div>}
      <section className="panel wfb-summary">
        <h3>{t("writing.summary")}</h3>
        <p>{f.examiner_summary}</p>
        <div className="wfb-two">
          <div><h4><CheckCircle2 aria-hidden="true" />{t("result.strengths")}</h4><ul>{f.strengths.map((s) => <li key={s}>{s}</li>)}</ul></div>
          <div><h4><ListChecks aria-hidden="true" />{t("result.priorities")}</h4><ul>{f.priorities.map((s) => <li key={s}>{s}</li>)}</ul></div>
        </div>
      </section>

      {f.lexical_profile && <div className="panel"><LexicalProfilePanel p={f.lexical_profile} /></div>}

      {paras.length > 0 && (
        <section className="panel">
          <h3>{t("writing.byParagraph")}</h3>
          <ol className="wfb-paras">
            {paras.map((p, i) => {
              const note = f.paragraph_notes.find((x) => x.paragraph === i + 1);
              return (
                <li key={i}>
                  <p className="wfb-para" dir="ltr" lang="en">{f.lexical_profile ? <CefrText text={p} words={f.lexical_profile.words} /> : p}</p>
                  {note && <p className="wfb-note">{note.comment}</p>}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {f.corrections.length > 0 && (
        <section className="panel">
          <h3>{t("result.corrections")}</h3>
          <ul className="wfb-fixes">
            {f.corrections.map((c, i) => (
              <li key={i}>
                <p dir="ltr" lang="en"><del>{c.original}</del> <ins>{c.corrected}</ins></p>
                <p className="muted">{c.explanation}</p>
                {c.natural_alternative && <p className="subtle" dir="ltr" lang="en">{c.natural_alternative}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {f.vocabulary_upgrades.length > 0 && (
        <section className="panel">
          <h3>{t("result.upgrades")}</h3>
          <div className="upgrades">
            {f.vocabulary_upgrades.map((v, i) => <UpgradeCard key={i} u={v} written />)}
          </div>
        </section>
      )}

      {studentTarget === undefined && <section className="panel wfb-model">
        <h3>{t("result.model", { band: fmt.band(8) })}</h3>
        <p className="subtle">{t("writing.modelNote")}</p>
        <ModelHighlighter answerId={a.id} text={f.model_answer} initial={a.highlights ?? []} onSave={api.saveWritingHighlights} />
        <Link className="model-all" to="/app/highlights">{t("hl.viewAll")}<ArrowRight className="flip" aria-hidden="true" /></Link>
      </section>}
      {studentTarget === undefined && <HelpfulAsk value={a.helpful} save={(v) => api.rateWriting(a.id, v)} />}
    </div>
  );
}
