import { Mic, Pause, Play, RotateCcw, SkipForward, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ClipPlayer } from "./ClipPlayer";
import { api } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { clipWithin, naturalClip, SILENCE, type Voice } from "../lib/naturalVoice";
import { useRecorder } from "../lib/recorder";
import { sentences, speak, stopSpeaking, ttsSupported } from "../lib/speech";

/*
 * Shadowing: hear the model answer one sentence at a time and say it straight after, copying rhythm, stress and
 * linking. "Your turn" leaves a pause sized to the sentence. Optionally record your own attempt and play it back
 * right after the model to hear the difference. Your recording is not uploaded. The model is the server's natural
 * voice; the device's own voice takes over when that one fails or is slow.
 */

const CLIP_WAIT_MS = 20_000;  // a long sentence takes about 14 s to make the first time
const VOICE_KEY = "smoothie:shadow-voice";
const savedVoice = (): Voice => { try { return localStorage.getItem(VOICE_KEY) === "george" ? "george" : "emma"; } catch { return "emma"; } };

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
  const [phase, setPhase] = useState<"idle" | "loading" | "model" | "turn">("idle");
  const [device, setDevice] = useState(false);  // the natural voice failed: stay with one voice from here on
  const [voice, setVoice] = useState(savedVoice);
  const voiceRef = useRef(voice);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [auto, setAuto] = useState(true);
  const timer = useRef(0);
  const run = useRef(0);          // bumps on every play/pause, so a cancelled sentence's end event is ignored
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const deviceRef = useRef(false);  // play() runs from timers, where the state value would be stale
  const reported = useRef(false);
  const done = i >= lines.length;

  const first = lines[0];
  useEffect(() => { if (first) naturalClip(first, voice).catch(() => {}); }, [first, voice]);  // while the learner reads the page
  useEffect(() => () => { run.current++; audio.current?.pause(); stopSpeaking(); clearTimeout(timer.current); }, []);
  useEffect(() => {
    if (done && !reported.current) { reported.current = true; onFinished?.(); }
  }, [done, onFinished]);

  /** Phones only let sound start from a tap, and the clip arrives later: wake both voices during the tap. */
  function unlock() {
    if (audio.current) return;
    audio.current = new Audio(SILENCE);
    audio.current.play().catch(() => {});
    if (ttsSupported()) window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
  }

  async function play(k: number) {
    unlock();
    clearTimeout(timer.current);
    const me = ++run.current;
    stopSpeaking();
    audio.current!.pause();
    if (k >= lines.length) { setI(k); setPhase("idle"); return; }
    setI(k); setPhase(deviceRef.current ? "model" : "loading");
    const clip = deviceRef.current ? null : clipWithin(lines[k], CLIP_WAIT_MS, voiceRef.current);
    if (clip && k + 1 < lines.length) naturalClip(lines[k + 1], voiceRef.current).catch(() => {});  // ready by the time this turn ends
    const url = await clip;
    if (run.current !== me) return;
    setPhase("model");
    const onEnd = () => {
      if (run.current !== me) return;
      setPhase("turn");
      timer.current = window.setTimeout(() => {
        if (run.current !== me) return;
        if (autoRef.current) play(k + 1); else { setI(k + 1); setPhase("idle"); }
      }, turnSeconds(lines[k]) * 1000);
    };
    const byDevice = () => {
      if (run.current !== me) return;
      deviceRef.current = true;
      setDevice(true);
      if (ttsSupported()) speak(lines[k], { rate: 0.9, onEnd }); else setPhase("idle");
    };
    if (!url) { byDevice(); return; }
    const a = audio.current!;
    a.onended = onEnd;
    a.src = url;
    a.play().catch(byDevice);
  }
  function pause() { run.current++; audio.current?.pause(); stopSpeaking(); clearTimeout(timer.current); setPhase("idle"); }

  function chooseVoice(v: Voice) {
    voiceRef.current = v;
    setVoice(v);
    deviceRef.current = false;
    setDevice(false);
    try { localStorage.setItem(VOICE_KEY, v); } catch { /* the choice lasts for this visit */ }
    if (phase !== "idle") play(i);  // hear the same sentence in the new voice
  }

  if (device && !ttsSupported()) return <div className="alert alert-warning">{t("shadow.noVoice")}</div>;

  return (
    <div className="sh">
      <div className="seg sh-voice" role="group" aria-label={t("shadow.voice")}>
        {(["emma", "george"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={voice === v} onClick={() => chooseVoice(v)}>{t(`shadow.voice.${v}`)}</button>
        ))}
      </div>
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
          <button type="button" className="btn btn-secondary btn-sm" onClick={pause}>
            {phase === "loading" ? <span className="spinner" aria-hidden="true" /> : <Pause />}{t(phase === "loading" ? "shadow.loading" : "shadow.pause")}</button>
        )}
        {!done && <button type="button" className="btn btn-quiet btn-sm" onClick={() => play(i + 1)}><SkipForward className="flip" />{t("shadow.skip")}</button>}
        <label className="sh-auto"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />{t("shadow.auto")}</label>
        {!done && <MyTry key={i} />}
      </div>
      <p className="subtle sh-tip" role="status">{device ? `${t("shadow.device")} ` : ""}{t("shadow.tip")}</p>
    </div>
  );
}

/** Shadowing that counts towards today's plan when finished. */
export function ShadowWithProgress({ text }: { text: string }) {
  return <ShadowPlayer text={text} onFinished={() => { api.shadowDone().catch(() => {}); }} />;
}
