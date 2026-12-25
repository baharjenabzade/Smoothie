import { ArrowRight, Check, RotateCcw, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { speak, ttsSupported } from "../lib/speech";

/*
 * "Fix this" drill: the learner's own past mistakes, one at a time. They rewrite the sentence, check it,
 * hear the corrected version and say it out loud. Built from corrections they already received, so no AI call.
 */

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}'\s]/gu, " ").split(/\s+/).filter(Boolean);

/** Word-level edit distance, so a missing comma or capital letter doesn't count as wrong. */
function wordDistance(a: string[], b: string[]) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

type Verdict = "right" | "close" | "same" | "wrong";
function judge(input: string, original: string, correction: string): Verdict {
  const x = norm(input), c = norm(correction), o = norm(original);
  if (x.join(" ") === c.join(" ")) return "right";
  if (x.join(" ") === o.join(" ")) return "same";
  // one word off in a longer sentence still shows the fix was understood
  return wordDistance(x, c) <= (c.length >= 8 ? 1 : 0) ? "close" : "wrong";
}

export default function Drill() {
  const { t, fmt } = useI18n();
  useDocumentTitle(t("drill.title"));
  const [params] = useSearchParams();
  const category = params.get("category") ?? undefined;
  const q = useQuery(() => api.drill(category), [category]);
  const [i, setI] = useState(0);
  const [text, setText] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const reported = useRef(-1);

  const items = q.data?.items ?? [];
  const item = items[i];
  useEffect(() => { if (item) { setText(item.original); setVerdict(null); requestAnimationFrame(() => input.current?.focus()); } }, [item?.id, round]); // eslint-disable-line react-hooks/exhaustive-deps

  // finishing a drill ticks it off today's plan (once per round)
  const finishedRound = items.length > 0 && i >= items.length;
  useEffect(() => {
    if (finishedRound && reported.current !== round) { reported.current = round; api.drillDone().catch(() => {}); }
  }, [finishedRound, round]);

  if (q.loading && !q.data) return <PageSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;

  const catLabel = category ? t(`gram.${category}` as Key).replace(/^./, (c) => c.toUpperCase()) : t("drill.mixed");
  const header = <PageHeader art="pencils" title={t("drill.title")} sub={t("drill.sub", { what: catLabel })} />;

  if (items.length === 0) {
    return <>{header}<EmptyState title={t("drill.empty")} body={t("drill.emptyBody")}
      action={<Link className="btn btn-primary" to="/app/practice">{t("drill.goPractise")}</Link>} /></>;
  }

  if (i >= items.length) {
    return (
      <>
        {header}
        <section className="drill drill-done">
          <b className="band">{fmt.num(score)}<span>/{fmt.num(items.length)}</span></b>
          <h2>{score === items.length ? t("drill.allRight") : t("drill.doneTitle")}</h2>
          <p className="muted">{t("drill.doneBody")}</p>
          <div className="row">
            <button type="button" className="btn btn-primary" onClick={() => { setI(0); setScore(0); setRound((r) => r + 1); }}><RotateCcw />{t("drill.again")}</button>
            <Link className="btn btn-secondary" to="/app/practice">{t("drill.useIt")}</Link>
            <Link className="btn btn-quiet" to="/app/insights">{t("drill.back")}</Link>
          </div>
        </section>
      </>
    );
  }

  function check() {
    if (!item || verdict) return;
    const v = judge(text, item.original, item.correction);
    setVerdict(v);
    if (v === "right" || v === "close") setScore((s) => s + 1);
  }
  const ok = verdict === "right" || verdict === "close";

  return (
    <>
      {header}
      <section className="drill" aria-labelledby="drill-h">
        <div className="drill-top">
          <span className="subtle">{t("drill.itemOf", { n: fmt.num(i + 1), total: fmt.num(items.length) })}</span>
          <span className="drill-pips" aria-hidden="true">{items.map((_, k) => <i key={k} className={k < i ? "is-done" : k === i ? "is-now" : ""} />)}</span>
        </div>
        <h2 id="drill-h" className="drill-q">{t("drill.prompt")}</h2>
        <p className="drill-said en"><span className="drill-k">{t(item.source === "writing" ? "insights.youWrote" : "result.youSaid")}</span>{item.original}</p>
        <label className="sr-only" htmlFor="drill-in">{t("drill.yourFix")}</label>
        <textarea id="drill-in" ref={input} className="textarea en" rows={2} lang="en" dir="ltr" value={text} disabled={!!verdict}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); verdict ? setI((k) => k + 1) : check(); } }} />

        {verdict && (
          <div className={`drill-verdict ${ok ? "is-ok" : "is-miss"}`} role="status">
            <p className="drill-v-head">{ok ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}{t(`drill.v.${verdict}` as Key)}</p>
            <p className="en drill-fix"><ins>{item.correction}</ins>
              {ttsSupported() && <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => speak(item.correction, { rate: 0.92 })} aria-label={t("drill.hear")}><Volume2 /></button>}
            </p>
            {item.explanation && <p className="subtle">{item.explanation}</p>}
            <p className="subtle drill-say">{t("drill.sayIt")}</p>
          </div>
        )}

        <div className="row">
          {!verdict
            ? <button type="button" className="btn btn-primary" onClick={check}>{t("drill.check")}</button>
            : <button type="button" className="btn btn-primary" onClick={() => setI((k) => k + 1)}>{i + 1 < items.length ? t("drill.next") : t("drill.finish")}<ArrowRight className="flip" /></button>}
          {!verdict && <button type="button" className="btn btn-quiet" onClick={() => setVerdict("wrong")}>{t("drill.show")}</button>}
        </div>
      </section>
    </>
  );
}
