import { expect, test } from "vitest";
import { nextOpen, openWork } from "./review";

test("review skips commented work and wraps around", () => {
  const work = [["writing", 1], ["speaking", 1], ["test", 4]].map(([kind, id]) => ({ kind, id, title: "", band: 6, created_at: "" })) as Parameters<typeof openWork>[0];
  const notes = [{ kind: "speaking" as const, page_id: 1 }, { kind: "general" as const, page_id: null }];
  expect(openWork(work, notes).map((w) => w.kind)).toEqual(["writing", "test"]);
  expect(nextOpen(work, notes)?.kind).toBe("writing");
  expect(nextOpen(work, notes, "writing", 1)?.kind).toBe("test");
  expect(nextOpen(work, notes, "test", 4)?.kind).toBe("writing");
  expect(nextOpen(work.slice(0, 1), notes, "writing", 1)).toBeUndefined();
});
