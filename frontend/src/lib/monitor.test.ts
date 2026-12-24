import { beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "./api";
import { watchErrors } from "./monitor";

const sent: { message: string }[] = [];
beforeEach(() => {
  vi.stubGlobal("fetch", (_: string, o: { body: string }) => { sent.push(JSON.parse(o.body)); return Promise.resolve(); });
});

it("reports each real error once and skips failed requests and browser noise", () => {
  watchErrors();
  const crash = (error: unknown, message = "") => window.dispatchEvent(new ErrorEvent("error", { error, message }));
  crash(new TypeError("x is undefined"));
  crash(new TypeError("x is undefined"));
  crash(new ApiError(500, "error", "Something went wrong."));
  crash(null, "ResizeObserver loop completed with undelivered notifications.");
  expect(sent.map((s) => s.message)).toEqual(["TypeError: x is undefined"]);
});
