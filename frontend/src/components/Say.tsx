import { Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { hush, say } from "../lib/naturalVoice";

/** A button that reads a text aloud. Without children it is an icon button and needs `label`. */
export function Say({ text, speaker, label, className = "", tabIndex, children }: {
  text: string; speaker?: number; label?: string; className?: string; tabIndex?: number; children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const mine = useRef(0);
  useEffect(() => () => { if (mine.current) hush(); }, []);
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
