import { expect, it } from "vitest";
import { textPeaks } from "./peaks";

it("makes the asked number of bars for short and long texts", () => {
  for (const lines of [["Hi."], ["—"], Array<string>(100).fill("It was hers, extraordinarily so.")]) {
    const p = textPeaks(lines, 64);
    expect(p).toHaveLength(64);
    expect(p.every((h) => h >= 16 && h <= 100)).toBe(true);
  }
});
