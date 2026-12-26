import { Lock, PenLine, Plus, Repeat2, Wand2 } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { JournalSpreads, type JournalAction, type JournalStory } from "../components/JournalSpreads";
import { TopicPicker } from "../components/TopicPicker";
import { ConfirmDialog, ErrorState, Field, Modal, PageSkeleton, useToast } from "../components/ui";
import { ListenLibrary } from "./Listen";
import { api, ApiError } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { Cluster, Story } from "../lib/types";

// pictures for whole topic groups (public/story-art/<group>.webp); groups without one get drawn art
// a picture for one topic beats its group's picture (public/story-art/<name>.webp)
const TOPIC_ART: Record<string, string> = { food: "food" };
const STORY_ART: Record<string, string> = Object.fromEntries(
  ["work_study", "technology", "places", "people", "education", "environment", "health", "money", "time", "culture"].map((g) => [g, g]));

const IDEAS = ["trip", "skill", "helper", "lucky", "mistake"] as const;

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
      <header className="pic-hero">
        <div className="pic-hero-text">
          <h1>{t("stories.title")}</h1>
          <p>{tab === "mine" ? t("stories.sub") : t("listen.sub")}</p>
        </div>
        <img src="/hero/stories.webp" width={1376} height={810} alt="" decoding="async" />
      </header>
      <div className="seg" role="tablist" aria-label={t("stories.title")} style={{ marginBottom: 24 }}>
        <button type="button" role="tab" aria-selected={tab === "listen"} onClick={() => setParams({}, { replace: true })}>{t("stories.tabs.listen")}</button>
        <button type="button" role="tab" aria-selected={tab === "mine"} onClick={() => setParams({ tab: "mine" }, { replace: true })}>{t("stories.tabs.mine")}</button>
      </div>
      {tab === "mine" ? <MyStories /> : <ListenLibrary />}
    </>
  );
}

function MyStories() {
  const { t, fmt, topicName, lang } = useI18n();
  const toast = useToast();
  const nav = useNavigate();
  const [view, setView] = useState<"journal" | "cards">(() => (localStorage.getItem("smoothie.storiesView") === "cards" ? "cards" : "journal"));
  const [deleting, setDeleting] = useState<JournalStory | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  function pickView(v: "journal" | "cards") { setView(v); localStorage.setItem("smoothie.storiesView", v); }
  function onJournal(a: JournalAction, s: JournalStory | null) {
    if (a === "new") setOpen(true);
    else if (!s) return;
    else if (a === "open") nav(`/app/stories/${s.id}`);
    else if (a === "check") nav(`/app/stories/${s.id}#polish`);
    else setDeleting(s);
  }
  async function doDelete() {
    if (!deleting) return;
    setDelBusy(true);
    try {
      await api.deleteStory(deleting.id);
      stories.setData((xs) => xs?.filter((x) => x.id !== deleting.id));
      toast(t("stories.deleted")); setDeleting(null);
    } catch { toast(t("error.generic")); } finally { setDelBusy(false); }
  }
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
  const groupOf = new Map((topics.data ?? []).flatMap((c) => c.topics.map((tp) => [tp.slug, c.key] as const)));
  const storyArt = (slug?: string) => { const g = slug ? TOPIC_ART[slug] ?? STORY_ART[groupOf.get(slug) ?? ""] : undefined; return g ? `/story-art/${g}.webp?v=2` : undefined; };
  if (stories.error || topics.error) return <ErrorState error={stories.error || topics.error} onRetry={() => { stories.reload(); topics.reload(); }} />;

  return (
    <>
      {stories.data!.length > 0 && (  /* the empty-state card has its own button */
        <div className="row-between" style={{ marginBottom: 16 }}>
          <div className="seg" role="group" aria-label={t("stories.view")}>
            <button type="button" aria-pressed={view === "journal"} onClick={() => pickView("journal")}>{t("stories.view.journal")}</button>
            <button type="button" aria-pressed={view === "cards"} onClick={() => pickView("cards")}>{t("stories.view.cards")}</button>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}><Plus />{t("stories.new")}</button>
        </div>
      )}

      {stories.data!.length === 0 ? (
        <section className="story-starter" aria-labelledby="starter-h">
          <div className="story-starter-text">
            <h2 id="starter-h">{t("stories.empty.title")}</h2>
            <p className="muted">{t("stories.empty.body")}</p>
            <ol className="story-steps">
              <li style={{ ["--i" as string]: 0 }}><PenLine aria-hidden="true" />{t("stories.step.write")}</li>
              <li style={{ ["--i" as string]: 1 }}><Wand2 aria-hidden="true" />{t("stories.step.check")}</li>
              <li style={{ ["--i" as string]: 2 }}><Repeat2 aria-hidden="true" />{t("stories.step.reuse")}</li>
            </ol>
            <div className="row" style={{ gap: 12 }}>
              <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}><Plus />{t("stories.new")}</button>
              <span className="story-private"><Lock aria-hidden="true" />{t("stories.private")}</span>
            </div>
          </div>
          <div className="story-ideas" role="group" aria-label={t("stories.ideas")}>
            {IDEAS.map((k, i) => (
              <button key={k} type="button" className="story-idea" style={{ ["--i" as string]: i }}
                onClick={() => { setPrefill({ title: t(`stories.idea.${k}` as Key), body: "", topic_ids: [] }); setOpen(true); }}>
                {t(`stories.idea.${k}` as Key)}
              </button>
            ))}
          </div>
        </section>
      ) : view === "journal" ? (
        <JournalSpreads rtl={lang === "fa"} onAction={onJournal}
          stories={stories.data!.map((s) => ({
            id: s.id, title: s.title, body: s.body, date: fmt.dateLong(s.updated_at), seed: `story-${s.id}`,
            photo: storyArt(s.topics[0]?.slug),
            topics: s.topics.map((tp) => topicName(tp)), fits: t("stories.matches", { n: s.matching_count }),
          }))}
          labels={{
            region: t("stories.journal"), more: t("stories.readMore"), open: t("stories.open"), check: t("polish.title"),
            delete: t("action.delete"), new: t("stories.new"),
            spread: (title, i, n) => t("stories.spread", { title, i: fmt.num(i), n: fmt.num(n) }),
          }} />
      ) : (
        <div className="story-grid">
          {stories.data!.map((s) => (
            <article key={s.id} className="story">
              <h3><Link className="story-link" to={`/app/stories/${s.id}`}>{s.title}</Link></h3>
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

      <ConfirmDialog open={!!deleting} title={t("stories.deleteTitle", { title: deleting?.title ?? "" })} body={t("stories.deleteBody")}
        confirmLabel={t("action.delete")} busy={delBusy} onCancel={() => setDeleting(null)} onConfirm={doDelete} />
      <Modal open={open && (!fromAnswer || !!prefill)} onClose={close} wide>
        {open && (
          <StoryForm key={prefill ? "prefill" : "blank"} clusters={topics.data!} prefill={prefill} onCancel={close}
            onSaved={(s) => { stories.setData((xs) => [s, ...(xs ?? [])]); close(); toast(t("stories.saved")); }} />
        )}
      </Modal>
    </>
  );
}
