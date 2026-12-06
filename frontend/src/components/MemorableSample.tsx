import { AudioLines, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { MemorableLevel, MemorableResult } from "../lib/types";
import { BandSelect, CheckBadge, snapBand } from "./SampleBand";
import { ShadowWithProgress } from "./Shadowing";

/*
 * "Make it memorable": a Part 2 sample answer told as one story with a single vivid (or exaggerated) moment,
 * built from the learner's own story or answer, in the style of the course's sample answers.
 * Key phrases come back bolded; the same story is mapped to three other cue cards.
 */

const LEVELS: MemorableLevel[] = ["realistic", "vivid", "wild"];

/** **key phrase** -> bold; [[added detail]] -> highlighted mark. Either may contain the other. */
function storyText(text: string, showAdded: boolean): ReactNode[] {
  return text.split(/(\*\*.+?\*\*|\[\[.+?\]\])/g).filter(Boolean).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i}>{storyText(part.slice(2, -2), showAdded)}</strong>;
    if (part.startsWith("[[") && part.endsWith("]]") && part.length > 4) {
      const inner = storyText(part.slice(2, -2), showAdded);
      return showAdded ? <mark key={i} className="mem-add">{inner}</mark> : <span key={i}>{inner}</span>;
    }
    return part;
  });
}
const plain = (s: string) => s.replace(/\*\*|\[\[|\]\]/g, "");

export function MemorableSample({ questionId, answerId }: { questionId: number; answerId?: number }) {
  const { t, lang, errorText } = useI18n();
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<MemorableLevel>("vivid");
  const [storyId, setStoryId] = useState<number | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [res, setRes] = useState<MemorableResult | null>(null);
  const [shadow, setShadow] = useState(false);
  const [showAdded, setShowAdded] = useState(true);
  const { user } = useAuth();
  const [band, setBand] = useState<number | null>(null);
  const chosen = band ?? snapBand(user?.target_band ?? 7);
  const stories = useQuery(() => (open ? api.stories() : Promise.resolve([])), [open]);

  async function make() {
    setBusy(true); setError(""); setShadow(false);
    try {
      setRes(await api.memorable({ question_id: questionId, story_id: storyId || null, answer_id: answerId ?? null,
                                   level, band: chosen, feedback_language: lang }));
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-secondary btn-sm mem-open" onClick={() => setOpen(true)}>
        <Sparkles />{t("mem.open")}
      </button>
    );
  }
  return (
    <section className="mem" aria-labelledby={`mem-h-${questionId}`}>
      <div className="mem-top">
        <h3 id={`mem-h-${questionId}`}><Sparkles aria-hidden="true" />{t("mem.title")}</h3>
        <p className="subtle">{t(answerId ? "mem.subAnswer" : "mem.sub")}</p>
      </div>
      <div className="mem-form">
        <div className="seg" role="group" aria-label={t("mem.level")}>
          {LEVELS.map((l) => (
            <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)}>{t(`mem.level.${l}` as Key)}</button>
          ))}
        </div>
        {(stories.data?.length ?? 0) > 0 && (
          <label className="mem-story">
            <span className="subtle">{t("mem.story")}</span>
            <select className="select" value={storyId} onChange={(e) => setStoryId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">{t(answerId ? "mem.story.answer" : "mem.story.none")}</option>
              {stories.data!.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </label>
        )}
        <BandSelect id={`mem-band-${questionId}`} value={chosen} onChange={setBand} />
        <button type="button" className="btn btn-primary btn-sm" onClick={make} disabled={busy}>
          <Sparkles />{busy ? t("mem.making") : res ? t("mem.again") : t("mem.make")}
        </button>
      </div>
      <p className="subtle mem-levelhint">{t(`mem.hint.${level}` as Key)}</p>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {res && (
        <div className="mem-out" aria-live="polite">
          {res.memory_hook && <p className="mem-hook"><span>{t("mem.hook")}</span> <span className="en">{res.memory_hook}</span></p>}
          <CheckBadge check={res.check} target={res.band} />
          {res.invented && <p className="subtle mem-note">{t("mem.invented")}</p>}
          {res.answer.includes("[[") && (
            <label className="mem-toggle">
              <input type="checkbox" checked={showAdded} onChange={(e) => setShowAdded(e.target.checked)} />
              <mark className="mem-add">{t("mem.added")}</mark> <span className="subtle">{t("mem.addedHint")}</span>
            </label>
          )}
          <p className="en mem-answer">{storyText(res.answer, showAdded)}</p>
          {res.key_phrases.length > 0 && (
            <dl className="mem-phrases">
              {res.key_phrases.map((k, i) => (
                <div key={i} style={{ ["--i" as string]: i }}><dt className="en">{k.phrase}</dt><dd>{k.meaning}</dd></div>
              ))}
            </dl>
          )}
          {res.also_fits.length > 0 && (
            <div className="mem-fits">
              <span className="spk-k">{t("mem.fits")}</span>
              <ul className="en">{res.also_fits.map((c) => <li key={c}>{c}</li>)}</ul>
            </div>
          )}
          {res.gaps.length > 0 && <ul className="mem-gaps subtle">{res.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>}
          <div className="model-foot">
            <button type="button" className="btn btn-secondary btn-sm" aria-expanded={shadow} onClick={() => setShadow((v) => !v)}>
              <AudioLines />{shadow ? t("shadow.close") : t("shadow.open")}
            </button>
          </div>
          {shadow && <ShadowWithProgress text={plain(res.answer)} />}
          {res.references.length > 0 && <p className="result-meta">{t("mem.refs", { n: String(res.references.length) })}</p>}
        </div>
      )}
    </section>
  );
}
