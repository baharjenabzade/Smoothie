import type { MockSlot } from "./types";

export const JOURNEY = ["time", "pay", "link", "test", "result"] as const;

/** Which step a booked mock test is waiting on: an index into JOURNEY, or JOURNEY.length once the evaluation is in. */
export function journeyStep(s: Pick<MockSlot, "status" | "link" | "starts_at" | "minutes">, now = Date.now()): number {
  if (s.status === "done") return JOURNEY.length;
  if (s.status !== "booked") return 1;
  if (now >= new Date(s.starts_at).getTime() + s.minutes * 60_000) return 4;
  return s.link ? 3 : 2;
}
