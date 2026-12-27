import { Link } from "react-router-dom";
import { Illo } from "../components/Illustrations";
import { NotePapers } from "../components/StickyNotes";
import { EmptyState, ErrorState, PageHeader, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";

const KIND: Record<string, Key> = { listen: "nav.stories", stories: "nav.stories", history: "nav.practice", writing: "nav.writing", mock: "nav.mock" };

/** Every sticky note the learner has written, newest first, each with a link to the page it is on. */
export default function Notes() {
  const { t } = useI18n();
  useDocumentTitle(t("notes.title"));
  const q = useQuery(() => api.sticky(), []);
  return (
    <>
      <PageHeader art="bulb" title={t("notes.title")} sub={t("notes.sub")} />
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : !q.data ? <Skeleton h={160} r={6} /> : q.data.length === 0 ? (
        <EmptyState art={<Illo name="books" size={150} />} title={t("notes.emptyTitle")} body={t("notes.empty")}
          action={<Link className="btn btn-primary" to="/app/stories">{t("nav.stories")}</Link>} />
      ) : (
        <div className="sn-all">
          <NotePapers notes={q.data} setNotes={q.setData} head={(n) => (
            <Link className="sn-from" to={n.page}><span>{t(KIND[n.page.split("/")[2]])}</span><bdi>{n.title}</bdi></Link>
          )} />
        </div>
      )}
    </>
  );
}
