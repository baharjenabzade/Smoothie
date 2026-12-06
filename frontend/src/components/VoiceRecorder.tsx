import { Mic, RotateCcw, Square } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useRecorder, type PauseStats } from "../lib/recorder";

export function Bars({ level, active }: { level: number; active: boolean }) {
  // a small live meter in the brand blend; heights follow the real input level
  const n = 18;
  return (
    <span className={`rec-bars ${active ? "is-live" : ""}`} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const shape = 0.35 + 0.65 * Math.sin((Math.PI * (i + 0.5)) / n);
        const h = active ? Math.max(0.12, Math.min(1, level * shape * (0.75 + ((i * 37) % 10) / 20))) : 0.12;
        return <i key={i} style={{ transform: `scaleY(${h})` }} />;
      })}
    </span>
  );
}

export function fmtClock(s: number, num: (n: number) => string) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${num(m)}:${sec < 10 ? num(0) : ""}${num(sec)}`;
}

/** Record → preview → submit. Produces WAV for evaluation (or the raw recording for voice notes). */
export function VoiceRecorder({ maxSeconds, busy, submitLabel, onSubmit, wav = true, compact = false, onCancel }: {
  maxSeconds: number; busy?: boolean; submitLabel: string; onSubmit: (blob: Blob, seconds: number, pauses: PauseStats) => void;
  wav?: boolean; compact?: boolean; onCancel?: () => void;
}) {
  const { t, fmt } = useI18n();
  const r = useRecorder(maxSeconds, { wav });

  if (r.state === "unsupported") return <div className="alert alert-warning">{t("rec.unsupported")}</div>;

  return (
    <div className={`rec ${compact ? "rec-compact" : ""}`}>
      <div className="rec-main">
        {r.state === "recording" ? (
          <button type="button" className="rec-btn is-recording" onClick={r.stop} aria-label={t("rec.stop")}>
            <Square />
          </button>
        ) : (
          <button type="button" className="rec-btn" onClick={r.start} disabled={busy || r.state === "requesting" || r.state === "processing"}
            aria-label={r.state === "done" ? t("rec.again") : t("rec.start")}>
            {r.state === "done" ? <RotateCcw /> : <Mic />}
          </button>
        )}
        <div className="rec-info">
          <span className="rec-status" aria-live="polite">
            {r.state === "recording" ? <><span className="rec-dot" />{t("rec.recording")}</>
              : r.state === "processing" ? t("rec.processing")
              : r.state === "done" ? t("rec.preview")
              : r.state === "requesting" ? t("rec.permission")
              : r.state === "idle" ? t("rec.start") : null}
          </span>
          <span className="rec-time num">{fmtClock(r.elapsed, fmt.num)} / {fmtClock(maxSeconds, fmt.num)}</span>
        </div>
        <Bars level={r.level} active={r.state === "recording"} />
      </div>

      {r.state === "denied" && <div className="alert alert-error" role="alert">{t("rec.denied")}</div>}
      {r.state === "error" && <div className="alert alert-error" role="alert">{t("error.generic")}</div>}
      {r.hitLimit && r.state === "done" && <p className="subtle">{t("rec.limitReached")}</p>}

      {r.state === "done" && r.url && (
        <div className="rec-preview">
          <audio controls src={r.url} preload="metadata" />
          <div className="row">
            <button type="button" className="btn btn-primary" disabled={busy || !r.blob} onClick={() => r.blob && onSubmit(r.blob, r.elapsed, { ...r.pauses.current })}>
              {busy && <span className="spinner" aria-hidden="true" />}{submitLabel}
            </button>
            <button type="button" className="btn btn-quiet" onClick={r.reset} disabled={busy}>{t("rec.again")}</button>
            {onCancel && <button type="button" className="btn btn-quiet" onClick={() => { r.reset(); onCancel(); }} disabled={busy}>{t("room.voiceCancel")}</button>}
          </div>
        </div>
      )}
      {!compact && r.state !== "done" && <p className="subtle">{t("rec.max", { n: maxSeconds })}</p>}
      {onCancel && r.state !== "done" && <div><button type="button" className="btn btn-quiet btn-sm" onClick={() => { r.reset(); onCancel(); }}>{t("room.voiceCancel")}</button></div>}
    </div>
  );
}
