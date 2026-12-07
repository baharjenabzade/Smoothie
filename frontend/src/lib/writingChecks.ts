import type { WritingCriterion } from "./types";

/* Live checks for practice mode: the things IELTS examiners look for that can be spotted in the text itself.
   They are hints, not marks: the AI examiner gives the band. */

export interface Check { key: string; criterion: WritingCriterion; ok: boolean; value?: string | number }

const LINKERS = [
  "however", "moreover", "furthermore", "in addition", "therefore", "consequently", "as a result", "on the other hand",
  "whereas", "while", "although", "nevertheless", "for example", "for instance", "in contrast", "similarly", "finally",
  "firstly", "secondly", "overall", "in conclusion", "to sum up", "meanwhile", "thus", "hence", "despite",
];

export const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
const paragraphs = (s: string) => s.split(/\n\s*\n/).filter((p) => p.trim()).length;
const has = (s: string, re: RegExp) => re.test(s.toLowerCase());

export function checks(task: 1 | 2, text: string, minWords: number): Check[] {
  const n = words(text);
  const low = text.toLowerCase();
  const linkers = LINKERS.filter((l) => new RegExp(`\\b${l}\\b`).test(low)).length;
  const sentences = text.split(/[.!?]+/).filter((x) => x.trim()).length;
  const complex = (low.match(/\b(which|who|whose|although|because|if|unless|while|whereas|since)\b/g) ?? []).length;
  const contractions = (text.match(/\b\w+'(t|re|ve|ll|d|m)\b/gi) ?? []).length;
  const common: Check[] = [
    { key: "length", criterion: "task_response", ok: n >= minWords, value: n },
    { key: "paragraphs", criterion: "coherence_cohesion", ok: paragraphs(text) >= (task === 1 ? 3 : 4), value: paragraphs(text) },
    { key: "linkers", criterion: "coherence_cohesion", ok: linkers >= 4, value: linkers },
    { key: "complex", criterion: "grammar", ok: sentences > 0 && complex >= Math.max(2, Math.round(sentences / 3)), value: complex },
    { key: "formal", criterion: "lexical_resource", ok: contractions === 0, value: contractions },
  ];
  if (task === 1) {
    return [
      ...common.slice(0, 1),
      { key: "overview", criterion: "task_response", ok: has(text, /\b(overall|in general|it is clear|it is evident|generally)\b/) },
      { key: "data", criterion: "task_response", ok: (text.match(/\d/g) ?? []).length >= 4 },
      { key: "compare", criterion: "task_response", ok: has(text, /\b(than|whereas|while|compared|in contrast|similarly|the highest|the lowest)\b/) },
      { key: "noOpinion", criterion: "task_response", ok: !has(text, /\b(i think|i believe|in my opinion|i feel)\b/) },
      ...common.slice(1),
    ];
  }
  return [
    ...common.slice(0, 1),
    { key: "position", criterion: "task_response", ok: has(text, /\b(i (strongly )?(believe|agree|disagree|think)|in my (view|opinion)|this essay will|i would argue)\b/) },
    { key: "examples", criterion: "task_response", ok: has(text, /\b(for example|for instance|such as|to illustrate)\b/) },
    { key: "conclusion", criterion: "coherence_cohesion", ok: has(text, /\b(in conclusion|to conclude|to sum up|in summary|overall,)\b/) },
    ...common.slice(1),
  ];
}
