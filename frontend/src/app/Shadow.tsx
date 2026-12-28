import { Play } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { ShadowWithProgress } from "../components/Shadowing";
import { ErrorState, PartTag, Skeleton, StartCards } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { sentences } from "../lib/speech";

/** Shadowing page: pick one of your model answers, or open the one a link names (today's plan or a result). */
export default function Shadow() {
  const { t } = useI18n();
  useDocumentTitle(t("shadow.title"));
  const [params] = useSearchParams();
  const id = Number(params.get("answer")) || null;
  return (
    <>
      <header className="pic-hero hist-hero shadow-hero">
        <div className="pic-hero-text">
          <h1>{t("shadow.title")}</h1>
          <p>{t("shadow.sub")}</p>
        </div>
        <img src="/hero/shadow.webp" width={1720} height={895} alt="" decoding="async" />
      </header>
      {id ? <One key={id} id={id} /> : <Pick />}
    </>
  );
}

function One({ id }: { id: number }) {
  const { t, fmt } = useI18n();
  const q = useQuery(() => api.answer(id), [id]);
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <Skeleton h={320} r={6} />;
  const a = q.data;
  if (!a.feedback.model_answer) return <Pick />;
  return (
    <section className="sh-page">
      <div className="sh-q">
        <PartTag part={a.question.part} />
        <h2 className="en">{a.question.text}</h2>
        <p className="subtle">{t("result.model", { band: fmt.band(a.target_band) })}</p>
      </div>
      <ShadowWithProgress text={a.feedback.model_answer} />
      <Link className="btn btn-quiet btn-sm sh-other" to="/app/shadow">{t("shadow.other")}</Link>
    </section>
  );
}

function Pick() {
  const { t, fmt } = useI18n();
  const q = useQuery(() => api.modelAnswers(), []);
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <Skeleton h={240} r={6} />;
  if (q.data.length === 0) {
    return <StartCards title={t("shadow.none")} body={t("shadow.noneBody")} items={[
      { tone: "sun", label: t("part.label", { n: 1 }), sub: t("start.part1"), to: "/app/practice?part=1" },
      { tone: "peach", label: t("part.label", { n: 2 }), sub: t("start.part2"), to: "/app/practice?part=2" },
      { tone: "lilac", label: t("part.label", { n: 3 }), sub: t("start.part3"), to: "/app/practice?part=3" },
    ]} />;
  }
  return (
    <section className="sh-pick">
      <h2>{t("shadow.pick")}</h2>
      <p className="muted">{t("shadow.pickSub")}</p>
      <ul className="sess-list">
        {q.data.map((a) => (
          <li key={a.answer_id} className="sess">
            <Link to={`/app/shadow?answer=${a.answer_id}`}>
              <span className="sh-go" data-part={a.part} aria-hidden="true"><Play /></span>
              <span className="sess-text">
                <bdi className="srow-title en">{a.question_text}</bdi>
                <span className="srow-sub">{t("shadow.lines", { n: sentences(a.model_answer).length })} · {fmt.dateShort(a.created_at)}</span>
              </span>
              <PartTag part={a.part as 1 | 2 | 3} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
