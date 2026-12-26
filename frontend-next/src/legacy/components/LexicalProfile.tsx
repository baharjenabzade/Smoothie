import { useI18n, type Key } from "../lib/i18n";
import { CEFR_LEVELS, type LexicalProfile } from "../lib/types";

/*
 * Specific vocabulary feedback: the CEFR level most of the learner's words sit at, the level their target band needs,
 * and their own words marked by level (A = everyday, B = intermediate, C = advanced), so they can see at a glance
 * which words hold them at their level. The words and levels come from the AI examiner.
 */

const BANDS = ["A", "B", "C"] as const;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The learner's text with each profiled word or phrase marked by its CEFR level. */
export function CefrText({ text, words }: { text: string; words: LexicalProfile["words"] }) {
  const level = new Map(words.filter((w) => w.word.trim()).map((w) => [w.word.trim().toLowerCase(), w.level]));
  if (!level.size) return <>{text}</>;
  // longest first, so a phrase wins over a word inside it; letters may not touch either side of a match
  const re = new RegExp(`(?<![\\p{L}'])(${[...level.keys()].sort((a, b) => b.length - a.length).map(esc).join("|")})(?![\\p{L}'])`, "giu");
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const lv = level.get(m[0].toLowerCase());
    if (!lv) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(<mark key={m.index} className={`cefr cefr-${lv[0]}`} title={lv}>{m[0]}<span className="sr-only"> ({lv})</span></mark>);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return <>{out}</>;
}

export function LexicalProfilePanel({ p, text, label }: { p: LexicalProfile; text?: string; label?: string }) {
  const { t } = useI18n();
  const now = CEFR_LEVELS.indexOf(p.level), next = CEFR_LEVELS.indexOf(p.next_level);
  return (
    <section className="lexp" aria-labelledby="lexp-h">
      <div className="lexp-head">
        <h3 id="lexp-h" className="h-sec">{t("lex.title")}</h3>
        <ol className="lexp-scale" aria-label={t("lex.scale", { now: p.level, next: p.next_level })}>
          {CEFR_LEVELS.map((l, i) => (
            <li key={l} className={`cefr-${l[0]} ${i === now ? "is-now" : ""} ${i === next && next > now ? "is-next" : ""} ${i < now ? "is-past" : ""}`}>
              <b>{l}</b>
              {i === now && <span>{t("lex.now")}</span>}
              {i === next && next > now && <span>{t("lex.goal")}</span>}
            </li>
          ))}
        </ol>
      </div>
      <p className="lexp-summary" dir="auto">{p.summary}</p>
      {text && label && <h4 className="lexp-k">{label}</h4>}
      {text && <p className="your-answer en lexp-text" dir="ltr" lang="en"><CefrText text={text} words={p.words} /></p>}
      <ul className="lexp-legend">
        {BANDS.map((b) => {
          const ws = p.words.filter((w) => w.level[0] === b);
          return (
            <li key={b}>
              <span className={`lexp-key cefr-${b}`}>{t(`lex.band.${b}` as Key)}</span>
              {ws.length ? <span className="en" dir="ltr" lang="en">{ws.map((w) => w.word).join(" · ")}</span> : <span className="subtle">{t("lex.none")}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
