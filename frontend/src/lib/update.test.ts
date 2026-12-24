import { beforeEach, expect, it, vi } from "vitest";
import { isMissingFile, loadNewVersion } from "./update";

beforeEach(() => sessionStorage.clear());

it("tells a missing page file from an ordinary bug", () => {
  expect(isMissingFile(new TypeError("Failed to fetch dynamically imported module: https://x/assets/Studio-1.js"))).toBe(true);
  expect(isMissingFile(new TypeError("l is not a function"))).toBe(false);
});

it("reloads once when the server answers, and never in a loop", async () => {
  vi.stubGlobal("fetch", async () => new Response("{}"));
  const reload = vi.fn();
  expect(await loadNewVersion(reload)).toBe(true);
  expect(await loadNewVersion(reload)).toBe(false);
  expect(reload).toHaveBeenCalledTimes(1);
});

it("doesn't reload while offline", async () => {
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
  const reload = vi.fn();
  expect(await loadNewVersion(reload)).toBe(false);
  expect(reload).not.toHaveBeenCalled();
});
