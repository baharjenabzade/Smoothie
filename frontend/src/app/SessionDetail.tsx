import { ArrowLeft, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { AnswerResult } from "../components/AnswerResult";
import { NoteList } from "../components/TeacherNotes";
import { ConfirmDialog, ErrorState, PageSkeleton, PartTag, useToast } from "../components/ui";
import { api } from "../lib/api";
import { StickyNotes } from "../components/StickyNotes";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";

export default function SessionDetail() {
  const { id } = useParams();
  const { t, fmt } = useI18n();
  const toast = useToast();
  const nav = useNavigate();
  const q = useQuery(() => api.session(Number(id)), [id]);
  const notes = useQuery(() => api.teacherNotes(), []);
  const { hash } = useLocation();
  // from "your teacher commented": straight to that answer, once everything above it has its final height
  const ready = !!q.data && !notes.loading;
  useEffect(() => { if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [ready, hash]);
  useDocumentTitle(q.data ? `${t("history.session")}: ${q.data.title}` : t("history.title"));
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  if (q.loading && !q.data) return <PageSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const s = q.data!;

  async function doDelete() {
    setBusy(true);
    try { await api.deleteSession(s.id); toast(t("history.deleted")); nav("/app/history", { replace: true }); }
    catch { toast(t("error.generic")); setBusy(false); }
  }

  return (
    <>
      <Link to="/app/history" className="btn btn-quiet btn-sm" style={{ marginBottom: 16, marginInlineStart: -12 }}><ArrowLeft className="flip" />{t("history.backToList")}</Link>
      <header className="page-head">
        <div className="page-head-text">
          <div className="row" style={{ gap: 8 }}><PartTag part={s.part} /><span className="subtle">{fmt.dateLong(s.created_at)}</span></div>
          <h1>{s.title}</h1>
          <p className="muted">{s.answer_count === 0 ? t("history.noAnswers") : `${s.answer_count === 1 ? t("history.answer1") : t("history.answers", { n: s.answer_count })} · ${t("band.estimate")} ${fmt.band(s.average_band)}`}</p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn-quiet" onClick={() => setDeleting(true)}><Trash2 />{t("action.delete")}</button>
        </div>
      </header>

      {s.answers.map((a, i) => (
        <section key={a.id} id={`answer-${a.id}`} className="answer-block" aria-labelledby={`q-${a.id}`}>
          <span className="subtle">{t("history.question", { n: i + 1 })}</span>
          <h2 id={`q-${a.id}`} className="qcard-text en">{a.question.text}</h2>
          {a.question.cue_points.length > 0 && <ul className="en subtle" style={{ listStyle: "none" }}>{a.question.cue_points.map((c) => <li key={c}>– {c}</li>)}</ul>}
          <NoteList notes={(notes.data ?? []).filter((n) => n.kind === "speaking" && n.item_id === a.id)} />
          <AnswerResult answer={a} showAnswer headingLevel={3} actions={
            <Link className="btn btn-primary" to={`/app/practice?part=${a.question.part}&q=${a.question.id}`}>{t("result.tryAgain")}</Link>
          } />
        </section>
      ))}

      <ConfirmDialog open={deleting} title={t("history.deleteTitle")} body={t("history.deleteBody")} confirmLabel={t("action.delete")}
        busy={busy} onCancel={() => setDeleting(false)} onConfirm={doDelete} />
      <StickyNotes page={`/app/history/${s.id}`} title={s.title} />
    </>
  );
}
