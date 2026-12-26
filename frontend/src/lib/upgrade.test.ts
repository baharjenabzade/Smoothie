import { afterEach, expect, test, vi } from "vitest";
import { api, setUpgradeHandler } from "./api";

afterEach(() => { setUpgradeHandler(null); vi.unstubAllGlobals(); });

test("only Premium limits open the pricing page, and the caller still gets the error", async () => {
  const seen: string[] = [];
  setUpgradeHandler((why) => seen.push(why));
  for (const [status, code] of [[402, "quota_reached"], [403, "premium_required"], [503, "ai_quota"], [404, "not_found"]] as const) {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ detail: { code, message: "x" } }), { status }));
    await expect(api.bookMockSlot(1)).rejects.toMatchObject({ code });
  }
  expect(seen).toEqual(["quota_reached", "premium_required"]);
});
