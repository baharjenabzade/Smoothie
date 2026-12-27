import { Mic, Pause, Play, RotateCcw, SkipForward, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ClipPlayer } from "./ClipPlayer";
import { api } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useRecorder } from "../lib/recorder";
import { sentences, speak, stopSpeaking, ttsSupported } from "../lib/speech";

/*
 * Shadowing: hear the model answer one sentence at a time and say it straight after, copying rhythm, stress and
 * linking. "Your turn" leaves a pause sized to the sentence. Optionally record your own attempt and play it back
 * right after the model to hear the difference. Nothing is uploaded.
 */

const turnSeconds = (s: string) => Math.min(12, Math.max(2.5, s.split(/\s+/).length * 0.45 + 1));

function MyTry() {
  const { t } = useI18n();
  const r = useRecorder(20, { wav: false });
  return (
    <span className="sh-try">
      {r.state === "recording"
        ? <button type="button" className="btn btn-quiet btn-sm" onClick={r.stop}><Square />{t("rec.stop")}</button>
        : <button type="button" className="btn btn-quiet btn-sm" onClick={r.start} disabled={r.state === "requesting" || r.state === "processing"}>
            <Mic />{r.state === "done" ? t("shadow.recordAgain") : t("shadow.recordMe")}</button>}
      {r.state === "done" && r.url && <ClipPlayer src={r.url} blob={r.blob} seconds={r.elapsed} />}
    </span>
  );
}

export function ShadowPlayer({ text, onFinished }: { text: string; onFinished?: () => void }) {
  const { t } = useI18n();
  const lines = sentences(text);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<"idle" | "model" | "turn">("idle");
  const [auto, setAuto] = useState(true);
  const timer = useRef(0);
  const run = useRef(0);          // bumps on every play/pause, so a cancelled sentence's end event is ignored
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const reported = useRef(false);
  const done = i >= lines.length;

  useEffect(() => () => { stopSpeaking(); clearTimeout(timer.current); }, []);
  useEffect(() => {
    if (done && !reported.current) { reported.current = true; onFinished?.(); }
  }, [done, onFinished]);

  function play(k: number) {
    clearTimeout(timer.current);
    const me = ++run.current;
    stopSpeaking();
    if (k >= lines.length) { setI(k); setPhase("idle"); return; }
    setI(k); setPhase("model");
    speak(lines[k], { rate: 0.9, onEnd: () => {
      if (run.current !== me) return;
      setPhase("turn");
      timer.current = window.setTimeout(() => {
        if (run.current !== me) return;
        if (autoRef.current) play(k + 1); else { setI(k + 1); setPhase("idle"); }
      }, turnSeconds(lines[k]) * 1000);
    } });
  }
  function pause() { run.current++; stopSpeaking(); clearTimeout(timer.current); setPhase("idle"); }

  if (!ttsSupported()) return <div className="alert alert-warning">{t("shadow.noVoice")}</div>;

  return (
    <div className="sh">
      <ol className="sh-lines en">
        {lines.map((s, k) => (
          <li key={k} className={k === i && !done ? `is-now is-${phase}` : k < i ? "is-done" : ""}>
            <button type="button" onClick={() => play(k)}>{s}</button>
            {k === i && phase === "turn" && (
              <span className="sh-turn" style={{ ["--d" as string]: `${turnSeconds(s)}s` }}>{t("shadow.yourTurn")}<i aria-hidden="true" /></span>
            )}
          </li>
        ))}
      </ol>
      <div className="sh-controls">
        {done ? (
          <>
            <span className="subtle">{t("shadow.done")}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { reported.current = true; play(0); }}><RotateCcw />{t("shadow.again")}</button>
          </>
        ) : phase === "idle" ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => play(i)}><Play />{i === 0 ? t("shadow.start") : t("shadow.resume")}</button>
        ) : (
          <button type="button" className="btn btn-secondary btn-sm" onClick={pause}><Pause />{t("shadow.pause")}</button>
        )}
        {!done && <button type="button" className="btn btn-quiet btn-sm" onClick={() => play(i + 1)}><SkipForward className="flip" />{t("shadow.skip")}</button>}
        <label className="sh-auto"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />{t("shadow.auto")}</label>
        {!done && <MyTry key={i} />}
      </div>
      <p className="subtle sh-tip">{t("shadow.tip")}</p>
    </div>
  );
}

/** Shadowing that counts towards today's plan when finished. */
export function ShadowWithProgress({ text }: { text: string }) {
  return <ShadowPlayer text={text} onFinished={() => { api.shadowDone().catch(() => {}); }} />;
}
