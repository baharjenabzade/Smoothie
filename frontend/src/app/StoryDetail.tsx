import { ArrowLeft, CheckCircle2, Mic, Pencil, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ConfirmDialog, ErrorState, Modal, PageSkeleton, PartTag, useToast } from "../components/ui";
import { api } from "../lib/api";
import { StickyNotes } from "../components/StickyNotes";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { AdaptResult } from "../lib/types";
import { StoryForm } from "./Stories";
import { StoryPolish } from "../components/StoryPolish";

function highlightGaps(s: string) {
  return s.split(/(\[[^\]]+\])/g).map((part, i) => (part.startsWith("[") ? <mark key={i}>{part}</mark> : part));
}

export default function StoryDetail() {
  const { id } = useParams();
  const sid = Number(id);
  const { t, lang, fmt, topicName, errorText } = useI18n();
  const toast = useToast();
  const nav = useNavigate();
  const story = useQuery(() => api.story(sid), [sid]);
  const topics = useQuery(() => api.topics(), []);
  useDocumentTitle(story.data?.title ?? t("stories.title"));
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const [adapt, setAdapt] = useState<Record<number, { busy?: boolean; result?: AdaptResult; error?: unknown }>>({});

  if (story.loading && !story.data) return <PageSkeleton />;
  if (story.error) return <ErrorState error={story.error} onRetry={story.reload} />;
  const s = story.data!;

  async function runAdapt(qid: number) {
    setAdapt((a) => ({ ...a, [qid]: { busy: true } }));
    try {
      const result = await api.adaptStory(sid, qid, lang);
      setAdapt((a) => ({ ...a, [qid]: { result } }));
    } catch (error) {
      setAdapt((a) => ({ ...a, [qid]: { error } }));
    }
  }

  async function doDelete() {
    setDelBusy(true);
    try {
      await api.deleteStory(sid);
      toast(t("stories.deleted"));
      nav("/app/stories", { replace: true });
    } catch { toast(t("error.generic")); setDelBusy(false); }
  }

  return (
    <>
      <Link to="/app/stories" className="btn btn-quiet btn-sm" style={{ marginBottom: 16, marginInlineStart: -12 }}><ArrowLeft className="flip" />{t("stories.title")}</Link>
      <header className="page-head">
        <div className="page-head-text">
          <h1>{s.title}</h1>
          <p className="subtle">{t("stories.updated", { date: fmt.dateLong(s.updated_at) })}</p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)} disabled={!topics.data}><Pencil />{t("action.edit")}</button>
          <button type="button" className="btn btn-quiet" onClick={() => setDeleting(true)}><Trash2 />{t("action.delete")}</button>
        </div>
      </header>

      <p className="story-body" dir="auto">{s.body}</p>
      {s.topics.length > 0 && <div className="row" style={{ gap: 6, marginTop: 16 }}>{s.topics.map((tp) => <span key={tp.id} className="chip">{topicName(tp)}</span>)}</div>}

      <StoryPolish story={s} onSaved={story.reload} />

      <section className="section-gap" aria-labelledby="cues-h">
        <div className="cues-head">
          <h2 className="h-sec" id="cues-h">{t("stories.detail.cueCards")}</h2>
          {s.matches.length > 0 && <p className="muted">{t("stories.detail.cueSub", { n: fmt.num(s.matches.length) })}</p>}
        </div>
        {s.matches.length === 0 ? <p className="muted">{t("stories.detail.noMatches")}</p> : (
          <div className="cue-list">
            {s.matches.map(({ question: q, practised }) => {
              const a = adapt[q.id];
              return (
                <article key={q.id} className={`cue-item ${practised ? "is-done" : ""}`}>
                  <div className="cue-card" dir="ltr" lang="en">
                    <div className="cue-card-top">
                      <PartTag part={2} />
                      {practised && <span className="badge-done"><CheckCircle2 aria-hidden="true" />{t("stories.detail.practised")}</span>}
                    </div>
                    <h3 className="cue-card-q">{q.text}</h3>
                    {q.cue_points.length > 0 && (
                      <>
                        <span className="cue-card-say">You should say:</span>
                        <ol className="cue-card-points">{q.cue_points.map((c) => <li key={c}>{c.replace(/^and /, "")}</li>)}</ol>
                      </>
                    )}
                  </div>
                  <div className="cue-actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => runAdapt(q.id)} disabled={a?.busy}>
                      {a?.busy ? <span className="spinner" aria-hidden="true" /> : <Sparkles />}{a?.busy ? t("stories.adapting") : t("stories.adapt")}
                    </button>
                    <Link className="btn btn-secondary btn-sm" to={`/app/practice?part=2&q=${q.id}&story=${sid}`}><Mic aria-hidden="true" />{t("stories.adapt.practise")}</Link>
                  </div>
                  {a?.error !== undefined && (
                    <div className="alert alert-error" role="alert"><div className="alert-body"><span>{errorText(a.error)}</span>
                      <div><button type="button" className="btn btn-secondary btn-sm" onClick={() => runAdapt(q.id)}>{t("action.retry")}</button></div></div></div>
                  )}
                  {a?.result && (
                    <div className="adapt" aria-live="polite">
                      <h4>{t("stories.adapt.title")}</h4>
                      <p className="subtle">{t("stories.adapt.note")}</p>
                      <p className="adapt-answer en">{highlightGaps(a.result.adapted_answer)}</p>
                      <div className="two-col">
                        {a.result.details_used.length > 0 && <div><b>{t("stories.adapt.used")}</b><ul className="bullets" style={{ marginTop: 6 }}>{a.result.details_used.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
                        {a.result.details_not_fitting.length > 0 && <div><b>{t("stories.adapt.notFitting")}</b><ul className="bullets" style={{ marginTop: 6 }}>{a.result.details_not_fitting.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
                      </div>
                      {a.result.missing_information_questions.length > 0 && (
                        <div className="alert alert-warning"><div className="alert-body"><b>{t("stories.adapt.missing")}</b>
                          <ul style={{ paddingInlineStart: 18 }}>{a.result.missing_information_questions.map((x, i) => <li key={i}>{x}</li>)}</ul></div></div>
                      )}
                      {a.result.tips.length > 0 && <div><b>{t("stories.adapt.tips")}</b><ul style={{ paddingInlineStart: 18, marginTop: 6 }} className="muted">{a.result.tips.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <Modal open={editing} onClose={() => setEditing(false)} wide>
        {editing && topics.data && (
          <StoryForm clusters={topics.data} initial={s} onCancel={() => setEditing(false)}
            onSaved={() => { setEditing(false); story.reload(); toast(t("stories.saved")); }} />
        )}
      </Modal>
      <ConfirmDialog open={deleting} title={t("stories.deleteTitle", { title: s.title })} body={t("stories.deleteBody")}
        confirmLabel={t("action.delete")} busy={delBusy} onCancel={() => setDeleting(false)} onConfirm={doDelete} />
      <StickyNotes page={`/app/stories/${sid}`} title={s.title} />
    </>
  );
}
