import { Check, Sparkles, Undo2, Wand2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useI18n, type Key } from "../lib/i18n";
import type { MemorableLevel, StoryDetail, StoryPolishResult } from "../lib/types";
import { HighlightedText, HighlightSummary } from "./Highlighter";
import { useToast } from "./ui";

/*
 * AI check of the learner's own story. It marks the good language they already used, offers edits they can rewrite,
 * take or skip, and a rewrite at the level they choose (realistic, vivid or wild). Nothing is saved until they say so.
 */

const LEVELS: MemorableLevel[] = ["realistic", "vivid", "wild"];

export function StoryPolish({ story, onSaved }: { story: StoryDetail; onSaved: () => void }) {
  const { t, lang, errorText } = useI18n();
  const toast = useToast();
  const [level, setLevel] = useState<MemorableLevel>("realistic");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [res, setRes] = useState<StoryPolishResult | null>(null);
  const [edits, setEdits] = useState<string[]>([]);              // the learner's own wording of each suggestion
  const [taken, setTaken] = useState<Record<number, "kept" | "skipped">>({});
  const [improved, setImproved] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (location.hash === "#polish") document.getElementById("polish")?.scrollIntoView({ block: "start" }); }, []);

  async function check() {
    setBusy(true); setErr(null);
    try {
      const r = await api.polishStory(story.id, level, lang);
      setRes(r); setEdits(r.suggestions.map((x) => x.suggestion)); setTaken({}); setImproved(r.improved);
    } catch (e) { setErr(e); } finally { setBusy(false); }
  }

  async function save(body: string) {
    setSaving(true);
    try {
      await api.updateStory(story.id, { title: story.title, body, topic_ids: story.topics.map((tp) => tp.id) });
      toast(t("stories.saved")); setRes(null); onSaved();
    } catch (e) { toast(errorText(e)); } finally { setSaving(false); }
  }

  // apply every kept edit to the story, each to the first place its original text appears
  const withEdits = () => res!.suggestions.reduce((body, x, i) => {
    if (taken[i] !== "kept") return body;
    const at = body.toLowerCase().indexOf(x.original.toLowerCase());
    return at < 0 ? body : body.slice(0, at) + edits[i] + body.slice(at + x.original.length);
  }, story.body);
  const keptCount = Object.values(taken).filter((v) => v === "kept").length;

  return (
    <section id="polish" className={`polish ${busy ? "is-busy" : ""}`} aria-labelledby="polish-h" aria-busy={busy}>
      <div className="polish-head">
        <span className="polish-icon" aria-hidden="true"><Wand2 /></span>
        <div>
          <h2 id="polish-h">{t("polish.title")}</h2>
          <p className="muted">{t("polish.sub")}</p>
        </div>
      </div>
      <div className="polish-controls">
        <div className="seg" role="radiogroup" aria-label={t("polish.level")}>
          {LEVELS.map((l) => (
            <button key={l} type="button" role="radio" aria-checked={level === l} aria-pressed={level === l} onClick={() => setLevel(l)}>{t(`polish.level.${l}` as Key)}</button>
          ))}
        </div>
        <button type="button" className="btn btn-primary" onClick={check} disabled={busy}>
          {busy ? <span className="spinner" aria-hidden="true" /> : <Sparkles />}{busy ? t("polish.busy") : res ? t("polish.again") : t("polish.run")}
        </button>
      </div>
      {busy && <div className="coach-reading" aria-hidden="true"><i /><i /><i /></div>}
      {err !== null && <p className="error" role="alert">{errorText(err)}</p>}

      {res && !busy && (
        <div className="polish-out" aria-live="polite">
          {res.highlights.length > 0 && (
            <div className="polish-block">
              <h3>{t("polish.used")}</h3>
              <HighlightedText text={res.body} highlights={res.highlights} />
              <HighlightSummary text={res.body} highlights={res.highlights} />
              <ul className="polish-notes">
                {res.highlights.map((h, i) => <li key={i}><mark className={`hl hl-${h.kind}`}>{res.body.slice(h.start, h.end)}</mark> {h.note}</li>)}
              </ul>
            </div>
          )}

          {res.suggestions.length > 0 && (
            <div className="polish-block">
              <h3>{t("polish.suggestions")}</h3>
              <ol className="polish-sugs">
                {res.suggestions.map((x, i) => (
                  <li key={i} className={taken[i] ? `is-${taken[i]}` : ""} style={{ ["--i" as string]: i }}>
                    <span className={`polish-kind k-${x.kind}`}>{t(`polish.kind.${x.kind}` as Key)}</span>
                    <p className="polish-from en"><s>{x.original}</s></p>
                    <textarea className="textarea en" rows={2} dir="ltr" value={edits[i]} aria-label={t("polish.yourVersion")}
                      onChange={(e) => setEdits((xs) => xs.map((v, j) => (j === i ? e.target.value : v)))} disabled={taken[i] === "kept"} />
                    <p className="muted polish-why">{x.why}</p>
                    <div className="row" style={{ gap: 8 }}>
                      {taken[i] ? (
                        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setTaken((m) => { const n = { ...m }; delete n[i]; return n; })}>
                          <Undo2 />{t("polish.undo")}</button>
                      ) : (
                        <>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTaken((m) => ({ ...m, [i]: "kept" }))} disabled={!edits[i].trim()}>
                            <Check />{t("polish.keep")}</button>
                          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setTaken((m) => ({ ...m, [i]: "skipped" }))}>{t("polish.skip")}</button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              {keptCount > 0 && (
                <div className="polish-savebar">
                  <span>{t("polish.keptN", { n: keptCount })}</span>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => save(withEdits())} disabled={saving}>{t("polish.saveEdits")}</button>
                </div>
              )}
            </div>
          )}

          {improved && (
            <div className="polish-block">
              <h3>{t(`polish.rewrite.${res.level}` as Key)}</h3>
              <textarea className="textarea en polish-rewrite" dir="ltr" rows={8} value={improved} onChange={(e) => setImproved(e.target.value)} aria-label={t(`polish.rewrite.${res.level}` as Key)} />
              <div className="row" style={{ gap: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => save(improved)} disabled={saving || !improved.trim()}>{t("polish.useRewrite")}</button>
                <span className="subtle">{t("polish.rewriteNote")}</span>
              </div>
            </div>
          )}

          {res.tips.length > 0 && (
            <div className="polish-block">
              <h3>{t("polish.tips")}</h3>
              <ul className="bullets">{res.tips.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
