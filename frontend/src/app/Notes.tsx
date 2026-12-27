import { Link } from "react-router-dom";
import { NotePapers } from "../components/StickyNotes";
import { ErrorState, Skeleton, StartCards } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";

const KIND: Record<string, Key> = { listen: "nav.stories", stories: "nav.stories", history: "nav.practice", writing: "nav.writing", mock: "nav.mock" };

/** Every sticky note the learner has written, newest first, each with a link to the page it is on. */
export default function Notes() {
  const { t, fmt } = useI18n();
  useDocumentTitle(t("notes.title"));
  const q = useQuery(() => api.sticky(), []);
  return (
    <>
      <header className="pic-hero hist-hero notes-hero">
        <div className="pic-hero-text">
          <h1>{t("notes.title")}</h1>
          <p>{t("notes.sub")}</p>
        </div>
        <img src="/hero/notes.webp" width={1720} height={910} alt="" decoding="async" />
      </header>
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : !q.data ? <Skeleton h={160} r={6} /> : q.data.length === 0 ? (
        <StartCards title={t("notes.emptyTitle")} body={t("notes.empty")} items={[
          { tone: "sun", label: t("nav.stories"), sub: t("notes.start.stories"), to: "/app/stories" },
          { tone: "peach", label: t("nav.history"), sub: t("notes.start.speaking"), to: "/app/history" },
          { tone: "lilac", label: t("nav.writing"), sub: t("notes.start.writing"), to: "/app/writing" },
        ]} />
      ) : (
        <div className="sn-all">
          <NotePapers notes={q.data} setNotes={q.setData} from={(n) => (
            <Link className="sn-from" to={n.page}><bdi>{n.title}</bdi><span>{t(KIND[n.page.split("/")[2]])} · <time dateTime={n.created_at}>{fmt.dateShort(n.created_at)}</time></span></Link>
          )} />
        </div>
      )}
    </>
  );
}
