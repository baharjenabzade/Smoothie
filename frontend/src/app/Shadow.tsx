import { Link, useSearchParams } from "react-router-dom";
import { ShadowWithProgress } from "../components/Shadowing";
import { EmptyState, ErrorState, PageHeader, PageSkeleton, PartTag } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";

/** Shadowing page: the model answer of one of the learner's answers (from today's plan or a result). */
export default function Shadow() {
  const { t, fmt } = useI18n();
  useDocumentTitle(t("shadow.title"));
  const [params] = useSearchParams();
  const id = Number(params.get("answer")) || null;
  const q = useQuery(() => (id ? api.answer(id) : Promise.resolve(null)), [id]);
  if (q.loading && !q.data) return <PageSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const a = q.data;
  const header = <PageHeader art="headphones" title={t("shadow.title")} sub={t("shadow.sub")} />;
  if (!a || !a.feedback.model_answer) {
    return <>{header}<EmptyState title={t("shadow.none")} body={t("shadow.noneBody")}
      action={<Link className="btn btn-primary" to="/app/practice">{t("drill.goPractise")}</Link>} /></>;
  }
  return (
    <>
      {header}
      <section className="sh-page">
        <div className="sh-q"><PartTag part={a.question.part} /><p className="en">{a.question.text}</p></div>
        <p className="subtle">{t("result.model", { band: fmt.band(a.target_band) })}</p>
        <ShadowWithProgress text={a.feedback.model_answer} />
      </section>
    </>
  );
}
