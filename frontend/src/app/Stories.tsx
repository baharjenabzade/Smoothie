import { Plus } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { TopicPicker } from "../components/TopicPicker";
import { EmptyState, ErrorState, Field, Modal, PageHeader, PageSkeleton, useToast } from "../components/ui";
import { ListenLibrary } from "./Listen";
import { Illo } from "../components/Illustrations";
import { api, ApiError } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { Cluster, Story } from "../lib/types";

export function StoryForm({ clusters, initial, prefill, onSaved, onCancel }: {
  clusters: Cluster[]; initial?: Story; prefill?: { title: string; body: string; topic_ids: number[] };
  onSaved: (s: Story) => void; onCancel: () => void;
}) {
  const { t, errorText } = useI18n();
  const topicsLabel = useId();
  const [title, setTitle] = useState(initial?.title ?? prefill?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? prefill?.body ?? "");
  const [ids, setIds] = useState<number[]>(initial?.topics.map((x) => x.id) ?? prefill?.topic_ids ?? []);
  const [errors, setErrors] = useState<{ title?: string; body?: string }>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const fe: typeof errors = {};
    if (!title.trim()) fe.title = t("field.required");
    if (body.trim().length < 20) fe.body = t("practice.tooShort");
    setErrors(fe);
    if (Object.keys(fe).length) return;
    setBusy(true); setErr(null);
    try {
      const payload = { title: title.trim(), body: body.trim(), topic_ids: ids };
      onSaved(initial ? await api.updateStory(initial.id, payload) : await api.createStory(payload));
    } catch (x) {
      if (x instanceof ApiError && x.fields.body) setErrors({ body: t("practice.tooShort") });
      else setErr(x);
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="stack" noValidate>
      <h2>{initial ? t("action.edit") : t("stories.new")}</h2>
      {err !== null && <div className="alert alert-error" role="alert">{errorText(err)}</div>}
      <Field label={t("stories.form.title")} error={errors.title}>
        {({ id, describedBy, invalid }) => (
          <input id={id} className="input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)}
            placeholder={t("stories.form.titlePlaceholder")} aria-invalid={invalid} aria-describedby={describedBy} autoFocus />
        )}
      </Field>
      <Field label={t("stories.form.body")} error={errors.body} hint={t("stories.form.bodyHint")}>
        {({ id, describedBy, invalid }) => (
          <textarea id={id} className="textarea" rows={9} value={body} maxLength={8000} onChange={(e) => setBody(e.target.value)}
            aria-invalid={invalid} aria-describedby={describedBy} dir="auto" />
        )}
      </Field>
      <div className="field">
        <span className="label" id={topicsLabel}>{t("stories.form.topics")}</span>
        <span className="hint">{t("stories.form.topicsHint")}</span>
        <TopicPicker clusters={clusters} value={ids} onChange={setIds} labelId={topicsLabel} />
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{t("action.cancel")}</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy && <span className="spinner" aria-hidden="true" />}{busy ? t("action.saving") : t("action.save")}
        </button>
      </div>
    </form>
  );
}

export default function Stories() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "mine" || params.get("new") || params.get("from_answer") ? "mine" : "listen";
  useDocumentTitle(tab === "mine" ? t("stories.tabs.mine") : t("stories.tabs.listen"));
  return (
    <>
      <PageHeader title={t("stories.title")} sub={tab === "mine" ? t("stories.sub") : t("listen.sub")} />
      <div className="seg" role="tablist" aria-label={t("stories.title")} style={{ marginBottom: 24 }}>
        <button type="button" role="tab" aria-selected={tab === "listen"} onClick={() => setParams({}, { replace: true })}>{t("stories.tabs.listen")}</button>
        <button type="button" role="tab" aria-selected={tab === "mine"} onClick={() => setParams({ tab: "mine" }, { replace: true })}>{t("stories.tabs.mine")}</button>
      </div>
      {tab === "mine" ? <MyStories /> : <ListenLibrary />}
    </>
  );
}

function MyStories() {
  const { t, fmt, topicName } = useI18n();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const stories = useQuery(() => api.stories(), []);
  const topics = useQuery(() => api.topics(), []);
  const [open, setOpen] = useState(params.get("new") === "1");
  const [prefill, setPrefill] = useState<{ title: string; body: string; topic_ids: number[] } | undefined>();
  const fromAnswer = params.get("from_answer");

  useEffect(() => {
    if (!fromAnswer) return;
    api.answer(Number(fromAnswer)).then((a) => {
      setPrefill({ title: a.question.text.replace(/^Describe /, "").replace(/\.$/, ""), body: a.text, topic_ids: a.question.topics.map((x) => x.id) });
      setOpen(true);
    }).catch(() => {});
  }, [fromAnswer]);

  function close() {
    setOpen(false);
    setPrefill(undefined);
    if (params.get("new") || fromAnswer) setParams({ tab: "mine" }, { replace: true });
  }

  if ((stories.loading && !stories.data) || (topics.loading && !topics.data)) return <PageSkeleton />;
  if (stories.error || topics.error) return <ErrorState error={stories.error || topics.error} onRetry={() => { stories.reload(); topics.reload(); }} />;

  return (
    <>
      <div className="row-between" style={{ marginBottom: 16 }}>
        <span />
        <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}><Plus />{t("stories.new")}</button>
      </div>

      {stories.data!.length === 0 ? (
        <EmptyState art={<Illo name="library" size={150} />} title={t("stories.empty.title")} body={t("stories.empty.body")}
          action={<button type="button" className="btn btn-primary" onClick={() => setOpen(true)}><Plus />{t("stories.new")}</button>} />
      ) : (
        <div className="story-grid">
          {stories.data!.map((s) => (
            <article key={s.id} className="story">
              <h3><Link to={`/app/stories/${s.id}`}>{s.title}</Link></h3>
              <p className="story-preview" dir="auto">{s.body}</p>
              {s.topics.length > 0 && <div className="row" style={{ gap: 6 }}>{s.topics.map((tp) => <span key={tp.id} className="chip">{topicName(tp)}</span>)}</div>}
              <div className="story-meta">
                <span>{t("stories.matches", { n: s.matching_count })}</span>
                <span>{t("stories.updated", { date: fmt.dateShort(s.updated_at) })}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={open && (!fromAnswer || !!prefill)} onClose={close} wide>
        {open && (
          <StoryForm key={prefill ? "prefill" : "blank"} clusters={topics.data!} prefill={prefill} onCancel={close}
            onSaved={(s) => { stories.setData((xs) => [s, ...(xs ?? [])]); close(); toast(t("stories.saved")); }} />
        )}
      </Modal>
    </>
  );
}
