import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { useI18n } from "../lib/i18n";
import { useToast } from "./ui";

/** "Was this feedback helpful?" Tapping the chosen answer again takes it back. */
export function HelpfulAsk({ value, save }: { value?: boolean | null; save: (v: boolean | null) => Promise<unknown> }) {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const [vote, setVote] = useState(value ?? null);
  const [busy, setBusy] = useState(false);
  async function pick(v: boolean) {
    const was = vote, next = vote === v ? null : v;
    setVote(next); setBusy(true);
    try { await save(next); } catch (e) { setVote(was); toast(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <div className="helpful" role="group" aria-label={t("helpful.ask")}>
      <span>{t("helpful.ask")}</span>
      {([[true, ThumbsUp, "helpful.yes"], [false, ThumbsDown, "helpful.no"]] as const).map(([v, Icon, label]) => (
        <button key={label} type="button" className="btn btn-secondary btn-sm" aria-pressed={vote === v} disabled={busy} onClick={() => pick(v)}>
          <Icon aria-hidden="true" />{t(label)}
        </button>
      ))}
      <span className="subtle" role="status">{vote !== null && t("helpful.thanks")}</span>
    </div>
  );
}
