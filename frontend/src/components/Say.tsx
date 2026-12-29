import { Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../lib/i18n";
import { hush, prepare, say, type Speaker } from "../lib/naturalVoice";

/** A button that reads a text aloud. Without children it is an icon button and needs `label`. `eager` fetches the clip before the tap. */
export function Say({ text, speaker, eager, label, className = "", tabIndex, children }: {
  text: string; speaker?: Speaker; eager?: boolean; label?: string; className?: string; tabIndex?: number; children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const mine = useRef(0);
  useEffect(() => () => { if (mine.current) hush(); }, []);
  useEffect(() => { if (eager) prepare(text, speaker); }, [eager, text, speaker]);
  async function play() {
    const me = ++mine.current;
    setBusy(true);
    await say(text, { speaker });
    if (mine.current === me) setBusy(false);
  }
  return (
    <button type="button" className={`btn btn-quiet btn-sm ${children ? "" : "btn-icon"} ${className}`} onClick={play}
      aria-label={label} aria-busy={busy} tabIndex={tabIndex}>
      {busy ? <span className="spinner" aria-hidden="true" /> : <Volume2 />}{children}
    </button>
  );
}

/** A word's British and American pronunciation. */
export function Accents({ word, eager, className = "", tabIndex }: { word: string; eager?: boolean; className?: string; tabIndex?: number }) {
  const { t } = useI18n();
  return (
    <span className={`accents ${className}`}>
      {([["uk", 0], ["us", "us"]] as const).map(([accent, speaker]) => (
        <Say key={accent} text={word} speaker={speaker} eager={eager} tabIndex={tabIndex}
          label={`${t("dict.play", { accent: t(`dict.accent.${accent}`) })}: ${word}`}>{t(`dict.accent.${accent}`)}</Say>
      ))}
    </span>
  );
}
