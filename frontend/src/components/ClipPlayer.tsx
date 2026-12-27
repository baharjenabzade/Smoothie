import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../lib/i18n";
import { loudness } from "../lib/peaks";
import { Waveform, fmtClock } from "./Waveform";
import { useToast } from "./ui";

const LEVEL = Array<number>(40).fill(24); // shown until the shape is known, or when it cannot be read

/** Player for a short recording: the user's own (`blob`) or a voice note, whose shape is read on the first play only. */
export function ClipPlayer({ src, blob, seconds }: { src: string; blob?: Blob | null; seconds: number }) {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [shape, setShape] = useState<{ peaks: number[]; duration: number } | null>(null);
  const duration = shape?.duration || seconds || 1;

  useEffect(() => {
    setShape(null); setTime(0); setPlaying(false);
    if (!blob) return;
    let live = true;
    loudness(blob, LEVEL.length).then((s) => live && setShape(s)).catch(() => {});
    return () => { live = false; };
  }, [src, blob]);
  useEffect(() => {
    if (!playing) return;
    const h = setInterval(() => setTime(audio.current?.currentTime ?? 0), 100);
    return () => clearInterval(h);
  }, [playing]);

  function toggle() {
    const a = audio.current!;
    if (!a.paused) { a.pause(); return; }
    if (!shape && !blob) fetch(src).then((r) => r.blob()).then((b) => loudness(b, LEVEL.length)).then(setShape).catch(() => {});
    a.play().catch((e: Error) => { if (e.name !== "AbortError") toast(t("error.generic")); });
  }
  function seek(s: number) { audio.current!.currentTime = s; setTime(s); }

  return (
    <div className="clip" role="group" aria-label={t("listen.play")} dir="ltr">
      <audio ref={audio} src={src} preload={blob ? "metadata" : "none"} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setTime(0); }} />
      <button type="button" className="player-btn" onClick={toggle} aria-label={t(playing ? "listen.pause" : "listen.play")}>{playing ? <Pause /> : <Play />}</button>
      <Waveform peaks={shape?.peaks ?? LEVEL} at={time / duration} value={time} max={duration} step={0.1} format={(s) => fmtClock(s, fmt.num)}
        ends={[fmtClock(time, fmt.num), fmtClock(duration, fmt.num)]} label={t("listen.seek")} onSeek={seek} />
    </div>
  );
}
