import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ClusterBadge, Illo } from "../components/Illustrations";
import { TopicPicker } from "../components/TopicPicker";
import { ConfirmDialog, EmptyState, ErrorState, Field, Modal, PageHeader, PageSkeleton, PartTag, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useDebounced, useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { Cluster, Group, PartCounts, TopicDetail } from "../lib/types";

function Counts({ c }: { c: PartCounts }) {
  const { t, fmt } = useI18n();
  return (
    <div className="counts" aria-label={t("library.counts")}>
      {([1, 2, 3] as const).map((p) => (
        <span key={p} className="count"><PartTag part={p} /> {fmt.num(c[`p${p}` as keyof PartCounts])}</span>
      ))}
    </div>
  );
}

const firstPart = (c: PartCounts) => (c.p1 ? 1 : c.p2 ? 2 : 3);

function GroupForm({ clusters, initial, onSaved, onCancel }: {
  clusters: Cluster[]; initial?: Group; onSaved: (g: Group) => void; onCancel: () => void;
}) {
  const { t, fmt, errorText } = useI18n();
  const topicsLabel = useId();
  const [name, setName] = useState(initial?.name ?? "");
  const [ids, setIds] = useState<number[]>(initial?.topics.map((x) => x.id) ?? []);
  const [errors, setErrors] = useState<{ name?: string; topics?: string }>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [preview, setPreview] = useState<PartCounts | null>(null);
  const dIds = useDebounced(ids, 300);
  const slugs = useMemo(() => {
    const m = new Map(clusters.flatMap((c) => c.topics).map((tp) => [tp.id, tp.slug]));
    return dIds.map((i) => m.get(i)!).filter(Boolean);
  }, [dIds, clusters]);

  useEffect(() => {
    if (!slugs.length) { setPreview(null); return; }
    const ctrl = new AbortController();
    Promise.all([1, 2, 3].map((p) => api.questions({ part: p, topic: slugs, limit: 1 }, ctrl.signal)))
      .then(([a, b, c]) => setPreview({ p1: a.total, p2: b.total, p3: c.total }))
      .catch(() => {});
    return () => ctrl.abort();
  }, [slugs]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const fe: typeof errors = {};
    if (!name.trim()) fe.name = t("field.required");
    if (!ids.length) fe.topics = t("error.empty_group");
    setErrors(fe);
    if (Object.keys(fe).length) return;
    setBusy(true); setErr(null);
    try {
      const body = { name: name.trim(), topic_ids: ids, question_ids: initial?.question_ids ?? [] };
      const g = initial ? await api.updateGroup(initial.id, body) : await api.createGroup(body);
      onSaved(g);
    } catch (x) {
      if (x instanceof ApiError && x.code === "empty_group") setErrors({ topics: t("error.empty_group") });
      else setErr(x);
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="stack" noValidate>
      <h2>{initial ? t("library.group.edit") : t("library.newGroup")}</h2>
      {err !== null && <div className="alert alert-error" role="alert">{errorText(err)}</div>}
      <Field label={t("library.group.name")} error={errors.name}>
        {({ id, describedBy, invalid }) => (
          <input id={id} className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)}
            placeholder={t("library.group.namePlaceholder")} aria-invalid={invalid} aria-describedby={describedBy} autoFocus />
        )}
      </Field>
      <div className="field">
        <span className="label" id={topicsLabel}>{t("library.group.topics")}</span>
        <TopicPicker clusters={clusters} value={ids} onChange={setIds} labelId={topicsLabel} />
        {errors.topics && <span className="error" role="alert">{errors.topics}</span>}
      </div>
      {preview && (
        <div className="preview-counts" aria-live="polite">
          <span>{t("library.group.preview")}:</span>
          <span>{t("part.short", { n: 1 })} <b className="num">{fmt.num(preview.p1)}</b></span>
          <span>{t("part.short", { n: 2 })} <b className="num">{fmt.num(preview.p2)}</b></span>
          <span>{t("part.short", { n: 3 })} <b className="num">{fmt.num(preview.p3)}</b></span>
        </div>
      )}
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{t("action.cancel")}</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy && <span className="spinner" aria-hidden="true" />}{initial ? t("action.save") : t("library.group.create")}
        </button>
      </div>
    </form>
  );
}

