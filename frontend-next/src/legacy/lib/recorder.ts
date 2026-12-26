import { useCallback, useEffect, useRef, useState } from "react";

export type RecState = "idle" | "requesting" | "recording" | "processing" | "done" | "denied" | "unsupported" | "error";

export const recordingSupported = () =>
  typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

function pickMime(): string {
  const options = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return options.find((m) => MediaRecorder.isTypeSupported?.(m)) ?? "";
}

/** Decode any recorded audio and re-encode as 16 kHz mono 16-bit WAV, a format the AI accepts everywhere. */
export async function toWav(blob: Blob, sampleRate = 16000): Promise<Blob> {
  const buf = await blob.arrayBuffer();
  const ctx = new AudioContext();
  const decoded = await ctx.decodeAudioData(buf);
  await ctx.close();
  const length = Math.ceil(decoded.duration * sampleRate);
  const off = new OfflineAudioContext(1, length, sampleRate);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const rendered = await off.startRendering();
  const data = rendered.getChannelData(0);
  const out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); out.setUint32(4, 36 + data.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, sampleRate, true); out.setUint32(28, sampleRate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  w(36, "data"); out.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) {
    const s = Math.max(-1, Math.min(1, data[i]));
    out.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([out], { type: "audio/wav" });
}

export type PauseStats = { pauses: number; longPauses: number };

/** Silences inside the answer (not before the first word or after the last one).
 *  A pause is 0.7 s or more of quiet; a long pause is 2 s or more. Quiet is relative to the room's own noise floor. */
const PAUSE_S = 0.7, LONG_PAUSE_S = 2;

/** Microphone recorder with a live input level, elapsed time, pause counting and an automatic time limit. */
export function useRecorder(maxSeconds: number, opts: { wav?: boolean; sampleRate?: number } = {}) {
  const [state, setState] = useState<RecState>(() => (recordingSupported() ? "idle" : "unsupported"));
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [hitLimit, setHitLimit] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const raf = useRef(0);
  const started = useRef(0);
  const ctxRef = useRef<AudioContext | null>(null);
  const pauseRef = useRef<PauseStats>({ pauses: 0, longPauses: 0 });

  const cleanupStream = useCallback(() => {
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setLevel(0);
  }, []);

  const stop = useCallback(() => {
    if (rec.current && rec.current.state !== "inactive") rec.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (!recordingSupported()) { setState("unsupported"); return; }
    setState("requesting");
    setBlob(null); setHitLimit(false);
    if (url) URL.revokeObjectURL(url);
    setUrl(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      stream.current = s;
      const mime = pickMime();
      const r = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      rec.current = r;
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = async () => {
        cleanupStream();
        const raw = new Blob(chunks.current, { type: r.mimeType || mime || "audio/webm" });
        setState("processing");
        try {
          const final = opts.wav ? await toWav(raw, opts.sampleRate) : raw;
          setBlob(final);
          setUrl(URL.createObjectURL(raw));
          setState("done");
        } catch {
          setState("error");
        }
      };
      // live level meter
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(s).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      started.current = performance.now();
      pauseRef.current = { pauses: 0, longPauses: 0 };
      let floor = 1, spoke = false, quietSince = -1;
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        const rms = Math.sqrt(sum / buf.length);
        setLevel(Math.min(1, rms * 3.2));
        const secs = (performance.now() - started.current) / 1000;
        // pause detection: learn the room's noise floor in the first half second, then time the quiet stretches
        if (secs < 0.5) floor = Math.min(floor, rms);
        else {
          const quiet = rms < Math.max(0.012, floor * 2.5);
          if (!quiet) {
            if (spoke && quietSince >= 0) {
              const gap = secs - quietSince;
              if (gap >= PAUSE_S) pauseRef.current.pauses++;
              if (gap >= LONG_PAUSE_S) pauseRef.current.longPauses++;
            }
            spoke = true; quietSince = -1;
          } else if (spoke && quietSince < 0) quietSince = secs;
        }
        setElapsed(secs);
        if (secs >= maxSeconds) { setHitLimit(true); stop(); return; }
        raf.current = requestAnimationFrame(tick);
      };
      r.start(250);
      setState("recording");
      raf.current = requestAnimationFrame(tick);
    } catch (e) {
      cleanupStream();
      setState((e as Error).name === "NotAllowedError" || (e as Error).name === "SecurityError" ? "denied" : "error");
    }
  }, [maxSeconds, opts.wav, opts.sampleRate, url, cleanupStream, stop]);

  const reset = useCallback(() => {
    stop();
    cleanupStream();
    if (url) URL.revokeObjectURL(url);
    setBlob(null); setUrl(null); setElapsed(0); setHitLimit(false);
    setState(recordingSupported() ? "idle" : "unsupported");
  }, [stop, cleanupStream, url]);

  useEffect(() => () => { cancelAnimationFrame(raf.current); stream.current?.getTracks().forEach((t) => t.stop()); }, []);

  return { state, elapsed, level, blob, url, hitLimit, start, stop, reset, pauses: pauseRef };
}
