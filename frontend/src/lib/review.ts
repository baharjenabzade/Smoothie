import type { StudentProfile } from "./types";

type Work = StudentProfile["work"][number];
type Notes = Pick<StudentProfile["notes"][number], "kind" | "page_id">[];

/** Work the teacher hasn't commented on yet, in the given order. */
export const openWork = (work: Work[], notes: Notes) => work.filter((w) => !notes.some((n) => n.kind === w.kind && n.page_id === w.id));

/** The next piece without a comment after the one on screen; past the end it starts again from the top. */
export function nextOpen(work: Work[], notes: Notes, kind?: string, id?: number): Work | undefined {
  const at = work.findIndex((w) => w.kind === kind && w.id === id);
  return openWork([...work.slice(at + 1), ...work.slice(0, Math.max(at, 0))], notes)[0];
}