export default function Library() {
  const { t, lang, topicName } = useI18n();
  const toast = useToast();
  useDocumentTitle(t("library.title"));
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "groups" ? "groups" : "topics";
  const topics = useQuery(() => api.topics(), []);
  const groups = useQuery(() => api.groups(), []);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Group | "new" | null>(null);
  const [deleting, setDeleting] = useState<Group | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const bySlug = useMemo(() => new Map((topics.data ?? []).flatMap((c) => c.topics).map((tp) => [tp.slug, tp])), [topics.data]);

  if ((topics.loading && !topics.data) || (groups.loading && !groups.data)) return <PageSkeleton />;
  if (topics.error) return <ErrorState error={topics.error} onRetry={topics.reload} />;
  const clusters = topics.data!;
  const query = q.trim().toLowerCase();
  const match = (tp: TopicDetail) => !query || tp.name_en.toLowerCase().includes(query) || tp.name_fa.includes(q.trim());

  function goTopic(slug: string) {
    setQ("");
    setFlash(slug);
    requestAnimationFrame(() => {
      const el = document.getElementById(`topic-${slug}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.querySelector<HTMLElement>("h3")?.focus();
    });
    setTimeout(() => setFlash(null), 1300);
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDelBusy(true);
    try {
      await api.deleteGroup(deleting.id);
      groups.setData((gs) => gs?.filter((g) => g.id !== deleting.id));
      toast(t("library.group.deleted"));
      setDeleting(null);
    } catch { toast(t("error.generic")); } finally { setDelBusy(false); }
  }

  return (
    <>
      <PageHeader title={t("library.title")} sub={t("library.sub")}
        actions={<button type="button" className="btn btn-primary" onClick={() => setEditing("new")}><Plus />{t("library.newGroup")}</button>} />

      <div className="row-between" style={{ marginBottom: 24 }}>
        <div className="seg" role="tablist" aria-label={t("library.title")}>
          <button type="button" role="tab" aria-selected={tab === "topics"} onClick={() => setParams({}, { replace: true })}>{t("library.tabs.topics")}</button>
          <button type="button" role="tab" aria-selected={tab === "groups"} onClick={() => setParams({ tab: "groups" }, { replace: true })}>
            {t("library.tabs.groups")}{groups.data?.length ? ` (${groups.data.length})` : ""}
          </button>
        </div>
        {tab === "topics" && (
          <input type="search" className="input" style={{ maxWidth: 280 }} value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={t("library.search")} aria-label={t("library.search")} />
        )}
      </div>

      {tab === "topics" ? (
        <div className="clusters" role="tabpanel">
          {clusters.map((c) => {
            const list = c.topics.filter(match);
            if (!list.length) return null;
            return (
              <section key={c.key} className="cluster" aria-labelledby={`cl-${c.key}`}>
                <div className="cluster-head"><ClusterBadge cluster={c.key} /><h2 id={`cl-${c.key}`}>{lang === "fa" ? c.name_fa : c.name_en}</h2>{lang === "fa" && <span className="en-name" lang="en" dir="ltr">{c.name_en}</span>}</div>
                <div className="topic-grid">
                  {list.map((tp) => (
                    <article key={tp.slug} id={`topic-${tp.slug}`} className={`topic ${flash === tp.slug ? "is-flash" : ""}`}>
                      <div className="topic-top">
                        <div className="topic-name">
                          <h3 tabIndex={-1}>{topicName(tp)}</h3>
                          {/* in Persian the English topic name too, since the exam asks the question in English */}
                          {lang === "fa" && <span className="en-name" lang="en" dir="ltr">{tp.name_en}</span>}
                        </div>
                        <Link className="btn btn-secondary btn-sm" to={`/app/practice?topic=${tp.slug}&part=${firstPart(tp.counts)}`}>{t("library.practise")}</Link>
                      </div>
                      <Counts c={tp.counts} />
                      {tp.related.length > 0 && (
                        <div className="related">
                          <span>{t("library.related")}:</span>
                          {tp.related.map((s) => bySlug.get(s) && (
                            <button key={s} type="button" className="link-btn" onClick={() => goTopic(s)}>{topicName(bySlug.get(s)!)}{lang === "fa" && <span className="en-name" lang="en" dir="ltr">{bySlug.get(s)!.name_en}</span>}</button>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div role="tabpanel">
          {groups.error ? <ErrorState error={groups.error} onRetry={groups.reload} /> : groups.data!.length === 0 ? (
            <EmptyState art={<Illo name="community" size={150} />} title={t("library.groups.empty.title")} body={t("library.groups.empty.body")}
              action={<button type="button" className="btn btn-primary" onClick={() => setEditing("new")}><Plus />{t("library.newGroup")}</button>} />
          ) : (
            <div className="groups">
              {groups.data!.map((g) => (
                <article key={g.id} className="group">
                  <h3>{g.name}</h3>
                  <div className="row" style={{ gap: 6 }}>{g.topics.map((tp) => <span key={tp.id} className="chip">{topicName(tp)}</span>)}</div>
                  <Counts c={g.counts} />
                  <div className="group-actions">
                    <Link className="btn btn-primary btn-sm" to={`/app/practice?group=${g.id}&part=${firstPart(g.counts)}`}>{t("library.practise")}</Link>
                    <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEditing(g)}><Pencil />{t("action.edit")}</button>
                    <button type="button" className="btn btn-quiet btn-sm" onClick={() => setDeleting(g)}><Trash2 />{t("action.delete")}</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} wide>
        {editing !== null && (
          <GroupForm clusters={clusters} initial={editing === "new" ? undefined : editing} onCancel={() => setEditing(null)}
            onSaved={(g) => {
              groups.setData((gs) => [g, ...(gs ?? []).filter((x) => x.id !== g.id)]);
              setEditing(null);
              toast(t("library.group.saved"));
              setParams({ tab: "groups" }, { replace: true });
            }} />
        )}
      </Modal>
      <ConfirmDialog open={!!deleting} title={t("library.group.deleteTitle", { name: deleting?.name ?? "" })}
        body={t("library.group.deleteBody")} confirmLabel={t("action.delete")} busy={delBusy}
        onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />
    </>
  );
}
