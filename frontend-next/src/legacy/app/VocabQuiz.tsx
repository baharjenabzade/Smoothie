import { ArrowLeft, Check, Trophy, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "../lib/navigation";
import { ErrorState, PageHeader, PageSkeleton, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { QuizAnswerResult, QuizBoardRow, QuizQuestion } from "../lib/types";

/** Weekly vocabulary quiz: ten quick two-option questions, one run per week, ranked by score. */
export default function VocabQuiz() {
  const { t, fmt, errorText } = useI18n();
  const toast = useToast();
  useDocumentTitle(t("games.quiz.title"));
  const overview = useQuery(() => api.vocabQuiz(), []);
  const [q, setQ] = useState<QuizQuestion | null>(null);
  const [total, setTotal] = useState(10);
  const [score, setScore] = useState(0);
  const [result, setResult] = useState<QuizAnswerResult | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [end, setEnd] = useState<QuizAnswerResult | null>(null);
  const nextBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => { if (result) nextBtn.current?.focus(); }, [result]);

  async function start() {
    setBusy(true);
    try {
      const r = await api.startVocabQuiz();
      setQ(r.question); setTotal(r.total); setScore(r.score); setResult(null); setPicked(null);
    } catch (e) { toast(errorText(e)); overview.reload(); }
    finally { setBusy(false); }
  }

  async function choose(option: string) {
    if (!q || result || busy) return;
    setPicked(option); setBusy(true);
    try {
      const r = await api.answerVocabQuiz(q.index, option);
      setResult(r); setScore(r.score);
    } catch (e) { toast(errorText(e)); setPicked(null); }
    finally { setBusy(false); }
  }

  function next() {
    if (!result) return;
    if (result.finished) { setEnd(result); setQ(null); overview.reload(); return; }
    setQ(result.next); setResult(null); setPicked(null);
  }

  if (overview.loading && !overview.data) return <PageSkeleton />;
  if (overview.error) return <ErrorState error={overview.error} onRetry={overview.reload} />;
  const d = overview.data!;
  const back = <Link className="btn btn-quiet btn-sm" to="/app/missions"><ArrowLeft className="flip" aria-hidden="true" />{t("games.back")}</Link>;

  if (q) {
    const prompt = t(`games.quiz.ask.${q.kind}` as Key, { word: q.word });
    return (
      <div className="quiz-play">
        <div className="quiz-top">
          {back}
          <span className="num subtle">{t("games.quiz.progress", { n: q.index + 1, total })}</span>
          <span className="quiz-score num">{t("games.quiz.points", { n: fmt.num(score) })}</span>
        </div>
        <div className="quiz-bar" aria-hidden="true"><span style={{ width: `${((q.index + (result ? 1 : 0)) / total) * 100}%` }} /></div>
        <section className="quiz-card" aria-live="polite">
          <span className="quiz-level">{q.level}</span>
          <h1 className="quiz-word en" lang="en">{q.word}</h1>
          <p className="quiz-ask">{prompt}</p>
          <div className="quiz-options">
            {q.options.map((o) => {
              const state = !result ? "" : o === result.answer ? "is-right" : o === picked ? "is-wrong" : "is-dim";
              return (
                <button key={o} type="button" lang="en" className={`quiz-option en ${state}`}
                        disabled={!!result || busy} aria-pressed={picked === o} onClick={() => choose(o)}>
                  {result && o === result.answer && <Check aria-hidden="true" />}
                  {result && o === picked && o !== result.answer && <X aria-hidden="true" />}
                  <span>{o}</span>
                </button>
              );
            })}
          </div>
          {result && (
            <div className={`quiz-feedback ${result.correct ? "is-right" : "is-wrong"}`}>
              <b>{result.correct ? t("games.quiz.right", { n: result.points }) : t("games.quiz.wrong")}</b>
              <p><span lang="en" className="en"><b>{q.word}</b>: {result.meaning}</span></p>
              <button ref={nextBtn} type="button" className="btn btn-primary" onClick={next}>
                {result.finished ? t("games.quiz.seeResult") : t("games.quiz.next")}
              </button>
            </div>
          )}
        </section>
      </div>
    );
  }

  const a = d.attempt;
  const done = end ?? (a?.finished ? a : null);
  return (
    <>
      <PageHeader title={t("games.quiz.title")} sub={t("games.quiz.sub", { total: d.total })} actions={back} />
      <div className="quiz-home">
        <section className="quiz-hero">
          {done ? (
            <>
              <Trophy aria-hidden="true" className="quiz-trophy" />
              <h2 className="h-sec" style={{ margin: 0 }}>{t("games.quiz.doneTitle")}</h2>
              <p className="quiz-big num">{fmt.num(end ? end.score : a!.score)}</p>
              <p className="muted">{t("games.quiz.doneBody", {
                correct: end ? end.correct_total : a!.correct, total: d.total,
                rank: (end ? end.rank : a!.rank) ?? "–", players: d.players })}</p>
              {end && end.smoothie_points > 0 && <p className="badge-done">{t("games.quiz.earned", { n: end.smoothie_points })}</p>}
              <p className="subtle">{t("games.quiz.nextWeek", { when: fmt.relative(d.ends_at) })}</p>
            </>
          ) : (
            <>
              <h2 className="h-sec" style={{ margin: 0 }}>{t("games.quiz.ready", { week: d.week })}</h2>
              <ul className="quiz-rules">
                <li>{t("games.quiz.rule1", { total: d.total })}</li>
                <li>{t("games.quiz.rule2")}</li>
                <li>{t("games.quiz.rule3")}</li>
              </ul>
              <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={start}>
                {a && a.answered > 0 ? t("games.quiz.resume", { n: a.answered + 1 }) : t("games.quiz.play")}
              </button>
              <p className="subtle">{t("games.quiz.ends", { when: fmt.relative(d.ends_at) })}</p>
            </>
          )}
        </section>
        <section aria-labelledby="qb-h">
          <h2 className="h-sec" id="qb-h">{t("games.quiz.board")}</h2>
          <Board rows={d.leaderboard} empty={t("games.quiz.boardEmpty")} />
          {d.last_week.length > 0 && (
            <>
              <h3 className="quiz-sub">{t("games.quiz.lastWeek")}</h3>
              <Board rows={d.last_week} />
            </>
          )}
        </section>
      </div>
    </>
  );
}

export function Board({ rows, empty }: { rows: QuizBoardRow[]; empty?: string }) {
  const { t, fmt } = useI18n();
  if (!rows.length) return empty ? <p className="muted">{empty}</p> : null;
  return (
    <ol className="quiz-board">
      {rows.map((r) => (
        <li key={r.rank} className={r.me ? "is-me" : ""}>
          <span className={`quiz-rank num rank-${r.rank}`}>{fmt.num(r.rank)}</span>
          <span className="quiz-name"><bdi>{r.name}</bdi>{r.me && <span className="subtle"> · {t("games.quiz.you")}</span>}</span>
          <span className="num subtle">{t("games.quiz.correctOf", { n: r.correct })}</span>
          <b className="num">{fmt.num(r.score)}</b>
        </li>
      ))}
    </ol>
  );
}
