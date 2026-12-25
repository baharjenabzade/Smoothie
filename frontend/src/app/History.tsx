import { Highlighter, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Illo } from "../components/Illustrations";
import { ConfirmDialog, EmptyState, ErrorState, PageHeader, PartTag, Skeleton, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { SessionSummary } from "../lib/types";

const PAGE = 20;

export default function History() {
  const { t, fmt } = useI18n();
  const toast = useToast();
  useDocumentTitle(t("history.title"));
  const [params, setParams] = useSearchParams();
  const part = params.get("part") ? Number(params.get("part")) : null;
  const [items, setItems] = useState<SessionSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const [deleting, setDeleting] = useState<SessionSummary | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  async function load(offset: number) {
    setLoading(true); setError(null);
    try {
      const page = await api.sessions({ part, limit: PAGE, offset });
      setItems((xs) => (offset ? [...xs, ...page.items] : page.items));
      setTotal(page.total);
    } catch (e) { setError(e); } finally { setLoading(false); }
  }
  useEffect(() => { load(0); }, [part, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  async function confirmDelete() {
    if (!deleting) return;
    setDelBusy(true);
    try {
      await api.deleteSession(deleting.id);
      setItems((xs) => xs.filter((x) => x.id !== deleting.id));
      setTotal((n) => n - 1);
      toast(t("history.deleted"));
      setDeleting(null);
    } catch { toast(t("error.generic")); } finally { setDelBusy(false); }
  }

  return (
    <>
      <PageHeader art="rewind" title={t("history.title")} sub={t("history.sub")}
        actions={<Link className="btn btn-secondary" to="/app/highlights"><Highlighter aria-hidden="true" />{t("hl.pageTitle")}</Link>} />
      <div className="seg" role="group" aria-label={t("part.all")} style={{ marginBottom: 20 }}>
        <button type="button" aria-pressed={part === null} onClick={() => setParams({}, { replace: true })}>{t("part.all")}</button>
        {[1, 2, 3].map((p) => (
          <button key={p} type="button" aria-pressed={part === p} onClick={() => setParams({ part: String(p) }, { replace: true })}>{t("part.label", { n: p })}</button>
        ))}
      </div>

      {error !== null ? <ErrorState error={error} onRetry={() => setTick((x) => x + 1)} /> : loading && !items.length ? (
        <div className="stack"><Skeleton h={56} /><Skeleton h={56} /><Skeleton h={56} /></div>
      ) : items.length === 0 ? (
        <EmptyState art={<Illo name="backpack" size={150} />} title={t("history.empty.title")} body={t("history.empty.body")}
          action={<Link className="btn btn-primary" to="/app/practice">{t("nav.startPractice")}</Link>} />
      ) : (
        <>
          <ul className="hist-list" style={{ listStyle: "none" }}>
            {items.map((s) => (
              <li key={s.id} className="hist-row">
                <span className="hist-date">{fmt.dateTime(s.created_at)}</span>
                <PartTag part={s.part} />
                <Link to={`/app/history/${s.id}`} className="grow">
                  <div className="srow-title">{s.title}</div>
                  <div className="srow-sub">{s.answer_count === 0 ? t("history.noAnswers") : s.answer_count === 1 ? t("history.answer1") : t("history.answers", { n: s.answer_count })}</div>
                </Link>
                <span className="srow-band" aria-label={`${t("band.estimate")} ${fmt.band(s.average_band)}`}>{fmt.band(s.average_band)}</span>
                <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setDeleting(s)} aria-label={`${t("action.delete")}: ${s.title}, ${fmt.dateShort(s.created_at)}`}><Trash2 /></button>
              </li>
            ))}
          </ul>
          {items.length < total && (
            <div style={{ marginTop: 16 }}>
              <button type="button" className="btn btn-secondary" onClick={() => load(items.length)} disabled={loading}>
                {loading && <span className="spinner" aria-hidden="true" />}{t("action.loadMore")}
              </button>
            </div>
          )}
        </>
      )}
      <ConfirmDialog open={!!deleting} title={t("history.deleteTitle")} body={t("history.deleteBody")} confirmLabel={t("action.delete")}
        busy={delBusy} onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />
    </>
  );
}
