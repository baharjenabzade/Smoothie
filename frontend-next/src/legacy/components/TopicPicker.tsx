import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { useI18n } from "../lib/i18n";
import type { Cluster, TopicDetail } from "../lib/types";

/** Searchable multi-select of topics, with selected topics shown as removable chips. */
export function TopicPicker({ clusters, value, onChange, labelId }: {
  clusters: Cluster[]; value: number[]; onChange: (ids: number[]) => void; labelId?: string;
}) {
  const { t, topicName } = useI18n();
  const [q, setQ] = useState("");
  const all = useMemo(() => clusters.flatMap((c) => c.topics), [clusters]);
  const byId = useMemo(() => new Map(all.map((tp) => [tp.id, tp])), [all]);
  const query = q.trim().toLowerCase();
  const match = (tp: TopicDetail) => !query || tp.name_en.toLowerCase().includes(query) || tp.name_fa.includes(q.trim());
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  return (
    <div className="picker">
      <div className="picker-selected" aria-live="polite">
        {value.length === 0 && <span className="subtle">{t("library.group.noneSelected")}</span>}
        {value.map((id) => {
          const tp = byId.get(id);
          if (!tp) return null;
          return (
            <span key={id} className="chip">
              {topicName(tp)}
              <button type="button" onClick={() => toggle(id)} aria-label={`${t("action.remove")} ${topicName(tp)}`}><X /></button>
            </span>
          );
        })}
      </div>
      <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
        placeholder={t("library.group.topicSearch")} aria-label={t("library.group.topicSearch")} />
      <div className="picker-list" role="group" aria-labelledby={labelId}>
        {all.filter(match).map((tp) => (
          <button key={tp.id} type="button" className="chip" aria-pressed={value.includes(tp.id)} onClick={() => toggle(tp.id)}>
            {topicName(tp)}
          </button>
        ))}
      </div>
    </div>
  );
}
