import { afterEach, beforeEach, expect, test, vi } from "vitest";

const ok = { ok: true, blob: async () => ({}) };
let players: { onended?: () => void }[];
beforeEach(() => {
  vi.resetModules();
  players = [];
  vi.stubGlobal("window", globalThis);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
  vi.stubGlobal("Audio", class { onended?: () => void; constructor() { players.push(this); } play = async () => {}; pause = () => {}; });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test("a sentence is fetched once per voice, a failure is tried again, a slow one gives up", async () => {
  const { clipWithin } = await import("./naturalVoice");
  const fetcher = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValue(ok);
  vi.stubGlobal("fetch", fetcher);
  expect(await clipWithin("Hello.", 500)).toBeNull();
  expect(await clipWithin("Hello.", 500)).toBe("blob:x");
  expect(await clipWithin("Hello.", 500)).toBe("blob:x");
  expect(fetcher).toHaveBeenCalledTimes(2);
  await clipWithin("Hello.", 500, "george");
  expect(fetcher).toHaveBeenCalledTimes(3);
  fetcher.mockReturnValueOnce(new Promise(() => {}));
  expect(await clipWithin("Slow.", 20)).toBeNull();
});

test("a stopped or replaced text never reports its end", async () => {
  const { say, hush } = await import("./naturalVoice");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok));
  const first = vi.fn(), second = vi.fn();
  await say("One.", { onEnd: first });
  const endOfFirst = players[0].onended!;
  await say("Two.", { onEnd: second });
  endOfFirst();
  expect(first).not.toHaveBeenCalled();
  players[0].onended!();
  expect(second).toHaveBeenCalledTimes(1);
  hush();
  players[0].onended!();
  expect(second).toHaveBeenCalledTimes(1);
});

test("after a failure the next texts skip the server for a while and still finish", async () => {
  const { say } = await import("./naturalVoice");
  const fetcher = vi.fn().mockResolvedValue({ ok: false, status: 502 });
  vi.stubGlobal("fetch", fetcher);
  const end = vi.fn();
  await say("One.", { onEnd: end });
  await say("Two.", { onEnd: end });
  expect(end).toHaveBeenCalledTimes(2);  // no device voice here either: the caller is not left waiting
  expect(fetcher).toHaveBeenCalledTimes(1);
});
