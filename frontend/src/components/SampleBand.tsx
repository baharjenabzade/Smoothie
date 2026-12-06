import { ShieldCheck } from "lucide-react";
import { useI18n, type Key } from "../lib/i18n";
import type { BandCheck } from "../lib/types";

/* Band picker for sample answers, and the examiner-check badge shown under one. */

export const SAMPLE_BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];
export const snapBand = (b: number) => Math.min(9, Math.max(5, Math.round(b * 2) / 2));

export function BandSelect({ value, onChange, id }: { value: number; onChange: (b: number) => void; id: string }) {
  const { t, fmt } = useI18n();
  return (
    <label className="band-pick" htmlFor={id}>
      <span className="subtle">{t("sample.band")}</span>
      <select id={id} className="select" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {SAMPLE_BANDS.map((b) => <option key={b} value={b}>{fmt.band(b)}</option>)}
      </select>
    </label>
  );
}

const CRIT: Record<string, Key> = { fluency_coherence: "crit.short.fluency_coherence", lexical_resource: "crit.short.lexical_resource", grammar: "crit.short.grammar" };

export function CheckBadge({ check, target, criteria }: { check?: BandCheck; target: number;
  criteria?: { criterion: string; how: string }[] }) {
  const { t, fmt } = useI18n();
  if (!check || check.overall == null) return null;
  const on = Math.abs(check.overall - target) <= 0.5;
  return (
    <details className={`band-check ${on ? "is-on" : "is-off"}`}>
      <summary>
        <ShieldCheck aria-hidden="true" />
        {t(on ? "sample.checkOn" : "sample.checkOff", { band: fmt.band(check.overall) })}
      </summary>
      <ul>
        {(["fluency_coherence", "lexical_resource", "grammar"] as const).map((k) => check[k] != null && (
          <li key={k}>
            <b>{t(CRIT[k])} <span className="num">{fmt.band(check[k]!)}</span></b>
            {criteria?.find((c) => c.criterion === k)?.how && <span>{criteria.find((c) => c.criterion === k)!.how}</span>}
          </li>
        ))}
      </ul>
      {check.note && <p className="subtle">{check.note}</p>}
    </details>
  );
}
