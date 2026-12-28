import type { Highlight } from "./types";

/** The sentences that hold a highlight, each with its own marks (positions counted from the sentence's start). */
export function highlightLines(text: string, highlights: Highlight[]): { text: string; highlights: Highlight[] }[] {
  const ends = [...text.matchAll(/[.!?]["'”’)]*(?=\s)|\n/g)].map((m) => m.index + m[0].length).concat(text.length);
  const out: { start: number; end: number; marks: Highlight[] }[] = [];
  for (const h of [...highlights].sort((a, b) => a.start - b.start)) {
    const start = ends.filter((e) => e <= h.start).pop() ?? 0;
    const end = ends.find((e) => e >= h.end) ?? text.length;
    const last = out[out.length - 1];
    if (last && start < last.end) { last.end = Math.max(last.end, end); last.marks.push(h); }
    else out.push({ start, end, marks: [h] });
  }
  return out.map(({ start, end, marks }) => {
    const raw = text.slice(start, end), from = start + raw.length - raw.trimStart().length;
    return { text: raw.trim(), highlights: marks.map((h) => ({ ...h, start: h.start - from, end: h.end - from })) };
  });
}
