/** Loudness of a recording in `n` equal steps, 8-100. */
export async function loudness(blob: Blob, n: number) {
  const buf = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await blob.arrayBuffer());
  const data = buf.getChannelData(0);
  const size = data.length / n;
  const rms = Array.from({ length: n }, (_, i) => {
    const part = data.subarray(Math.floor(i * size), Math.floor((i + 1) * size));
    return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / (part.length || 1));
  });
  const top = Math.max(...rms) || 1;
  return { duration: buf.duration, peaks: rms.map((r) => Math.round(Math.max(0.08, r / top) * 100)) };
}

/** Bars for text that the device reads aloud, where there is no sound to measure: each sentence gets an equal share of
 *  the `n` bars, and a bar is as tall as the word at that point is long. */
export function textPeaks(lines: string[], n: number) {
  return Array.from({ length: n }, (_, i) => {
    const at = ((i + 0.5) / n) * lines.length;
    const words = lines[Math.floor(at)].split(/\s+/);
    const letters = words[Math.floor((at % 1) * words.length)].replace(/[^\p{L}\p{N}]/gu, "").length;
    return Math.min(100, 16 + letters * 10);
  });
}
