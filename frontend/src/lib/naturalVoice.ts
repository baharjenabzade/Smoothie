import { speak, stopSpeaking, ttsSupported } from "./speech";

/*
 * The server's natural voices. `say` is the one way to read English aloud: natural voice first, the device's own
 * voice when that one fails or is slow. Each clip is fetched once per visit.
 */
export type Voice = "emma" | "george" | "isabella" | "fable" | "heart";
/** Which person is talking, in texts with several; "us" is the American voice. */
export type Speaker = number | "us";
/** By speaker number: woman, man, second woman, second man. All British. */
const VOICES: Voice[] = ["emma", "george", "isabella", "fable"];
const voiceOf = (s: Speaker): Voice => s === "us" ? "heart" : VOICES[s % VOICES.length];
export const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
const WAIT_MS = 15_000;
const REST_MS = 60_000;  // after a failure, don't make every next tap wait again

const clips = new Map<string, Promise<string>>();
let restUntil = 0;

export function naturalClip(text: string, voice: Voice = "emma"): Promise<string> {
  const key = `${voice}|${text}`;
  let clip = clips.get(key);
  if (!clip) {
    clip = fetch("/api/speech", {
      method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, voice }),
    }).then(async (r) => {
      if (!r.ok) throw new Error(`speech ${r.status}`);
      return URL.createObjectURL(await r.blob());
    });
    clips.set(key, clip);
    clip.catch(() => clips.delete(key)); // a failure is not remembered
  }
  return clip;
}

/** The clip, or null if it fails or takes longer than `ms`: then the device's own voice reads the text. */
export const clipWithin = (text: string, ms: number, voice: Voice = "emma"): Promise<string | null> => {
  let timer = 0;
  return Promise.race([
    naturalClip(text, voice).catch(() => null),
    new Promise<null>((done) => { timer = window.setTimeout(() => done(null), ms); }),
  ]).finally(() => clearTimeout(timer));
};

let player: HTMLAudioElement | null = null;
let turn = 0;

/** Phones only let sound start from a tap, and a clip arrives later: call this during the tap to wake both voices. */
function wakeAudio(): HTMLAudioElement {
  if (!player) {
    player = new Audio(SILENCE);
    player.play().catch(() => {});
    if (ttsSupported()) window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
  }
  return player;
}

/** Stop reading. The stopped text's `onEnd` is not called. */
export function hush() { turn++; player?.pause(); stopSpeaking(); }

export interface SayOptions {
  speaker?: Speaker;
  speed?: number;     // 1 = as recorded
  onEnd?: () => void;
}

/** Read a text aloud, replacing whatever is being read. Settles when the sound starts. */
export async function say(text: string, { speaker = 0, speed = 1, onEnd }: SayOptions = {}): Promise<void> {
  hush();
  const me = turn;
  const a = wakeAudio();
  const url = Date.now() < restUntil ? null : await clipWithin(text, WAIT_MS, voiceOf(speaker));
  if (turn !== me) return;
  const end = () => { if (turn === me) onEnd?.(); };
  const byDevice = () => {
    if (turn !== me) return;
    restUntil = Math.max(restUntil, Date.now() + REST_MS);
    if (!speak(text, { voiceIndex: speaker, rate: 0.95 * speed, onEnd: end })) end();
  };
  if (!url) return byDevice();
  a.onended = end;
  a.src = url;
  a.playbackRate = speed;
  await a.play().catch(byDevice);
}

/** Get a text ready ahead of time, so it starts at once. */
export function prepare(text: string, speaker: Speaker = 0) {
  if (Date.now() >= restUntil) naturalClip(text, voiceOf(speaker)).catch(() => {});
}
