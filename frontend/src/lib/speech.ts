/** Browser text-to-speech (Web Speech API). Free and on-device; quality depends on the installed voices. */

export const ttsSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;

let voicesCache: SpeechSynthesisVoice[] = [];
function loadVoices(): SpeechSynthesisVoice[] {
  if (!ttsSupported()) return [];
  const v = window.speechSynthesis.getVoices();
  if (v.length) voicesCache = v;
  return voicesCache;
}
if (ttsSupported()) {
  loadVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
}

/** English voices, best first: British, then other English; "natural"/"online" voices preferred. */
export function englishVoices(): SpeechSynthesisVoice[] {
  const score = (v: SpeechSynthesisVoice) =>
    (v.lang === "en-GB" ? 0 : v.lang.startsWith("en-GB") ? 1 : v.lang.startsWith("en") ? 2 : 9) -
    (/natural|online|neural|google/i.test(v.name) ? 0.5 : 0);
  return loadVoices().filter((v) => v.lang.toLowerCase().startsWith("en")).sort((a, b) => score(a) - score(b));
}

export interface SpeakOptions {
  rate?: number;
  voiceIndex?: number | "us"; // index into englishVoices(), for multi-speaker podcasts; "us": an American voice
  onEnd?: () => void;
  onStart?: () => void;
}

export function speak(text: string, opts: SpeakOptions = {}): SpeechSynthesisUtterance | null {
  if (!ttsSupported()) return null;
  const u = new SpeechSynthesisUtterance(text);
  const voices = englishVoices();
  const who = opts.voiceIndex ?? 0;
  const v = who === "us" ? voices.find((x) => x.lang === "en-US") : voices.length ? voices[who % voices.length] : undefined;
  if (v) u.voice = v;
  u.lang = v?.lang ?? (who === "us" ? "en-US" : "en-GB");
  u.rate = opts.rate ?? 0.95;
  u.onend = () => opts.onEnd?.();
  u.onerror = () => opts.onEnd?.();
  u.onstart = () => opts.onStart?.();
  window.speechSynthesis.speak(u);
  return u;
}

export function stopSpeaking() {
  if (ttsSupported()) window.speechSynthesis.cancel();
}

/** Split text into sentences for sentence-by-sentence narration and tap-to-replay. */
export function sentences(text: string): string[] {
  // a closing ' stays with its sentence, and an initial ("E. Morgan") does not end one; "I" can, so it is left out.
  // a comma right after the stop ("'...it...', 'What'") means the sentence goes on
  return text.match(/(?:\b[A-HJ-Z]\.\s|[.!?]+["'”’)]*(?=\s?[,;])|[^.!?])+[.!?]+["'”’).]*\s*|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
}
