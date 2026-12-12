import { ArrowDown, Bookmark, BookmarkCheck, Layers, Link2, MessageSquareQuote, Type, Zap, type LucideIcon } from "lucide-react";
import { useI18n, type Key } from "../lib/i18n";
import type { VocabUpgrade } from "../lib/types";
import { LevelMeter } from "./LevelMeter";

const ICON: Record<string, LucideIcon> = {
  word: Type, collocation: Link2, phrasal_verb: Zap, idiom: MessageSquareQuote, expression: Layers,
};

/** The example sentence with the suggested word or phrase marked, so the learner sees it in use. */
function Example({ text, term }: { text: string; term: string }) {
  const at = text.toLowerCase().indexOf(term.toLowerCase());
  if (at < 0 || !term) return <>{text}</>;
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + term.length)}</mark>{text.slice(at + term.length)}</>;
}

/** One vocabulary upgrade: what the learner said and its level, the better word or phrase and its level, then use. */
export function UpgradeCard({ u, saved, onSave, written = false }: { u: VocabUpgrade; saved?: "saving" | "saved"; onSave?: () => void; written?: boolean }) {
  const { t } = useI18n();
  const type = u.type || "word";
  const Icon = ICON[type] ?? Type;
  return (
    <article className={`upg upg-${type}`}>
      <header className="upg-top">
        <span className="upg-type"><Icon aria-hidden="true" />{t(`vocab.type.${type}` as Key)}</span>
      </header>

      <div className="upg-swap" lang="en" dir="ltr">
        <div className="upg-was">
          <span className="upg-k">{t(written ? "insights.youWrote" : "result.youSaid")}</span>
          <s>{u.original}</s>
          {u.original_level && <LevelMeter level={u.original_level} compact />}
        </div>
        <ArrowDown className="upg-arrow" aria-hidden="true" />
        <div className="upg-now">
          <b>{u.upgrade}</b>
          {u.level && <LevelMeter level={u.level} compact />}
        </div>
      </div>

      {u.meaning && <p className="upg-meaning">{u.meaning}</p>}
      {u.example && <p className="upg-example" lang="en" dir="ltr"><Example text={u.example} term={u.upgrade} /></p>}

      {onSave && (
        <button type="button" className="btn btn-secondary btn-sm upg-save" onClick={onSave} disabled={!!saved}
          aria-label={`${saved === "saved" ? t("result.savedWord") : t("result.saveWord")}: ${u.upgrade}`}>
          {saved === "saved" ? <BookmarkCheck /> : <Bookmark />}
          {saved === "saved" ? t("result.savedWord") : t("result.saveWord")}
        </button>
      )}
    </article>
  );
}
