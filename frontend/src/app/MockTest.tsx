import { Check, CircleAlert, Volume2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { AutoCardsNote, SpeakingStats } from "../components/AnswerProgress";
import { NoteList } from "../components/TeacherNotes";
import { ErrorState, Meter, PageHeader, PageSkeleton } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { StickyNotes } from "../components/StickyNotes";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { speak, ttsSupported } from "../lib/speech";
import type { MockDetail } from "../lib/types";
import { MockBooking } from "./MockBooking";

/* /app/mock is booking a test with the teacher; /app/mock/:id is the report of an older, AI-marked test. */

const CRITS = ["fluency_coherence", "lexical_resource", "grammar", "pronunciation"] as const;

export function MockReport({ test }: { test: MockDetail }) {
  const { t, fmt } = useI18n();
  const f = test.feedback!;
  return (
    <div className="mk-report">
      <section className="mk-score" aria-label={t("mock.result")}>
        <div className="mk-overall">
          <span className="subtle">{t("mock.overall")}</span>
          <b className="band">{fmt.band(test.overall_band)}</b>
          <span className="subtle">{test.finished_at ? fmt.dateLong(test.finished_at) : ""}</span>
        </div>
        <ul className="mk-crits">
          {CRITS.map((c, i) => (
            <li key={c} style={{ ["--i" as string]: i }}>
              <div className="mk-crit-top"><span>{t(`crit.${c}` as Key)}</span><b className="num">{fmt.band(f.criteria[c].band)}</b></div>
              <Meter value={f.criteria[c].band} label={`${t(`crit.${c}` as Key)}: ${fmt.band(f.criteria[c].band)}`} />
              <p className="subtle">{f.criteria[c].comment}</p>
            </li>
          ))}
        </ul>
      </section>

      {!f.is_relevant && <div className="alert alert-warning"><CircleAlert aria-hidden="true" /><span>{t("result.offTopic")}</span></div>}
      {f.limitations && <div className="alert alert-info"><div className="alert-body"><b>{t("result.limitations")}</b><span>{f.limitations}</span></div></div>}

      <section className="mk-summary">
        <h2 className="h-sec">{t("mock.examiner")}</h2>
        <p>{f.examiner_summary}</p>
      </section>

      <section>
        <h2 className="h-sec">{t("mock.byPart")}</h2>
        <div className="mk-parts">
          {(["1", "2", "3"] as const).map((p) => (
            <article key={p} className={`mk-part-card part-${p}`}>
              <span className={`part-tag part-${p}`}>{t("part.short", { n: Number(p) })}</span>
              <p>{f.part_comments[p] || "—"}</p>
            </article>
          ))}
        </div>
      </section>

      {test.metrics?.total && <SpeakingStats m={test.metrics.total} />}

      <div className="two-col">
        <section>
          <h2 className="h-sec">{t("result.strengths")}</h2>
          <ul className="bullets good">{f.strengths.map((s, i) => <li key={i}><Check aria-hidden="true" />{s}</li>)}</ul>
        </section>
        <section>
          <h2 className="h-sec">{t("result.priorities")}</h2>
          <ul className="bullets fix">{f.priorities.map((s, i) => <li key={i}><CircleAlert aria-hidden="true" />{s}</li>)}</ul>
        </section>
      </div>

      {f.corrections.length > 0 && (
        <section>
          <h2 className="h-sec">{t("result.corrections")}</h2>
          <div className="corrections">
            {f.corrections.map((c, i) => (
              <div key={i} className="corr">
                <div className="corr-line"><span className="corr-k">{t("result.youSaid")}</span><p className="en"><del>{c.original}</del></p></div>
                <div className="corr-line"><span className="corr-k">{t("result.better")}</span><p className="en"><ins>{c.corrected}</ins></p></div>
                {c.explanation && <p className="corr-why">{c.explanation}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <AutoCardsNote n={f.auto_cards} />

      {f.pronunciation_issues.length > 0 && (
        <section>
          <h2 className="h-sec">{t("result.pronIssues")}</h2>
          <div className="pron-list">
            {f.pronunciation_issues.map((p, i) => (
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

      <section>
        <h2 className="h-sec">{t("mock.transcripts")}</h2>
        <div className="mk-transcripts">
          {test.questions.map((q, i) => (
            <details key={i}>
              <summary><span className={`part-tag part-${q.part}`}>{t("part.short", { n: q.part })}</span><span className="en">{q.text}</span></summary>
              <p className="your-answer en">{f.transcripts[i] || <span className="subtle">{t("mock.silent")}</span>}</p>
            </details>
          ))}
        </div>
      </section>
      <p className="result-meta">{t("mock.note")}</p>
    </div>
  );
}

export default function MockTestPage() {
  const { t } = useI18n();
  useDocumentTitle(t("mock.title"));
  const { id } = useParams();
  const notes = useQuery(() => (id ? api.teacherNotes() : Promise.resolve([])), [id]);
  const saved = useQuery(() => (id ? api.mockTest(Number(id)) : Promise.resolve(null)), [id]);

  if (id) {
    if (saved.loading && !saved.data) return <PageSkeleton />;
    if (saved.error) return <ErrorState error={saved.error} onRetry={saved.reload} />;
    const d = saved.data;
    if (!d || d.status !== "done" || !d.feedback) {
      return <ErrorState error={new ApiError(404, "not_found", t("mock.notFinished"))} />;
    }
    return (
      <>
        <PageHeader title={t("mock.reportTitle")} actions={<Link className="btn btn-secondary" to="/app/mock">{t("mock.backToTests")}</Link>} />
        <NoteList notes={(notes.data ?? []).filter((n) => n.kind === "mock" && n.item_id === d.id)} />
        <MockReport test={d} />
        <StickyNotes page={`/app/mock/${d.id}`} title={t("mock.reportTitle")} />
      </>
    );
  }

  return <MockBooking />;
}
