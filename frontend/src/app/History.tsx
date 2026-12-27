import { Highlighter, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ConfirmDialog, ErrorState, PartTag, Skeleton, StartCards, useToast } from "../components/ui";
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
      <header className="pic-hero hist-hero">
        <div className="pic-hero-text">
          <h1>{t("history.title")}</h1>
          <p>{t("history.sub")}</p>
          <Link className="btn" to="/app/highlights"><Highlighter aria-hidden="true" />{t("hl.pageTitle")}</Link>
        </div>
        <img src="/hero/history.webp" width={1720} height={770} alt="" decoding="async" />
      </header>
      {(items.length > 0 || part !== null) && <div className="seg" role="group" aria-label={t("part.all")} style={{ marginBottom: 20 }}>
        <button type="button" aria-pressed={part === null} onClick={() => setParams({}, { replace: true })}>{t("part.all")}</button>
        {[1, 2, 3].map((p) => (
          <button key={p} type="button" aria-pressed={part === p} onClick={() => setParams({ part: String(p) }, { replace: true })}>{t("part.label", { n: p })}</button>
        ))}
      </div>}

      {error !== null ? <ErrorState error={error} onRetry={() => setTick((x) => x + 1)} /> : loading && !items.length ? (
        <div className="stack"><Skeleton h={56} /><Skeleton h={56} /><Skeleton h={56} /></div>
      ) : items.length === 0 ? (
        <StartCards title={t("history.empty.title")} body={t("history.empty.body")} items={[
          { tone: "sun", label: t("part.label", { n: 1 }), sub: t("start.part1"), to: "/app/practice?part=1" },
          { tone: "peach", label: t("part.label", { n: 2 }), sub: t("start.part2"), to: "/app/practice?part=2" },
          { tone: "lilac", label: t("part.label", { n: 3 }), sub: t("start.part3"), to: "/app/practice?part=3" },
        ]} />
      ) : (
        <>
          <ul className="sess-list">
            {items.map((s) => (
              <li key={s.id} className="sess">
                <Link to={`/app/history/${s.id}`}>
                  <b className="sess-band" data-tier={s.average_band === null ? "none" : s.average_band >= 7 ? "hi" : s.average_band >= 6 ? "mid" : "lo"}
                    aria-label={`${t("band.estimate")} ${fmt.band(s.average_band)}`}>{fmt.band(s.average_band)}</b>
                  <span className="sess-text">
                    <span className="srow-title">{s.title}</span>
                    <span className="srow-sub">{fmt.dateTime(s.created_at)} · {s.answer_count === 0 ? t("history.noAnswers") : s.answer_count === 1 ? t("history.answer1") : t("history.answers", { n: s.answer_count })}</span>
                  </span>
                  <PartTag part={s.part} />
                </Link>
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
