import { useI18n, type Key } from "../lib/i18n";
import { CEFR_LEVELS, type CefrLevel } from "../lib/types";

/**
 * CEFR level as six rising steps (A1 to C2) filled up to the term's level, with the level code beside it,
 * so the level never relies on colour alone. The band (A / B / C) sets the tone via `data-band`.
 */
export function LevelMeter({ level, compact = false }: { level: CefrLevel | ""; compact?: boolean }) {
  const { t } = useI18n();
  if (!level) return <span className="lvl lvl-none" title={t("vocab.levelUnknown")}><span className="sr-only">{t("vocab.levelUnknown")}</span></span>;
  const idx = CEFR_LEVELS.indexOf(level);
  const name = t(`cefr.${level}` as Key);
  return (
    <span className={`lvl ${compact ? "lvl-compact" : ""}`} data-band={level[0]} title={`${level} · ${name}`}>
      <span className="lvl-steps" aria-hidden="true">
        {CEFR_LEVELS.map((l, i) => <i key={l} className={i <= idx ? "on" : ""} style={{ ["--i" as string]: i }} />)}
      </span>
      <b aria-hidden="true">{level}</b>
      {!compact && <span className="lvl-name" aria-hidden="true">{name}</span>}
      <span className="sr-only">{t("vocab.levelLabel", { level, name })}</span>
    </span>
  );
}
